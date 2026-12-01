"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Plus,
  Edit3,
  Trash2,
  X,
  Upload,
  Eye,
  EyeOff,
  Building2,
  MapPin,
  Palette,
  CheckCircle2,
} from "lucide-react";
import { AdminGuard } from "@/components/AdminGuard";
import { apiFetch } from "@/lib/api";

const PLACEMENT_STYLES = [
  { id: "classic", label: "Classic Navy Badge", desc: "Navy header + circular photo + saffron company pill" },
  { id: "portrait", label: "Full Portrait Poster", desc: "Large vertical photo with bold gradient overlay" },
  { id: "horizontal", label: "Executive ID Card", desc: "Wide horizontal card with left portrait & right details" },
  { id: "dark-executive", label: "Dark Royal Gold", desc: "Luxury dark navy card with gold photo ring" },
  { id: "minimal", label: "Clean Minimal White", desc: "Crisp white card with top saffron accent line" },
] as const;

interface PlacementItem {
  id: string;
  studentName: string;
  courseName: string;
  designation: string;
  companyName: string;
  location: string;
  packageText: string;
  photoUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY_FORM = {
  id: "",
  studentName: "",
  courseName: "",
  designation: "",
  companyName: "",
  location: "",
  packageText: "",
  photoUrl: "",
  sortOrder: "0",
  isActive: true,
};

function AdminPlacementsContent() {
  const [items, setItems] = useState<PlacementItem[]>([]);
  const [style, setStyle] = useState<string>("classic");
  const [savingStyle, setSavingStyle] = useState(false);
  const [styleSavedMsg, setStyleSavedMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadItems() {
    setLoading(true);
    try {
      const res = await apiFetch(`/placements.php?all=true&_t=${Date.now()}`);
      const d = await res.json();
      if (res.ok && Array.isArray(d.placements)) {
        setItems(d.placements);
      }
      if (res.ok && d?.style) {
        setStyle(d.style);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleStyleChange(nextStyle: string) {
    setStyle(nextStyle);
    setSavingStyle(true);
    setStyleSavedMsg("");
    try {
      const res = await apiFetch("/placements.php?action=set-style", {
        method: "POST",
        body: JSON.stringify({ style: nextStyle }),
      });
      if (res.ok) {
        try { sessionStorage.removeItem("esi_public_placements_cache"); } catch {}
        setStyleSavedMsg("Display style updated on Home Page!");
        setTimeout(() => setStyleSavedMsg(""), 3000);
      }
    } finally {
      setSavingStyle(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

  function openNew() {
    setForm({ ...EMPTY_FORM, sortOrder: String(items.length + 1) });
    setError("");
    setModalOpen(true);
  }

  function openEdit(p: PlacementItem) {
    setForm({
      id: p.id,
      studentName: p.studentName,
      courseName: p.courseName || "",
      designation: p.designation || "",
      companyName: p.companyName,
      location: p.location || "",
      packageText: p.packageText || "",
      photoUrl: p.photoUrl || "",
      sortOrder: String(p.sortOrder ?? 0),
      isActive: p.isActive,
    });
    setError("");
    setModalOpen(true);
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Student photo must be under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.studentName.trim() || !form.companyName.trim()) {
      setError("Student Name and Company Name are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const isEdit = Boolean(form.id);
      const res = await apiFetch(
        isEdit ? `/placements.php?id=${encodeURIComponent(form.id)}` : "/placements.php",
        {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify({
            studentName: form.studentName.trim(),
            courseName: form.courseName.trim(),
            designation: form.designation.trim(),
            companyName: form.companyName.trim(),
            location: form.location.trim(),
            packageText: form.packageText.trim(),
            photoUrl: form.photoUrl || null,
            sortOrder: Number(form.sortOrder) || 0,
            isActive: form.isActive,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to save placement record.");
      } else {
        setModalOpen(false);
        await loadItems();
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: PlacementItem) {
    const res = await apiFetch(`/placements.php?id=${encodeURIComponent(p.id)}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((x) => (x.id === p.id ? { ...x, isActive: !x.isActive } : x))
      );
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this placed student record permanently?")) return;
    const res = await apiFetch(`/placements.php?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B3D62] flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-[#F07228]" />
            Student Placements Manager
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Add or edit placed students displayed right below Meet Our Team on the home page.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add Placed Student
        </button>
      </div>

      {/* 5 Selectable Home Page Display Styles */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#F07228]" />
            <span className="text-xs font-extrabold text-[#0B3D62] uppercase tracking-wider">
              Select Home Page Slider Style (5 Designs)
            </span>
          </div>
          {styleSavedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {styleSavedMsg}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {PLACEMENT_STYLES.map((st, idx) => {
            const active = style === st.id;
            return (
              <button
                key={st.id}
                type="button"
                disabled={savingStyle}
                onClick={() => handleStyleChange(st.id)}
                className={`text-left p-3 rounded-xl border-2 transition-all ${
                  active
                    ? "border-[#F07228] bg-amber-50/70 shadow-sm"
                    : "border-slate-200 bg-slate-50/50 hover:border-[#0B3D62]/40 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#D65B14]">
                    Style {idx + 1}
                  </span>
                  {active && (
                    <span className="px-1.5 py-0.5 rounded bg-[#F07228] text-white text-[9px] font-bold">
                      Active
                    </span>
                  )}
                </div>
                <div className="font-bold text-xs text-[#0B3D62] mt-1">{st.label}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{st.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading placed students...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No placement records found. Click <strong>Add Placed Student</strong> to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((p) => (
            <div
              key={p.id}
              className={`bg-white border rounded-xl overflow-hidden shadow-sm flex flex-col ${
                p.isActive ? "border-slate-200" : "border-slate-200 opacity-60"
              }`}
            >
              <div className="p-4 flex items-center gap-3 border-b border-slate-100">
                <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#F07228]/50 bg-slate-100 shrink-0 flex items-center justify-center">
                  {p.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.photoUrl}
                      alt={p.studentName}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="font-bold text-[#0B3D62] text-lg">
                      {p.studentName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-[#0B3D62] truncate">{p.studentName}</div>
                  <div className="text-[11px] text-slate-600 truncate">{p.designation || "—"}</div>
                  <div className="text-[11px] font-bold text-[#D65B14] flex items-center gap-1 truncate mt-0.5">
                    <Building2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">{p.companyName}</span>
                  </div>
                </div>
              </div>
              <div className="p-3 text-xs space-y-1 flex-1 bg-slate-50/50">
                <div className="text-slate-600 line-clamp-1">
                  <strong>Course:</strong> {p.courseName || "—"}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin className="w-3 h-3" /> {p.location || "—"}
                  </span>
                  {p.packageText && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                      {p.packageText}
                    </span>
                  )}
                </div>
              </div>
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-[10px] font-mono text-slate-400">Order: {p.sortOrder}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                    title={p.isActive ? "Hide from Home Page" : "Show on Home Page"}
                  >
                    {p.isActive ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="p-1.5 rounded hover:bg-blue-50 text-[#0B3D62]"
                    title="Edit"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="p-1.5 rounded hover:bg-red-50 text-red-600"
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B3D62] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {form.id ? "Edit Placed Student" : "Add Placed Student"}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3.5 text-xs">
              {error && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-slate-300 bg-slate-50 flex items-center justify-center shrink-0">
                  {form.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.photoUrl}
                      alt="Preview"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <Briefcase className="w-6 h-6 text-slate-300" />
                  )}
                </div>
                <div className="space-y-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer font-bold text-[#0B3D62]">
                    <Upload className="w-3.5 h-3.5" />
                    {form.photoUrl ? "Change Student Photo" : "Upload Student Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500">Square portrait JPG/PNG (max 2 MB)</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    value={form.studentName}
                    onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                    placeholder="e.g., Rohit Thakur"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Company / Organization *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    placeholder="e.g., Tech Mahindra"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Designation / Role</label>
                  <input
                    type="text"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder="e.g., Junior Accounts Executive"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Course Completed</label>
                  <input
                    type="text"
                    value={form.courseName}
                    onChange={(e) => setForm({ ...form, courseName: e.target.value })}
                    placeholder="e.g., Diploma in Computer Application"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g., Chandigarh"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Package (Optional)</label>
                  <input
                    type="text"
                    value={form.packageText}
                    onChange={(e) => setForm({ ...form, packageText: e.target.value })}
                    placeholder="e.g., ₹3.2 LPA"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="w-4 h-4 accent-[#0B3D62]"
                    />
                    Visible on Home Page
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white font-bold disabled:opacity-60"
                >
                  {saving ? "Saving..." : form.id ? "Update Placement" : "Add Placement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPlacementsPage() {
  return (
    <AdminGuard>
      <AdminPlacementsContent />
    </AdminGuard>
  );
}
