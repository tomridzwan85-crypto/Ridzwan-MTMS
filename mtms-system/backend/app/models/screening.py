from typing import Literal
from pydantic import BaseModel, Field

StripResult = Literal["Negatif", "Positif"]


class UrineTestRequest(BaseModel):
    patient_id: str
    test_date: str
    schedule_type: str = "Rawak Bulanan"
    strips: dict[str, StripResult]
    notes: str | None = None


class LabScreeningRequest(BaseModel):
    patient_id: str
    test_date: str
    lft: dict[str, float | None]
    is_yearly_screening: bool = False
    lft_manual_override: bool = False
    lft_status_override: str | None = None
    lft_override_reason: str | None = None
    hiv_status: str = "Pending"
    hep_b_status: str = "Pending"
    hep_c_status: str = "Pending"
    tb_xray_status: str = "Pending"
    tb_symptoms: list[str] = []
    infectious_monitoring_note: str | None = None


class EkgRecordRequest(BaseModel):
    patient_id: str
    test_date: str
    qtc_ms: float = Field(..., gt=200, lt=800)
    notes: str | None = None
