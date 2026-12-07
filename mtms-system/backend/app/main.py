from fastapi import FastAPI
from .api.routes import (
    auth,
    dbb,
    dispensing,
    ledger,
    patients,
    reports,
    screening,
    settings,
    system,
)
from .database.connection import get_connection, init_schema
from .database.seed import ensure_seed_data

app = FastAPI(
    title="MTMS KKM API",
    version="1.0.0",
    description="Methadone Treatment Management System (KKM SOP Edisi ke-2)",
)


@app.on_event("startup")
def startup() -> None:
    conn = get_connection()
    init_schema(conn)
    ensure_seed_data(conn)
    conn.close()


app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(settings.router, prefix="/api/settings", tags=["settings"])
app.include_router(patients.router, prefix="/api/patients", tags=["patients"])
app.include_router(dispensing.router, prefix="/api/dispensing", tags=["dispensing"])
app.include_router(dbb.router, prefix="/api/dbb", tags=["dbb"])
app.include_router(ledger.router, prefix="/api/ledger", tags=["ledger"])
app.include_router(screening.router, prefix="/api/screening", tags=["screening"])
app.include_router(reports.router, prefix="/api/reports", tags=["reports"])
app.include_router(system.router, prefix="/api/system", tags=["system"])
