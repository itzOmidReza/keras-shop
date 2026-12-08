import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.api.v1.endpoints.checkout_payment import initiate_payment
from app.core.exceptions import DomainException
from app.db.base import Base
from app.models.enums import OrderStatus, PaymentStatus
from app.models.order import Order, PaymentTransaction
from app.models.user import User
from app.schemas.payment import PaymentInitiateRequest
from app.services.order import order_service


class PaymentLifecycleTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _create_order(self, created_at=None):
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
                amount_rial=1_000,
                status=PaymentStatus.PENDING,
            )
            db.add(transaction)
            await db.commit()
            return order.id

    async def test_verified_payment_updates_order_and_transaction_status(self):
        order_id = await self._create_order()

        async with self.sessions() as db:
            with patch(
                "app.services.order.payment_service.verify_payment",
                new=AsyncMock(return_value=(True, "test-ref", {"ResultCode": 0})),
            ):
                result = await order_service.verify_payment_callback(
                    db=db,
                    order_id=order_id,
                    ref_num="test-ref",
                    state="OK",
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
        order_id = await self._create_order(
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

    async def test_failed_callback_marks_order_and_pending_transaction_failed(self):
        order_id = await self._create_order()

        async with self.sessions() as db:
            result = await order_service.verify_payment_callback(
                db=db,
                order_id=order_id,
                state="NOK",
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
        self.assertEqual(order.status, OrderStatus.CANCELLED)
        self.assertEqual(order.payment_status, PaymentStatus.FAILED)
        self.assertEqual(transaction.status, PaymentStatus.FAILED)


if __name__ == "__main__":
    unittest.main()
