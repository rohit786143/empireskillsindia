"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Upload,
  Save,
  Trash2,
  Eye,
  FileText,
  CheckCircle2,
  AlertCircle,
  Move,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  buildFieldCatalog,
  fillPdfTemplateBytes,
  triggerPdfDownload,
  type CoursePdfTemplateData,
  type PdfFieldPlacement,
} from "@/lib/pdfTemplateFiller";

interface Props {
  courseId: string;
  courseTitle: string;
  courseCode: string;
  courseSubjects?: { subject: string; maxMarks: number; minMarks: number }[];
  onClose: () => void;
  onUpdated?: (summary: { hasDiplomaPdf: boolean; hasMarksheetPdf: boolean }) => void;
}

export function CoursePdfTemplateMapper({
  courseId,
  courseTitle,
  courseCode,
  courseSubjects = [],
  onClose,
  onUpdated,
}: Props) {
  const [docTab, setDocTab] = useState<"diploma" | "marksheet">("diploma");
  const [tpl, setTpl] = useState<CoursePdfTemplateData | null>(null);
  const [diplomaFields, setDiplomaFields] = useState<PdfFieldPlacement[]>([]);
  const [marksheetFields, setMarksheetFields] = useState<PdfFieldPlacement[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    key: string;
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  const activeFields = docTab === "diploma" ? diplomaFields : marksheetFields;
  const setActiveFields = docTab === "diploma" ? setDiplomaFields : setMarksheetFields;
  const activePdfUrl = docTab === "diploma" ? tpl?.diplomaPdfUrl : tpl?.marksheetPdfUrl;
  const hasActivePdf = docTab === "diploma" ? Boolean(tpl?.hasDiplomaPdf) : Boolean(tpl?.hasMarksheetPdf);

  const catalog = useMemo(
    () => buildFieldCatalog(docTab, courseSubjects),
    [docTab, courseSubjects]
  );

  const selectedField = activeFields.find((f) => f.key === selectedKey) || null;

  useEffect(() => {
    setLoading(true);
    apiFetch(`/course-templates.php?courseId=${encodeURIComponent(courseId)}&_t=${Date.now()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.template) {
          setTpl(d.template);
          setDiplomaFields(Array.isArray(d.template.diplomaFields) ? d.template.diplomaFields : []);
          setMarksheetFields(Array.isArray(d.template.marksheetFields) ? d.template.marksheetFields : []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [courseId]);

  // Render PDF Page 1 onto canvas using pdfjs-dist whenever activePdfUrl changes
  useEffect(() => {
    let cancelled = false;
    async function renderPdf() {
      if (!activePdfUrl || !canvasRef.current) return;
      setRenderingPdf(true);
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const resp = await fetch(activePdfUrl, { credentials: "include" });
        if (!resp.ok) throw new Error("Failed to load PDF");
        const buf = await resp.arrayBuffer();
        const pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
        const page = await pdfDoc.getPage(1);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = 720;
        const scale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        if (!cancelled) {
          setMsg({
            type: "err",
            text: err instanceof Error ? err.message : "Could not render PDF preview.",
          });
        }
      } finally {
        if (!cancelled) setRenderingPdf(false);
      }
    }
    renderPdf();
    return () => {
      cancelled = true;
    };
  }, [activePdfUrl]);

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setMsg({ type: "err", text: "Please select a valid .pdf file." });
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setMsg({ type: "err", text: "PDF file must be under 12 MB." });
      return;
    }

    setUploading(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("courseId", courseId);
      fd.append("doc", docTab);
      fd.append("pdf", file);
      const res = await fetch(
        `/php-api/course-templates.php?action=upload&courseId=${encodeURIComponent(courseId)}&doc=${docTab}`,
        { method: "POST", body: fd, credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || "Failed to upload PDF." });
      } else if (data?.template) {
        setTpl(data.template);
        onUpdated?.({
          hasDiplomaPdf: data.template.hasDiplomaPdf,
          hasMarksheetPdf: data.template.hasMarksheetPdf,
        });
        setMsg({
          type: "ok",
          text: `${docTab === "diploma" ? "Diploma" : "Marksheet"} PDF uploaded! Ab left side se fields tick karke PDF par drag karke position set karein.`,
        });
      }
    } catch {
      setMsg({ type: "err", text: "Network error while uploading PDF." });
    } finally {
      setUploading(false);
    }
  }

  async function handleRemovePdf() {
    if (!confirm(`Remove the custom ${docTab} PDF template for this course?`)) return;
    const res = await apiFetch(
      `/course-templates.php?courseId=${encodeURIComponent(courseId)}&doc=${docTab}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (res.ok && data?.template) {
      setTpl(data.template);
      setActiveFields([]);
      setSelectedKey(null);
      onUpdated?.({
        hasDiplomaPdf: data.template.hasDiplomaPdf,
        hasMarksheetPdf: data.template.hasMarksheetPdf,
      });
      setMsg({ type: "ok", text: "Custom PDF template removed." });
    }
  }

  function toggleField(item: (typeof catalog)[number]) {
    const exists = activeFields.some((f) => f.key === item.key);
    if (exists) {
      setActiveFields((prev) => prev.filter((f) => f.key !== item.key));
      if (selectedKey === item.key) setSelectedKey(null);
    } else {
      const idx = activeFields.length;
      const newField: PdfFieldPlacement = {
        key: item.key,
        label: item.label,
        kind: item.kind,
        xPct: Math.min(75, 18 + (idx % 3) * 18),
        yPct: Math.min(82, 22 + Math.floor(idx / 3) * 7),
        fontSize: item.defaultFontSize || 11,
        bold: true,
        color: "#111111",
        align: "left",
        widthPct: item.defaultWidthPct || 12,
        heightPct: item.defaultHeightPct || 10,
      };
      setActiveFields((prev) => [...prev, newField]);
      setSelectedKey(item.key);
    }
  }

  function updateSelectedField(patch: Partial<PdfFieldPlacement>) {
    if (!selectedKey) return;
    setActiveFields((prev) =>
      prev.map((f) => (f.key === selectedKey ? { ...f, ...patch } : f))
    );
  }

  function onFieldPointerDown(e: React.PointerEvent, field: PdfFieldPlacement) {
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey(field.key);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      key: field.key,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: field.xPct,
      origYPct: field.yPct,
    };
  }

  function onFieldPointerMove(e: React.PointerEvent) {
    const drag = dragStateRef.current;
    const box = overlayRef.current;
    if (!drag || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const nextX = Math.max(0, Math.min(96, Number((drag.origXPct + dxPct).toFixed(2))));
    const nextY = Math.max(0, Math.min(96, Number((drag.origYPct + dyPct).toFixed(2))));
    setActiveFields((prev) =>
      prev.map((f) => (f.key === drag.key ? { ...f, xPct: nextX, yPct: nextY } : f))
    );
  }

  function onFieldPointerUp() {
    dragStateRef.current = null;
  }

  async function handleSaveLayout() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch("/course-templates.php?action=save-layout", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          doc: docTab,
          fields: activeFields,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data?.error || "Failed to save field positions." });
      } else {
        if (data?.template) setTpl(data.template);
        setMsg({
          type: "ok",
          text: `${docTab === "diploma" ? "Diploma" : "Marksheet"} layout saved! Ab har student ka certificate isi exact position par auto-fill hoga.`,
        });
      }
    } catch {
      setMsg({ type: "err", text: "Network error while saving layout." });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestPreview() {
    if (!activePdfUrl) return;
    setTesting(true);
    setMsg(null);
    try {
      const sampleSubs = (courseSubjects.length > 0
        ? courseSubjects
        : [
            { subject: "Subject 1", maxMarks: 100, minMarks: 40 },
            { subject: "Subject 2", maxMarks: 100, minMarks: 40 },
            { subject: "Subject 3", maxMarks: 100, minMarks: 40 },
          ]
      ).map((s, idx) => ({
        subject: s.subject,
        maxMarks: s.maxMarks,
        minMarks: s.minMarks,
        marksSecured: Math.min(s.maxMarks, 76 + ((idx * 3) % 15)),
      }));

      const filledBytes = await fillPdfTemplateBytes(activePdfUrl, activeFields, {
        certificateNumber: `SN${courseCode.replace(/[^A-Z0-9]/gi, "").slice(0, 4)}2710001`,
        enrollmentNumber: `ESI0127${courseCode.replace(/[^A-Z0-9]/gi, "").slice(0, 4)}10001`,
        studentName: "ROHIT KUMAR",
        fatherName: "PURAN SINGH",
        dob: "2002-08-15",
        courseName: courseTitle,
        duration: "1 Year",
        session: "Jan 2027",
        studyCentre: "Empire Institute of Skills Technology, Mandi",
        issueDate: new Date().toISOString().slice(0, 10),
        grade: "A",
        percentage: 82.5,
        subjects: sampleSubs,
        photoUrl: "/reviews/student-01.jpg",
      });
      triggerPdfDownload(filledBytes, `${courseCode}_${docTab}_preview.pdf`, true);
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to generate preview PDF.",
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl w-full max-w-6xl h-[92vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="bg-[#0B3D62] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#FF9B5E]" />
              PDF Format &amp; Field Position Mapper — {courseTitle}
            </h2>
            <p className="text-[11px] text-sky-200">
              Upload course Diploma &amp; Marksheet PDF once, drag fields onto the exact blanks, and save.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasActivePdf || testing}
              onClick={handleTestPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold disabled:opacity-40"
            >
              <Eye className="w-3.5 h-3.5" />
              {testing ? "Generating..." : "Test Preview PDF"}
            </button>
            <button
              type="button"
              disabled={!hasActivePdf || saving}
              onClick={handleSaveLayout}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-xs font-bold shadow disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Layout"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Switch Tabs */}
        <div className="bg-slate-100 border-b border-slate-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDocTab("diploma");
                setSelectedKey(null);
                setMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                docTab === "diploma"
                  ? "bg-[#0B3D62] text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
              }`}
            >
              1. Diploma PDF {tpl?.hasDiplomaPdf ? "✓" : ""}
            </button>
            <button
              type="button"
              onClick={() => {
                setDocTab("marksheet");
                setSelectedKey(null);
                setMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                docTab === "marksheet"
                  ? "bg-[#0B3D62] text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
              }`}
            >
              2. Marksheet PDF {tpl?.hasMarksheetPdf ? "✓" : ""}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-sm">
              <Upload className="w-3.5 h-3.5" />
              {uploading
                ? "Uploading..."
                : hasActivePdf
                ? `Replace ${docTab === "diploma" ? "Diploma" : "Marksheet"} PDF`
                : `Upload ${docTab === "diploma" ? "Diploma" : "Marksheet"} PDF`}
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={uploading}
                onChange={handlePdfUpload}
                className="hidden"
              />
            </label>
            {hasActivePdf && (
              <button
                type="button"
                onClick={handleRemovePdf}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
        </div>

        {msg && (
          <div
            className={`mx-5 mt-3 px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 shrink-0 ${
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

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Panel: Field Picker & Inspector */}
          <div className="lg:col-span-4 border-r border-slate-200 overflow-y-auto p-4 space-y-4 bg-slate-50/70 text-xs">
            {/* Selected Field Controls */}
            {selectedField && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#0B3D62] text-xs">
                    Editing: {selectedField.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFields((prev) => prev.filter((f) => f.key !== selectedField.key));
                      setSelectedKey(null);
                    }}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>

                {selectedField.kind === "text" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Font Size (pt)
                      </label>
                      <input
                        type="number"
                        min={6}
                        max={32}
                        value={selectedField.fontSize || 11}
                        onChange={(e) =>
                          updateSelectedField({ fontSize: Number(e.target.value) || 11 })
                        }
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Alignment
                      </label>
                      <select
                        value={selectedField.align || "left"}
                        onChange={(e) =>
                          updateSelectedField({
                            align: e.target.value as "left" | "center" | "right",
                          })
                        }
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Text Color
                      </label>
                      <input
                        type="color"
                        value={selectedField.color || "#111111"}
                        onChange={(e) => updateSelectedField({ color: e.target.value })}
                        className="w-full h-7 border border-slate-300 rounded bg-white cursor-pointer"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedField.bold !== false}
                          onChange={(e) => updateSelectedField({ bold: e.target.checked })}
                          className="w-3.5 h-3.5 accent-[#0B3D62]"
                        />
                        Bold Text
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Width (%)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={50}
                        value={selectedField.widthPct || 12}
                        onChange={(e) =>
                          updateSelectedField({ widthPct: Number(e.target.value) || 12 })
                        }
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Height (%)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={40}
                        value={selectedField.heightPct || 10}
                        onChange={(e) =>
                          updateSelectedField({ heightPct: Number(e.target.value) || 10 })
                        }
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 font-mono">
                  <div>X: {selectedField.xPct}%</div>
                  <div>Y: {selectedField.yPct}%</div>
                </div>
              </div>
            )}

            {/* Field Toggle Groups */}
            {(
              [
                { group: "student", title: "Student & Course Fields (Auto-Filled)" },
                { group: "marks", title: "Marks, Totals & Grade (Manual Marks Auto-Filled)" },
                { group: "media", title: "Photo, QR Code, Stamp & Signatures" },
              ] as const
            ).map((sec) => {
              const items = catalog.filter((c) => c.group === sec.group);
              if (items.length === 0) return null;
              return (
                <div key={sec.group} className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-[#0B3D62] uppercase tracking-wide">
                    {sec.title}
                  </div>
                  <div className="space-y-1">
                    {items.map((item) => {
                      const active = activeFields.some((f) => f.key === item.key);
                      return (
                        <label
                          key={item.key}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                            active
                              ? "bg-blue-50 border-[#0B3D62]/40 text-[#0B3D62] font-bold"
                              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              disabled={!hasActivePdf}
                              checked={active}
                              onChange={() => toggleField(item)}
                              className="w-3.5 h-3.5 accent-[#0B3D62] shrink-0"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {item.sample}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Panel: Interactive PDF Canvas with Draggable Field Pins */}
          <div className="lg:col-span-8 overflow-auto bg-slate-200/80 p-4 flex flex-col items-center">
            {loading ? (
              <div className="my-auto text-sm text-slate-600 font-semibold">
                Loading course template...
              </div>
            ) : !hasActivePdf ? (
              <div className="my-auto max-w-md bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-3">
                <FileText className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-base font-extrabold text-[#0B3D62]">
                  No {docTab === "diploma" ? "Diploma" : "Marksheet"} PDF Uploaded Yet
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Upar green <strong>Upload {docTab === "diploma" ? "Diploma" : "Marksheet"} PDF</strong>{" "}
                  button se is course ka blank PDF format upload karein. Uske baad aap drag karke har
                  field ki exact position set kar payenge!
                </p>
              </div>
            ) : (
              <div className="relative inline-block shadow-xl border border-slate-400 bg-white select-none">
                {renderingPdf && (
                  <div className="absolute inset-0 z-20 bg-white/80 flex items-center justify-center text-xs font-bold text-[#0B3D62]">
                    Rendering PDF page...
                  </div>
                )}
                <canvas ref={canvasRef} className="block max-w-full h-auto" />

                {/* Interactive Draggable Overlay */}
                <div
                  ref={overlayRef}
                  className="absolute inset-0 z-10"
                  onClick={() => setSelectedKey(null)}
                >
                  {activeFields.map((field) => {
                    const isSel = selectedKey === field.key;
                    const cat = catalog.find((c) => c.key === field.key);
                    if (field.kind === "image") {
                      return (
                        <div
                          key={field.key}
                          onPointerDown={(e) => onFieldPointerDown(e, field)}
                          onPointerMove={onFieldPointerMove}
                          onPointerUp={onFieldPointerUp}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            left: `${field.xPct}%`,
                            top: `${field.yPct}%`,
                            width: `${field.widthPct || 12}%`,
                            height: `${field.heightPct || 10}%`,
                          }}
                          className={`absolute cursor-move rounded border-2 flex flex-col items-center justify-center text-center px-1 transition-shadow ${
                            isSel
                              ? "border-[#F07228] bg-[#F07228]/25 ring-2 ring-[#F07228]/50 z-20"
                              : "border-emerald-600 bg-emerald-500/20 hover:bg-emerald-500/30"
                          }`}
                        >
                          <Move className="w-3 h-3 text-[#0B3D62]" />
                          <span className="text-[9px] font-extrabold text-[#0B3D62] leading-tight">
                            {cat?.sample || field.label}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={field.key}
                        onPointerDown={(e) => onFieldPointerDown(e, field)}
                        onPointerMove={onFieldPointerMove}
                        onPointerUp={onFieldPointerUp}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          left: `${field.xPct}%`,
                          top: `${field.yPct}%`,
                          transform:
                            field.align === "center"
                              ? "translateX(-50%)"
                              : field.align === "right"
                              ? "translateX(-100%)"
                              : undefined,
                          fontSize: `${Math.max(9, (field.fontSize || 11) * 1.05)}px`,
                          color: field.color || "#111111",
                        }}
                        className={`absolute cursor-move px-1.5 py-0.5 rounded border whitespace-nowrap leading-none ${
                          field.bold !== false ? "font-bold" : "font-normal"
                        } ${
                          isSel
                            ? "border-[#F07228] bg-amber-100/95 ring-2 ring-[#F07228]/40 z-20"
                            : "border-[#0B3D62]/60 bg-sky-100/85 hover:bg-sky-200/90"
                        }`}
                        title={`${field.label} — Drag to position`}
                      >
                        {cat?.sample || field.label}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
