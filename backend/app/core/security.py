from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import jwt
import hashlib
import hmac
import secrets

from app.core.config import settings


def create_access_token(subject: str, role: str, expires_delta: Optional[timedelta] = None) -> str:
    """
    Generate an HS256 JWT Access Token containing user ID and role claims.
    """
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    payload: Dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "access",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_refresh_token(subject: str, expires_delta: Optional[timedelta] = None) -> str:
    """
    Generate a longer-lived JWT Refresh Token.
    """
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

    payload: Dict[str, Any] = {
        "sub": str(subject),
        "type": "refresh",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    """
    Decode and cryptographically verify a JWT.
    """
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


def generate_otp_code(length: int = 6) -> str:
    """
    Cryptographically secure random numeric OTP generation.
    """
    return "".join(secrets.choice("0123456789") for _ in range(length))


def hash_otp(code: str, phone: str) -> str:
    """
    Hash OTP code combined with phone number to prevent storage leak exploitation.
    """
    raw = f"{code}:{phone}:{settings.SECRET_KEY}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def generate_sep_callback_signature(order_id: str, order_number: str) -> str:
    """Generate an HMAC-SHA256 signature binding a SEP callback URL to an order."""
    msg = f"sep-cb:{order_id}:{order_number}".encode("utf-8")
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_sep_callback_signature(
    order_id: str,
    order_number: str,
    signature: Optional[str],
) -> bool:
    """Constant-time verification of a SEP callback URL signature."""
    if not signature or not isinstance(signature, str):
        return False
    expected = generate_sep_callback_signature(order_id, order_number)
    return hmac.compare_digest(expected, signature.strip())