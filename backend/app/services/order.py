import json
import logging
import uuid
from typing import Any, Dict, Optional
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.exceptions import DomainException
from app.core.security import generate_sep_callback_signature, verify_sep_callback_signature
from app.models.enums import OrderStatus, PaymentProvider, PaymentStatus, UserRole
from app.models.order import Order, OrderItem, PaymentTransaction, InventoryMovement
from app.models.product import ProductVariant
from app.models.user import Address, User
from app.schemas.coupon import CouponValidateRequest
from app.schemas.order import OrderCreateRequest
from app.services.coupon import coupon_service
from app.services.payment import payment_service

logger = logging.getLogger("sage.order")


class OrderService:

    @staticmethod
    async def create_order_and_checkout(
        db: AsyncSession,
        user: User,
        request_data: OrderCreateRequest,
        base_callback_url: str,
    ) -> Dict[str, Any]:
        receiver_name = ""
        receiver_phone = ""
        province = ""
        city = ""
        postal_address = ""
        postal_code = ""

        if request_data.address_id:
            stmt_addr = select(Address).where(
                Address.id == request_data.address_id, Address.user_id == user.id
            )
            res_addr = await db.execute(stmt_addr)
            address = res_addr.scalar_one_or_none()
            if not address:
                raise DomainException(
                    message="Specified shipping address not found.",
                    code="ADDRESS_NOT_FOUND",
                    status_code=404,
                )
            receiver_name = address.receiver_name
            receiver_phone = address.receiver_phone
            province = address.province
            city = address.city
            postal_address = address.postal_address
            postal_code = address.postal_code
        else:
            receiver_name = (
                request_data.customer_name
                or user.full_name
                or f"{user.first_name or ''} {user.last_name or ''}".strip()
                or "مشتری"
            )
            receiver_phone = (request_data.phone_number or user.phone or "").strip()
            province = (request_data.province or "").strip()
            city = (request_data.city or "").strip()
            postal_address = (request_data.postal_address or request_data.address or "").strip()
            postal_code = (request_data.postal_code or "").strip()

            if not postal_address or not province or not city:
                raise DomainException(
                    message="Please provide a complete shipping address (province, city, and street address).",
                    code="INCOMPLETE_ADDRESS",
                    status_code=400,
                )
            if not receiver_phone:
                raise DomainException(
                    message="Please provide a valid receiver contact phone number.",
                    code="INVALID_PHONE",
                    status_code=400,
                )

        subtotal_rial = 0
        order_items = []
        variant_ids = [item.variant_id for item in request_data.items]

        # Lock rows in DB
        stmt_variants = (
            select(ProductVariant)
            .where(ProductVariant.id.in_(variant_ids))
            .options(selectinload(ProductVariant.product))
            .with_for_update()
        )
        res_variants = await db.execute(stmt_variants)
        variants_map = {v.id: v for v in res_variants.scalars().all()}

        for item in request_data.items:
            variant = variants_map.get(item.variant_id)
            if not variant:
                raise DomainException(
                    message=f"Variant ID {item.variant_id} does not exist.",
                    code="VARIANT_NOT_FOUND",
                    status_code=400,
                )

            if variant.stock < item.quantity:
                raise DomainException(
                    message=f"Insufficient inventory for '{variant.title}'. Available: {variant.stock}",
                    code="INSUFFICIENT_STOCK",
                    status_code=400,
                )

            variant.stock -= item.quantity
            item_total = variant.price_rial * item.quantity
            subtotal_rial += item_total

            order_items.append(
                OrderItem(
                    variant_id=variant.id,
                    product_title=variant.product.title if variant.product else "Product",
                    variant_title=variant.title,
                    quantity=item.quantity,
                    unit_price_rial=variant.price_rial,
                    total_price_rial=item_total,
                    cost_price_rial=getattr(variant, "cost_price_rial", None),
                )
            )

        discount_amount_rial = 0
        coupon_entity = None

        if request_data.coupon_code:
            val_req = CouponValidateRequest(
                code=request_data.coupon_code,
                cart_subtotal_rial=subtotal_rial,
            )
            coupon_entity, discount_amount_rial = await coupon_service.validate_and_calculate(
                db, val_req
            )

        from app.services.shipping import get_shipping_config, calculate_shipping_fee_rial

        ship_cfg = await get_shipping_config(db)
        shipping_method = (request_data.shipping_method or "pishtaz").lower()
        is_free_eligible = (
            ship_cfg["free_shipping_enabled"]
            and (subtotal_rial // 10) >= ship_cfg["free_shipping_threshold_toman"]
        )
        if shipping_method == "free" and not is_free_eligible:
            raise DomainException(
                message="سبد خرید به حد نصاب ارسال رایگان نرسیده است.",
                code="FREE_SHIPPING_NOT_ELIGIBLE",
                status_code=400,
            )
        shipping_cost_rial = calculate_shipping_fee_rial(subtotal_rial, ship_cfg)
        total_amount_rial = max(0, (subtotal_rial - discount_amount_rial)) + shipping_cost_rial

        if coupon_entity:
            coupon_entity.times_used += 1

        order_number = f"ORD-{uuid.uuid4().hex[:8].upper()}"
        order = Order(
            order_number=order_number,
            user_id=user.id,
            customer_name=receiver_name,
            phone_number=receiver_phone,
            province=province,
            city=city,
            postal_address=postal_address,
            postal_code=postal_code,
            subtotal_amount_rial=subtotal_rial,
            discount_amount_rial=discount_amount_rial,
            shipping_cost_rial=shipping_cost_rial,
            total_amount_rial=total_amount_rial,
            status=OrderStatus.PENDING,
            shipping_method=request_data.shipping_method,
            items=order_items,
        )
        db.add(order)
        await db.flush()

        for item in order_items:
            if item.variant_id:
                db.add(
                    InventoryMovement(
                        variant_id=item.variant_id,
                        delta=-item.quantity,
                        reason="online_sale",
                        order_id=order.id,
                        actor_user_id=user.id,
                    )
                )

        # Build clean signed callback without double question marks
        clean_base = base_callback_url.split("?")[0].rstrip("/")
        cb_sig = generate_sep_callback_signature(str(order.id), order.order_number)
        final_callback_url = f"{clean_base}?order_id={order.id}&cb_sig={cb_sig}"

        # Request payment token from SEP
        token, payment_url = await payment_service.request_payment(
            amount_rial=total_amount_rial,
            res_num=order.order_number,
            callback_url=final_callback_url,
            cell_number=user.phone,
        )

        order.zarinpal_authority = token

        transaction = PaymentTransaction(
            order_id=order.id,
            provider=PaymentProvider.SEP,
            amount_rial=total_amount_rial,
            status=PaymentStatus.PENDING,
            authority=token,
        )
        db.add(transaction)
        await db.commit()

        return {
            "order_id": order.id,
            "order_number": order.order_number,
            "total_amount_rial": total_amount_rial,
            "payment_url": payment_url,
            "authority": token,
        }

    @staticmethod
    async def verify_payment_callback(
        db: AsyncSession,
        order_id: Optional[str] = None,
        authority: Optional[str] = None,
        ref_num: Optional[str] = None,
        res_num: Optional[str] = None,
        state: Optional[str] = "OK",
        cb_sig: Optional[str] = None,
        current_user: Optional[User] = None,
    ) -> Dict[str, Any]:
        """
        Verifies SEP callback with HMAC callback authentication, RefNum reservation,
        3-state verification ('verified' | 'ambiguous' | 'failed'), and conditional atomic promotion.
        Untrusted callbacks NEVER cancel an order or restore stock.
        """
        order = None
        if order_id:
            res = await db.execute(
                select(Order).where(Order.id == order_id).options(selectinload(Order.items)).with_for_update()
            )
            order = res.scalar_one_or_none()
        elif res_num:
            res = await db.execute(
                select(Order).where(Order.order_number == res_num).options(selectinload(Order.items)).with_for_update()
            )
            order = res.scalar_one_or_none()
        elif authority:
            res = await db.execute(
                select(Order).where(Order.zarinpal_authority == authority).options(selectinload(Order.items)).with_for_update()
            )
            order = res.scalar_one_or_none()

        if current_user is not None:
            if not order:
                raise DomainException(
                    message="Order record not found.",
                    code="ORDER_NOT_FOUND",
                    status_code=404,
                )
            if current_user.role != UserRole.ADMIN and order.user_id != current_user.id:
                raise DomainException(
                    message="شما اجازه دسترسی به این سفارش را ندارید.",
                    code="FORBIDDEN",
                    status_code=403,
                )
        else:
            if not order or not verify_sep_callback_signature(str(order.id), order.order_number, cb_sig):
                raise DomainException(
                    message="امضای بازگشت از درگاه پرداخت نامعتبر است.",
                    code="INVALID_CALLBACK_SIGNATURE",
                    status_code=403,
                )

        if order.status != OrderStatus.PENDING:
            return {
                "success": order.status in (OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED),
                "message": "سفارش قبلاً پردازش شده است.",
                "status": order.status.value,
                "order_number": order.order_number,
                "ref_id": order.zarinpal_ref_id,
            }

        effective_ref_num = (ref_num or "").strip() or None
        is_user_canceled = state != "OK" or not effective_ref_num

        if is_user_canceled:
            # Untrusted callbacks NEVER cancel an order or restore stock
            return {
                "success": False,
                "message": "پرداخت توسط کاربر لغو شد یا با خطا مواجه گردید.",
                "status": order.status.value,
                "order_number": order.order_number,
            }

        stmt_tx = (
            select(PaymentTransaction)
            .where(
                PaymentTransaction.order_id == order.id,
                PaymentTransaction.status == PaymentStatus.PENDING,
            )
            .with_for_update()
        )
        tx = (await db.execute(stmt_tx)).scalars().first()
        if not tx:
            raise DomainException(
                message="تراکنش فعالی برای این سفارش یافت نشد.",
                code="TRANSACTION_NOT_FOUND",
                status_code=404,
            )

        # Reserve RefNum before calling SEP VerifyTransaction to block cross-order replay
        tx.ref_id = effective_ref_num
        try:
            await db.flush()
        except IntegrityError:
            await db.rollback()
            logger.error(f"❌ Replay attack blocked: RefNum {effective_ref_num} already used")
            raise DomainException(
                message="تراکنش تکراری است و قبلاً ثبت شده است.",
                code="REFNUM_ALREADY_USED",
                status_code=409,
            )

        verify_res = await payment_service.verify_payment(
            ref_num=effective_ref_num,
            expected_amount_rial=order.total_amount_rial,
        )

        if verify_res.status == "verified":
            upd = await db.execute(
                update(Order)
                .where(Order.id == order.id, Order.status == OrderStatus.PENDING)
                .values(
                    status=OrderStatus.PROCESSING,
                    payment_status=PaymentStatus.PAID,
                    zarinpal_ref_id=verify_res.ref_num,
                )
            )
            if upd.rowcount == 0:
                await db.rollback()
                return {
                    "success": False,
                    "message": "وضعیت سفارش تغییر کرده است.",
                    "order_number": order.order_number,
                }

            tx_detail = verify_res.raw_response.get("TransactionDetail") or {}
            masked_pan = tx_detail.get("MaskedPan") or tx_detail.get("SecurePan")
            tx.status = PaymentStatus.PAID
            tx.ref_id = verify_res.ref_num
            if masked_pan:
                tx.card_pan = str(masked_pan)
            tx.raw_response = json.dumps(verify_res.raw_response, ensure_ascii=False)
            await db.commit()

            return {
                "success": True,
                "message": "پرداخت با موفقیت انجام شد.",
                "status": OrderStatus.PROCESSING.value,
                "order_number": order.order_number,
                "ref_id": verify_res.ref_num,
            }

        if verify_res.status == "ambiguous":
            # Keep Order & PaymentTransaction PENDING with ref_id preserved for reconciliation
            tx.raw_response = json.dumps(verify_res.raw_response, ensure_ascii=False)
            await db.commit()
            return {
                "success": False,
                "message": "وضعیت تراکنش در حال بررسی است. لطفاً دقایقی دیگر پیگیری کنید.",
                "status": OrderStatus.PENDING.value,
                "order_number": order.order_number,
            }

        # Definitive 'failed' from SEP: keep order PENDING and clear tx.ref_id so customer can retry
        tx.ref_id = None
        tx.raw_response = json.dumps(verify_res.raw_response, ensure_ascii=False)
        await db.commit()
        return {
            "success": False,
            "message": "تایید تراکنش در درگاه بانکی با خطا مواجه شد.",
            "status": OrderStatus.PENDING.value,
            "order_number": order.order_number,
        }

    @staticmethod
    async def cancel_pending_order_by_user(
        db: AsyncSession,
        user: User,
        order_id: str,
    ) -> Order:
        """
        Explicitly cancels a user's unpaid PENDING order and restores stock.
        Refuses cancellation if a PENDING transaction already has ref_id set (in-flight/ambiguous).
        """
        stmt = (
            select(Order)
            .where(Order.id == order_id, Order.user_id == user.id)
            .options(selectinload(Order.items))
            .with_for_update()
        )
        order = (await db.execute(stmt)).scalar_one_or_none()
        if not order:
            raise DomainException(
                message="Order not found.",
                code="ORDER_NOT_FOUND",
                status_code=404,
            )

        if order.status != OrderStatus.PENDING:
            raise DomainException(
                message="تنها سفارش‌های در انتظار پرداخت قابل لغو هستند.",
                code="ORDER_NOT_PENDING",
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
        pending_tx = (await db.execute(stmt_tx)).scalars().first()
        if pending_tx and pending_tx.ref_id:
            raise DomainException(
                message="تراکنش پرداخت در حال بررسی است و امکان لغو سفارش در این لحظه وجود ندارد.",
                code="PAYMENT_VERIFICATION_IN_PROGRESS",
                status_code=409,
            )

        await OrderService._restore_stock_and_fail(db, order, "Cancelled by user")
        return order

    @staticmethod
    async def _restore_stock_and_fail(
        db: AsyncSession,
        order: Order,
        reason: str,
        transaction: Optional[PaymentTransaction] = None,
        raw_res: Optional[str] = None,
    ):
        order.status = OrderStatus.CANCELLED
        order.payment_status = PaymentStatus.FAILED
        for item in order.items:
            stmt_v = (
                select(ProductVariant)
                .where(ProductVariant.id == item.variant_id)
                .with_for_update()
            )
            variant = (await db.execute(stmt_v)).scalar_one_or_none()
            if variant:
                variant.stock += item.quantity
                db.add(
                    InventoryMovement(
                        variant_id=variant.id,
                        delta=item.quantity,
                        reason="return",
                        order_id=order.id,
                        actor_user_id=order.user_id,
                        note=reason[:250] if reason else None,
                    )
                )

        stmt_transactions = select(PaymentTransaction).where(
            PaymentTransaction.order_id == order.id,
            PaymentTransaction.status == PaymentStatus.PENDING,
        ).with_for_update()
        transactions = (await db.execute(stmt_transactions)).scalars().all()
        if transaction and transaction not in transactions:
            transactions.append(transaction)
        for pending_transaction in transactions:
            pending_transaction.status = PaymentStatus.FAILED
            pending_transaction.raw_response = raw_res

        await db.commit()

    @staticmethod
    async def cancel_expired_pending_orders(db: AsyncSession, older_than_minutes: int = 15) -> int:
        """
        Releases reserved stock for PENDING orders older than the cutoff threshold.
        Verifies any ambiguous PENDING transaction with ref_id before cancelling.
        """
        from datetime import datetime, timedelta, timezone
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=older_than_minutes)

        stmt = select(Order.id).where(
            Order.status == OrderStatus.PENDING,
            Order.created_at < cutoff,
        )
        expired_ids = [row[0] for row in (await db.execute(stmt)).all()]

        cancelled_count = 0
        for oid in expired_ids:
            try:
                order = (
                    await db.execute(
                        select(Order)
                        .where(Order.id == oid)
                        .options(selectinload(Order.items))
                        .with_for_update()
                    )
                ).scalar_one_or_none()
                if not order or order.status != OrderStatus.PENDING or order.payment_status == PaymentStatus.PAID:
                    await db.rollback()
                    continue

                pending_txs = (
                    await db.execute(
                        select(PaymentTransaction)
                        .where(
                            PaymentTransaction.order_id == order.id,
                            PaymentTransaction.status == PaymentStatus.PENDING,
                        )
                        .with_for_update()
                    )
                ).scalars().all()

                tx_with_ref = next((t for t in pending_txs if t.ref_id), None)
                if tx_with_ref and tx_with_ref.ref_id:
                    verify_res = await payment_service.verify_payment(
                        ref_num=tx_with_ref.ref_id,
                        expected_amount_rial=order.total_amount_rial,
                    )
                    if verify_res.status == "verified":
                        upd = await db.execute(
                            update(Order)
                            .where(Order.id == order.id, Order.status == OrderStatus.PENDING)
                            .values(
                                status=OrderStatus.PROCESSING,
                                payment_status=PaymentStatus.PAID,
                                zarinpal_ref_id=verify_res.ref_num,
                            )
                        )
                        if upd.rowcount == 1:
                            tx_with_ref.status = PaymentStatus.PAID
                            tx_with_ref.raw_response = json.dumps(verify_res.raw_response, ensure_ascii=False)
                            await db.commit()
                        else:
                            await db.rollback()
                        continue
                    elif verify_res.status == "ambiguous":
                        await db.rollback()
                        continue
                    else:
                        tx_with_ref.ref_id = None

                upd_cancel = await db.execute(
                    update(Order)
                    .where(Order.id == order.id, Order.status == OrderStatus.PENDING)
                    .values(
                        status=OrderStatus.CANCELLED,
                        payment_status=PaymentStatus.FAILED,
                    )
                )
                if upd_cancel.rowcount == 0:
                    await db.rollback()
                    continue

                for item in order.items:
                    if not item.variant_id:
                        continue
                    variant = (
                        await db.execute(
                            select(ProductVariant)
                            .where(ProductVariant.id == item.variant_id)
                            .with_for_update()
                        )
                    ).scalar_one_or_none()
                    if variant:
                        variant.stock += item.quantity
                        db.add(
                            InventoryMovement(
                                variant_id=variant.id,
                                delta=item.quantity,
                                reason="return",
                                order_id=order.id,
                                actor_user_id=order.user_id,
                                note="Expired pending order auto-cancelled",
                            )
                        )

                for tx in pending_txs:
                    tx.status = PaymentStatus.FAILED

                await db.commit()
                cancelled_count += 1
            except Exception as exc:
                logger.error(f"Failed processing expired order {oid}: {exc}")
                await db.rollback()

        return cancelled_count


order_service = OrderService()