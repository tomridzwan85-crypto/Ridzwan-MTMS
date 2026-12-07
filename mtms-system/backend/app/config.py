import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "mtms.db"
MTMS_DB_PATH = Path(os.getenv("MTMS_DB_PATH", str(DEFAULT_DB_PATH)))
MTMS_SECRET_KEY = os.getenv("MTMS_SECRET_KEY", "dev-change-in-production")
