# Janaseva Sahayak (ಜನಸೇವಾ ಸಹಾಯಕ)

A bilingual (**Kannada / English**) certificate verification and workflow web application designed for Karnataka Revenue Department field and supervisory officers-**Village Accountants (VA)** and **Revenue Inspectors (RI)**-processing **Income**, **Caste**, and **Combined** certificate requests, paired with a **Citizen Service Desk** for submitting applications, tracking status by `RD` number, and responding to returned cases.

- **GitHub Repository:** https://github.com/Sirisha-N29/Janaseva-Sahayak
- **Live Frontend URL:** https://janaseva-sahayak-frontend.onrender.com
- **Live Backend API URL:** https://janaseva-sahayak.onrender.com (API Docs: https://janaseva-sahayak.onrender.com/docs)

---

## Test Credentials

### Revenue Officer Portal (`/dashboard`)
| Role | Username | Password |
| :--- | :--- | :--- |
| Village Accountant (VA) | `va_yelahanka` | `va123` |
| Revenue Inspector (RI) | `ri_bengaluru` | `ri123` |

### Citizen Service Desk (`/citizen`)
| Sample Citizen Account | Username | Password |
| :--- | :--- | :--- |
| Ravi Kumar | `citizen_ravi` | `cit123` |
| Anitha Rao | `citizen_anitha` | `cit123` |
| Imran Pasha | `citizen_imran` | `cit123` |
| Deepa Gowda | `citizen_deepa` | `cit123` |

---

## 1. The Problem and Who It Affects

In Karnataka's Nadakacheri / Atalji Janasnehi Kendra and Sakala ecosystem, citizens request **Income** and **Caste** certificates that are governed by statutory turnaround timelines (SLAs). On the ground, field and extension-level officials frequently work across fragmented paper/digital records, manually cross-check applicant claims against supporting summaries, and draft repetitive remarks or return notices while keeping up with SLA deadlines.

**Who it affects:**
- **Village Accountants (VA):** Field-level officers who verify initial submissions, record household/field verification notes, advance cases through workflow stages, or recommend return/rejection/approval.
- **Revenue Inspectors (RI):** Supervisory officers who review VA verification, check eligibility and risk flags, and issue or return final decisions.
- **Citizens:** Applicants who need transparent status tracking by `RD` number, clear instructions when an application is returned for correction, and a straightforward way to submit follow-up details.

---

## 2. What the Application Does and Workflow Steps

**Janaseva Sahayak** provides client-side routes (`/`, `/citizen`, `/dashboard`, `/case/:id`) with full **Kannada (`ಕನ್ನಡ`) / English** localization (`i18n.js`) and **Light / Dark / High Contrast** themes:

- **Home (`/`)**: Introduces the platform, summarizes the 4-stage workflow, links to official Karnataka portals (*Nadakacheri*, *Seva Sindhu*, *Sakala*, *Bhoomi RTC*), and provides quick entry to Citizen and Officer workflows.
- **Citizen Portal (`/citizen`)**: Allows signed-in citizens to submit new Income / Caste / Combined certificate requests (capped at 3 submissions per citizen account) and track or resubmit supporting details by `RD` number when an application is returned.
- **Officer Queue (`/dashboard`)**: Signs in officers and displays summary KPIs (*Pending / Active*, *Urgent ≤ 2 Days*, *AI Flagged*, *Returned*), priority-sorted cases, search, and status filters (*All*, *Urgent*, *AI Alerts*, *Returned*, *Completed*).
- **Case Detail Workspace (`/case/:id`)**: Shows applicant details, submitted document summaries, editable field notes, step-by-step AI assistance, step progression controls, final decision actions, and a chronological audit log.

### 4-Step Workflow
1. **Step 1 - Document Intake**: Reviews submitted identity, ration card, and supporting proof summaries and checks for missing items or discrepancies.
2. **Step 2 - Field Verification**: Captures VA household/site verification notes (in Kannada or English) and organizes field findings.
3. **Step 3 - RI Review**: Supports supervisory review with step context and verification checklists ahead of final action.
4. **Step 4 - Final Decision**: The officer enters mandatory remarks and **Approves**, **Returns for Correction** (routing back to Step 2 with remarks for citizen follow-up), or **Rejects** the request.

---

## 3. Where AI Helps and Why

AI is integrated as a **human-in-the-loop assistant** at each workflow step-never as an autonomous decision-maker:

- **Flagging Discrepancies & Missing Proofs**: Highlights potential mismatches (such as income limits, missing supporting proof summaries, or incomplete field notes) so officers can prioritize risky cases early.
- **Summarizing & Structuring Notes**: Condenses application and field verification context into concise step summaries in the officer's selected language (Kannada or English) to speed up review handoffs.
- **Drafting Remarks & Notices**: Generates draft decision/return remarks that officers can review, edit, or insert into their mandatory decision notes instead of writing repetitive notices from scratch.
- **Resilient Provider Fallback**: Supports configured LLM providers (`groq` / `google-genai`) and falls back cleanly to local rule-based assistance if external keys are unavailable or rate-limited.

---

## 4. Measuring Impact and Why It Will Work

**How we would measure impact:**
- **Turnaround & SLA Compliance Rate**: Average time from intake to final decision and percentage of cases resolved before `days_remaining` reaches zero.
- **Return & Resubmission Efficiency**: Rate of returned cases and how quickly citizens/officers resolve missing information after a return notice.
- **AI Assistance Utility**: Frequency of AI runs across steps and how often officers use or refine suggested remarks/summaries before taking action. Because no free-tier API key/quota is currently configured, AI responses run using deterministic rule-based / static sample outputs without affecting the 4-step workflow or audit trail.

**Why it will work:** It supports officers in **Kannada**, surfaces urgent and flagged cases at the top of the queue instead of forcing manual scanning, preserves full officer authority and auditability for every state change, and works reliably even in low-connectivity or API-fallback conditions.

---

## 5. Main Technical Decisions

- **FastAPI + SQLAlchemy (`SQLite` / configurable `DATABASE_URL`)**: Provides fast Python API development, automatic OpenAPI docs (`/docs`), and structured `Application` and `AuditLog` persistence.
- **Role-Based Demo & Sample Citizen Authentication**: Uses clear demo credentials for VA (`va_yelahanka`) and RI (`ri_bengaluru`) alongside sample citizen logins (`citizen_ravi`, `citizen_anitha`, `citizen_imran`, `citizen_deepa`) so evaluators can test end-to-end flows immediately without needing external OAuth setup (with Google OAuth code preserved in comments for future extension).
- **React + Vite + CSS Custom Properties**: Keeps the frontend fast and lightweight with instant Kannada/English switching, multi-theme support, and client-side routing with `frontend/vercel.json` SPA rewrite support.
- **Explicit Preview Host Configuration**: Configures `preview.allowedHosts` in `frontend/vite.config.js` so Vite preview serves cleanly on hosted preview domains.

---

## 6. How to Run Locally

### Prerequisites
- Python 3.10+
- Node.js 18+ and `npm`

### 1. Backend Setup
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
