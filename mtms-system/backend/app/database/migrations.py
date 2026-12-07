from .connection import get_connection, init_schema


def run_migrations() -> None:
    conn = get_connection()
    init_schema(conn)
    conn.close()
