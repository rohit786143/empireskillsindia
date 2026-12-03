"use client";

import React, { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Save,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EMPIRE_GOOGLE_APPS_SCRIPT } from "@/lib/googleSheetsScript";

interface SheetConfig {
  webhookUrl: string;
  isEnabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export function GoogleSheetSyncCard({
  scope,
  isMainCenter = false,
  compact = false,
}: {
  scope: "admin" | "franchise";
  isMainCenter?: boolean;
  compact?: boolean;
}) {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch(`/sheets-sync.php?scope=${scope}&_t=${Date.now()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const cfg: SheetConfig | undefined = d?.config;
        if (cfg) {
          setWebhookUrl(cfg.webhookUrl || "");
          setIsEnabled(cfg.isEnabled !== false);
          setLastSyncedAt(cfg.lastSyncedAt || null);
          setLastError(cfg.lastError || null);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch(`/sheets-sync.php?scope=${scope}&action=save`, {
        method: "POST",
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          isEnabled,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data?.config) {
          setWebhookUrl(data.config.webhookUrl || "");
          setIsEnabled(data.config.isEnabled !== false);
          setLastSyncedAt(data.config.lastSyncedAt || null);
          setLastError(data.config.lastError || null);
        }
        setMsg({
          type: "ok",
          text:
            data.message ||
            "Google Sheet URL saved! Ab 'Sync All Data Now' par click karke poora data sync kar lein.",
        });
      } else {
        setMsg({ type: "err", text: data?.error || "Failed to save Google Sheet settings." });
      }
    } catch {
      setMsg({ type: "err", text: "Network error while saving Google Sheet settings." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    if (!webhookUrl.trim()) {
      setMsg({ type: "err", text: "Pehle Google Apps Script Web App URL paste karke Save karein." });
      return;
    }
    setSyncing(true);
    setMsg(null);
    try {
      // Save latest URL first if user edited it
      const saveRes = await apiFetch(`/sheets-sync.php?scope=${scope}&action=save`, {
        method: "POST",
        body: JSON.stringify({ webhookUrl: webhookUrl.trim(), isEnabled }),
      });
      if (!saveRes.ok) {
        const sd = await saveRes.json();
        setMsg({ type: "err", text: sd?.error || "Invalid Webhook URL." });
        return;
      }

      const res = await apiFetch(`/sheets-sync.php?scope=${scope}&action=sync`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data?.config) {
          setLastSyncedAt(data.config.lastSyncedAt || null);
          setLastError(null);
        }
        setMsg({
          type: "ok",
          text: data.message || "All data synced to Google Sheet successfully!",
        });
      } else {
        setLastError(data?.error || "Sync failed");
        setMsg({ type: "err", text: data?.error || "Failed to sync with Google Sheet." });
      }
    } catch {
      setMsg({ type: "err", text: "Network error while syncing Google Sheet." });
    } finally {
      setSyncing(false);
    }
  }

  async function handleCopyScript() {
    try {
      await navigator.clipboard.writeText(EMPIRE_GOOGLE_APPS_SCRIPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert("Copy failed — please select the script text manually.");
    }
  }

  return (
    <div
      className={
        compact
          ? "space-y-4 text-xs"
          : "bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-sm"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#0B3D62] flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
            {scope === "admin"
              ? "Live Google Sheets Sync (Master — Franchise-Wise Tabs)"
              : "Live Google Sheet Sync (Real-Time Auto-Update)"}
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {scope === "admin" ? (
              <>
                Connect your Master Google Sheet — har Franchise Centre ka{" "}
                <strong>alag tab (page)</strong> automatically banega aur real-time update hoga.{" "}
                <strong>Main Centre</strong> tab mein student fee status update hoga, aur{" "}
                <strong>Partner Franchise</strong> tabs mein Admin Share (₹500 + 15%) hisab live
                update hoga.
              </>
            ) : isMainCenter ? (
              <>
                Connect your Google Sheet — aapke Main Centre ke sabhi{" "}
                <strong>Students, Admission Status &amp; Fee Payments</strong> live{" "}
                <code>Students &amp; Fees</code> tab mein real-time update hote rahenge.
              </>
            ) : (
              <>
                Connect your Google Sheet — aapke center ka data <strong>2 alag tabs</strong> mein
                real-time update hoga: Tab 1 (<strong>Students &amp; Fees</strong>) mein student ka
                admission &amp; fee status, aur Tab 2 (<strong>Admin Royalty Ledger</strong>) mein
                Main Admin ke saath student-wise hisab (₹500 + 15%).
              </>
            )}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="w-4 h-4 accent-emerald-600"
          />
          Auto-Sync Enabled
        </label>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {lastError && !msg && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Last sync warning: {lastError}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="text-xs font-bold text-slate-700">
              Google Apps Script Web App URL *
            </label>
            {lastSyncedAt && (
              <span className="text-[11px] text-emerald-700 font-semibold">
                ✓ Last synced: {lastSyncedAt}
              </span>
            )}
          </div>
          <input
            type="url"
            disabled={loading}
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#135589] hover:text-[#0B3D62]"
          >
            {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showGuide ? "Hide Setup Guide & Script" : "2-Minute Setup Guide + Copy Apps Script"}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold shadow-sm disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save URL"}
            </button>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncing || loading || !webhookUrl.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync All Data Now"}
            </button>
          </div>
        </div>
      </form>

      {showGuide && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
          <div className="font-extrabold text-[#0B3D62]">
            Apna Google Sheet 2 Minute Mein Connect Kaise Karein:
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
            <li>
              Apne Google Drive mein ek naya <strong>Google Sheet</strong> banayein (e.g.,{" "}
              <em>
                {scope === "admin"
                  ? "Empire Skills Master Sheet"
                  : "My Centre Admissions & Ledger"}
              </em>
              ).
            </li>
            <li>
              Sheet ke top menu mein <strong>Extensions → Apps Script</strong> par click karein.
            </li>
            <li>
              Wahan jo purana code ho use delete karein aur niche diya gaya{" "}
              <strong>Empire Apps Script Code</strong> copy karke paste kar dein, phir Save (Ctrl+S)
              karein.
            </li>
            <li>
              Upar right corner mein <strong>Deploy → New deployment</strong> par click karein →
              Type: <strong>Web app</strong> → Execute as: <strong>Me</strong> → Who has access:{" "}
              <strong>Anyone</strong> → <strong>Deploy</strong> par click karein (Authorize access
              allow karein).
            </li>
            <li>
              Jo <strong>Web app URL</strong> (<code>https://script.google.com/macros/s/.../exec</code>)
              mile, use upar box mein paste karke <strong>Save URL</strong> aur{" "}
              <strong>Sync All Data Now</strong> par click karein!
            </li>
          </ol>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 uppercase">
                Empire Google Apps Script Code
              </span>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-[11px] font-bold shadow-sm"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied!" : "Copy Apps Script Code"}
              </button>
            </div>
            <pre className="bg-slate-900 text-emerald-300 text-[10px] leading-relaxed p-3 rounded-lg overflow-x-auto max-h-48 font-mono">
              {EMPIRE_GOOGLE_APPS_SCRIPT}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
