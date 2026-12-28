from dataclasses import dataclass
import logging
import re
import uuid
from typing import Any, Dict, List, Literal, Optional, Tuple
import httpx

from app.core.config import settings
from app.core.exceptions import DomainException
from app.schemas.payment import SettlementIBANInfo

logger = logging.getLogger("sage.payment")

_NORMAL_PURCHASE_ID = "0" * 30
_MAX_SETTLEMENT_ACCOUNTS = 9
_IBAN_REGEX = re.compile(r"^IR\d{24}$")

SEPVerifyStatus = Literal["verified", "ambiguous", "failed"]
SEPReverseStatus = Literal["succeeded", "failed", "ambiguous"]


@dataclass(frozen=True)
class SEPVerifyResult:
    status: SEPVerifyStatus
    ref_num: str
    raw_response: Dict[str, Any]

    @property
    def is_verified(self) -> bool:
        return self.status == "verified"


class SEPPaymentService:
    """
    Saman Electronic Payment (SEP / سپ) v3.6 REST integration driver.
    Supports:
      - Standard Token-based IPG flow
      - Multi-Account Settlement (`SettlementIbanInfo`, max 9 IBANs, 30-zero PurchaseId for normal IBANs in mixed splits)
      - Government Purchase with PurchaseID (`TranType="Government"`, government IBAN at index 0)
    Documentation specs:
      - Token URL: https://sep.shaparak.ir/OnlinePG/OnlinePG
      - Verify URL: https://sep.shaparak.ir/verifyTxnRandomSessionkey/ipg/VerifyTransaction
      - Reverse URL: https://sep.shaparak.ir/verifyTxnRandomSessionkey/ipg/ReverseTransaction
      - GET Redirect: https://sep.shaparak.ir/OnlinePG/SendToken?token={token}
    """

    TOKEN_URL = "https://sep.shaparak.ir/OnlinePG/OnlinePG"
    VERIFY_URL = "https://sep.shaparak.ir/verifyTxnRandomSessionkey/ipg/VerifyTransaction"
    REVERSE_URL = "https://sep.shaparak.ir/verifyTxnRandomSessionkey/ipg/ReverseTransaction"
    GET_PAYMENT_URL = "https://sep.shaparak.ir/OnlinePG/SendToken"

    def __init__(self):
        self.terminal_id = (settings.SEP_TERMINAL_ID or "").strip()
        self.is_dev = settings.ENVIRONMENT == "development"

    def _is_mock_enabled(self) -> bool:
        if settings.USE_MOCK_PAYMENT and settings.ENVIRONMENT != "production":
            return True
        if self.is_dev and (not self.terminal_id or self.terminal_id.startswith("your_")):
            return True
        return False

    def build_payment_url(self, token: str) -> str:
        return f"{self.GET_PAYMENT_URL}?token={token}"

    @staticmethod
    def _build_settlement_payload(
        total_amount_rial: int,
        settlement_items: Optional[List[SettlementIBANInfo]],
        tran_type: Optional[str] = None,
    ) -> Tuple[Optional[str], Optional[List[Dict[str, Any]]]]:
        """
        Validates and formats `TranType` and `SettlementIbanInfo` according to SEP specs:
          - Max 9 IBAN items.
          - Each IBAN must match `IR` + 24 digits.
          - Sum of item amounts cannot exceed `total_amount_rial`.
          - If `tran_type == 'Government'`, `settlement_items[0]` must be the government IBAN with a real `PurchaseId`.
          - In mixed settlements (some with `PurchaseId`, some without), normal IBANs get `'0' * 30`.
        """
        normalized_tran_type = "Government" if tran_type and tran_type.strip().lower() == "government" else None

        if not settlement_items:
            if normalized_tran_type == "Government":
                raise DomainException(
                    message="برای تراکنش دولتی، ارسال اطلاعات شبای تسویه (SettlementIBANInfo) الزامی است.",
                    code="MISSING_SETTLEMENT_INFO",
                    status_code=400,
                )
            return normalized_tran_type, None

        if len(settlement_items) > _MAX_SETTLEMENT_ACCOUNTS:
            raise DomainException(
                message=f"حداکثر تعداد حساب‌های تسویه {_MAX_SETTLEMENT_ACCOUNTS} عدد است.",
                code="TOO_MANY_SETTLEMENT_ACCOUNTS",
                status_code=400,
            )

        total_split = sum(int(item.Amount) for item in settlement_items)
        if total_split > int(total_amount_rial):
            raise DomainException(
                message="مجموع مبالغ تسویه نمی‌تواند از مبلغ کل تراکنش بیشتر باشد.",
                code="INVALID_SETTLEMENT_AMOUNT",
                status_code=400,
            )

        has_any_purchase_id = any(
            bool(item.PurchaseId and item.PurchaseId.strip() and item.PurchaseId.strip() != _NORMAL_PURCHASE_ID)
            for item in settlement_items
        )

        formatted: List[Dict[str, Any]] = []
        for idx, item in enumerate(settlement_items):
            iban = item.IBAN.strip().upper()
            if not _IBAN_REGEX.match(iban):
                raise DomainException(
                    message=f"فرمت شماره شبا نامعتبر است: {item.IBAN}",
                    code="INVALID_IBAN",
                    status_code=400,
                )

            raw_pid = (item.PurchaseId or "").strip()
            if idx == 0 and normalized_tran_type == "Government":
                if not raw_pid or raw_pid == _NORMAL_PURCHASE_ID:
                    raise DomainException(
                        message="در تراکنش دولتی، آیتم اول باید شبای دولتی همراه با شناسه خرید (PurchaseId) معتبر باشد.",
                        code="MISSING_GOVERNMENT_PURCHASE_ID",
                        status_code=400,
                    )

            entry: Dict[str, Any] = {
                "IBAN": iban,
                "Amount": int(item.Amount),
            }
            if raw_pid:
                entry["PurchaseId"] = raw_pid
            elif has_any_purchase_id:
                entry["PurchaseId"] = _NORMAL_PURCHASE_ID

            formatted.append(entry)

        return normalized_tran_type, formatted

    async def request_payment(
        self,
        amount_rial: int,
        res_num: str,
        callback_url: str,
        cell_number: Optional[str] = None,
        tran_type: Optional[str] = None,
        settlement_iban_info: Optional[List[SettlementIBANInfo]] = None,
    ) -> Tuple[str, str]:
        """
        Requests payment token from SEP (supports normal, multi-account, and Government transactions).
        Returns: (token, redirect_url)
        """
        normalized_tran_type, settlement_payload = self._build_settlement_payload(
            total_amount_rial=amount_rial,
            settlement_items=settlement_iban_info,
            tran_type=tran_type,
        )

        if self._is_mock_enabled():
            mock_token = f"SEP-TOKEN-{uuid.uuid4().hex[:20]}"
            separator = "&" if "?" in callback_url else "?"
            mock_redirect = (
                f"{callback_url}{separator}State=OK&Status=2&ResNum={res_num}&RefNum=MOCK-REF-{uuid.uuid4().hex[:10]}"
            )
            return mock_token, mock_redirect

        if not self.terminal_id:
            raise DomainException(
                message="درگاه پرداخت سپ تنظیم نشده است.",
                code="PAYMENT_NOT_CONFIGURED",
                status_code=500,
            )

        payload: Dict[str, Any] = {
            "action": "token",
            "TerminalId": self.terminal_id,
            "Amount": int(amount_rial),
            "ResNum": str(res_num),
            "RedirectUrl": callback_url,
            "CellNumber": cell_number or "",
        }
        if normalized_tran_type:
            payload["TranType"] = normalized_tran_type
        if settlement_payload:
            payload["SettlementIbanInfo"] = settlement_payload

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.post(self.TOKEN_URL, json=payload)
                data = response.json()

                if data.get("status") == 1 and "token" in data:
                    token = str(data["token"])
                    return token, self.build_payment_url(token)

                error_desc = data.get("errorDesc") or "خطا در برقراری ارتباط با درگاه پرداخت سپ"
                logger.error(f"❌ SEP Token Request Rejected: {data}")
                raise DomainException(
                    message=f"درخواست پرداخت ناموفق بود: {error_desc}",
                    code="PAYMENT_REQUEST_FAILED",
                    status_code=400,
                )
        except DomainException:
            raise
        except Exception as exc:
            logger.critical(f"❌ SEP Gateway Network Error: {exc}")
            raise DomainException(
                message="خطا در ارتباط با سرور درگاه سپ.",
                code="PAYMENT_GATEWAY_UNAVAILABLE",
                status_code=500,
            )

    async def verify_payment(
        self,
        ref_num: str,
        expected_amount_rial: int,
    ) -> SEPVerifyResult:
        """
        Verifies transaction using SEP VerifyTransaction endpoint.
        Classifies outcome into 'verified', 'ambiguous', or 'failed'.
        """
        clean_ref = (ref_num or "").strip()
        if not clean_ref:
            return SEPVerifyResult(status="failed", ref_num="", raw_response={"error": "MISSING_REF_NUM"})

        if self._is_mock_enabled():
            return SEPVerifyResult(
                status="verified",
                ref_num=clean_ref,
                raw_response={"mock": True, "ResultCode": 0, "Success": True},
            )

        if not self.terminal_id:
            return SEPVerifyResult(
                status="ambiguous",
                ref_num=clean_ref,
                raw_response={"error": "PAYMENT_NOT_CONFIGURED"},
            )

        payload = {
            "RefNum": clean_ref,
            "TerminalNumber": int(self.terminal_id) if self.terminal_id.isdigit() else self.terminal_id,
        }

        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                response = await client.post(self.VERIFY_URL, json=payload)
        except (httpx.TimeoutException, httpx.RequestError) as exc:
            logger.warning(f"⚠️ SEP VerifyTransaction network/timeout (ambiguous): {exc}")
            return SEPVerifyResult(status="ambiguous", ref_num=clean_ref, raw_response={"error": str(exc)})
        except Exception as exc:
            logger.critical(f"❌ SEP Verification unexpected exception: {exc}")
            return SEPVerifyResult(status="ambiguous", ref_num=clean_ref, raw_response={"error": str(exc)})

        if response.status_code >= 500:
            logger.warning(f"⚠️ SEP VerifyTransaction HTTP {response.status_code} (ambiguous)")
            return SEPVerifyResult(
                status="ambiguous",
                ref_num=clean_ref,
                raw_response={"http_status": response.status_code},
            )

        try:
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError("SEP response JSON is not an object")
        except Exception as exc:
            logger.warning(f"⚠️ SEP VerifyTransaction invalid JSON (ambiguous): {exc}")
            return SEPVerifyResult(
                status="ambiguous",
                ref_num=clean_ref,
                raw_response={"error": "INVALID_JSON", "http_status": response.status_code},
            )

        if response.status_code != 200:
            return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response=data)

        result_code = data.get("ResultCode")
        success_flag = data.get("Success") is True
        code_ok = isinstance(result_code, int) and not isinstance(result_code, bool) and result_code == 0

        tx_detail = data.get("TransactionDetail")
        if not (success_flag and code_ok and isinstance(tx_detail, dict)):
            return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response=data)

        detail_ref = tx_detail.get("RefNum")
        if detail_ref is not None and str(detail_ref).strip() != clean_ref:
            logger.error(f"❌ SEP RefNum mismatch: expected {clean_ref}, got {detail_ref}")
            return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response={**data, "mismatch": "ref_num"})

        detail_terminal = tx_detail.get("TerminalNumber")
        if detail_terminal is not None and str(detail_terminal).strip() != self.terminal_id:
            logger.error(f"❌ SEP TerminalNumber mismatch: expected {self.terminal_id}, got {detail_terminal}")
            return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response={**data, "mismatch": "terminal"})

        try:
            original_amount = tx_detail.get("OrginalAmount")
            affective_amount = tx_detail.get("AffectiveAmount")
            if original_amount is None or int(original_amount) != int(expected_amount_rial):
                logger.error(f"❌ SEP OrginalAmount mismatch: expected {expected_amount_rial}, got {original_amount}")
                return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response={**data, "mismatch": "amount"})
            if affective_amount is not None and int(affective_amount) != int(expected_amount_rial):
                logger.error(f"❌ SEP AffectiveAmount mismatch: expected {expected_amount_rial}, got {affective_amount}")
                return SEPVerifyResult(
                    status="failed",
                    ref_num=clean_ref,
                    raw_response={**data, "mismatch": "affective_amount"},
                )
        except (TypeError, ValueError):
            return SEPVerifyResult(status="failed", ref_num=clean_ref, raw_response={**data, "mismatch": "invalid_amount"})

        return SEPVerifyResult(status="verified", ref_num=clean_ref, raw_response=data)

    async def reverse_transaction(
        self,
        ref_num: str,
    ) -> Tuple[SEPReverseStatus, Dict[str, Any]]:
        """
        Reverses a verified SEP transaction (for admin refund workflows).
        Returns: ('succeeded' | 'failed' | 'ambiguous', raw_response)
        """
        clean_ref = (ref_num or "").strip()
        if not clean_ref:
            return "failed", {"error": "MISSING_REF_NUM"}

        if self._is_mock_enabled():
            return "succeeded", {"mock": True, "ResultCode": 0, "Success": True}

        if not self.terminal_id:
            return "ambiguous", {"error": "PAYMENT_NOT_CONFIGURED"}

        payload = {
            "RefNum": clean_ref,
            "TerminalNumber": int(self.terminal_id) if self.terminal_id.isdigit() else self.terminal_id,
        }

        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                response = await client.post(self.REVERSE_URL, json=payload)
        except (httpx.TimeoutException, httpx.RequestError) as exc:
            logger.warning(f"⚠️ SEP ReverseTransaction network/timeout (ambiguous): {exc}")
            return "ambiguous", {"error": str(exc)}
        except Exception as exc:
            logger.critical(f"❌ SEP ReverseTransaction unexpected exception: {exc}")
            return "ambiguous", {"error": str(exc)}

        if response.status_code >= 500:
            return "ambiguous", {"http_status": response.status_code}

        try:
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError("SEP reverse response is not an object")
        except Exception as exc:
            return "ambiguous", {"error": "INVALID_JSON", "detail": str(exc)}

        result_code = data.get("ResultCode")
        success_flag = data.get("Success") is True
        code_ok = isinstance(result_code, int) and not isinstance(result_code, bool) and result_code == 0
        if response.status_code == 200 and success_flag and code_ok:
            return "succeeded", data
        return "failed", data


payment_service = SEPPaymentService()
