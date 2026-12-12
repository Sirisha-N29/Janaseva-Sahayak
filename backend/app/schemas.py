from datetime import datetime
from typing import List, Dict, Any, Optional, Literal
from pydantic import BaseModel, model_validator

class LoginRequest(BaseModel):
    username: str
    password: str


class AdvanceStepRequest(BaseModel):
    officer_name: str
    officer_role: Literal["VA", "RI"]
    field_notes: Optional[str] = None
    notes: str = ""


class DecisionRequest(BaseModel):
    officer_name: str
    officer_role: Literal["VA", "RI"]
    decision: Literal["APPROVED", "REJECTED", "RETURNED"]
    remarks: str


class AIAssistRequest(BaseModel):
    step: int
    language: Literal["en", "kn"] = "en"
    officer_name: str = "Officer"
    officer_role: str = "VA"
    field_notes_override: Optional[str] = None


class AuditLogOut(BaseModel):
    id: int
    officer_name: str
    officer_role: str
    action: str
    from_step: int
    to_step: int
    from_status: str
    to_status: str
    notes: str
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _map_actor_to_officer(cls, data: Any) -> Any:
        if isinstance(data, dict):
            return {
                **data,
                "officer_name": data.get("officer_name") or data.get("actor_name", ""),
                "officer_role": data.get("officer_role") or data.get("actor_role", ""),
            }
        return {
            "id": getattr(data, "id"),
            "officer_name": getattr(data, "officer_name", None) or getattr(data, "actor_name", ""),
            "officer_role": getattr(data, "officer_role", None) or getattr(data, "actor_role", ""),
            "action": getattr(data, "action"),
            "from_step": getattr(data, "from_step"),
            "to_step": getattr(data, "to_step"),
            "from_status": getattr(data, "from_status"),
            "to_status": getattr(data, "to_status"),
            "notes": getattr(data, "notes"),
            "created_at": getattr(data, "created_at"),
        }

    class Config:
        from_attributes = True


class ApplicationOut(BaseModel):
    id: int
    rd_number: str
    applicant_name: str
    applicant_name_kn: str
    father_or_spouse_name: str
    certificate_type: str
    category_claimed: str
    declared_income: int
    village_hobli: str
    village_hobli_kn: str
    current_step: int
    status: str
    sakala_due_date: str
    days_remaining: int
    has_ai_flag: int
    priority_score: float
    documents: List[Dict[str, Any]]
    field_notes: str
    ai_insights: Dict[str, Any]
    decision_remarks: str
    updated_at: datetime
    logs: List[AuditLogOut] = []

    class Config:
        from_attributes = True

class CitizenApplicationCreate(BaseModel):
    applicant_name: str
    applicant_name_kn: str = ""
    father_or_spouse_name: str
    certificate_type: Literal["INCOME", "CASTE", "BOTH"]
    category_claimed: str
    declared_income: int
    village_hobli: str
    village_hobli_kn: str = ""
    aadhaar_note: str
    ration_card_note: str
    caste_or_income_proof_note: str = ""


class CitizenResubmitRequest(BaseModel):
    additional_doc_type: str
    additional_doc_text: str
