"use client";

import React, { useEffect, useState } from "react";
import { Handshake, Upload, Trash2, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";
import { AdminGuard } from "@/components/AdminGuard";
import { apiFetch } from "@/lib/api";

interface PartnerItem {
  id: string;
  name: string;
  logoUrl: string;
  sortOrder: number;
  isActive: boolean;
}

function AdminPartnersContent() {
  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [logoUrl, setLogoUrl] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function loadPartners() {
    setLoading(true);
    try {
      const res = await apiFetch(`/partners.php?all=true&_t=${Date.now()}`);
      const d = await res.json();
      if (res.ok && Array.isArray(d.partners)) {
        setPartners(d.partners);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPartners();
  }, []);

  function handleLogoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMsg({ type: "err", text: "Logo image must be under 2 MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
        setMsg(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleAddLogo(e: React.FormEvent) {
    e.preventDefault();
    if (!logoUrl) {
      setMsg({ type: "err", text: "Please select a Partner Logo image first." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch("/partners.php", {
        method: "POST",
        body: JSON.stringify({
          logoUrl,
          name: name.trim(),
          sortOrder: partners.length + 1,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || "Failed to upload partner logo." });
      } else {
        setLogoUrl("");
        setName("");
        setMsg({ type: "ok", text: "Partner logo added! It is now live in the auto-moving slider." });
        await loadPartners();
      }
    } catch {
      setMsg({ type: "err", text: "Network error while uploading logo." });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: PartnerItem) {
    const res = await apiFetch(`/partners.php?id=${encodeURIComponent(p.id)}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    if (res.ok) {
      setPartners((prev) =>
        prev.map((x) => (x.id === p.id ? { ...x, isActive: !x.isActive } : x))
      );
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this partner logo permanently?")) return;
    const res = await apiFetch(`/partners.php?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPartners((prev) => prev.filter((x) => x.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0B3D62] flex items-center gap-2">
          <Handshake className="w-6 h-6 text-[#F07228]" />
          Our Partners (Auto-Moving Logo Slider)
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Upload partner organization logos here — they automatically scroll in the &ldquo;Our
          Partners&rdquo; slider on the home page.
        </p>
      </div>

      {/* Simple Logo Upload Box */}
      <form
        onSubmit={handleAddLogo}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
      >
        <div className="text-sm font-extrabold text-[#0B3D62]">Add New Partner Logo</div>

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

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
          <div className="flex items-center gap-3">
            <div className="w-28 h-16 rounded-lg border border-slate-300 bg-slate-50 flex items-center justify-center p-1.5 overflow-hidden shrink-0">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="Logo Preview" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-[10px] text-slate-400 text-center">Logo Preview</span>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border-2 border-dashed border-[#0B3D62]/40 hover:border-[#F07228] bg-slate-50 hover:bg-amber-50/40 cursor-pointer text-xs font-bold text-[#0B3D62]">
              <Upload className="w-4 h-4 text-[#F07228]" />
              {logoUrl ? "Change Logo Pic" : "Choose Logo Pic *"}
              <input type="file" accept="image/*" onChange={handleLogoPick} className="hidden" />
            </label>
          </div>

          <div className="flex-1">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Partner Name (Optional — for admin reference only)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional partner name"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !logoUrl}
            className="px-5 py-2.5 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-xs font-bold shadow-sm disabled:opacity-50 shrink-0"
          >
            {saving ? "Uploading..." : "Add Partner Logo"}
          </button>
        </div>
      </form>

      {/* Uploaded Partner Logos Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading partner logos...
        </div>
      ) : partners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No partner logos added yet. Upload your first partner logo above — it will automatically
          appear in the moving slider on the home page!
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {partners.map((p) => (
            <div
              key={p.id}
              className={`bg-white border rounded-xl overflow-hidden shadow-sm flex flex-col ${
                p.isActive ? "border-slate-200" : "border-slate-200 opacity-50"
              }`}
            >
              <div className="h-24 p-3 flex items-center justify-center bg-slate-50/70">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.logoUrl}
                  alt={p.name || "Partner Logo"}
                  className="max-h-16 max-w-full object-contain"
                />
              </div>
              <div className="px-2.5 py-2 border-t border-slate-100 flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate text-slate-600 font-semibold">{p.name || "Partner"}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="p-1 rounded hover:bg-slate-100 text-slate-600"
                    title={p.isActive ? "Hide" : "Show"}
                  >
                    {p.isActive ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="p-1 rounded hover:bg-red-50 text-red-600"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminPartnersPage() {
  return (
    <AdminGuard>
      <AdminPartnersContent />
    </AdminGuard>
  );
}
