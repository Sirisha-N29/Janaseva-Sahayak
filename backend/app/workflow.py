from .models import Application, AuditLog


def compute_priority(app: Application) -> float:
    """Higher score = needs attention first."""
    if app.status in ("APPROVED", "REJECTED"):
        return 0.0

    score = 50.0
    # Sakala urgency
    if app.days_remaining <= 1:
        score += 40.0
    elif app.days_remaining <= 3:
        score += 25.0
    elif app.days_remaining <= 5:
        score += 10.0

    # Returned applications need quick citizen follow-up
    if app.status == "RETURNED":
        score += 20.0

    # AI-flagged mismatch increases attention needed
    if app.has_ai_flag:
        score += 15.0

    return round(score, 1)


def record_log(
    app: Application,
    actor_name: str,
    actor_role: str,
    action: str,
    from_step: int,
    to_step: int,
    from_status: str,
    to_status: str,
    notes: str,
) -> AuditLog:
    return AuditLog(
        application_id=app.id,
        actor_name=actor_name,
        actor_role=actor_role,
        action=action,
        from_step=from_step,
        to_step=to_step,
        from_status=from_status,
        to_status=to_status,
        notes=notes,
    )
