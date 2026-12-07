import sqlite3
from typing import Generator
from fastapi import Header, HTTPException, status
from ..database.connection import get_connection
from ..repositories import user_repo


def get_db() -> Generator[sqlite3.Connection, None, None]:
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()


def require_role(allowed_roles: tuple[str, ...]):
    def _checker(
        x_mtms_user: str | None = Header(default=None),
    ) -> dict:
        if not x_mtms_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Pengesahan pengguna diperlukan.",
            )
        conn = get_connection()
        try:
            user = user_repo.get_user_by_username(conn, x_mtms_user)
            if not user or not user.get("active"):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Akaun pengguna tidak aktif atau tidak sah.",
                )
            if user["role"] not in allowed_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Peranan pengguna tidak dibenarkan melaksanakan tindakan ini.",
                )
            return user
        finally:
            conn.close()

    return _checker
