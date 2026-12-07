import sqlite3
from pathlib import Path
from ..config import MTMS_DB_PATH


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    target = db_path or MTMS_DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    schema_file = Path(__file__).resolve().parent / "schema.sql"
    conn.executescript(schema_file.read_text(encoding="utf-8"))
    conn.commit()
