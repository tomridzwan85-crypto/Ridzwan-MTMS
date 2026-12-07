import sqlite3


def get_user_by_username(conn: sqlite3.Connection, username: str) -> dict | None:
    row = conn.execute(
        "SELECT * FROM users WHERE lower(username) = lower(?)",
        (username.strip(),),
    ).fetchone()
    return dict(row) if row else None


def list_users(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT id, username, full_name, role, mmc_or_reg_no, active, created_at, updated_at, last_login_at FROM users ORDER BY created_at DESC"
    ).fetchall()
    return [dict(r) for r in rows]


def upsert_user(conn: sqlite3.Connection, user: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO users
            (id, username, full_name, role, mmc_or_reg_no, password_hash, active, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user["id"],
                user["username"],
                user["full_name"],
                user["role"],
                user.get("mmc_or_reg_no"),
                user["password_hash"],
                1 if user.get("active", True) else 0,
                user["created_at"],
                user["updated_at"],
                user.get("last_login_at"),
            ),
        )
