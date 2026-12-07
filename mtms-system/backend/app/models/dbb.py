from typing import Literal
from pydantic import BaseModel, Field

DbbMode = Literal["Standard", "Mod Ramadan", "Split-Dose"]
DbbBypassReasonType = Literal["TCA", "Perjalanan Mendesak", "Perkara Peribadi"]


class DbbChecklist(BaseModel):
    attendance_compliant: bool = False
    stable_dose: bool = False
    safe_storage_confirmed: bool = False
    no_recent_intoxication: bool = False
    urine_clean: bool = False


class DbbBypassApprovalRequest(BaseModel):
    patient_id: str
    reason_type: DbbBypassReasonType
    amalan_reason: str = Field(..., min_length=3)
    evidence_summary: str = Field(..., min_length=3)
    evidence_reference_no: str | None = None
    evidence_verified_by_staff: str
    requested_bottles: int = Field(..., ge=1, le=6)
    start_date: str
    notes: str | None = None
    bottle_return_slip_agreed: bool = Field(..., description="Wajib bersetuju dengan Slip Pemulangan Botol DBB")
    pharmacist_user_id: str | None = None


class DbbAssessmentInput(BaseModel):
    eligible: bool
    max_days_allowed: int = Field(1, ge=0, le=6)
    category: str = "Peringkat 1 (1 Botol · 90 Hari)"
    team_extension_note: str | None = None
    supporting_doc_ref: str | None = None
    contract_signed: bool = False
    contract_signed_date: str | None = None
    checklist: DbbChecklist = DbbChecklist()


class DbbDispenseRequest(BaseModel):
    patient_id: str
    days: int = Field(..., ge=1, le=6)
    mode: DbbMode = "Standard"
    dilution_per_bottle_ml: float | None = None
    start_date: str | None = None
    notes: str | None = None
    use_bypass: bool = False
    bottle_return_agreed: bool = True
