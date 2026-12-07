from typing import Literal
from pydantic import BaseModel, Field

UserRole = Literal["Admin", "Pegawai Perubatan", "Pegawai Farmasi", "PPP / Jururawat"]


class StaffUserCreate(BaseModel):
    username: str = Field(..., min_length=3)
    full_name: str = Field(..., min_length=2)
    role: UserRole
    mmc_or_reg_no: str | None = None
    password: str = Field(..., min_length=6)


class StaffUserOut(BaseModel):
    id: str
    username: str
    full_name: str
    role: UserRole
    mmc_or_reg_no: str | None = None
    active: bool
    created_at: str
    updated_at: str
    last_login_at: str | None = None


class LoginRequest(BaseModel):
    username: str
    password: str
