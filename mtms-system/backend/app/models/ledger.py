from pydantic import BaseModel, Field


class LedgerStockInRequest(BaseModel):
    volume_ml: float = Field(..., gt=0)
    reference_no: str
    batch_no: str
    expiry_date: str
    entry_date: str | None = None
    notes: str | None = None


class LedgerAmendmentRequest(BaseModel):
    note: str = Field(..., min_length=3)


class DailyReconciliationRequest(BaseModel):
    physical_balance_ml: float = Field(..., ge=0)
    variance_reason: str | None = None
    reconciliation_date: str | None = None
