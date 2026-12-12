import React, { useState, useEffect } from "react";
// --- Google OAuth import (commented out; uncomment to re-enable Google Sign-In) ---
// import { GoogleLogin, googleLogout } from "@react-oauth/google";
import { translations } from "./i18n";

const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8001";

const PAGE_TO_PATH = {
  HOME: "/",
  CITIZEN: "/citizen",
  DASHBOARD: "/dashboard",
};

function getInitialPage() {
  const path = window.location.pathname;
  if (path === "/citizen") return "CITIZEN";
  if (path === "/dashboard" || path === "/login") return "DASHBOARD";
  if (path.startsWith("/case/")) return "DETAIL";
  return "HOME";
}

function resolveDocUrl(fileUrl) {
  if (!fileUrl) return "";
  if (fileUrl.startsWith("http://") || fileUrl.startsWith("https://")) return fileUrl;
  return `${API_BASE}${fileUrl}`;
}

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem("js_lang") || "kn");
  const [theme, setTheme] = useState(() => localStorage.getItem("js_theme") || "light");
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("js_user");
    return saved ? JSON.parse(saved) : null;
  });

  // Citizen Auth state (backed by /api/citizen-login; Google OAuth preserved in comments)
  const [citizenToken, setCitizenToken] = useState(() => localStorage.getItem("js_citizen_token") || "");
  const [citizenProfile, setCitizenProfile] = useState(() => {
    const saved = localStorage.getItem("js_citizen_profile");
    return saved ? JSON.parse(saved) : null;
  });
  const [citizenUsername, setCitizenUsername] = useState("");
  const [citizenPassword, setCitizenPassword] = useState("");
  const [citizenLoginError, setCitizenLoginError] = useState("");

  // Page router: "HOME" | "CITIZEN" | "DASHBOARD" | "DETAIL"
  const [page, setPageState] = useState(() => getInitialPage());

  // Officer Auth state
  const [username, setUsername] = useState("va_yelahanka");
  const [password, setPassword] = useState("va123");
  const [loginError, setLoginError] = useState("");

  // Officer Queue & Case Detail state
  const [apps, setApps] = useState([]);
  const [filterBy, setFilterBy] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState(null);
  const [fieldNotes, setFieldNotes] = useState("");
  const [stepNotes, setStepNotes] = useState("");
  const [decisionRemarks, setDecisionRemarks] = useState("");
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [fullscreenDoc, setFullscreenDoc] = useState(null);

  // Citizen Portal state
  const [citizenTab, setCitizenTab] = useState("APPLY");
  const [applicationMode, setApplicationMode] = useState("FIRST_TIME"); // "FIRST_TIME" | "RENEWAL"
  const [uploads, setUploads] = useState({
    idDoc: null,
    incomeDoc: null,
    certDoc: null,
  });
  const [uploadingField, setUploadingField] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [cForm, setCForm] = useState({
    applicant_name: "",
    applicant_name_kn: "",
    father_or_spouse_name: "",
    certificate_type: "BOTH",
    category_claimed: "OBC-Cat-IIA",
    declared_income: 120000,
    village_hobli: "Yelahanka, Bengaluru North",
    village_hobli_kn: "ಯಲಹಂಕ, ಬೆಂಗಳೂರು ಉತ್ತರ",
    aadhaar_note: "",
    ration_card_note: "",
    caste_or_income_proof_note: "",
  });
  const [submittedApp, setSubmittedApp] = useState(null);
  const [trackRd, setTrackRd] = useState("");
  const [trackedApp, setTrackedApp] = useState(null);
  const [resubmitDocType, setResubmitDocType] = useState("Latest Pahani / RTC Extract");
  const [resubmitDocText, setResubmitDocText] = useState("");

  const t = translations[lang];
  const isRenewal = applicationMode === "RENEWAL";
  const certDocLabel = isRenewal
    ? "Existing Income / Caste Certificate (Renewal)"
    : "Parent's Income / Caste Certificate (First-Time / OBC)";

  const navigate = (nextPage, customPath = null) => {
    setPageState(nextPage);
    const targetPath = customPath || PAGE_TO_PATH[nextPage] || "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      setPageState(getInitialPage());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    localStorage.setItem("js_lang", lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("js_theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const fetchApps = async (activeFilter = filterBy) => {
    const q = activeFilter === "ALL" ? "" : `?filter_by=${activeFilter}`;
    const res = await fetch(`${API_BASE}/api/applications${q}`);
    const data = await res.json();
    setApps(data);
    return data;
  };

  useEffect(() => {
    if ((page === "DASHBOARD" && user) || page === "CITIZEN" || (page === "DETAIL" && user)) {
      fetchApps(page === "CITIZEN" ? "ALL" : filterBy).then((list) => {
        if (page === "DETAIL" && !selectedApp && window.location.pathname.startsWith("/case/")) {
          const idFromUrl = Number(window.location.pathname.split("/case/")[1]);
          const match = list.find((item) => item.id === idFromUrl);
          if (match) {
            setSelectedApp(match);
            setFieldNotes(match.field_notes || "");
            setDecisionRemarks(match.decision_remarks || "");
            setAiResult(match.ai_insights?.[`step_${match.current_step}_${lang}`] || null);
          }
        }
      });
    }
  }, [page, filterBy, user]);

  const openCaseDetail = (appObj, currentLang = lang) => {
    setSelectedApp(appObj);
    setFieldNotes(appObj.field_notes || "");
    setStepNotes("");
    setDecisionRemarks(appObj.decision_remarks || "");
    setAiResult(appObj.ai_insights?.[`step_${appObj.current_step}_${currentLang}`] || null);
    navigate("DETAIL", `/case/${appObj.id}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // --- Citizen Credential Login ---
  const handleCitizenLogin = async (e) => {
    e.preventDefault();
    setCitizenLoginError("");
    try {
      const res = await fetch(`${API_BASE}/api/citizen-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: citizenUsername,
          password: citizenPassword,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setCitizenLoginError(err.detail || "Invalid citizen credentials.");
        return;
      }
      const data = await res.json();
      setCitizenToken(data.token);
      setCitizenProfile({ username: data.username, email: data.email, name: data.name });
      localStorage.setItem("js_citizen_token", data.token);
      localStorage.setItem(
        "js_citizen_profile",
        JSON.stringify({ username: data.username, email: data.email, name: data.name })
      );
      setCitizenPassword("");
    } catch {
      setCitizenLoginError(`Cannot connect to server at ${API_BASE}.`);
    }
  };

  const handleCitizenLogout = () => {
    // googleLogout(); // Uncomment if re-enabling Google OAuth
    setCitizenToken("");
    setCitizenProfile(null);
    setSubmittedApp(null);
    localStorage.removeItem("js_citizen_token");
    localStorage.removeItem("js_citizen_profile");
  };

  // --- Officer Login / Logout ---
  const handleLogin = async (e, overrideUser, overridePass) => {
    if (e) e.preventDefault();
    setLoginError("");
    const res = await fetch(`${API_BASE}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: overrideUser || username,
        password: overridePass || password,
      }),
    });
    if (!res.ok) {
      setLoginError("Invalid credentials");
      return;
    }
    const data = await res.json();
    localStorage.setItem("js_user", JSON.stringify(data));
    setUser(data);
    navigate("DASHBOARD");
  };

  const handleLogout = () => {
    localStorage.removeItem("js_user");
    setUser(null);
    setSelectedApp(null);
    navigate("HOME");
  };

  const handleResetDemo = async () => {
    await fetch(`${API_BASE}/api/reset-demo`, { method: "POST" });
    const fresh = await fetchApps(filterBy);
    if (selectedApp) {
      const updated = fresh.find((a) => a.id === selectedApp.id);
      if (updated) openCaseDetail(updated, lang);
    }
  };

  // --- File Upload Handler ---
  const handleFileUpload = async (slotKey, docType, file) => {
    if (!file) return;
    setUploadingField(slotKey);
    setSubmitError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/api/uploads`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err.detail || "File upload failed.");
        return;
      }
      const data = await res.json();
      setUploads((prev) => ({
        ...prev,
        [slotKey]: {
          doc_type: docType,
          file_url: data.file_url,
          mime_type: data.mime_type,
          original_name: data.original_name,
        },
      }));
    } catch {
      setSubmitError(`Could not upload file to ${API_BASE}.`);
    } finally {
      setUploadingField("");
    }
  };

  // --- Citizen Submit & Resubmit ---
  const handleCitizenSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");
    if (!citizenToken) {
      setSubmitError("Please sign in first to submit an application.");
      return;
    }
    if (!uploads.idDoc || !uploads.incomeDoc || !uploads.certDoc) {
      setSubmitError(
        `Please upload all mandatory files: Citizen ID/Aadhaar, Income Details Document, and ${certDocLabel}.`
      );
      return;
    }

    const docs = [
      {
        doc_type: "Citizen ID / Aadhaar Proof",
        extracted_text: cForm.aadhaar_note.trim(),
        file_url: uploads.idDoc.file_url,
        mime_type: uploads.idDoc.mime_type,
      },
      {
        doc_type: "Income Details Document",
        extracted_text: cForm.ration_card_note.trim(),
        file_url: uploads.incomeDoc.file_url,
        mime_type: uploads.incomeDoc.mime_type,
      },
      {
        doc_type: certDocLabel,
        extracted_text: cForm.caste_or_income_proof_note.trim() || certDocLabel,
        file_url: uploads.certDoc.file_url,
        mime_type: uploads.certDoc.mime_type,
      },
    ];

    try {
      const res = await fetch(`${API_BASE}/api/applications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          ...cForm,
          application_mode: applicationMode,
          declared_income: Number(cForm.declared_income),
          documents: docs,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        setSubmittedApp(created);
        setUploads({ idDoc: null, incomeDoc: null, certDoc: null });
        await fetchApps("ALL");
      } else {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err.detail || `Submission failed (HTTP ${res.status}).`);
      }
    } catch {
      setSubmitError(`Cannot reach backend at ${API_BASE}. Make sure backend is running.`);
    }
  };

  const handleTrackSearch = async (e) => {
    if (e) e.preventDefault();
    const all = await fetchApps("ALL");
    const found = all.find((a) => a.rd_number.toLowerCase() === trackRd.trim().toLowerCase());
    setTrackedApp(found || "NOT_FOUND");
  };

  const handleCitizenResubmit = async (e) => {
    e.preventDefault();
    if (!trackedApp || trackedApp === "NOT_FOUND") return;
    if (!citizenToken) {
      alert("Please sign in on the Citizen Portal first to resubmit documents.");
      return;
    }
    const res = await fetch(`${API_BASE}/api/applications/${trackedApp.id}/resubmit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        additional_doc_type: resubmitDocType,
        additional_doc_text: resubmitDocText,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setTrackedApp(updated);
      setResubmitDocText("");
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.detail || "Unable to resubmit document.");
    }
  };

  // --- Officer Actions ---
  const handleRunAI = async () => {
    if (!selectedApp) return;
    setAiLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/applications/${selectedApp.id}/ai-assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: selectedApp.current_step,
          language: lang,
          officer_name: user.name,
          officer_role: user.role,
          field_notes_override: fieldNotes,
        }),
      });
      const data = await res.json();
      setAiResult(data);
      const refreshed = await fetch(`${API_BASE}/api/applications/${selectedApp.id}`);
      if (refreshed.ok) setSelectedApp(await refreshed.json());
    } finally {
      setAiLoading(false);
    }
  };

  const handleAdvanceStep = async () => {
    if (!selectedApp) return;
    const res = await fetch(`${API_BASE}/api/applications/${selectedApp.id}/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        officer_name: user.name,
        officer_role: user.role,
        field_notes: fieldNotes,
        notes: stepNotes,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      openCaseDetail(updated, lang);
    }
  };

  const handleDecision = async (decision) => {
    if (!selectedApp) return;
    if (!decisionRemarks.trim()) {
      alert(t.decisionRemarksPlaceholder);
      return;
    }
    const res = await fetch(`${API_BASE}/api/applications/${selectedApp.id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        officer_name: user.name,
        officer_role: user.role,
        decision,
        remarks: decisionRemarks,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      openCaseDetail(updated, lang);
    }
  };

  const visibleApps = apps.filter((a) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      a.rd_number.toLowerCase().includes(q) ||
      a.applicant_name.toLowerCase().includes(q) ||
      a.applicant_name_kn.includes(searchQuery) ||
      a.village_hobli.toLowerCase().includes(q)
    );
  });

  const activeCount = apps.filter((a) => !["APPROVED", "REJECTED"].includes(a.status)).length;
  const urgentCount = apps.filter((a) => !["APPROVED", "REJECTED"].includes(a.status) && a.days_remaining <= 2).length;
  const flaggedCount = apps.filter((a) => !["APPROVED", "REJECTED"].includes(a.status) && a.has_ai_flag === 1).length;
  const returnedCount = apps.filter((a) => a.status === "RETURNED").length;

  return (
    <div>
      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="brand" onClick={() => navigate("HOME")}>
          <div className="brand-emblem">ಜ</div>
          <div>
            <strong style={{ fontSize: "1.08rem" }}>{t.appTitle}</strong>
            <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{t.appSubtitle}</div>
          </div>
        </div>

        <nav className="nav-links">
          <button className={`btn ${page === "HOME" ? "btn-primary" : ""}`} onClick={() => navigate("HOME")}>
            {t.navHome}
          </button>
          <button className={`btn ${page === "CITIZEN" ? "btn-primary" : ""}`} onClick={() => navigate("CITIZEN")}>
            {t.navCitizen}
          </button>
          <button
            className={`btn ${page === "DASHBOARD" || page === "DETAIL" ? "btn-primary" : ""}`}
            onClick={() => navigate("DASHBOARD")}
          >
            {user ? `${t.navDashboard} (${user.role})` : t.navOfficer}
          </button>

          <button className="btn" onClick={() => setLang(lang === "en" ? "kn" : "en")}>
            {lang === "en" ? "ಕನ್ನಡ" : "English"}
          </button>

          <select className="btn" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="light">{t.themeLight}</option>
            <option value="dark">{t.themeDark}</option>
            <option value="contrast">{t.themeContrast}</option>
          </select>

          {user && (
            <>
              <button className="btn" onClick={handleResetDemo}>{t.resetDemo}</button>
              <button className="btn" onClick={handleLogout}>{t.logout}</button>
            </>
          )}
        </nav>
      </header>

      <main className="container">
        {/* ==================== ROUTE: / (HOME PAGE) ==================== */}
        {page === "HOME" && (
          <div>
            <section className="hero">
              <span className="badge" style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}>
                {t.heroBadge}
              </span>
              <h1>{t.heroTitle}</h1>
              <p>{t.heroDesc}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <button
                  className="btn"
                  style={{ background: "#ffffff", color: "#1e3a8a", borderColor: "#ffffff", padding: "12px 18px" }}
                  onClick={() => navigate("CITIZEN")}
                >
                  {t.ctaCitizen}
                </button>
                <button
                  className="btn"
                  style={{ background: "rgba(15,23,42,0.45)", color: "#ffffff", borderColor: "rgba(255,255,255,0.5)", padding: "12px 18px" }}
                  onClick={() => navigate("DASHBOARD")}
                >
                  {t.ctaOfficer}
                </button>
              </div>
            </section>

            <section style={{ marginBottom: 28 }}>
              <h2>{t.howItWorksTitle}</h2>
              <div className="grid-4">
                {t.howSteps.map((st, idx) => (
                  <div key={idx} className="card">
                    <h4 style={{ marginTop: 0, color: "var(--accent)" }}>{st.title}</h4>
                    <p style={{ marginBottom: 0, fontSize: "0.9rem", color: "var(--text-secondary)" }}>{st.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 style={{ marginBottom: 4 }}>{t.officialLinksTitle}</h2>
              <p style={{ marginTop: 0, color: "var(--text-secondary)" }}>{t.officialLinksSubtitle}</p>
              <div className="grid-2">
                {t.officialLinks.map((lnk, idx) => (
                  <a key={idx} href={lnk.url} target="_blank" rel="noreferrer" className="link-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: "var(--accent)", fontSize: "1.02rem" }}>{lnk.title}</strong>
                      <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>↗</span>
                    </div>
                    <p style={{ margin: "6px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)" }}>{lnk.desc}</p>
                  </a>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ==================== ROUTE: /citizen (CITIZEN LOGIN & PORTAL) ==================== */}
        {page === "CITIZEN" && (
          <div style={{ maxWidth: 820, margin: "0 auto" }}>
            {!citizenToken ? (
              <div style={{ maxWidth: 460, margin: "24px auto" }} className="card">
                <h2 style={{ marginTop: 0 }}>Citizen Sign In</h2>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  Sign in with your citizen credentials to submit a new Income / Caste Certificate request or update a returned application.
                </p>

                <form onSubmit={handleCitizenLogin} style={{ display: "grid", gap: 12 }}>
                  <label>
                    Citizen ID
                    <input
                      type="text"
                      required
                      value={citizenUsername}
                      onChange={(e) => setCitizenUsername(e.target.value)}
                      placeholder="Enter citizen username"
                    />
                  </label>
                  <label>
                    Password
                    <input
                      type="password"
                      required
                      value={citizenPassword}
                      onChange={(e) => setCitizenPassword(e.target.value)}
                      placeholder="Enter password"
                    />
                  </label>
                  {citizenLoginError && (
                    <div style={{ color: "var(--urgent-text)", fontSize: "0.9rem" }}>{citizenLoginError}</div>
                  )}
                  <button type="submit" className="btn btn-primary" style={{ padding: "11px" }}>
                    Sign In to Citizen Portal
                  </button>
                </form>
              </div>
            ) : (
              <div className="card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    marginBottom: 14,
                    padding: "10px 14px",
                    borderRadius: 10,
                    background: "var(--bg-subtle)",
                  }}
                >
                  <span style={{ fontSize: "0.88rem" }}>
                    Signed in as <strong>{citizenProfile?.name}</strong> ({citizenProfile?.email})
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 10px", fontSize: "0.82rem" }}
                    onClick={handleCitizenLogout}
                  >
                    Sign Out
                  </button>
                </div>

                <h2 style={{ marginTop: 0, marginBottom: 4 }}>{t.citizenTitle}</h2>
                <p style={{ marginTop: 0, color: "var(--text-secondary)" }}>{t.citizenSubtitle}</p>

                <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
                  <button
                    className={`btn ${citizenTab === "APPLY" ? "btn-primary" : ""}`}
                    onClick={() => { setCitizenTab("APPLY"); setSubmittedApp(null); setSubmitError(""); }}
                  >
                    {t.tabApply}
                  </button>
                  <button
                    className={`btn ${citizenTab === "TRACK" ? "btn-primary" : ""}`}
                    onClick={() => setCitizenTab("TRACK")}
                  >
                    {t.tabTrack}
                  </button>
                </div>

                {citizenTab === "APPLY" && (
                  <div>
                    {submittedApp ? (
                      <div style={{ background: "var(--ok-bg)", color: "var(--ok-text)", padding: 18, borderRadius: 12 }}>
                        <h3 style={{ marginTop: 0 }}>{t.submitSuccessTitle}</h3>
                        <p>{t.submitSuccessDesc}</p>
                        <div style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: 12 }}>
                          RD Number: {submittedApp.rd_number}
                        </div>
                        <div style={{ display: "flex", gap: 10 }}>
                          <button
                            className="btn btn-primary"
                            onClick={() => { setTrackRd(submittedApp.rd_number); setTrackedApp(submittedApp); setCitizenTab("TRACK"); }}
                          >
                            {t.tabTrack}
                          </button>
                          <button className="btn" onClick={() => navigate("DASHBOARD")}>
                            {t.ctaOfficer}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        {submitError && (
                          <div className="badge badge-urgent" style={{ display: "block", padding: "10px 12px", marginBottom: 12, borderRadius: 8 }}>
                            {submitError}
                          </div>
                        )}

                        <form onSubmit={handleCitizenSubmit} style={{ display: "grid", gap: 12 }}>
                          <div className="grid-2">
                            <label>
                              Application Mode *
                              <select
                                className="field-select"
                                value={applicationMode}
                                onChange={(e) => {
                                  setApplicationMode(e.target.value);
                                  setUploads((prev) => ({ ...prev, certDoc: null }));
                                }}
                              >
                                <option value="FIRST_TIME">First-Time Certificate (Parent&apos;s Proof Required)</option>
                                <option value="RENEWAL">Renewal Certificate (Existing Certificate Required)</option>
                              </select>
                            </label>
                            <label>
                              {t.formCertType}
                              <select
                                className="field-select"
                                value={cForm.certificate_type}
                                onChange={(e) => setCForm({ ...cForm, certificate_type: e.target.value })}
                              >
                                <option value="INCOME">INCOME (ಆದಾಯ ಪ್ರಮಾಣ ಪತ್ರ)</option>
                                <option value="CASTE">CASTE (ಜಾತಿ ಪ್ರಮಾಣ ಪತ್ರ)</option>
                                <option value="BOTH">BOTH (ಆದಾಯ ಮತ್ತು ಜಾತಿ ಎರಡೂ — e.g., OBC)</option>
                              </select>
                            </label>
                          </div>

                          <div className="grid-2">
                            <label>
                              {t.formNameEn} *
                              <input
                                type="text"
                                required
                                value={cForm.applicant_name}
                                onChange={(e) => setCForm({ ...cForm, applicant_name: e.target.value })}
                                placeholder="e.g., Suma Hegde"
                              />
                            </label>
                            <label>
                              {t.formNameKn}
                              <input
                                type="text"
                                value={cForm.applicant_name_kn}
                                onChange={(e) => setCForm({ ...cForm, applicant_name_kn: e.target.value })}
                                placeholder="ಉದಾ: ಸುಮಾ ಹೆಗಡೆ"
                              />
                            </label>
                          </div>

                          <div className="grid-2">
                            <label>
                              {t.formFather} *
                              <input
                                type="text"
                                required
                                value={cForm.father_or_spouse_name}
                                onChange={(e) => setCForm({ ...cForm, father_or_spouse_name: e.target.value })}
                              />
                            </label>
                            <label>
                              {t.formVillage} *
                              <input
                                type="text"
                                required
                                value={cForm.village_hobli}
                                onChange={(e) => setCForm({ ...cForm, village_hobli: e.target.value })}
                              />
                            </label>
                          </div>

                          <div className="grid-2">
                            <label>
                              {t.formCategory}
                              <select
                                className="field-select"
                                value={cForm.category_claimed}
                                onChange={(e) => setCForm({ ...cForm, category_claimed: e.target.value })}
                              >
                                <option value="OBC-Cat-IIA">OBC - Category IIA</option>
                                <option value="OBC-Cat-IIB">OBC - Category IIB</option>
                                <option value="OBC-Cat-IIIA">OBC - Category IIIA</option>
                                <option value="OBC-Cat-IIIB">OBC - Category IIIB</option>
                                <option value="SC">Scheduled Caste (SC)</option>
                                <option value="ST">Scheduled Tribe (ST)</option>
                                <option value="EWS">Economically Weaker Section (EWS)</option>
                              </select>
                            </label>
                            <label>
                              {t.formIncome} *
                              <input
                                type="number"
                                required
                                value={cForm.declared_income}
                                onChange={(e) => setCForm({ ...cForm, declared_income: e.target.value })}
                              />
                            </label>
                          </div>

                          {/* 1. Citizen ID / Aadhaar Details & Mandatory File Upload */}
                          <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10, display: "grid", gap: 8 }}>
                            <label>
                              {t.formAadhaar} *
                              <input
                                type="text"
                                required
                                value={cForm.aadhaar_note}
                                onChange={(e) => setCForm({ ...cForm, aadhaar_note: e.target.value })}
                                placeholder="e.g., Name matches application, resident of Yelahanka Hobli"
                              />
                            </label>
                            <label>
                              Upload Citizen Aadhaar / ID Document (PNG, JPG, WEBP, PDF) *
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.pdf"
                                onChange={(e) => handleFileUpload("idDoc", "Citizen ID / Aadhaar Proof", e.target.files?.[0])}
                              />
                            </label>
                            {uploadingField === "idDoc" && (
                              <span style={{ fontSize: "0.82rem", color: "var(--accent)" }}>Uploading ID file...</span>
                            )}
                            {uploads.idDoc && (
                              <span style={{ fontSize: "0.82rem", color: "var(--ok-text)" }}>
                                ✓ Uploaded: {uploads.idDoc.original_name}
                              </span>
                            )}
                          </div>

                          {/* 2. Income Details Document & Mandatory File Upload */}
                          <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10, display: "grid", gap: 8 }}>
                            <label>
                              Income Details Summary ({t.formRation}) *
                              <input
                                type="text"
                                required
                                value={cForm.ration_card_note}
                                onChange={(e) => setCForm({ ...cForm, ration_card_note: e.target.value })}
                                placeholder="e.g., Salary/Ration/Income proof details & annual family income"
                              />
                            </label>
                            <label>
                              Upload Income Details Document (PNG, JPG, WEBP, PDF) *
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.pdf"
                                onChange={(e) => handleFileUpload("incomeDoc", "Income Details Document", e.target.files?.[0])}
                              />
                            </label>
                            {uploadingField === "incomeDoc" && (
                              <span style={{ fontSize: "0.82rem", color: "var(--accent)" }}>Uploading income document...</span>
                            )}
                            {uploads.incomeDoc && (
                              <span style={{ fontSize: "0.82rem", color: "var(--ok-text)" }}>
                                ✓ Uploaded: {uploads.incomeDoc.original_name}
                              </span>
                            )}
                          </div>

                          {/* 3. First-Time (Parent's Certificate) or Renewal (Existing Certificate) */}
                          <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10, display: "grid", gap: 8 }}>
                            <label>
                              {certDocLabel} Summary *
                              <input
                                type="text"
                                required
                                value={cForm.caste_or_income_proof_note}
                                onChange={(e) => setCForm({ ...cForm, caste_or_income_proof_note: e.target.value })}
                                placeholder={
                                  isRenewal
                                    ? "e.g., Previous RD number, issue year, and certificate details"
                                    : "e.g., Parent's Income/Caste certificate number & category details"
                                }
                              />
                            </label>
                            <label>
                              Upload {certDocLabel} (PNG, JPG, WEBP, PDF) *
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.pdf"
                                onChange={(e) => handleFileUpload("certDoc", certDocLabel, e.target.files?.[0])}
                              />
                            </label>
                            {uploadingField === "certDoc" && (
                              <span style={{ fontSize: "0.82rem", color: "var(--accent)" }}>Uploading certificate proof...</span>
                            )}
                            {uploads.certDoc && (
                              <span style={{ fontSize: "0.82rem", color: "var(--ok-text)" }}>
                                ✓ Uploaded: {uploads.certDoc.original_name}
                              </span>
                            )}
                          </div>

                          <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ padding: "12px" }}
                            disabled={Boolean(uploadingField)}
                          >
                            {t.submitApplicationBtn}
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                )}

                {citizenTab === "TRACK" && (
                  <div>
                    <form onSubmit={handleTrackSearch} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                      <input
                        type="text"
                        value={trackRd}
                        onChange={(e) => setTrackRd(e.target.value)}
                        placeholder={t.trackPlaceholder}
                      />
                      <button type="submit" className="btn btn-primary">{t.trackBtn}</button>
                    </form>

                    <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)", marginBottom: 14 }}>
                      Sample RD Numbers to try:{" "}
                      {apps.slice(0, 3).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className="btn"
                          style={{ padding: "2px 8px", fontSize: "0.8rem", marginRight: 6 }}
                          onClick={() => { setTrackRd(a.rd_number); setTrackedApp(a); }}
                        >
                          {a.rd_number} ({a.status})
                        </button>
                      ))}
                    </div>

                    {trackedApp === "NOT_FOUND" && (
                      <div className="badge badge-urgent">RD Number not found. Check and try again.</div>
                    )}

                    {trackedApp && trackedApp !== "NOT_FOUND" && (
                      <div style={{ background: "var(--bg-subtle)", padding: 16, borderRadius: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                          <strong>{trackedApp.applicant_name} ({trackedApp.rd_number})</strong>
                          <span className="badge badge-info">{t.statusLabels[trackedApp.status]}</span>
                        </div>
                        <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                          Step {trackedApp.current_step} of 4 • {trackedApp.certificate_type} ({trackedApp.category_claimed})
                        </p>
                        {trackedApp.decision_remarks && (
                          <div style={{ background: "var(--warn-bg)", color: "var(--warn-text)", padding: 10, borderRadius: 8, marginBottom: 12 }}>
                            <strong>Officer Remarks:</strong> {trackedApp.decision_remarks}
                          </div>
                        )}
                                                {trackedApp.status === "APPROVED" && (
                          <div style={{ border: "1px solid #16a34a", borderRadius: 10, padding: 14, marginTop: 12, marginBottom: 12 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                              <div>
                                <strong>Certificate Approval &amp; Collection Receipt</strong>
                                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                                  RD Number: <strong>{trackedApp.rd_number}</strong> • Status: APPROVED
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 8 }}>
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={() => {
                                    const receiptLines = [
                                      "JANASEVA SAHAYAK - CERTIFICATE COLLECTION RECEIPT",
                                      "--------------------------------------------------",
                                      `RD Number: ${trackedApp.rd_number}`,
                                      `Applicant Name: ${trackedApp.applicant_name}`,
                                      `Certificate Type: ${trackedApp.certificate_type} (${trackedApp.category_claimed})`,
                                      `Respective Collection Office: Nadakacheri / Revenue Office - ${trackedApp.village_hobli}`,
                                      `Officer Remarks: ${trackedApp.decision_remarks || "Approved for issuance."}`,
                                      "Instructions: Please collect your certificate from the respective location above using your RD Number.",
                                    ].join("\n");
                                    const blob = new Blob([receiptLines], { type: "text/plain;charset=utf-8" });
                                    const url = URL.createObjectURL(blob);
                                    const link = document.createElement("a");
                                    link.href = url;
                                    link.download = `${trackedApp.rd_number}_receipt.txt`;
                                    link.click();
                                    URL.revokeObjectURL(url);
                                  }}
                                >
                                  Download Receipt
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  onClick={() => window.print()}
                                >
                                  Print / Save PDF
                                </button>
                              </div>
                            </div>

                            <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: "var(--bg-secondary, rgba(0,0,0,0.03))" }}>
                              <div style={{ fontSize: "0.8rem", marginBottom: 4 }}>
                                Sample RD Reference Strip: <strong>{trackedApp.rd_number}</strong>
                              </div>
                              <div style={{ fontFamily: "monospace", letterSpacing: 3, fontSize: "1.1rem" }}>
                                ||| | || ||| | |||| || | ||| || |||| | |||
                              </div>
                              <p style={{ marginTop: 8, marginBottom: 0, fontSize: "0.88rem" }}>
                                Certificate details are verified. Please collect your certificate from the respective office in{" "}
                                <strong>{trackedApp.village_hobli}</strong> with RD Number <strong>{trackedApp.rd_number}</strong>.
                              </p>
                            </div>
                          </div>
                        )}
                        {trackedApp.status === "RETURNED" && (
                          <form onSubmit={handleCitizenResubmit} style={{ marginTop: 12, display: "grid", gap: 8 }}>
                            <strong>{t.resubmitTitle}</strong>
                            <input
                              type="text"
                              required
                              value={resubmitDocType}
                              onChange={(e) => setResubmitDocType(e.target.value)}
                              placeholder={t.resubmitDocType}
                            />
                            <input
                              type="text"
                              required
                              value={resubmitDocText}
                              onChange={(e) => setResubmitDocText(e.target.value)}
                              placeholder={t.resubmitDocText}
                            />
                            <button type="submit" className="btn btn-primary">{t.resubmitBtn}</button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== ROUTE: /dashboard (OFFICER SIGN-IN OR QUEUE) ==================== */}
        {(page === "DASHBOARD" || (page === "DETAIL" && !user)) && !user && (
          <div style={{ maxWidth: 460, margin: "32px auto" }}>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>{t.loginTitle}</h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>{t.loginDesc}</p>

              <div style={{ display: "grid", gap: 8, marginBottom: 18 }}>
                <button className="btn btn-primary" onClick={() => handleLogin(null, "va_yelahanka", "va123")}>
                  {t.quickLoginVA}
                </button>
                <button className="btn" onClick={() => handleLogin(null, "ri_bengaluru", "ri123")}>
                  {t.quickLoginRI}
                </button>
              </div>

              <form onSubmit={handleLogin} style={{ display: "grid", gap: 10 }}>
                <label>
                  {t.username}
                  <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} />
                </label>
                <label>
                  {t.password}
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                {loginError && <div style={{ color: "var(--urgent-text)" }}>{loginError}</div>}
                <button type="submit" className="btn btn-primary">{t.signIn}</button>
              </form>
            </div>
          </div>
        )}

        {page === "DASHBOARD" && user && (
          <div>
            <div className="grid-4" style={{ marginBottom: 20 }}>
              <div className="kpi-card">
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{t.kpiPending}</div>
                <div className="kpi-value" style={{ color: "var(--accent)" }}>{activeCount}</div>
              </div>
              <div className="kpi-card">
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{t.kpiUrgent}</div>
                <div className="kpi-value" style={{ color: "var(--urgent-text)" }}>{urgentCount}</div>
              </div>
              <div className="kpi-card">
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{t.kpiFlagged}</div>
                <div className="kpi-value" style={{ color: "var(--warn-text)" }}>{flaggedCount}</div>
              </div>
              <div className="kpi-card">
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{t.kpiReturned}</div>
                <div className="kpi-value">{returnedCount}</div>
              </div>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
                <div>
                  <h2 style={{ margin: 0 }}>{t.queueTitle}</h2>
                  <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                    {t.queueSubtitle} • <strong>{user.name} ({user.role})</strong>
                  </div>
                </div>
                <div style={{ minWidth: 280 }}>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                  />
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                {[
                  ["ALL", t.filterAll],
                  ["URGENT", t.filterUrgent],
                  ["FLAGGED", t.filterFlagged],
                  ["RETURNED", t.filterReturned],
                  ["COMPLETED", t.filterCompleted],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    className={`btn ${filterBy === key ? "btn-primary" : ""}`}
                    onClick={() => setFilterBy(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {visibleApps.map((item) => (
                <div key={item.id} className="queue-row" onClick={() => openCaseDetail(item, lang)}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "1.04rem" }}>
                        {lang === "kn" ? item.applicant_name_kn : item.applicant_name}
                      </strong>
                      <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        ({item.rd_number})
                      </span>
                      <span className="badge badge-info">Step {item.current_step}/4</span>
                    </div>
                    <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)", marginTop: 4 }}>
                      {item.certificate_type} • {item.category_claimed} • ₹{item.declared_income.toLocaleString("en-IN")} •{" "}
                      {lang === "kn" ? item.village_hobli_kn : item.village_hobli}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className={`badge ${item.status === "APPROVED" ? "badge-ok" : item.status === "RETURNED" || item.status === "REJECTED" ? "badge-urgent" : "badge-info"}`}>
                      {t.statusLabels[item.status] || item.status}
                    </span>
                    {item.status !== "APPROVED" && item.status !== "REJECTED" && (
                      <span className={`badge ${item.days_remaining <= 2 ? "badge-urgent" : "badge-warn"}`}>
                        {item.days_remaining} {t.daysLeft}
                      </span>
                    )}
                    {item.has_ai_flag === 1 && <span className="badge badge-warn">{t.aiAlertBadge}</span>}
                    <button className="btn btn-primary" style={{ padding: "6px 12px" }}>
                      {t.openCaseBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== ROUTE: /case/:id (CASE DETAIL WORKSPACE) ==================== */}
        {page === "DETAIL" && user && selectedApp && (
          <div>
            <div style={{ marginBottom: 14 }}>
              <button className="btn" onClick={() => navigate("DASHBOARD")}>
                {t.backToQueueBtn}
              </button>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0 }}>
                    {lang === "kn" ? selectedApp.applicant_name_kn : selectedApp.applicant_name}
                  </h2>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                    {t.rdNumber}: <strong>{selectedApp.rd_number}</strong> •{" "}
                    {lang === "kn" ? selectedApp.village_hobli_kn : selectedApp.village_hobli}
                  </div>
                </div>
                <span className="badge badge-info" style={{ fontSize: "0.92rem", padding: "6px 14px", alignSelf: "center" }}>
                  {t.statusLabels[selectedApp.status]}
                </span>
              </div>

              <div className="stepper">
                {[
                  [1, t.step1],
                  [2, t.step2],
                  [3, t.step3],
                  [4, t.step4],
                ].map(([stepNum, label]) => {
                  const cls =
                    selectedApp.status === "APPROVED" || stepNum < selectedApp.current_step
                      ? "step-pill done"
                      : stepNum === selectedApp.current_step
                      ? "step-pill current"
                      : "step-pill";
                  return (
                    <div key={stepNum} className={cls}>
                      {label}
                    </div>
                  );
                })}
              </div>

              <div className="grid-2">
                <div>
                  <h4>{t.applicantDetails}</h4>
                  <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10, fontSize: "0.92rem" }}>
                    <div><strong>{t.certType}:</strong> {selectedApp.certificate_type}</div>
                    <div><strong>{t.category}:</strong> {selectedApp.category_claimed}</div>
                    <div><strong>{t.annualIncome}:</strong> ₹{selectedApp.declared_income.toLocaleString("en-IN")}</div>
                    <div><strong>Sakala Due:</strong> {selectedApp.sakala_due_date}</div>
                  </div>

                  {/* Officer Document Mini Preview + Fullscreen Trigger */}
                  <h4>{t.submittedDocs}</h4>
                  <div style={{ display: "grid", gap: 10 }}>
                    {(selectedApp.documents || []).map((doc, idx) => {
                      const fullUrl = resolveDocUrl(doc.file_url);
                      const isPdf =
                        doc.mime_type?.includes("pdf") || fullUrl.toLowerCase().endsWith(".pdf");

                      return (
                        <div
                          key={idx}
                          style={{
                            background: "var(--bg-subtle)",
                            padding: 12,
                            borderRadius: 10,
                            fontSize: "0.88rem",
                            border: "1px solid var(--border-color, rgba(148,163,184,0.25))",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <strong>{doc.doc_type}</strong>
                            {fullUrl && (
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                                onClick={() => setFullscreenDoc({ ...doc, resolvedUrl: fullUrl, isPdf })}
                              >
                                ⛶ Fullscreen
                              </button>
                            )}
                          </div>

                          {doc.extracted_text && (
                            <div style={{ color: "var(--text-secondary)", marginTop: 4 }}>{doc.extracted_text}</div>
                          )}

                          {fullUrl && (
                            <div style={{ marginTop: 8 }}>
                              {isPdf ? (
                                <iframe
                                  src={fullUrl}
                                  title={doc.doc_type}
                                  style={{ width: "100%", height: 140, border: 0, borderRadius: 8 }}
                                />
                              ) : (
                                <img
                                  src={fullUrl}
                                  alt={doc.doc_type}
                                  onClick={() => setFullscreenDoc({ ...doc, resolvedUrl: fullUrl, isPdf })}
                                  style={{
                                    width: "100%",
                                    maxHeight: 140,
                                    objectFit: "cover",
                                    borderRadius: 8,
                                    cursor: "zoom-in",
                                  }}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <h4>{t.fieldNotesLabel}</h4>
                  <textarea
                    rows={3}
                    value={fieldNotes}
                    onChange={(e) => setFieldNotes(e.target.value)}
                    placeholder={t.fieldNotesPlaceholder}
                  />
                </div>

                <div>
                  <div style={{ border: "1px solid var(--accent)", borderRadius: 12, padding: 16, background: "var(--bg-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ color: "var(--accent)", fontSize: "1.02rem" }}>{t.aiPanelTitle}</strong>
                      <button className="btn btn-primary" onClick={handleRunAI} disabled={aiLoading}>
                        {aiLoading ? t.runningAi : t.runAiBtn}
                      </button>
                    </div>
                    <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: 10 }}>
                      {t.aiPanelNote}
                    </p>

                    {aiResult && (
                      <div style={{ display: "grid", gap: 10, fontSize: "0.9rem" }}>
                        <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                          Engine: <strong>{aiResult.provider}</strong>
                        </div>
                        <div style={{ background: "var(--bg-surface)", padding: 12, borderRadius: 8 }}>
                          {aiResult.summary}
                        </div>

                        {aiResult.flags?.length > 0 && (
                          <div style={{ background: "var(--warn-bg)", color: "var(--warn-text)", padding: 12, borderRadius: 8 }}>
                            <strong>{t.aiFlagsTitle}:</strong>
                            <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                              {aiResult.flags.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
                          </div>
                        )}

                        {aiResult.checklist?.length > 0 && (
                          <div>
                            <strong>{t.aiChecklistTitle}:</strong>
                            <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                              {aiResult.checklist.map((c, i) => <li key={i}>{c}</li>)}
                            </ul>
                          </div>
                        )}

                        {aiResult.draft_notice && (
                          <div style={{ background: "var(--bg-surface)", padding: 12, borderRadius: 8 }}>
                            <strong>{t.aiDraftTitle}:</strong>
                            <p style={{ margin: "6px 0" }}>{aiResult.draft_notice}</p>
                            <button
                              className="btn"
                              style={{ fontSize: "0.82rem" }}
                              onClick={() => setDecisionRemarks(aiResult.draft_notice)}
                            >
                              {t.useDraftBtn}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {selectedApp.status !== "APPROVED" && selectedApp.status !== "REJECTED" && (
                    <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                      {selectedApp.current_step < 4 && (
                        <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10 }}>
                          <input
                            type="text"
                            value={stepNotes}
                            onChange={(e) => setStepNotes(e.target.value)}
                            placeholder={t.stepNotesPlaceholder}
                            style={{ marginBottom: 8 }}
                          />
                          <button className="btn btn-primary" onClick={handleAdvanceStep}>
                            {t.advanceStepBtn}
                          </button>
                        </div>
                      )}

                      <div style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 10 }}>
                        <strong>{t.decisionSectionTitle}</strong>
                        <textarea
                          rows={2}
                          style={{ margin: "8px 0" }}
                          value={decisionRemarks}
                          onChange={(e) => setDecisionRemarks(e.target.value)}
                          placeholder={t.decisionRemarksPlaceholder}
                        />
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          <button className="btn btn-approve" onClick={() => handleDecision("APPROVED")}>
                            {t.btnApprove}
                          </button>
                          <button className="btn btn-return" onClick={() => handleDecision("RETURNED")}>
                            {t.btnReturn}
                          </button>
                          <button className="btn btn-reject" onClick={() => handleDecision("REJECTED")}>
                            {t.btnReject}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: 24 }}>
                <h4>{t.historyTitle}</h4>
                <div style={{ display: "grid", gap: 8 }}>
                  {(selectedApp.logs || []).map((log) => (
                    <div
                      key={log.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        borderLeft: "4px solid var(--accent)",
                        background: "var(--bg-subtle)",
                        fontSize: "0.88rem",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                        <strong>
                          {log.action} • {log.officer_name || log.actor_name} ({log.officer_role || log.actor_role})
                        </strong>
                        <span style={{ color: "var(--text-secondary)" }}>
                          Step {log.from_step} → {log.to_step} ({log.to_status})
                        </span>
                      </div>
                      {log.notes && <div style={{ marginTop: 4 }}>{log.notes}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fullscreen Document Viewer Modal */}
      {fullscreenDoc && (
        <div
          onClick={() => setFullscreenDoc(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.9)",
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              color: "#ffffff",
              marginBottom: 12,
            }}
          >
            <strong>{fullscreenDoc.doc_type}</strong>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setFullscreenDoc(null)}
            >
              ✕ Close Fullscreen
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "auto",
            }}
          >
            {fullscreenDoc.isPdf ? (
              <iframe
                src={fullscreenDoc.resolvedUrl}
                title={fullscreenDoc.doc_type}
                style={{ width: "100%", height: "100%", border: 0, borderRadius: 10, background: "#ffffff" }}
              />
            ) : (
              <img
                src={fullscreenDoc.resolvedUrl}
                alt={fullscreenDoc.doc_type}
                style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 10 }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
