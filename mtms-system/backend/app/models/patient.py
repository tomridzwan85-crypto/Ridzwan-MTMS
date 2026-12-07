from typing import Literal
from pydantic import BaseModel, Field

TreatmentPhase = Literal["Induksi", "Pentitratan", "Pengekalan"]
PatientStatus = Literal["Aktif", "Tamat", "Digantung", "Berpindah", "Meninggal Dunia"]
RegimenCategory = Literal[
    "DOT",
    "DOT & DBB (1-6 Botol)",
    "Split Dose",
    "Request Due to TCA other agency",
]


class PrescriptionInput(BaseModel):
    dose_mg: float = Field(..., gt=0, le=300)
    prescribed_date: str
    expiry_date: str | None = None
    prescribed_by: str
    notes: str | None = None


class PatientCreate(BaseModel):
    methadone_id: str | None = None
    full_name: str = Field(..., min_length=2)
    ic_number: str = Field(..., min_length=4)
    dob: str
    gender: Literal["Lelaki", "Perempuan"] = "Lelaki"
    phone: str
    address: str
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    start_date: str
    phase: TreatmentPhase = "Induksi"
    status: PatientStatus = "Aktif"
    default_regimen: RegimenCategory = "DOT"
    split_morning_mg: float | None = None
    dsm5_confirmed: bool = True
    consent_signed: bool = True
    parent_guardian_consent: bool = False
    active_prescription: PrescriptionInput
