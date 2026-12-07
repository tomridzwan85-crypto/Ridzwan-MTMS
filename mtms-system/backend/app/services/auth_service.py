import hashlib
import hmac
import sqlite3
from datetime import datetime, timezone
from ..repositories import user_repo


def hash_password(password: str, salt: str = "mtms_kkm_salt") -> str:
    digest = hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
    return f"sha256:{salt}:{digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    parts = stored_hash.split(":")
    if len(parts) == 3 and parts[0] == "sha256":
        expected = hash_password(password, parts[1])
        return hmac.compare_digest(expected, stored_hash)
    return hmac.compare_digest(password, stored_hash)


def authenticate(conn: sqlite3.Connection, username: str, password: str) -> dict | None:
    user = user_repo.get_user_by_username(conn, username)
    if not user or not user.get("active"):
        return None
    if not verify_password(password, user["password_hash"]):
        return None
    now = datetime.now(timezone.utc).isoformat()
    user["last_login_at"] = now
    user["updated_at"] = now
    user_repo.upsert_user(conn, user)
    return {
        "id": user["id"],
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
        "mmc_or_reg_no": user.get("mmc_or_reg_no"),
    }
