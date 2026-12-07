import sqlite3
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from ...models.settings import FacilitySettingsUpdate
from ...repositories import settings_repo
from ..deps import get_db, require_role

router = APIRouter()


@router.get("/facility")
def get_facility(db: sqlite3.Connection = Depends(get_db)) -> dict:
    return settings_repo.get_facility_settings(db) or {}


@router.put("/facility")
def update_facility(
    payload: FacilitySettingsUpdate,
    db: sqlite3.Connection = Depends(get_db),
    _: dict = Depends(require_role(("Admin",))),
) -> dict:
    existing = settings_repo.get_facility_settings(db) or {}
    sop_config = payload.sop_config.model_dump() if payload.sop_config else existing.get("sop_config", {})
    settings_repo.update_facility_settings(
        db,
        {
            "facility_name": payload.facility_name,
            "facility_code": payload.facility_code,
            "address": payload.address,
            "phone": payload.phone,
            "pkd_name": payload.pkd_name or "",
            "jkn_name": payload.jkn_name or "",
            "sop_config": sop_config,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    return settings_repo.get_facility_settings(db) or {}
