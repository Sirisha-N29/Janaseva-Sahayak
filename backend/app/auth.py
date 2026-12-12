import os
from typing import Optional
from fastapi import Header, HTTPException

# --- Google OAuth imports (commented out for demo credential login; uncomment to re-enable) ---
# from google.oauth2 import id_token
# from google.auth.transport import requests as google_requests
# GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()

DEMO_CITIZENS = {
    "citizen_ravi": {
        "password": "cit123",
        "name": "Ravi Kumar",
        "email": "ravi.kumar@citizen.example.in",
    },
    "citizen_anitha": {
        "password": "cit123",
        "name": "Anitha Rao",
        "email": "anitha.rao@citizen.example.in",
    },
    "citizen_imran": {
        "password": "cit123",
        "name": "Imran Pasha",
        "email": "imran.pasha@citizen.example.in",
    },
    "citizen_deepa": {
        "password": "cit123",
        "name": "Deepa Gowda",
        "email": "deepa.gowda@citizen.example.in",
    },
}


def authenticate_demo_citizen(username: str, password: str) -> dict:
    uname = username.strip()
    record = DEMO_CITIZENS.get(uname)
    if not record or record["password"] != password.strip():
        raise HTTPException(status_code=401, detail="Invalid citizen username or password.")
    return {
        "username": uname,
        "name": record["name"],
        "email": record["email"],
        "token": f"demo:{uname}",
    }


def verify_citizen_session(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Citizen sign-in is required.")

    token = authorization.split(" ", 1)[1].strip()

    # Demo citizen session check (Bearer demo:<username>)
    if token.startswith("demo:"):
        uname = token.split(":", 1)[1].strip()
        record = DEMO_CITIZENS.get(uname)
        if not record:
            raise HTTPException(status_code=401, detail="Invalid citizen session.")
        return {
            "sub": uname,
            "email": record["email"],
            "name": record["name"],
        }

    # --- Google OAuth verification (commented out; uncomment to re-enable) ---
    # try:
    #     id_info = id_token.verify_oauth2_token(
    #         token,
    #         google_requests.Request(),
    #         GOOGLE_CLIENT_ID if GOOGLE_CLIENT_ID else None,
    #     )
    #     email = (id_info.get("email") or "").strip().lower()
    #     sub = (id_info.get("sub") or "").strip()
    #     if not email or not sub:
    #         raise HTTPException(status_code=401, detail="Google token missing identity claims.")
    #     return {
    #         "sub": sub,
    #         "email": email,
    #         "name": id_info.get("name") or email.split("@")[0],
    #     }
    # except HTTPException:
    #     raise
    # except Exception:
    #     raise HTTPException(status_code=401, detail="Invalid or expired Google ID token.")

    raise HTTPException(status_code=401, detail="Invalid or expired citizen session token.")
