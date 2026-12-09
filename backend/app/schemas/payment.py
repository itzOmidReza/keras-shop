from typing import List, Optional
from pydantic import BaseModel, Field


class SettlementIBANInfo(BaseModel):
    """Single IBAN split-settlement item per SEP documentation."""

    IBAN: str = Field(..., min_length=26, max_length=26, description="26-char Iranian Sheba starting with IR")
    Amount: int = Field(..., gt=0, description="Settlement share in Rials")
    PurchaseId: Optional[str] = Field(
        default=None,
        description="Government PurchaseID (normal accounts in mixed split auto-fill to 30 zeros)",
    )


class PaymentInitiateRequest(BaseModel):
    orderNumber: str
    amount: int
    callbackUrl: Optional[str] = "/checkout/callback"
    tranType: Optional[str] = Field(default=None, description="Set to 'Government' for government bill/purchase")
    settlementIbanInfo: Optional[List[SettlementIBANInfo]] = Field(
        default=None,
        max_length=9,
        description="Optional multi-account settlement split (max 9 IBANs)",
    )


class PaymentInitiateResponse(BaseModel):
    paymentToken: str
    gatewayUrl: str


class PaymentVerifyRequest(BaseModel):
    paymentToken: Optional[str] = None
    cardNumber: Optional[str] = None
    action: Optional[str] = "success"  # success | fail | cancel
    refNum: Optional[str] = None
    resNum: Optional[str] = None
    state: Optional[str] = None
    status: Optional[str] = None


class PaymentVerifyResponse(BaseModel):
    success: bool
    orderNumber: str
    transactionId: Optional[str] = None
    referenceId: Optional[str] = None
    paidAt: Optional[str] = None
    errorMessage: Optional[str] = None


class PaymentSessionInfo(BaseModel):
    token: str
    orderNumber: str
    amount: int
    merchantName: str = "فروشگاه اینترنتی پوشاک ورزشی کراس (Keras)"
    createdAt: str
    expiresAt: str
    status: str = "pending"  # pending | settled | failed | cancelled

