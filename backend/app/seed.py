from sqlalchemy.orm import Session
from .models import Application, AuditLog
from .workflow import compute_priority


def seed_initial_data(db: Session):
    if db.query(Application).count() > 0:
        return

    sample_cases = [
        {
            "rd_number": "RD0038920411821",
            "applicant_name": "Ramesh Gowda K",
            "applicant_name_kn": "ರಮೇಶ್ ಗೌಡ ಕೆ",
            "father_or_spouse_name": "Krishnappa Gowda",
            "certificate_type": "BOTH",
            "category_claimed": "OBC-Cat-IIIA",
            "declared_income": 145000,
            "village_hobli": "Hesaraghatta, Yelahanka",
            "village_hobli_kn": "ಹೆಸರಘಟ್ಟ, ಯಲಹಂಕ",
            "current_step": 1,
            "status": "PENDING",
            "sakala_due_date": "2026-12-10",
            "days_remaining": 1,
            "has_ai_flag": 1,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Name: Ramesh K Gowda, Address: Hesaraghatta, Bengaluru North"},
                {"doc_type": "BPL Ration Card", "extracted_text": "Head: Krishnappa, Member: Ramesha K, Annual Income: 1,45,000"},
                {"doc_type": "School Transfer Certificate", "extracted_text": "Student: Ramesh Gowda K, Caste: Vokkaliga (Cat-IIIA)"},
            ],
            "field_notes": "",
            "ai_insights": {},
            "decision_remarks": "",
        },
        {
            "rd_number": "RD0038920411845",
            "applicant_name": "Lakshmi Bai S",
            "applicant_name_kn": "ಲಕ್ಷ್ಮೀ ಬಾಯಿ ಎಸ್",
            "father_or_spouse_name": "Siddappa Naik",
            "certificate_type": "CASTE",
            "category_claimed": "SC",
            "declared_income": 96000,
            "village_hobli": "Kengeri, Bengaluru South",
            "village_hobli_kn": "ಕೆಂಗೇರಿ, ಬೆಂಗಳೂರು ದಕ್ಷಿಣ",
            "current_step": 2,
            "status": "IN_REVIEW",
            "sakala_due_date": "2026-12-11",
            "days_remaining": 2,
            "has_ai_flag": 0,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Name: Lakshmi Bai S, W/o Siddappa Naik, Kengeri"},
                {"doc_type": "Father Caste Certificate", "extracted_text": "Siddappa Naik, Banjara (SC), Issued 2019"},
                {"doc_type": "Ration Card", "extracted_text": "Lakshmi Bai S, family income 96,000"},
            ],
            "field_notes": "mane bheti madide, Kengeri ward 4 alli 12 varshadinda vasaviddare, coolie kelasa.",
            "ai_insights": {},
            "decision_remarks": "",
        },
        {
            "rd_number": "RD0038920411890",
            "applicant_name": "Syed Irfan Ahmed",
            "applicant_name_kn": "ಸೈಯದ್ ಇರ್ಫಾನ್ ಅಹ್ಮದ್",
            "father_or_spouse_name": "Syed Pasha",
            "certificate_type": "INCOME",
            "category_claimed": "OBC-Cat-IIB",
            "declared_income": 890000,
            "village_hobli": "Bidarahalli, Bengaluru East",
            "village_hobli_kn": "ಬಿದರಹಳ್ಳಿ, ಬೆಂಗಳೂರು ಪೂರ್ವ",
            "current_step": 3,
            "status": "IN_REVIEW",
            "sakala_due_date": "2026-12-12",
            "days_remaining": 3,
            "has_ai_flag": 1,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Name: Syed Irfan Ahmed, Bidarahalli"},
                {"doc_type": "Salary & ITR Summary", "extracted_text": "Gross annual salary ₹8,90,000, salaried private employee"},
                {"doc_type": "Ration Card", "extracted_text": "APL Card, Syed Pasha family"},
            ],
            "field_notes": "Verified residence at Bidarahalli. Applicant works in private IT support; annual income above ₹8L.",
            "ai_insights": {},
            "decision_remarks": "",
        },
        {
            "rd_number": "RD0038920411799",
            "applicant_name": "Manjula Devi R",
            "applicant_name_kn": "ಮಂಜುಳಾ ದೇವಿ ಆರ್",
            "father_or_spouse_name": "Raghavendra Rao",
            "certificate_type": "INCOME",
            "category_claimed": "EWS",
            "declared_income": 210000,
            "village_hobli": "Jala, Yelahanka",
            "village_hobli_kn": "ಜಾಲ, ಯಲಹಂಕ",
            "current_step": 2,
            "status": "RETURNED",
            "sakala_due_date": "2026-12-11",
            "days_remaining": 2,
            "has_ai_flag": 1,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Name: Manjula Devi R, Jala Hobli"},
                {"doc_type": "Self Declaration", "extracted_text": "Declared income ₹2,10,000 (Property asset schedule missing)"},
            ],
            "field_notes": "Returned earlier by RI because agricultural land RTC extract was not attached.",
            "ai_insights": {},
            "decision_remarks": "Please attach latest Pahani/RTC extract to confirm EWS landholding criteria.",
        },
        {
            "rd_number": "RD0038920411912",
            "applicant_name": "Prakash Nayak",
            "applicant_name_kn": "ಪ್ರಕಾಶ್ ನಾಯಕ್",
            "father_or_spouse_name": "Venkatesh Nayak",
            "certificate_type": "BOTH",
            "category_claimed": "ST",
            "declared_income": 115000,
            "village_hobli": "Anekal Kasaba",
            "village_hobli_kn": "ಆನೇಕಲ್ ಕಸಬಾ",
            "current_step": 4,
            "status": "IN_REVIEW",
            "sakala_due_date": "2026-12-13",
            "days_remaining": 4,
            "has_ai_flag": 0,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Prakash Nayak, Anekal"},
                {"doc_type": "School Transfer Certificate", "extracted_text": "Prakash Nayak, Caste: Nayaka (ST)"},
                {"doc_type": "BPL Ration Card", "extracted_text": "Venkatesh Nayak, Income ₹1,15,000"},
            ],
            "field_notes": "ಸ್ಥಳ ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಂಡಿದೆ. ಕುಟುಂಬವು ಆನೇಕಲ್ ಕಸಬಾದಲ್ಲಿ ವಾಸವಿದ್ದು ಕೃಷಿ ಕೂಲಿ ಮಾಡುತ್ತಿದ್ದಾರೆ.",
            "ai_insights": {},
            "decision_remarks": "",
        },
        {
            "rd_number": "RD0038920411702",
            "applicant_name": "Kavitha M",
            "applicant_name_kn": "ಕವಿತಾ ಎಂ",
            "father_or_spouse_name": "Muniraju",
            "certificate_type": "CASTE",
            "category_claimed": "OBC-Cat-IIA",
            "declared_income": 180000,
            "village_hobli": "Dasarahalli, Bengaluru North",
            "village_hobli_kn": "ದಾಸರಹಳ್ಳಿ, ಬೆಂಗಳೂರು ಉತ್ತರ",
            "current_step": 4,
            "status": "APPROVED",
            "sakala_due_date": "2026-12-15",
            "days_remaining": 6,
            "has_ai_flag": 0,
            "documents": [
                {"doc_type": "Aadhaar Card", "extracted_text": "Kavitha M, Dasarahalli"},
                {"doc_type": "School TC", "extracted_text": "Kavitha M, Kuruba (Cat-IIA)"},
                {"doc_type": "Ration Card", "extracted_text": "Muniraju, Income ₹1,80,000"},
            ],
            "field_notes": "Verified residence and school TC records at Dasarahalli.",
            "ai_insights": {},
            "decision_remarks": "Verified all documents and VA field report. Approved for digital certificate issuance.",
        },
    ]

    for item in sample_cases:
        app = Application(**item)
        app.priority_score = compute_priority(app)
        db.add(app)
        db.flush()

        db.add(
            AuditLog(
                application_id=app.id,
                actor_name="Nadakacheri Portal",
                actor_role="VA",
                action="APPLICATION_RECEIVED",
                from_step=1,
                to_step=1,
                from_status="PENDING",
                to_status="PENDING",
                notes="Application ingested from Nadakacheri / Seva Sindhu queue.",
            )
        )
        if app.current_step >= 2:
            db.add(
                AuditLog(
                    application_id=app.id,
                    actor_name="Suresh Kulkarni (VA)",
                    actor_role="VA",
                    action="STEP_ADVANCE",
                    from_step=1,
                    to_step=2,
                    from_status="PENDING",
                    to_status="IN_REVIEW",
                    notes="Initial document intake completed.",
                )
            )
        if app.status == "RETURNED":
            db.add(
                AuditLog(
                    application_id=app.id,
                    actor_name="Meenakshi Hegde (RI)",
                    actor_role="RI",
                    action="RETURNED",
                    from_step=3,
                    to_step=2,
                    from_status="IN_REVIEW",
                    to_status="RETURNED",
                    notes=app.decision_remarks,
                )
            )
        if app.status == "APPROVED":
            db.add(
                AuditLog(
                    application_id=app.id,
                    actor_name="Meenakshi Hegde (RI)",
                    actor_role="RI",
                    action="APPROVED",
                    from_step=4,
                    to_step=4,
                    from_status="IN_REVIEW",
                    to_status="APPROVED",
                    notes=app.decision_remarks,
                )
            )

    db.commit()
