import os
import random
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .auth import authenticate_demo_citizen, verify_citizen_session
from .database import Base, engine, get_db, SessionLocal
from .models import Application, AuditLog
from .schemas import (
    LoginRequest,
    AdvanceStepRequest,
    DecisionRequest,
    AIAssistRequest,
    ApplicationOut,
    CitizenResubmitRequest,
)
from .workflow import compute_priority, record_log
from .ai_service import generate_step_assistance
from .seed import seed_initial_data

Base.metadata.create_all(bind=engine)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".pdf"}

app = FastAPI(title="Janaseva Sahayak - Revenue Officer Workflow API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


class UploadedDocPayload(BaseModel):
    doc_type: str
    extracted_text: str
    file_url: Optional[str] = None
    mime_type: Optional[str] = None


class CitizenApplicationPayload(BaseModel):
    application_mode: str = "FIRST_TIME"  # "FIRST_TIME" | "RENEWAL"
    applicant_name: str
    applicant_name_kn: str = ""
    father_or_spouse_name: str
    certificate_type: str = "BOTH"
    category_claimed: str = "OBC-Cat-IIA"
    declared_income: int
    village_hobli: str
    village_hobli_kn: str = ""
    aadhaar_note: str
    ration_card_note: str = ""
    caste_or_income_proof_note: str = ""
    documents: List[UploadedDocPayload] = []


@app.on_event("startup")
def on_startup():
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()


DEMO_USERS = {
    "va_yelahanka": {"password": "va123", "name": "Suresh Kulkarni", "role": "VA", "title_kn": "ಗ್ರಾಮ ಲೆಕ್ಕಾಧಿಕಾರಿ (VA)"},
    "ri_bengaluru": {"password": "ri123", "name": "Meenakshi Hegde", "role": "RI", "title_kn": "ಕಂದಾಯ ನಿರೀಕ್ಷಕರು (RI)"},
}


@app.get("/")
def root():
    return {"service": "Janaseva Sahayak API", "status": "running", "docs": "/docs", "health": "/health"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/uploads")
async def upload_document(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Please upload PNG, JPG, JPEG, WEBP, or PDF.",
        )

    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest_path = os.path.join(UPLOAD_DIR, stored_name)

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return {
        "file_url": f"/uploads/{stored_name}",
        "mime_type": file.content_type or ("application/pdf" if ext == ".pdf" else "image/jpeg"),
        "original_name": file.filename,
    }


@app.post("/api/login")
def login(payload: LoginRequest):
    user = DEMO_USERS.get(payload.username.strip())
    if not user or user["password"] != payload.password.strip():
        raise HTTPException(status_code=401, detail="Invalid officer credentials")
    return {
        "username": payload.username,
        "name": user["name"],
        "role": user["role"],
        "title_kn": user["title_kn"],
    }


@app.post("/api/citizen-login")
def citizen_login(payload: LoginRequest):
    return authenticate_demo_citizen(payload.username, payload.password)


@app.get("/api/applications", response_model=List[ApplicationOut])
def list_applications(filter_by: Optional[str] = None, db: Session = Depends(get_db)):
    apps = db.query(Application).all()
    for a in apps:
        a.priority_score = compute_priority(a)
    db.commit()

    apps.sort(key=lambda x: (-x.priority_score, x.days_remaining, x.id))

    if filter_by == "URGENT":
        apps = [a for a in apps if a.status not in ("APPROVED", "REJECTED") and a.days_remaining <= 2]
    elif filter_by == "FLAGGED":
        apps = [a for a in apps if a.status not in ("APPROVED", "REJECTED") and a.has_ai_flag == 1]
    elif filter_by == "RETURNED":
        apps = [a for a in apps if a.status == "RETURNED"]
    elif filter_by == "COMPLETED":
        apps = [a for a in apps if a.status in ("APPROVED", "REJECTED")]

    return apps


@app.post("/api/applications", response_model=ApplicationOut)
def create_citizen_application(
    payload: CitizenApplicationPayload,
    citizen: dict = Depends(verify_citizen_session),
    db: Session = Depends(get_db),
):
    existing_from_user = (
        db.query(AuditLog)
        .filter(
            AuditLog.actor_role == "CITIZEN",
            AuditLog.action == "APPLICATION_SUBMITTED",
            AuditLog.notes.contains(citizen["email"]),
        )
        .count()
    )
    if existing_from_user >= 3:
        raise HTTPException(
            status_code=429,
            detail="Submission limit reached (max 3 applications per verified citizen account).",
        )

    rd_num = f"RD00389204{random.randint(12000, 99999)}"
    due_date = (datetime.now(timezone.utc) + timedelta(days=7)).strftime("%Y-%m-%d")
    mode_label = "Renewal" if payload.application_mode == "RENEWAL" else "First-Time"

    docs = [d.model_dump() for d in payload.documents if d.file_url or d.extracted_text.strip()]
    if not docs:
        docs = [
            {
                "doc_type": "ID Proof Summary",
                "extracted_text": payload.aadhaar_note.strip(),
                "file_url": None,
                "mime_type": None,
            },
            {
                "doc_type": "Income Details Document",
                "extracted_text": payload.ration_card_note.strip(),
                "file_url": None,
                "mime_type": None,
            },
        ]
        if payload.caste_or_income_proof_note.strip():
            cert_type = (
                "Existing Income / Caste Certificate"
                if payload.application_mode == "RENEWAL"
                else "Parent's Income / Caste Certificate"
            )
            docs.append(
                {
                    "doc_type": cert_type,
                    "extracted_text": payload.caste_or_income_proof_note.strip(),
                    "file_url": None,
                    "mime_type": None,
                }
            )

    new_app = Application(
        rd_number=rd_num,
        applicant_name=payload.applicant_name.strip(),
        applicant_name_kn=(payload.applicant_name_kn.strip() or payload.applicant_name.strip()),
        father_or_spouse_name=payload.father_or_spouse_name.strip(),
        certificate_type=payload.certificate_type,
        category_claimed=payload.category_claimed.strip(),
        declared_income=payload.declared_income,
        village_hobli=payload.village_hobli.strip(),
        village_hobli_kn=(payload.village_hobli_kn.strip() or payload.village_hobli.strip()),
        current_step=1,
        status="PENDING",
        sakala_due_date=due_date,
        days_remaining=7,
        has_ai_flag=0,
        documents=docs,
        field_notes=f"Type: {mode_label} | ID Summary: {payload.aadhaar_note.strip()}",
        ai_insights={},
        decision_remarks="",
    )
    new_app.priority_score = compute_priority(new_app)
    db.add(new_app)
    db.flush()

    db.add(
        record_log(
            app=new_app,
            actor_name=f"{new_app.applicant_name} ({citizen['email']})",
            actor_role="CITIZEN",
            action="APPLICATION_SUBMITTED",
            from_step=1,
            to_step=1,
            from_status="PENDING",
            to_status="PENDING",
            notes=f"Submitted ({mode_label}) via Citizen Portal by {citizen['email']}.",
        )
    )
    db.commit()
    db.refresh(new_app)
    return new_app


@app.post("/api/applications/{app_id}/resubmit", response_model=ApplicationOut)
def citizen_resubmit(
    app_id: int,
    payload: CitizenResubmitRequest,
    citizen: dict = Depends(verify_citizen_session),
    db: Session = Depends(get_db),
):
    app_obj = db.query(Application).filter(Application.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")

    docs = list(app_obj.documents or [])
    docs.append({"doc_type": payload.additional_doc_type.strip(), "extracted_text": payload.additional_doc_text.strip()})
    app_obj.documents = docs
    old_status = app_obj.status
    app_obj.status = "IN_REVIEW"
    app_obj.priority_score = compute_priority(app_obj)

    db.add(
        record_log(
            app=app_obj,
            actor_name=f"{app_obj.applicant_name} ({citizen['email']})",
            actor_role="CITIZEN",
            action="CITIZEN_RESUBMITTED",
            from_step=app_obj.current_step,
            to_step=app_obj.current_step,
            from_status=old_status,
            to_status="IN_REVIEW",
            notes=f"Resubmitted by {citizen['email']} — {payload.additional_doc_type}: {payload.additional_doc_text}",
        )
    )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@app.get("/api/applications/{app_id}", response_model=ApplicationOut)
def get_application(app_id: int, db: Session = Depends(get_db)):
    app_obj = db.query(Application).filter(Application.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")
    return app_obj


@app.post("/api/applications/{app_id}/ai-assist")
def run_ai_assist(app_id: int, payload: AIAssistRequest, db: Session = Depends(get_db)):
    app_obj = db.query(Application).filter(Application.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")

    notes_to_use = payload.field_notes_override if payload.field_notes_override is not None else app_obj.field_notes
    result = generate_step_assistance(app_obj, payload.step, payload.language, notes_to_use)

    insights = dict(app_obj.ai_insights or {})
    insights[f"step_{payload.step}_{payload.language}"] = result
    app_obj.ai_insights = insights
    if result.get("flags"):
        app_obj.has_ai_flag = 1
    app_obj.priority_score = compute_priority(app_obj)

    db.add(
        record_log(
            app=app_obj,
            actor_name=payload.officer_name,
            actor_role=payload.officer_role,
            action="AI_ASSIST_RUN",
            from_step=app_obj.current_step,
            to_step=app_obj.current_step,
            from_status=app_obj.status,
            to_status=app_obj.status,
            notes=f"AI assistance generated for Step {payload.step} ({payload.language.upper()}) via {result.get('provider')}.",
        )
    )
    db.commit()
    return result


@app.post("/api/applications/{app_id}/advance", response_model=ApplicationOut)
def advance_step(app_id: int, payload: AdvanceStepRequest, db: Session = Depends(get_db)):
    app_obj = db.query(Application).filter(Application.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")
    if app_obj.status in ("APPROVED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Application is already finalized")

    old_step = app_obj.current_step
    old_status = app_obj.status

    if payload.field_notes is not None:
        app_obj.field_notes = payload.field_notes

    next_step = min(4, old_step + 1)
    app_obj.current_step = next_step
    app_obj.status = "IN_REVIEW"
    app_obj.priority_score = compute_priority(app_obj)

    db.add(
        record_log(
            app=app_obj,
            actor_name=payload.officer_name,
            actor_role=payload.officer_role,
            action="STEP_ADVANCE",
            from_step=old_step,
            to_step=next_step,
            from_status=old_status,
            to_status="IN_REVIEW",
            notes=payload.notes or f"Moved from Step {old_step} to Step {next_step}.",
        )
    )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@app.post("/api/applications/{app_id}/decision", response_model=ApplicationOut)
def make_decision(app_id: int, payload: DecisionRequest, db: Session = Depends(get_db)):
    app_obj = db.query(Application).filter(Application.id == app_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")
    if not payload.remarks.strip():
        raise HTTPException(status_code=400, detail="Officer remarks are mandatory for final decisions")

    old_step = app_obj.current_step
    old_status = app_obj.status

    app_obj.decision_remarks = payload.remarks.strip()
    app_obj.status = payload.decision
    app_obj.current_step = 2 if payload.decision == "RETURNED" else 4
    app_obj.priority_score = compute_priority(app_obj)

    db.add(
        record_log(
            app=app_obj,
            actor_name=payload.officer_name,
            actor_role=payload.officer_role,
            action=payload.decision,
            from_step=old_step,
            to_step=app_obj.current_step,
            from_status=old_status,
            to_status=payload.decision,
            notes=payload.remarks.strip(),
        )
    )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@app.post("/api/reset-demo")
def reset_demo(db: Session = Depends(get_db)):
    db.query(AuditLog).delete()
    db.query(Application).delete()
    db.commit()
    seed_initial_data(db)
    return {"status": "reset_complete"}
