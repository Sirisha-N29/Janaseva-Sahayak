from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, JSON, Float
from sqlalchemy.orm import relationship
from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Application(Base):
    __tablename__ = "applications"

    id = Column(Integer, primary_key=True, index=True)
    rd_number = Column(String(32), unique=True, index=True, nullable=False)
    applicant_name = Column(String(120), nullable=False)
    applicant_name_kn = Column(String(120), nullable=False)
    father_or_spouse_name = Column(String(120), nullable=False)
    certificate_type = Column(String(20), nullable=False)  # INCOME | CASTE | BOTH
    category_claimed = Column(String(40), nullable=False)  # e.g., OBC-Cat-IIA, SC, ST, EWS, GM
    declared_income = Column(Integer, nullable=False)
    village_hobli = Column(String(120), nullable=False)
    village_hobli_kn = Column(String(120), nullable=False)

    current_step = Column(Integer, default=1, nullable=False)  # 1, 2, 3, 4
    status = Column(String(20), default="PENDING", nullable=False)  # PENDING | IN_REVIEW | RETURNED | APPROVED | REJECTED
    sakala_due_date = Column(String(20), nullable=False)  # YYYY-MM-DD
    days_remaining = Column(Integer, default=7, nullable=False)
    has_ai_flag = Column(Integer, default=0, nullable=False)  # 0 or 1
    priority_score = Column(Float, default=50.0, nullable=False)

    documents = Column(JSON, default=list)  # List of submitted document summaries/extracted text
    field_notes = Column(Text, default="")
    ai_insights = Column(JSON, default=dict)  # Cached AI outputs per step
    decision_remarks = Column(Text, default="")

    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    logs = relationship("AuditLog", back_populates="application", order_by="AuditLog.id.asc()")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("applications.id"), nullable=False)
    actor_name = Column(String(100), nullable=False)
    actor_role = Column(String(40), nullable=False)  # VA | RI
    action = Column(String(40), nullable=False)
    from_step = Column(Integer, nullable=False)
    to_step = Column(Integer, nullable=False)
    from_status = Column(String(20), nullable=False)
    to_status = Column(String(20), nullable=False)
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    application = relationship("Application", back_populates="logs")
