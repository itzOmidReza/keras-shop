from datetime import datetime, timezone
from typing import Optional
import uuid
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_optional_user, is_valid_uuid
from app.core.config import settings
from app.core.exceptions import DomainException
from app.core.security import generate_sep_callback_signature
from app.db.session import get_db
from app.models.enums import OrderStatus, PaymentProvider, PaymentStatus
from app.models.order import Order, PaymentTransaction
from app.models.user import User
from app.services.order import order_service
from app.services.payment import payment_service

router = APIRouter(prefix="/payments", tags=["Payments"])

_RESERVING_PREFIX = "RESERVING-"
_RESERVATION_STALE_SECONDS = 30


class PaymentRequestBody(BaseModel):
    order_id: str = Field(..., description="ID of the order awaiting payment")


class PaymentRequestResponse(BaseModel):
    payment_url: str
    authority: str
    order_number: str


class PaymentVerifyBody(BaseModel):
    order_id: Optional[str] = None
    cb_sig: Optional[str] = None
    authority: Optional[str] = None
    ref_num: Optional[str] = Field(default=None, alias="RefNum")
    res_num: Optional[str] = Field(default=None, alias="ResNum")
    state: Optional[str] = Field(default=None, alias="State")
    status: Optional[str] = Field(default=None, alias="Status")


class PaymentVerifyResponse(BaseModel):
    success: bool
    message: str
    ref_id: Optional[str] = None
    status: Optional[str] = None
    order_number: Optional[str] = None


def _build_signed_callback_url(order: Order) -> str:
    base_url = settings.SEP_REDIRECT_URL.strip() or f"{settings.FRONTEND_URL.rstrip('/')}/payment/callback"
    clean_base = base_url.split("?")[0].rstrip("/")
    cb_sig = generate_sep_callback_signature(str(order.id), order.order_number)
    return f"{clean_base}?order_id={order.id}&cb_sig={cb_sig}"


@router.post(
    "/request",
    response_model=PaymentRequestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Initialize / Re-initialize Payment for an Order",
)
async def request_payment(
    payload: PaymentRequestBody,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaymentRequestResponse:
    if not is_valid_uuid(payload.order_id):
        raise DomainException(
            message="Order not found.", code="ORDER_NOT_FOUND", status_code=404
        )

    # Phase 1: Short DB transaction to lock order & reserve pending attempt
    stmt = (
        select(Order)
        .where(Order.id == payload.order_id, Order.user_id == current_user.id)
        .with_for_update()
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise DomainException(
            message="Order not found.", code="ORDER_NOT_FOUND", status_code=404
        )
    if order.status != OrderStatus.PENDING:
        raise DomainException(
            message="Order is not awaiting payment.",
            code="ORDER_NOT_PENDING",
            status_code=400,
        )
    if int(order.total_amount_rial) <= 0:
        raise DomainException(
            message="Order total must be greater than zero.",
            code="INVALID_ORDER_AMOUNT",
            status_code=400,
        )

    stmt_tx = (
        select(PaymentTransaction)
        .where(
            PaymentTransaction.order_id == order.id,
            PaymentTransaction.status == PaymentStatus.PENDING,
        )
        .with_for_update()
    )
    existing_tx = (await db.execute(stmt_tx)).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if existing_tx:
        if existing_tx.ref_id:
            raise DomainException(
                message="در حال بررسی تراکنش قبلی هستیم. لطفاً کمی صبر کنید.",
                code="PAYMENT_VERIFICATION_IN_PROGRESS",
                status_code=409,
            )
        if existing_tx.authority.startswith(_RESERVING_PREFIX):
            created_at = existing_tx.created_at
            if created_at is not None and created_at.tzinfo is None:
                created_at = created_at.replace(tzinfo=timezone.utc)
            age_seconds = (now - created_at).total_seconds() if created_at else 0
            if age_seconds < _RESERVATION_STALE_SECONDS:
                raise DomainException(
                    message="درخواست پرداخت در حال پردازش است.",
                    code="PAYMENT_REQUEST_IN_PROGRESS",
                    status_code=409,
                )
            existing_tx.status = PaymentStatus.FAILED
            await db.flush()
        else:
            # Deterministically reuse existing SEP token without calling SEP again
            reused_token = existing_tx.authority
            order_number = order.order_number
            await db.commit()
            return PaymentRequestResponse(
                payment_url=payment_service.build_payment_url(reused_token),
                authority=reused_token,
                order_number=order_number,
            )

    attempt_id = uuid.uuid4().hex
    placeholder_authority = f"{_RESERVING_PREFIX}{attempt_id}"
    placeholder_tx = PaymentTransaction(
        order_id=order.id,
        provider=PaymentProvider.SEP,
        amount_rial=order.total_amount_rial,
        status=PaymentStatus.PENDING,
        authority=placeholder_authority,
    )
    db.add(placeholder_tx)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise DomainException(
            message="درخواست پرداخت در حال پردازش است.",
            code="PAYMENT_REQUEST_IN_PROGRESS",
            status_code=409,
        )

    order_id = str(order.id)
    order_number = order.order_number
    amount_rial = int(order.total_amount_rial)
    callback_url = _build_signed_callback_url(order)

    # Phase 2: Call SEP outside any DB row lock
    try:
        token, payment_url = await payment_service.request_payment(
            amount_rial=amount_rial,
            res_num=order_number,
            callback_url=callback_url,
            cell_number=current_user.phone,
        )
    except Exception:
        stale_res = await db.execute(
            select(PaymentTransaction).where(PaymentTransaction.authority == placeholder_authority)
        )
        stale_tx = stale_res.scalar_one_or_none()
        if stale_tx and stale_tx.status == PaymentStatus.PENDING:
            stale_tx.status = PaymentStatus.FAILED
            await db.commit()
        raise

    # Phase 3: Short DB transaction to persist real token
    db.expire_all()
    order_locked = (
        await db.execute(
            select(Order)
            .where(Order.id == order_id)
            .execution_options(populate_existing=True)
            .with_for_update()
        )
    ).scalar_one_or_none()
    tx_locked = (
        await db.execute(
            select(PaymentTransaction)
            .where(PaymentTransaction.authority == placeholder_authority)
            .execution_options(populate_existing=True)
            .with_for_update()
        )
    ).scalar_one_or_none()

    if (
        not order_locked
        or order_locked.status != OrderStatus.PENDING
        or not tx_locked
        or tx_locked.status != PaymentStatus.PENDING
    ):
        if tx_locked and tx_locked.status == PaymentStatus.PENDING:
            tx_locked.status = PaymentStatus.FAILED
            await db.commit()
        raise DomainException(
            message="Order is no longer awaiting payment.",
            code="ORDER_NOT_PENDING",
            status_code=409,
        )

    tx_locked.authority = token
    order_locked.zarinpal_authority = token
    await db.commit()

    return PaymentRequestResponse(
        payment_url=payment_url,
        authority=token,
        order_number=order_number,
    )


@router.post(
    "/verify",
    response_model=PaymentVerifyResponse,
    summary="Verify Gateway Callback",
)
async def verify_payment(
    payload: PaymentVerifyBody,
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> PaymentVerifyResponse:
    is_ok = (payload.state == "OK") or (str(payload.status or "").strip() in ("2", "OK"))
    resolved_state = "OK" if is_ok else (payload.state or payload.status or "NOK")

    result = await order_service.verify_payment_callback(
        db=db,
        order_id=payload.order_id,
        authority=payload.authority,
        ref_num=payload.ref_num,
        res_num=payload.res_num,
        state=resolved_state,
        cb_sig=payload.cb_sig,
        current_user=current_user,
    )

    return PaymentVerifyResponse(
        success=bool(result.get("success", False)),
        message=str(result.get("message", "")),
        ref_id=result.get("ref_id"),
        status=result.get("status"),
        order_number=result.get("order_number"),
    )
