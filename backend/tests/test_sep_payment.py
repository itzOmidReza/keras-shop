from unittest.mock import AsyncMock, MagicMock, patch
import pytest

from app.core.exceptions import DomainException
from app.schemas.payment import SettlementIBANInfo
from app.services.payment import SEPPaymentService


def test_build_settlement_mixed_pads_30_zeros():
    items = [
        SettlementIBANInfo(IBAN="ir111111111111111111111111", Amount=7000, PurchaseId="12345678901234567890123456789"),
        SettlementIBANInfo(IBAN="IR222222222222222222222222", Amount=4000, PurchaseId=None),
    ]
    tran_type, payload = SEPPaymentService._build_settlement_payload(12000, items, tran_type=None)
    assert tran_type is None
    assert payload == [
        {"IBAN": "IR111111111111111111111111", "Amount": 7000, "PurchaseId": "12345678901234567890123456789"},
        {"IBAN": "IR222222222222222222222222", "Amount": 4000, "PurchaseId": "0" * 30},
    ]


def test_government_requires_first_item_purchase_id():
    items = [
        SettlementIBANInfo(IBAN="IR111111111111111111111111", Amount=12000, PurchaseId=None),
    ]
    with pytest.raises(DomainException) as exc:
        SEPPaymentService._build_settlement_payload(12000, items, tran_type="Government")
    assert exc.value.code == "MISSING_GOVERNMENT_PURCHASE_ID"


def test_settlement_rejects_more_than_9_accounts():
    items = [
        SettlementIBANInfo(IBAN=f"IR{str(i).zfill(24)}", Amount=100)
        for i in range(10)
    ]
    with pytest.raises(DomainException) as exc:
        SEPPaymentService._build_settlement_payload(5000, items)
    assert exc.value.code == "TOO_MANY_SETTLEMENT_ACCOUNTS"


@pytest.mark.asyncio
async def test_request_payment_sends_government_and_settlement_payload():
    svc = SEPPaymentService()
    svc.terminal_id = "15793309"
    svc.is_dev = False

    mock_response = MagicMock()
    mock_response.json.return_value = {"status": 1, "token": "tok_gov_123"}

    mock_client = AsyncMock()
    mock_client.post.return_value = mock_response
    mock_client.__aenter__.return_value = mock_client

    items = [
        SettlementIBANInfo(IBAN="IR111111111111111111111111", Amount=12000, PurchaseId="12345678901234567890123456789"),
    ]

    with patch("app.services.payment.settings.USE_MOCK_PAYMENT", False), patch(
        "app.services.payment.httpx.AsyncClient", return_value=mock_client
    ):
        token, url = await svc.request_payment(
            amount_rial=12000,
            res_num="11111111",
            callback_url="https://kerass.ir/payment/callback",
            cell_number="09120000000",
            tran_type="Government",
            settlement_iban_info=items,
        )

    assert token == "tok_gov_123"
    assert url == "https://sep.shaparak.ir/OnlinePG/SendToken?token=tok_gov_123"
    sent_json = mock_client.post.call_args.kwargs["json"]
    assert sent_json["TranType"] == "Government"
    assert sent_json["SettlementIbanInfo"] == [
        {"IBAN": "IR111111111111111111111111", "Amount": 12000, "PurchaseId": "12345678901234567890123456789"}
    ]
