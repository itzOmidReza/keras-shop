import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.api.v1.endpoints.checkout_payment import initiate_payment
from app.core.exceptions import DomainException
from app.core.security import generate_sep_callback_signature
from app.db.base import Base
from app.models.enums import OrderStatus, PaymentStatus
from app.models.order import Order, OrderItem, PaymentTransaction
from app.models.product import Product, ProductVariant
from app.models.user import User
from app.schemas.payment import PaymentInitiateRequest
from app.services.order import order_service
from app.services.payment import SEPVerifyResult


class PaymentLifecycleTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _create_order(self, created_at=None, ref_id=None):
        async with self.sessions() as db:
            user = User(phone="09120000000")
            db.add(user)
            await db.flush()
            order = Order(
                order_number="ORD-TEST-1",
                user_id=user.id,
                customer_name="Test User",
                phone_number=user.phone,
                subtotal_amount_rial=1_000,
                discount_amount_rial=0,
                shipping_cost_rial=0,
                total_amount_rial=1_000,
                status=OrderStatus.PENDING,
                payment_status=PaymentStatus.PENDING,
                shipping_method="standard",
                created_at=created_at or datetime.now(timezone.utc),
            )
            db.add(order)
            await db.flush()
            transaction = PaymentTransaction(
                order_id=order.id,
                authority="test-authority",
                ref_id=ref_id,
                amount_rial=1_000,
                status=PaymentStatus.PENDING,
            )
            db.add(transaction)
            await db.commit()
            return order.id, order.order_number, user

    async def test_verified_payment_updates_order_and_transaction_status(self):
        order_id, order_number, _ = await self._create_order()
        cb_sig = generate_sep_callback_signature(order_id, order_number)

        async with self.sessions() as db:
            with patch(
                "app.services.order.payment_service.verify_payment",
                new=AsyncMock(
                    return_value=SEPVerifyResult(
                        status="verified",
                        ref_num="test-ref",
                        raw_response={"ResultCode": 0, "Success": True},
                    )
                ),
            ):
                result = await order_service.verify_payment_callback(
                    db=db,
                    order_id=order_id,
                    ref_num="test-ref",
                    state="OK",
                    cb_sig=cb_sig,
                )

            order = await db.get(Order, order_id)
            transaction = (
                await db.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.order_id == order_id
                    )
                )
            ).scalar_one()

        self.assertTrue(result["success"])
        self.assertEqual(order.status, OrderStatus.PROCESSING)
        self.assertEqual(order.payment_status, PaymentStatus.PAID)
        self.assertEqual(transaction.status, PaymentStatus.PAID)

    async def test_expired_order_fails_pending_payment_and_cannot_restart_checkout(self):
        order_id, _, _ = await self._create_order(
            created_at=datetime.now(timezone.utc) - timedelta(hours=1)
        )

        async with self.sessions() as db:
            self.assertEqual(
                await order_service.cancel_expired_pending_orders(db), 1
            )

            order = await db.get(Order, order_id)
            transaction = (
                await db.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.order_id == order_id
                    )
                )
            ).scalar_one()

            self.assertEqual(order.status, OrderStatus.CANCELLED)
            self.assertEqual(order.payment_status, PaymentStatus.FAILED)
            self.assertEqual(transaction.status, PaymentStatus.FAILED)

            with self.assertRaises(DomainException) as ctx:
                await initiate_payment(
                    PaymentInitiateRequest(
                        orderNumber=order.order_number,
                        amount=100,
                    ),
                    db,
                )

        self.assertEqual(ctx.exception.code, "ORDER_NOT_PENDING")

    async def test_failed_callback_keeps_order_pending(self):
        order_id, order_number, _ = await self._create_order()
        cb_sig = generate_sep_callback_signature(order_id, order_number)

        async with self.sessions() as db:
            result = await order_service.verify_payment_callback(
                db=db,
                order_id=order_id,
                state="NOK",
                cb_sig=cb_sig,
            )
            order = await db.get(Order, order_id)
            transaction = (
                await db.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.order_id == order_id
                    )
                )
            ).scalar_one()

        self.assertFalse(result["success"])
        self.assertEqual(order.status, OrderStatus.PENDING)
        self.assertEqual(order.payment_status, PaymentStatus.PENDING)
        self.assertEqual(transaction.status, PaymentStatus.PENDING)

    async def test_invalid_callback_signature_rejected(self):
        order_id, _, _ = await self._create_order()

        async with self.sessions() as db:
            with self.assertRaises(DomainException) as ctx:
                await order_service.verify_payment_callback(
                    db=db,
                    order_id=order_id,
                    ref_num="test-ref",
                    state="OK",
                    cb_sig="bad-sig",
                )
        self.assertEqual(ctx.exception.code, "INVALID_CALLBACK_SIGNATURE")

    async def test_ambiguous_verify_preserves_ref_id_and_pending(self):
        order_id, order_number, _ = await self._create_order()
        cb_sig = generate_sep_callback_signature(order_id, order_number)

        async with self.sessions() as db:
            with patch(
                "app.services.order.payment_service.verify_payment",
                new=AsyncMock(
                    return_value=SEPVerifyResult(
                        status="ambiguous",
                        ref_num="ambig-ref",
                        raw_response={"error": "timeout"},
                    )
                ),
            ):
                result = await order_service.verify_payment_callback(
                    db=db,
                    order_id=order_id,
                    ref_num="ambig-ref",
                    state="OK",
                    cb_sig=cb_sig,
                )
            order = await db.get(Order, order_id)
            transaction = (
                await db.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.order_id == order_id
                    )
                )
            ).scalar_one()

        self.assertFalse(result["success"])
        self.assertEqual(order.status, OrderStatus.PENDING)
        self.assertEqual(transaction.status, PaymentStatus.PENDING)
        self.assertEqual(transaction.ref_id, "ambig-ref")

    async def test_expired_order_with_verified_ref_promotes_instead_of_cancelling(self):
        order_id, _, _ = await self._create_order(
            created_at=datetime.now(timezone.utc) - timedelta(hours=1),
            ref_id="late-ref",
        )

        async with self.sessions() as db:
            with patch(
                "app.services.order.payment_service.verify_payment",
                new=AsyncMock(
                    return_value=SEPVerifyResult(
                        status="verified",
                        ref_num="late-ref",
                        raw_response={"ResultCode": 0, "Success": True},
                    )
                ),
            ):
                cancelled = await order_service.cancel_expired_pending_orders(db)

            order = await db.get(Order, order_id)
            transaction = (
                await db.execute(
                    select(PaymentTransaction).where(
                        PaymentTransaction.order_id == order_id
                    )
                )
            ).scalar_one()

        self.assertEqual(cancelled, 0)
        self.assertEqual(order.status, OrderStatus.PROCESSING)
        self.assertEqual(order.payment_status, PaymentStatus.PAID)
        self.assertEqual(transaction.status, PaymentStatus.PAID)

    async def test_user_cancel_pending_order_and_block_inflight_ref(self):
        order_id, _, user = await self._create_order(ref_id="inflight-ref")

        async with self.sessions() as db:
            with self.assertRaises(DomainException) as ctx:
                await order_service.cancel_pending_order_by_user(db, user, order_id)
            self.assertEqual(ctx.exception.code, "PAYMENT_VERIFICATION_IN_PROGRESS")

            tx = (
                await db.execute(
                    select(PaymentTransaction).where(PaymentTransaction.order_id == order_id)
                )
            ).scalar_one()
            tx.ref_id = None
            await db.commit()

            cancelled_order = await order_service.cancel_pending_order_by_user(db, user, order_id)
            self.assertEqual(cancelled_order.status, OrderStatus.CANCELLED)
            self.assertEqual(cancelled_order.payment_status, PaymentStatus.FAILED)

    async def test_stock_not_reduced_until_payment_verified(self):
        async with self.sessions() as db:
            user = User(phone="09120000001")
            db.add(user)
            product = Product(
                title="Test Shoe",
                slug="test-shoe",
                description="Test desc",
                images="[]",
                base_price_rial=1_000_000,
                is_active=True,
            )
            db.add(product)
            await db.flush()
            variant = ProductVariant(
                product_id=product.id,
                title="Size 42",
                sku="SKU-42",
                stock=1,
                price_rial=1_000_000,
            )
            db.add(variant)
            await db.flush()

            order = Order(
                order_number="ORD-STOCK-1",
                user_id=user.id,
                customer_name="Test User",
                phone_number=user.phone,
                subtotal_amount_rial=1_000_000,
                discount_amount_rial=0,
                shipping_cost_rial=0,
                total_amount_rial=1_000_000,
                status=OrderStatus.PENDING,
                payment_status=PaymentStatus.PENDING,
                shipping_method="standard",
            )
            db.add(order)
            await db.flush()
            db.add(
                OrderItem(
                    order_id=order.id,
                    variant_id=variant.id,
                    product_title=product.title,
                    variant_title=variant.title,
                    quantity=1,
                    unit_price_rial=1_000_000,
                    total_price_rial=1_000_000,
                )
            )
            db.add(
                PaymentTransaction(
                    order_id=order.id,
                    authority="tok-stock-1",
                    amount_rial=1_000_000,
                    status=PaymentStatus.PENDING,
                )
            )
            await db.commit()
            order_id = order.id
            order_number = order.order_number
            variant_id = variant.id

        cb_sig = generate_sep_callback_signature(order_id, order_number)
        async with self.sessions() as db:
            # Unpaid NOK callback: stock stays 1
            await order_service.verify_payment_callback(
                db=db, order_id=order_id, state="NOK", cb_sig=cb_sig
            )
            v = await db.get(ProductVariant, variant_id)
            self.assertEqual(v.stock, 1)

            # Verified payment: stock becomes 0
            with patch(
                "app.services.order.payment_service.verify_payment",
                new=AsyncMock(
                    return_value=SEPVerifyResult(
                        status="verified",
                        ref_num="ref-stock-1",
                        raw_response={"ResultCode": 0, "Success": True},
                    )
                ),
            ):
                res = await order_service.verify_payment_callback(
                    db=db, order_id=order_id, ref_num="ref-stock-1", state="OK", cb_sig=cb_sig
                )
            self.assertTrue(res["success"])

        async with self.sessions() as db:
            v = await db.get(ProductVariant, variant_id)
            self.assertEqual(v.stock, 0)


if __name__ == "__main__":
    unittest.main()
