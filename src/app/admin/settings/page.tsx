"use client";

import React, { useEffect, useState } from "react";
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Facebook,
  Instagram,
  Save,
  CheckCircle2,
  AlertCircle,
  Settings,
  QrCode,
  Upload,
  Trash2,
  Send,
} from "lucide-react";
import { AdminGuard } from "@/components/AdminGuard";
import { GoogleSheetSyncCard } from "@/components/GoogleSheetSyncCard";
import { apiFetch } from "@/lib/api";
import { INSTITUTE_INFO } from "@/lib/constants";

function AdminSettingsContent() {
  const [form, setForm] = useState({
    helpline: INSTITUTE_INFO.helpline,
    email: INSTITUTE_INFO.email,
    admissionsEmail: INSTITUTE_INFO.admissionsEmail,
    address: INSTITUTE_INFO.address,
    officeHours: INSTITUTE_INFO.officeHours,
    facebook: INSTITUTE_INFO.facebook,
    instagram: INSTITUTE_INFO.instagram,
    adminPaymentQrUrl: "",
    adminUpiId: "",
    adminBankName: "",
    adminAccountHolder: "",
    adminAccountNumber: "",
    adminIfscCode: "",
    directorStampUrl: "",
    directorSignUrl: "",
    controllerSignUrl: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Hostinger SMTP Payment Receipt Email State
  const [smtpForm, setSmtpForm] = useState({
    host: "smtp.hostinger.com",
    port: "465",
    user: "info@empireskillsindia.com",
    fromName: "Empire Skills India",
    password: "",
    isEnabled: true,
    hasPassword: false,
  });
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [smtpMsg, setSmtpMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  async function handleSaveSmtp(e: React.FormEvent) {
    e.preventDefault();
    setSavingSmtp(true);
    setSmtpMsg(null);
    try {
      const res = await apiFetch("/email-settings.php?action=save", {
        method: "POST",
        body: JSON.stringify({
          host: smtpForm.host,
          port: Number(smtpForm.port) || 465,
          user: smtpForm.user,
          fromName: smtpForm.fromName,
          password: smtpForm.password,
          isEnabled: smtpForm.isEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmtpMsg({ type: "err", text: data.error || "Failed to save email settings." });
      } else {
        setSmtpForm((prev) => ({
          ...prev,
          password: "",
          hasPassword: Boolean(data.smtp?.hasPassword),
        }));
        setSmtpMsg({
          type: "ok",
          text: "Hostinger SMTP settings saved securely! Now send a test email below to verify.",
        });
      }
    } catch {
      setSmtpMsg({ type: "err", text: "Network error while saving SMTP settings." });
    } finally {
      setSavingSmtp(false);
    }
  }

  async function handleSendTestEmail() {
    if (!testEmail.trim()) {
      setSmtpMsg({ type: "err", text: "Please enter a recipient email address to send a test mail." });
      return;
    }
    setSendingTest(true);
    setSmtpMsg(null);
    try {
      const res = await apiFetch("/email-settings.php?action=test", {
        method: "POST",
        body: JSON.stringify({ testEmail: testEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmtpMsg({ type: "err", text: data.error || "Failed to send test email." });
      } else {
        setSmtpMsg({ type: "ok", text: data.message || `Test email sent to ${testEmail}!` });
      }
    } catch {
      setSmtpMsg({ type: "err", text: "Network error while sending test email." });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleResetAllData(e: React.FormEvent) {
    e.preventDefault();
    if (resetConfirm.trim().toUpperCase() !== "DELETE ALL") {
      setResetMsg({ type: "err", text: 'Please type "DELETE ALL" exactly to confirm.' });
      return;
    }
    if (
      !confirm(
        "Are you 100% sure? This will permanently delete ALL enrolled students, admission applications, student fee receipts, and franchise/admin payment entries."
      )
    ) {
      return;
    }
    setResetBusy(true);
    setResetMsg(null);
    try {
      const res = await apiFetch("/reset-data.php", {
        method: "POST",
        body: JSON.stringify({ confirmText: resetConfirm.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetMsg({ type: "err", text: data.error || "Failed to reset data." });
      } else {
        const d = data.deleted || {};
        setResetConfirm("");
        setResetMsg({
          type: "ok",
          text: `Cleared! Deleted ${d.studentsAndAdmissions ?? 0} students/admissions, ${d.studentFeeSubmissions ?? 0} student fee receipts, and ${d.franchiseRoyaltyRequests ?? 0} franchise royalty payment requests. (Franchise centers, courses, gallery & settings are safe.)`,
        });
      }
    } catch {
      setResetMsg({ type: "err", text: "Network error while resetting data." });
    } finally {
      setResetBusy(false);
    }
  }

  useEffect(() => {
    Promise.all([
      apiFetch(`/site-settings.php?_t=${Date.now()}`).then((r) => (r.ok ? r.json() : null)),
      apiFetch(`/email-settings.php?_t=${Date.now()}`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([d, eData]) => {
        if (d?.settings) {
          setForm((prev) => ({ ...prev, ...d.settings }));
        }
        if (eData?.smtp) {
          setSmtpForm((prev) => ({
            ...prev,
            host: eData.smtp.host || prev.host,
            port: String(eData.smtp.port || 465),
            user: eData.smtp.user || prev.user,
            fromName: eData.smtp.fromName || prev.fromName,
            isEnabled: Boolean(eData.smtp.isEnabled),
            hasPassword: Boolean(eData.smtp.hasPassword),
          }));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await apiFetch("/site-settings.php", {
        method: "POST",
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "Failed to save contact details." });
      } else {
        setStatus({
          type: "ok",
          text: "Contact details & social links updated! Changes are now live on Header, Footer, and Contact Page.",
        });
      }
    } catch {
      setStatus({ type: "err", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0B3D62] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#F07228]" />
          Contact Details &amp; Social Links
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Update helpline phone numbers, email addresses, campus address, office hours, and
          Facebook / Instagram links across the entire public website.
        </p>
      </div>

      {status && (
        <div
          className={`p-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            status.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {status.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          Loading current contact settings...
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 border-t-4 border-t-[#0B3D62] rounded-xl p-6 shadow-sm space-y-5"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#D65B14]" />
              Official Helpline Phone Numbers *
            </label>
            <input
              type="text"
              required
              value={form.helpline}
              onChange={(e) => setForm({ ...form, helpline: e.target.value })}
              placeholder="7560001910 / 9882269009 / 01905356777"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#135589]" />
                General Email *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#135589]" />
                Admissions Email *
              </label>
              <input
                type="email"
                required
                value={form.admissionsEmail}
                onChange={(e) => setForm({ ...form, admissionsEmail: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#D65B14]" />
              Campus / Head Office Address *
            </label>
            <textarea
              rows={2}
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-700" />
              Office Hours
            </label>
            <input
              type="text"
              value={form.officeHours}
              onChange={(e) => setForm({ ...form, officeHours: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Facebook className="w-3.5 h-3.5 text-[#1877F2]" />
                Facebook Page URL
              </label>
              <input
                type="url"
                value={form.facebook}
                onChange={(e) => setForm({ ...form, facebook: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Instagram className="w-3.5 h-3.5 text-[#E4405F]" />
                Instagram Profile URL
              </label>
              <input
                type="url"
                value={form.instagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#135589]"
              />
            </div>
          </div>

          {/* Main Admin Payment QR & Bank Details (Shown to Franchises when forwarding ₹500) */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B3D62] uppercase tracking-wide flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-[#F07228]" />
                Main Admin Payment QR &amp; Bank Details (For Franchise ₹500 + 15% Settlement)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Franchise Centres will see this QR Code &amp; Bank Account when paying ₹500 to
                forward a student application to Main Admin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-bold text-[#0B3D62]">
                <Upload className="w-4 h-4" />
                Upload Main Admin Payment QR
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setForm((prev) => ({
                          ...prev,
                          adminPaymentQrUrl: reader.result as string,
                        }));
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="hidden"
                />
              </label>
              {form.adminPaymentQrUrl && (
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.adminPaymentQrUrl}
                    alt="Admin Payment QR"
                    className="w-16 h-16 object-contain border border-slate-300 rounded bg-white p-0.5"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, adminPaymentQrUrl: "" })}
                    className="text-xs font-bold text-red-600 hover:underline"
                  >
                    Remove QR
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Main Admin UPI ID
                </label>
                <input
                  type="text"
                  value={form.adminUpiId}
                  onChange={(e) => setForm({ ...form, adminUpiId: e.target.value })}
                  placeholder="e.g., empireskills@sbi"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={form.adminBankName}
                  onChange={(e) => setForm({ ...form, adminBankName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={form.adminAccountHolder}
                  onChange={(e) => setForm({ ...form, adminAccountHolder: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={form.adminAccountNumber}
                  onChange={(e) => setForm({ ...form, adminAccountNumber: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={form.adminIfscCode}
                  onChange={(e) =>
                    setForm({ ...form, adminIfscCode: e.target.value.toUpperCase() })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg uppercase"
                />
              </div>
            </div>
          </div>

          {/* Diploma & Marksheet: Director Stamp & Signature (Bottom-Right above Director) */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B3D62] uppercase tracking-wide flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-[#F07228]" />
                Diploma &amp; Marksheet — Official Stamp &amp; Signatures
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload Official Stamp, Director Signature (Bottom-Right: <strong>pehle Stamp, uske
                niche Signature, phir &ldquo;Director&rdquo;</strong>) aur Controller of Examination
                Signature (Bottom-Left: <strong>&ldquo;Controller of Examination&rdquo;</strong> ke
                just upar).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
              {/* 1. Official Stamp Upload */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#0B3D62]">1. Official Stamp (Top)</p>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer text-xs font-bold text-[#0B3D62]">
                  <Upload className="w-3.5 h-3.5" />
                  {form.directorStampUrl ? "Change Stamp" : "Upload Stamp"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        alert("Stamp image must be under 2 MB.");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setForm((prev) => ({ ...prev, directorStampUrl: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
                {form.directorStampUrl ? (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.directorStampUrl}
                      alt="Director Stamp"
                      className="h-14 w-auto object-contain border border-slate-200 rounded bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, directorStampUrl: "" })}
                      className="text-xs font-bold text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">No stamp uploaded yet.</p>
                )}
              </div>

              {/* 2. Director Signature Upload */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#0B3D62]">2. Director Signature (Below Stamp)</p>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer text-xs font-bold text-[#0B3D62]">
                  <Upload className="w-3.5 h-3.5" />
                  {form.directorSignUrl ? "Change Signature" : "Upload Signature"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        alert("Signature image must be under 2 MB.");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setForm((prev) => ({ ...prev, directorSignUrl: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
                {form.directorSignUrl ? (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.directorSignUrl}
                      alt="Director Signature"
                      className="h-12 w-auto object-contain border border-slate-200 rounded bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, directorSignUrl: "" })}
                      className="text-xs font-bold text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">No signature uploaded yet.</p>
                )}
              </div>

              {/* 3. Controller of Examination Signature Upload */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#0B3D62]">3. Controller of Exam Sign (Left)</p>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer text-xs font-bold text-[#0B3D62]">
                  <Upload className="w-3.5 h-3.5" />
                  {form.controllerSignUrl ? "Change Sign" : "Upload Sign"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        alert("Signature image must be under 2 MB.");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setForm((prev) => ({ ...prev, controllerSignUrl: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
                {form.controllerSignUrl ? (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.controllerSignUrl}
                      alt="Controller of Examination Signature"
                      className="h-12 w-auto object-contain border border-slate-200 rounded bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, controllerSignUrl: "" })}
                      className="text-xs font-bold text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">No signature uploaded yet.</p>
                )}
              </div>

              {/* 4. Live Preview of Certificate Footer Signatures */}
              <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3.5 flex flex-col justify-between min-h-[135px] text-center">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  Live Certificate Preview
                </span>
                <div className="flex items-end justify-between gap-2 pt-2">
                  <div className="flex flex-col items-center">
                    {form.controllerSignUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.controllerSignUrl}
                        alt="Controller Sign Preview"
                        className="h-8 w-auto object-contain mix-blend-multiply"
                      />
                    )}
                    <p className="text-[10px] font-bold text-slate-800 mt-0.5 leading-tight">
                      Controller of Exam
                    </p>
                  </div>
                  <div className="flex flex-col items-center">
                    {form.directorStampUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.directorStampUrl}
                        alt="Stamp Preview"
                        className="h-12 w-auto object-contain mix-blend-multiply"
                      />
                    )}
                    {form.directorSignUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.directorSignUrl}
                        alt="Sign Preview"
                        className="h-8 w-auto object-contain mix-blend-multiply mt-0.5"
                      />
                    )}
                    <p className="text-[10px] font-bold text-slate-800 mt-0.5">Director</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Contact Details"}
            </button>
          </div>
        </form>
      )}

      {/* Automatic Payment Receipt Email (Hostinger SMTP) */}
      <form
        onSubmit={handleSaveSmtp}
        className="bg-white border-2 border-sky-200 rounded-xl p-6 space-y-4 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0B3D62] flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#F07228]" />
              Automatic Payment Receipt Emails (Hostinger SMTP)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically sends official HTML payment receipts from{" "}
              <strong>info@empireskillsindia.com</strong> to Main Centre students and Franchise
              partners when payments are approved or recorded.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B3D62] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={smtpForm.isEnabled}
              onChange={(e) => setSmtpForm({ ...smtpForm, isEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#F07228]"
            />
            Enable Auto Receipts
          </label>
        </div>

        {smtpMsg && (
          <div
            className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
              smtpMsg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-700 border border-red-200"
            }`}
          >
            {smtpMsg.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {smtpMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">SMTP Host</label>
            <input
              type="text"
              required
              value={smtpForm.host}
              onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
              placeholder="smtp.hostinger.com"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">SMTP Port (SSL)</label>
            <input
              type="number"
              required
              value={smtpForm.port}
              onChange={(e) => setSmtpForm({ ...smtpForm, port: e.target.value })}
              placeholder="465"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Sender Email ID</label>
            <input
              type="email"
              required
              value={smtpForm.user}
              onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
              placeholder="info@empireskillsindia.com"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Sender Display Name</label>
            <input
              type="text"
              required
              value={smtpForm.fromName}
              onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })}
              placeholder="Empire Skills India"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
              <span>Hostinger Email Password ({smtpForm.user})</span>
              {smtpForm.hasPassword && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  ✓ Password Saved Securely
                </span>
              )}
            </label>
            <input
              type="password"
              value={smtpForm.password}
              onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })}
              placeholder={
                smtpForm.hasPassword
                  ? "Leave blank to keep existing saved password, or enter new password"
                  : "Enter password for info@empireskillsindia.com"
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <div className="flex items-center gap-2 flex-1">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Enter email to send test receipt..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              disabled={sendingTest}
              onClick={handleSendTestEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold shrink-0 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTest ? "Sending..." : "Send Test Email"}
            </button>
          </div>
          <button
            type="submit"
            disabled={savingSmtp}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingSmtp ? "Saving..." : "Save Email Settings"}
          </button>
        </div>
      </form>

      {/* Live Google Sheets Sync (Master — Separate Tab Per Franchise) */}
      <GoogleSheetSyncCard scope="admin" />

      {/* Danger Zone: Clear All Test Students & Payment Entries */}
      <form
        onSubmit={handleResetAllData}
        className="bg-red-50/70 border-2 border-red-200 rounded-xl p-6 space-y-4 shadow-sm"
      >
        <div>
          <h2 className="text-base font-extrabold text-red-800 flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-600" />
            Reset All Students, Payments &amp; Issued Certificates
          </h2>
          <p className="text-xs text-red-700 mt-1 leading-relaxed">
            Permanently deletes <strong>all enrolled students, admission applications, issued certificates, student fee receipts, and franchise/admin payment entries</strong> so you can start completely fresh. Your Study Centres (Franchises), Courses, Notices, Gallery, Team, Reviews &amp; Settings will NOT be affected.
          </p>
        </div>

        {resetMsg && (
          <div
            className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
              resetMsg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-100 text-red-800 border border-red-300"
            }`}
          >
            {resetMsg.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {resetMsg.text}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="text"
            value={resetConfirm}
            onChange={(e) => setResetConfirm(e.target.value)}
            placeholder='Type "DELETE ALL" to confirm'
            className="flex-1 px-3.5 py-2 text-sm border border-red-300 rounded-lg bg-white font-mono"
          />
          <button
            type="submit"
            disabled={resetBusy || resetConfirm.trim().toUpperCase() !== "DELETE ALL"}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {resetBusy ? "Deleting..." : "Delete All Students, Payments & Certificates"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <AdminGuard>
      <AdminSettingsContent />
    </AdminGuard>
  );
}
