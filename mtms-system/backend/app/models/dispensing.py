from typing import Literal
from pydantic import BaseModel, Field

DispensingType = Literal["DOT", "DBB"]
RegimenCategory = Literal[
    "DOT",
    "DOT & DBB (1-6 Botol)",
    "Split Dose",
    "Request Due to TCA other agency",
]


class DispenseRegimenRequest(BaseModel):
    patient_id: str
    regimen_category: RegimenCategory = "DOT"
    dose_mg: float = Field(..., gt=0, le=300)
    dilution_ml: float = Field(30, ge=0, le=150)
    notes: str | None = None
    override_reason: str | None = None
    dbb_bottles: int | None = Field(None, ge=1, le=6)
    dbb_dilution_ml: float | None = Field(None, ge=0, le=150)
    split_morning_dose_mg: float | None = None
    split_evening_dose_mg: float | None = None
    tca_agency_name: str | None = None
    tca_appointment_date: str | None = None
    tca_reference_no: str | None = None
    tca_bottles_count: int | None = Field(None, ge=1, le=14)
    include_dot_today: bool = True
