import os
import json
from typing import Dict, Any
from .models import Application


def _rule_based_fallback(app: Application, step: int, lang: str, field_notes: str) -> Dict[str, Any]:
    """Deterministic local NLP/rule analyzer when no external API key or quota is available."""
    docs_text = " ".join(
        f"{d.get('doc_type', '')}: {d.get('extracted_text', '')}" for d in (app.documents or [])
    ).lower()
    notes_lower = (field_notes or "").lower()

    flags = []
    # Check name consistency
    first_token = app.applicant_name.split()[0].lower()
    if first_token not in docs_text:
        flags.append(
            "Ration card / Aadhaar spelling differs slightly from application name."
            if lang == "en"
            else "ಪಡಿತರ ಚೀಟಿ / ಆಧಾರ್ ಹೆಸರಿನ ಅಕ್ಷರಗಳಲ್ಲಿ ಅರ್ಜಿಗಿಂತ ಸಣ್ಣ ವ್ಯತ್ಯಾಸವಿದೆ."
        )

    # Check income clues
    if app.declared_income > 800000 and app.category_claimed in ("EWS", "OBC-Cat-IIA", "OBC-Cat-IIIB"):
        flags.append(
            f"Declared annual income (₹{app.declared_income:,}) exceeds ₹8,00,000 creamy-layer/EWS threshold."
            if lang == "en"
            else f"ಘೋಷಿತ ವಾರ್ಷಿಕ ಆದಾಯ (₹{app.declared_income:,}) ₹8,00,000 ಮಿತಿಯನ್ನು ಮೀರಿದೆ."
        )

    if any(w in docs_text or w in notes_lower for w in ["govt", "government", "salaried", "tax", "itr", "ಸರ್ಕಾರಿ"]):
        flags.append(
            "Records mention salaried/government employment; verify Form-16 or salary slip."
            if lang == "en"
            else "ದಾಖಲೆಗಳಲ್ಲಿ ಸರ್ಕಾರಿ/ವೇತನದ ಉದ್ಯೋಗದ ಉಲ್ಲೇಖವಿದೆ; ವೇತನ ಚೀಟಿ ಪರಿಶೀಲಿಸಿ."
        )

    if len(app.documents or []) < 3:
        flags.append(
            "Fewer than 3 supporting proofs attached (check School TC / Ration Card)."
            if lang == "en"
            else "3 ಕ್ಕಿಂತ ಕಡಿಮೆ ಪೂರಕ ದಾಖಲೆಗಳಿವೆ (ಶಾಲಾ ವರ್ಗಾವಣೆ ಪತ್ರ / ಪಡಿತರ ಚೀಟಿ ಪರಿಶೀಲಿಸಿ)."
        )

    if step == 1:
        summary = (
            f"Extracted {len(app.documents or [])} documents for {app.applicant_name} ({app.certificate_type}, {app.category_claimed}). "
            + (f"Found {len(flags)} item(s) requiring officer check." if flags else "All core document fields align with the application.")
            if lang == "en"
            else f"{app.applicant_name_kn} ಅವರ {len(app.documents or [])} ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗಿದೆ ({app.certificate_type}, {app.category_claimed}). "
            + (f"{len(flags)} ಅಂಶಗಳಿಗೆ ಅಧಿಕಾರಿಗಳ ಗಮನ ಅಗತ್ಯವಿದೆ." if flags else "ಎಲ್ಲಾ ಪ್ರಮುಖ ದಾಖಲೆ ವಿವರಗಳು ಅರ್ಜಿಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತವೆ.")
        )
        return {
            "provider": "Rule-Engine Fallback (Offline-Ready)",
            "summary": summary,
            "flags": flags,
            "checklist": [
                "Verify RD number & Aadhaar linkage" if lang == "en" else "ಆರ್.ಡಿ ಸಂಖ್ಯೆ ಮತ್ತು ಆಧಾರ್ ಜೋಡಣೆ ಪರಿಶೀಲಿಸಿ",
                "Confirm Ration Card family member entry" if lang == "en" else "ಪಡಿತರ ಚೀಟಿಯಲ್ಲಿ ಕುಟುಂಬ ಸದಸ್ಯರ ಹೆಸರು ದೃಢೀಕರಿಸಿ",
                "Check School TC / parent caste proof" if lang == "en" else "ಶಾಲಾ ವರ್ಗಾವಣೆ ಪತ್ರ / ಪೋಷಕರ ಜಾತಿ ದಾಖಲೆ ಪರಿಶೀಲಿಸಿ",
            ],
            "draft_notice": "",
        }

    if step == 2:
        cleaned_notes = field_notes.strip() or (
            "No field notes entered yet. Please add household observation notes."
            if lang == "en"
            else "ಸ್ಥಳ ಪರಿಶೀಲನಾ ಟಿಪ್ಪಣಿ ಇನ್ನೂ ದಾಖಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಮನೆ ಭೇಟಿ ವಿವರ ಸೇರಿಸಿ."
        )
        summary = (
            f"Structured Field Verification: Applicant resides at {app.village_hobli}. Field observation: {cleaned_notes}"
            if lang == "en"
            else f"ವ್ಯವಸ್ಥಿತ ಸ್ಥಳ ಪರಿಶೀಲನಾ ವರದಿ: ಅರ್ಜಿದಾರರು {app.village_hobli_kn} ವಿಳಾಸದಲ್ಲಿ ವಾಸವಿದ್ದಾರೆ. ಸ್ಥಳದ ವಿವರ: {cleaned_notes}"
        )
        return {
            "provider": "Rule-Engine Fallback (Offline-Ready)",
            "summary": summary,
            "flags": flags,
            "checklist": [
                "Local residence confirmed via neighbour/ration card" if lang == "en" else "ನೆರೆಹೊರೆ / ಪಡಿತರ ಚೀಟಿ ಮೂಲಕ ಸ್ಥಳೀಯ ವಾಸ ದೃಢಪಟ್ಟಿದೆ",
                "Household livelihood & income cross-checked" if lang == "en" else "ಕುಟುಂಬದ ಜೀವನೋಪಾಯ ಮತ್ತು ಆದಾಯ ಪರಿಶೀಲಿಸಲಾಗಿದೆ",
            ],
            "draft_notice": "",
        }

    if step == 3:
        summary = (
            f"RI Supervisory Brief: {app.applicant_name} ({app.rd_number}) applied for {app.certificate_type} under {app.category_claimed} with declared income ₹{app.declared_income:,}. "
            + ("Review flagged discrepancy before final approval." if flags else "VA intake & field verification appear consistent for approval.")
            if lang == "en"
            else f"ಕಂದಾಯ ನಿರೀಕ್ಷಕರ ಸಂಕ್ಷಿಪ್ತ ವರದಿ: {app.applicant_name_kn} ({app.rd_number}) ಅವರು {app.category_claimed} ಅಡಿಯಲ್ಲಿ ₹{app.declared_income:,} ಆದಾಯದೊಂದಿಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಿದ್ದಾರೆ. "
            + ("ಅಂತಿಮ ಅನುಮೋದನೆಗೆ ಮೊದಲು ಎಚ್ಚರಿಕೆ ಅಂಶವನ್ನು ಪರಿಶೀಲಿಸಿ." if flags else "ಗ್ರಾಮ ಲೆಕ್ಕಾಧಿಕಾರಿಗಳ ಪರಿಶೀಲನೆ ಸಮರ್ಪಕವಾಗಿದೆ.")
        )
        return {
            "provider": "Rule-Engine Fallback (Offline-Ready)",
            "summary": summary,
            "flags": flags,
            "checklist": [
                "Confirm caste category code matches Revenue schedule" if lang == "en" else "ಜಾತಿ ಪ್ರವರ್ಗವು ಕಂದಾಯ ಪಟ್ಟಿಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆಯೇ ಪರಿಶೀಲಿಸಿ",
                "Confirm annual family income meets eligibility norms" if lang == "en" else "ಕುಟುಂಬದ ವಾರ್ಷಿಕ ಆದಾಯ ಅರ್ಹತಾ ಮಾನದಂಡಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆಯೇ ಪರಿಶೀಲಿಸಿ",
            ],
            "draft_notice": "",
        }

    # Step 4: Final Decision Citizen Notice Draft
    if flags:
        draft = (
            f"Dear {app.applicant_name} ({app.rd_number}), your application is returned for correction: {flags[0]} Please upload the clear supporting document at Nadakacheri within 7 days."
            if lang == "en"
            else f"ಪ್ರಿಯ {app.applicant_name_kn} ({app.rd_number}), ನಿಮ್ಮ ಅರ್ಜಿಯನ್ನು ತಿದ್ದುಪಡಿಗಾಗಿ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ: {flags[0]} ದಯವಿಟ್ಟು 7 ದಿನಗಳೊಳಗೆ ನಾಡಕಚೇರಿಯಲ್ಲಿ ಸರಿಯಾದ ದಾಖಲೆ ಸಲ್ಲಿಸಿ."
        )
    else:
        draft = (
            f"Application {app.rd_number} for {app.applicant_name} verified and found eligible for {app.certificate_type} Certificate ({app.category_claimed}). Approved for digital issuance."
            if lang == "en"
            else f"{app.applicant_name_kn} ಅವರ ಅರ್ಜಿ ಸಂಖ್ಯೆ {app.rd_number} ಪರಿಶೀಲಿಸಲಾಗಿದ್ದು, {app.certificate_type} ಪ್ರಮಾಣ ಪತ್ರ ({app.category_claimed}) ನೀಡಲು ಅರ್ಹವಾಗಿದೆ. ಅನುಮೋದಿಸಲಾಗಿದೆ."
        )

    return {
        "provider": "Rule-Engine Fallback (Offline-Ready)",
        "summary": "Citizen communication & order remark drafted below." if lang == "en" else "ನಾಗರಿಕ ಸೂಚನೆ ಮತ್ತು ಆದೇಶದ ಟಿಪ್ಪಣಿಯನ್ನು ಕೆಳಗೆ ಸಿದ್ಧಪಡಿಸಲಾಗಿದೆ.",
        "flags": flags,
        "checklist": [],
        "draft_notice": draft,
    }


def generate_step_assistance(app: Application, step: int, lang: str, field_notes: str) -> Dict[str, Any]:
    lang_label = "Kannada (ಕನ್ನಡ script)" if lang == "kn" else "English"
    prompt = f"""
You are an AI assistant helping a Karnataka Revenue Department officer (Village Accountant / Revenue Inspector) process an Income & Caste Certificate application under Nadakacheri / Sakala.
Respond strictly in {lang_label}. Keep guidance practical, factual, and concise. Never make the final decision; advise the officer.

Application Details:
- RD Number: {app.rd_number}
- Applicant: {app.applicant_name} / {app.applicant_name_kn}
- Certificate Type: {app.certificate_type}
- Category Claimed: {app.category_claimed}
- Declared Annual Income: INR {app.declared_income}
- Village/Hobli: {app.village_hobli}
- Current Step: {step} (1=Document Intake, 2=Field Verification, 3=Supervisory Review, 4=Final Decision Notice)
- Submitted Documents: {json.dumps(app.documents, ensure_ascii=False)}
- Field Notes: {field_notes}

Return ONLY valid JSON with keys:
- "summary": string (2-3 crisp sentences tailored to Step {step})
- "flags": array of strings (any mismatches, income threshold issues, or missing proofs; empty array if none)
- "checklist": array of 2-3 short verification action items for the officer
- "draft_notice": string (for Step 4, a polite citizen-facing approval/return/rejection remark; empty string for steps 1-3)
"""

    # 1. Try Google AI Studio (Gemini Free Tier)
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key and gemini_key != "your_free_google_ai_studio_key_here":
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=gemini_key)
            response = client.models.generate_content(
                model="gemini-4-hydrogen",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            parsed = json.loads(response.text)
            parsed["provider"] = "Gemini 2.5 Flash (Google AI Studio)"
            return parsed
        except Exception:
            pass

    # 2. Try Groq Free Tier
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key and groq_key != "optional_free_groq_key_here":
        try:
            from groq import Groq

            gclient = Groq(api_key=groq_key)
            chat = gclient.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"},
                temperature=0.2,
            )
            content = chat.choices[0].message.content or "{}"
            parsed = json.loads(content)
            parsed.setdefault("summary", "")
            parsed.setdefault("flags", [])
            parsed.setdefault("checklist", [])
            parsed.setdefault("draft_notice", "")
            parsed["provider"] = "Llama 3.1 8B (Groq Free Tier)"
            return parsed
        except Exception as exc:
            print(f"[ai_service] Groq call failed, falling back: {exc}")


    # 3. Always-available local deterministic fallback
    return _rule_based_fallback(app, step, lang, field_notes)
