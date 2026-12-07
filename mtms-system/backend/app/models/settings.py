from pydantic import BaseModel, Field


class LftUpperBounds(BaseModel):
    alt: float = 40
    ast: float = 40
    alp: float = 120
    totalBilirubin: float = 21


class SopConfigModel(BaseModel):
    prescriptionValidityDays: int = Field(90, ge=7, le=365)
    ekgThresholdMg: float = Field(100, ge=40, le=300)
    maxWeeklyTitrationMg: float = Field(20, ge=5, le=60)
    minDotDilutionMl: float = Field(30, ge=10, le=150)
    methadoneStrengthMgPerMl: float = Field(5, ge=1, le=20)
    lftUpperBounds: LftUpperBounds = LftUpperBounds()


class FacilitySettingsUpdate(BaseModel):
    facility_name: str
    facility_code: str
    address: str
    phone: str
    pkd_name: str | None = None
    jkn_name: str | None = None
    sop_config: SopConfigModel | None = None
