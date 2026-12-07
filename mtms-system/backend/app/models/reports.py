from pydantic import BaseModel


class IncidentReportRequest(BaseModel):
    incident_date: str
    incident_time: str
    category: str
    patient_id: str | None = None
    location: str
    description: str
    immediate_action: str
    police_report_filed: bool = False
    police_report_no: str | None = None
    status: str = "Draf"


class OfficialDocumentLogRequest(BaseModel):
    doc_type: str
    patient_id: str
    details: str
