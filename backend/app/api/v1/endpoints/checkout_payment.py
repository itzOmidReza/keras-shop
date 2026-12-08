import uuid
from datetime import datetime, timezone
from typing import Optional, Dict
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.order import Order, PaymentTransaction
from app.models.enums import PaymentStatus, OrderStatus
from app.schemas.payment import (
    PaymentInitiateRequest,
    PaymentInitiateResponse,
    PaymentVerifyRequest,
    PaymentVerifyResponse,
    PaymentSessionInfo,
)
from app.core.config import settings
from app.core.exceptions import DomainException
from app.services.payment import payment_service

router = APIRouter(prefix="/checkout/payment", tags=["Payment Gateway"])

_TOMAN = 10


@router.post(
    "/initiate",
    response_model=PaymentInitiateResponse,
    status_code=status.HTTP_200_OK,
    summary="Initiate Shaparak Payment Gateway",
)
async def initiate_payment(
    payload: PaymentInitiateRequest,
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Order).where(Order.order_number == payload.orderNumber))
    order = res.scalar_one_or_none()

    if not order:
        raise DomainException(
            message="سفارش مورد نظر یافت نشد.",
            code="ORDER_NOT_FOUND",
            status_code=404,
        )

    if order.status != OrderStatus.PENDING or order.payment_status != PaymentStatus.PENDING:
        raise DomainException(
            message="این سفارش در انتظار پرداخت نیست.",
            code="ORDER_NOT_PENDING",
            status_code=400,
        )

    callback_path = payload.callbackUrl or "/checkout/callback"
    if payment_service._is_mock_enabled():
        token = f"keras_pay_{uuid.uuid4().hex}"
        gateway_url = f"/checkout/gateway?token={token}"
    else:
        full_callback = (
            callback_path
            if callback_path.startswith("http")
            else f"{settings.FRONTEND_URL.rstrip('/')}/{callback_path.lstrip('/')}"
        )
        token, gateway_url = await payment_service.request_payment(
            amount_rial=order.total_amount_rial,
            res_num=order.order_number,
            callback_url=full_callback,
            cell_number=order.phone_number,
            tran_type=payload.tranType,
            settlement_iban_info=payload.settlementIbanInfo,
        )

    tx = PaymentTransaction(
        order_id=order.id,
        authority=token,
        amount_rial=order.total_amount_rial,
        status=PaymentStatus.PENDING,
        callback_url=callback_path,
    )
    db.add(tx)
    await db.commit()

    return PaymentInitiateResponse(
        paymentToken=token,
        gatewayUrl=gateway_url,
    )


@router.get(
    "/session",
    response_model=PaymentSessionInfo,
    status_code=status.HTTP_200_OK,
    summary="Get Payment Session Info",
)
async def get_payment_session(
    token: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(PaymentTransaction).where(PaymentTransaction.authority == token))
    tx = res.scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if tx:
        order_res = await db.execute(select(Order).where(Order.id == tx.order_id))
        order = order_res.scalar_one_or_none()
        order_num = order.order_number if order else "KERAS-ORDER"
        amt = int(tx.amount_rial // _TOMAN)
        st = "pending"
        if tx.status == PaymentStatus.PAID:
            st = "settled"
        elif tx.status == PaymentStatus.FAILED:
            st = "failed"

        return PaymentSessionInfo(
            token=token,
            orderNumber=order_num,
            amount=amt,
            createdAt=tx.created_at.isoformat() if tx.created_at else now.isoformat(),
            expiresAt=now.isoformat(),
            status=st,
        )

    raise DomainException(
        message="تراکنش پرداخت یافت نشد.",
        code="TRANSACTION_NOT_FOUND",
        status_code=404,
    )


@router.post(
    "/verify",
    response_model=PaymentVerifyResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify Payment from Shaparak Gateway",
)
async def verify_payment(
    payload: PaymentVerifyRequest,
    db: AsyncSession = Depends(get_db),
):
    action = payload.action or "success"

    tx = None
    if payload.paymentToken:
        res = await db.execute(
            select(PaymentTransaction)
            .where(PaymentTransaction.authority == payload.paymentToken)
            .with_for_update()
        )
        tx = res.scalar_one_or_none()
    elif payload.resNum:
        ord_lookup = await db.execute(select(Order).where(Order.order_number == payload.resNum))
        ord_obj = ord_lookup.scalar_one_or_none()
        if ord_obj:
            res = await db.execute(
                select(PaymentTransaction)
                .where(PaymentTransaction.order_id == ord_obj.id)
                .order_by(PaymentTransaction.created_at.desc())
                .with_for_update()
            )
            tx = res.scalars().first()

    if not tx:
        raise DomainException(
            message="تراکنش پرداخت یافت نشد.",
            code="TRANSACTION_NOT_FOUND",
            status_code=404,
        )

    order_res = await db.execute(select(Order).where(Order.id == tx.order_id).with_for_update())
    order = order_res.scalar_one_or_none()
    order_num = order.order_number if order else ""

    if tx.status == PaymentStatus.PAID:
        return PaymentVerifyResponse(
            success=True,
            orderNumber=order_num,
            transactionId=tx.authority,
            referenceId=tx.ref_id or "",
            paidAt=datetime.now(timezone.utc).isoformat(),
        )

    if payment_service._is_mock_enabled():
        if action == "success":
            tx.status = PaymentStatus.PAID
            tx.ref_id = payload.refNum or str(uuid.uuid4().int)[:12]
            tx.card_pan = payload.cardNumber or "6037-99**-****-1234"
            if order:
                order.payment_status = PaymentStatus.PAID
                order.status = OrderStatus.PROCESSING
                order.status_label = "پرداخت موفق، در حال آماده‌سازی و بسته‌بندی"
            await db.commit()
            return PaymentVerifyResponse(
                success=True,
                orderNumber=order_num,
                transactionId=tx.authority,
                referenceId=tx.ref_id,
                paidAt=datetime.now(timezone.utc).isoformat(),
            )
        else:
            tx.status = PaymentStatus.FAILED
            if order and order.payment_status != PaymentStatus.PAID:
                order.payment_status = PaymentStatus.FAILED
            await db.commit()
            return PaymentVerifyResponse(
                success=False,
                orderNumber=order_num,
                errorMessage="پرداخت ناموفق بود یا توسط کاربر لغو شد.",
            )

    # Real SEP gateway verification
    is_sep_ok = (payload.state == "OK") or (str(payload.status or "").strip() == "2")
    if not is_sep_ok or not payload.refNum:
        tx.status = PaymentStatus.FAILED
        if order and order.payment_status != PaymentStatus.PAID:
            order.payment_status = PaymentStatus.FAILED
        await db.commit()
        return PaymentVerifyResponse(
            success=False,
            orderNumber=order_num,
            errorMessage="پرداخت توسط کاربر لغو شد یا از سمت درگاه تایید نگردید.",
        )

    expected_rial = order.total_amount_rial if order else tx.amount_rial
    is_verified, verified_ref, raw_res = await payment_service.verify_payment(
        ref_num=payload.refNum,
        expected_amount_rial=expected_rial,
    )
    if not is_verified:
        tx.status = PaymentStatus.FAILED
        if order and order.payment_status != PaymentStatus.PAID:
            order.payment_status = PaymentStatus.FAILED
        await db.commit()
        return PaymentVerifyResponse(
            success=False,
            orderNumber=order_num,
            errorMessage="تایید تراکنش در درگاه بانکی سپ ناموفق بود.",
        )

    tx.status = PaymentStatus.PAID
    tx.ref_id = verified_ref
    tx_detail = raw_res.get("TransactionDetail") or {} if isinstance(raw_res, dict) else {}
    masked_pan = tx_detail.get("MaskedPan") or tx_detail.get("SecurePan") or payload.cardNumber
    if masked_pan:
        tx.card_pan = str(masked_pan)
    if order:
        order.payment_status = PaymentStatus.PAID
        order.status = OrderStatus.PROCESSING
        order.status_label = "پرداخت موفق، در حال آماده‌سازی و بسته‌بندی"
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        await payment_service.reverse_payment(verified_ref)
        raise

    return PaymentVerifyResponse(
        success=True,
        orderNumber=order_num,
        transactionId=tx.authority,
        referenceId=tx.ref_id,
        paidAt=datetime.now(timezone.utc).isoformat(),
    )
