from fastapi import APIRouter
from ...database.connection import get_connection

router = APIRouter()


@router.get("/health")
def health_check() -> dict[str, str]:
    conn = get_connection()
    conn.execute("SELECT 1")
    conn.close()
    return {"status": "ok", "database": "sqlite3"}
