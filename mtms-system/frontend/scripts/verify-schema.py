import sqlite3
from pathlib import Path

schema = Path("../../backend/app/database/schema.sql").read_text(encoding="utf-8")
conn = sqlite3.connect(":memory:")
conn.executescript(schema)
tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
print(f"Verified {len(tables)} SQLite3 tables: {', '.join(tables)}")
