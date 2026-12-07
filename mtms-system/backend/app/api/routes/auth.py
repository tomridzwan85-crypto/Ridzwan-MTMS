import sqlite3
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from ...models.auth import LoginRequest, StaffUserCreate
from ...repositories import user_repo
from ...services.auth_service import authenticate, hash_password
from ..deps import get_db, require_role

router = APIRouter()


@router.post("/login")
def login(payload: LoginRequest, db: sqlite3.Connection = Depends(get_db)) -> dict:
    user = authenticate(db, payload.username, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nama pengguna atau kata laluan tidak sah.",
        )
    return {"user": user}


@router.get("/users")
def get_users(
    db: sqlite3.Connection = Depends(get_db),
    _: dict = Depends(require_role(("Admin",))),
) -> list[dict]:
    return user_repo.list_users(db)


@router.post("/users")
def create_user(
    payload: StaffUserCreate,
    db: sqlite3.Connection = Depends(get_db),
    _: dict = Depends(require_role(("Admin",))),
) -> dict:
    if user_repo.get_user_by_username(db, payload.username):
        raise HTTPException(status_code=400, detail="Nama pengguna telah wujud.")
    now = datetime.now(timezone.utc).isoformat()
    user_data = {
        "id": f"usr_{uuid.uuid4().hex[:10]}",
        "username": payload.username.strip().lower(),
        "full_name": payload.full_name.strip(),
        "role": payload.role,
        "mmc_or_reg_no": payload.mmc_or_reg_no,
        "password_hash": hash_password(payload.password),
        "active": True,
        "created_at": now,
        "updated_at": now,
    }
    user_repo.upsert_user(db, user_data)
    return {"id": user_data["id"], "username": user_data["username"]}
