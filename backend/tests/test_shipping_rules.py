import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from app.core.exceptions import DomainException
from app.schemas.order import OrderCreateRequest, OrderItemCreate
from app.services.order import order_service
from app.services.shipping import calculate_shipping_fee_toman, parse_shipping_config


class ShippingRulesTests(unittest.IsolatedAsyncioTestCase):
    def _create_mocks(self, variant_price_rial: int, shipping_cfg: dict | None = None):
        variant = SimpleNamespace(
            id="var-1",
            price_rial=variant_price_rial,
            stock=10,
            title="Ring",
            product=SimpleNamespace(title="Gold Ring"),
        )
        variant_res = MagicMock()
        variant_res.scalars.return_value.all.return_value = [variant]

        setting_record = (
            SimpleNamespace(key="shipping", value=shipping_cfg)
            if shipping_cfg is not None
            else None
        )
        setting_res = MagicMock()
        setting_res.scalar_one_or_none.return_value = setting_record

        db = MagicMock()
        db.execute = AsyncMock(side_effect=[variant_res, setting_res])
        db.add = MagicMock()
        db.flush = AsyncMock()
        db.commit = AsyncMock()

        user = SimpleNamespace(
            id="usr-1",
            full_name="Test User",
            phone="09120000000",
            first_name="Test",
            last_name="User",
        )
        return db, user

    def test_pure_calculation_matrix(self):
        # Toggle disabled -> always charges shipping_cost even above threshold
        self.assertEqual(
            calculate_shipping_fee_toman(
                subtotal_toman=2_000_000,
                shipping_cost_toman=75_000,
                free_shipping_enabled=False,
                free_shipping_threshold_toman=1_500_000,
            ),
            75_000,
        )
        # Toggle enabled, below threshold -> charges shipping_cost
        self.assertEqual(
            calculate_shipping_fee_toman(
                subtotal_toman=1_499_999,
                shipping_cost_toman=75_000,
                free_shipping_enabled=True,
                free_shipping_threshold_toman=1_500_000,
            ),
            75_000,
        )
        # Toggle enabled, equal to threshold -> free (0)
        self.assertEqual(
            calculate_shipping_fee_toman(
                subtotal_toman=1_500_000,
                shipping_cost_toman=75_000,
                free_shipping_enabled=True,
                free_shipping_threshold_toman=1_500_000,
            ),
            0,
        )
        # Toggle enabled, above threshold -> free (0)
        self.assertEqual(
            calculate_shipping_fee_toman(
                subtotal_toman=3_000_000,
                shipping_cost_toman=75_000,
                free_shipping_enabled=True,
                free_shipping_threshold_toman=1_500_000,
            ),
            0,
        )

    def test_parse_shipping_config_legacy_fallback(self):
        cfg = parse_shipping_config({"standardCost": 80_000, "freeShippingThreshold": 2_000_000})
        self.assertEqual(cfg["shipping_cost_toman"], 80_000)
        self.assertFalse(cfg["free_shipping_enabled"])
        self.assertEqual(cfg["free_shipping_threshold_toman"], 2_000_000)

    async def test_below_threshold_free_shipping_rejected(self):
        db, user = self._create_mocks(
            variant_price_rial=1_000_000,
            shipping_cfg={
                "flatShippingFee": 65_000,
                "freeShippingEnabled": True,
                "freeShippingThreshold": 1_500_000,
            },
        )
        req = OrderCreateRequest(
            items=[OrderItemCreate(variant_id="var-1", quantity=1)],
            shipping_method="free",
            customer_name="Test User",
            phone_number="09120000000",
            province="Tehran",
            city="Tehran",
            address="Street 123",
            postal_code="1234567890",
        )

        with self.assertRaises(DomainException) as ctx:
            await order_service.create_order_and_checkout(
                db=db,
                user=user,
                request_data=req,
                base_callback_url="http://test/callback",
            )
        self.assertEqual(ctx.exception.code, "FREE_SHIPPING_NOT_ELIGIBLE")
        self.assertEqual(ctx.exception.status_code, 400)

    async def test_at_threshold_free_shipping_allowed_when_enabled(self):
        db, user = self._create_mocks(
            variant_price_rial=15_000_000,
            shipping_cfg={
                "flatShippingFee": 65_000,
                "freeShippingEnabled": True,
                "freeShippingThreshold": 1_500_000,
            },
        )
        req = OrderCreateRequest(
            items=[OrderItemCreate(variant_id="var-1", quantity=1)],
            shipping_method="free",
            customer_name="Test User",
            phone_number="09120000000",
            province="Tehran",
            city="Tehran",
            address="Street 123",
            postal_code="1234567890",
        )

        with patch("app.services.order.payment_service.request_payment", new=AsyncMock(return_value=("token_123", "http://pay.test"))):
            res = await order_service.create_order_and_checkout(
                db=db,
                user=user,
                request_data=req,
                base_callback_url="http://test/callback",
            )
        self.assertEqual(res["total_amount_rial"], 15_000_000)
        added_order = db.add.call_args_list[0][0][0]
        self.assertEqual(added_order.shipping_cost_rial, 0)

    async def test_above_threshold_still_charges_when_free_shipping_disabled(self):
        db, user = self._create_mocks(
            variant_price_rial=20_000_000,  # 2,000,000 Toman
            shipping_cfg={
                "flatShippingFee": 85_000,
                "freeShippingEnabled": False,
                "freeShippingThreshold": 1_500_000,
            },
        )
        req = OrderCreateRequest(
            items=[OrderItemCreate(variant_id="var-1", quantity=1)],
            shipping_method="pishtaz",
            customer_name="Test User",
            phone_number="09120000000",
            province="Tehran",
            city="Tehran",
            address="Street 123",
            postal_code="1234567890",
        )

        with patch("app.services.order.payment_service.request_payment", new=AsyncMock(return_value=("token_123", "http://pay.test"))):
            res = await order_service.create_order_and_checkout(
                db=db,
                user=user,
                request_data=req,
                base_callback_url="http://test/callback",
            )
        self.assertEqual(res["total_amount_rial"], 20_850_000)
        added_order = db.add.call_args_list[0][0][0]
        self.assertEqual(added_order.shipping_cost_rial, 850_000)

    async def test_below_threshold_uses_dynamic_db_cost(self):
        db, user = self._create_mocks(
            variant_price_rial=1_000_000,
            shipping_cfg={
                "flatShippingFee": 90_000,
                "freeShippingEnabled": True,
                "freeShippingThreshold": 1_500_000,
            },
        )
        req = OrderCreateRequest(
            items=[OrderItemCreate(variant_id="var-1", quantity=1)],
            shipping_method="pishtaz",
            customer_name="Test User",
            phone_number="09120000000",
            province="Tehran",
            city="Tehran",
            address="Street 123",
            postal_code="1234567890",
        )

        with patch("app.services.order.payment_service.request_payment", new=AsyncMock(return_value=("token_123", "http://pay.test"))):
            res = await order_service.create_order_and_checkout(
                db=db,
                user=user,
                request_data=req,
                base_callback_url="http://test/callback",
            )
        self.assertEqual(res["total_amount_rial"], 1_900_000)
        added_order = db.add.call_args_list[0][0][0]
        self.assertEqual(added_order.shipping_cost_rial, 900_000)


if __name__ == "__main__":
    unittest.main()
