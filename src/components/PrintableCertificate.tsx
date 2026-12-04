"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer, ExternalLink, User, Award, FileSpreadsheet, Layers, Download } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  fillPdfTemplateBytes,
  generateQrPngDataUrl,
  mergePdfBytesList,
  triggerPdfDownload,
  type CoursePdfTemplateData,
} from "@/lib/pdfTemplateFiller";

export interface CertificateSubjectRow {
  subject: string;
  maxMarks: number;
  minMarks: number;
  marksSecured: number;
}

export interface CertificateData {
  id?: string;
  certificateNumber: string;
  enrollmentNumber: string;
  studentName: string;
  fatherName: string;
  motherName?: string | null;
  dob?: string;
  photoUrl?: string | null;
  courseName: string;
  courseCode?: string | null;
  duration: string;
  session?: string | null;
  studyCentre?: string | null;
  franchiseName?: string | null;
  subjects?: CertificateSubjectRow[];
  marksObtained?: number | null;
  totalMarks?: number | null;
  percentage?: number | null;
  grade: string;
  completionDate?: string | null;
  issueDate: string;
  status?: string;
}

export const DCA_DEFAULT_SUBJECTS: CertificateSubjectRow[] = [
  { subject: "Information Technology Tools and Network Basics", maxMarks: 100, minMarks: 40, marksSecured: 0 },
  { subject: "Web Designing & Publishing", maxMarks: 100, minMarks: 40, marksSecured: 0 },
  { subject: "Programming and Problem Solving through Python", maxMarks: 100, minMarks: 40, marksSecured: 0 },
  { subject: "Internet of Things and Its Application", maxMarks: 100, minMarks: 40, marksSecured: 0 },
  { subject: "Practical", maxMarks: 200, minMarks: 120, marksSecured: 0 },
  { subject: "Project", maxMarks: 200, minMarks: 120, marksSecured: 0 },
];

export const DCA_DIPLOMA_SUBJECTS_TEXT =
  "Information Technology Tools and Network Basics, Microsoft Office Suite (Word, Excel, PowerPoint), LibreOffice (Writer, Calc, Impress), Web Designing & Publishing (HTML5 and CSS3 for Web Designing, JavaScript, AngularJS and Photo Editor), Programming and Problem Solving through Python (Algorithm and Flowcharts to solve Problems, Operators, Expressions and Python Statements), Internet of Things and its Application (Protocol and Communication Model, Sensor, Actuator and Microcontrollers), Practical, Project";

export function isDcaCourse(courseName?: string | null, courseCode?: string | null): boolean {
  const code = (courseCode || "").trim().toUpperCase();
  const name = (courseName || "").trim().toLowerCase();
  if (code === "ESI-DCA-101" || code.includes("-DCA-")) return true;
  if (name.includes("adca") || name.includes("advanced diploma")) return false;
  return name.includes("diploma in computer application") || /\bdca\b/i.test(name);
}

export const HAIR_SKIN_DEFAULT_SUBJECTS: CertificateSubjectRow[] = [
  { subject: "Introduction to Hair Anatomy", maxMarks: 100, minMarks: 40, marksSecured: 75 },
  { subject: "Hair Types and Textures", maxMarks: 100, minMarks: 40, marksSecured: 78 },
  { subject: "Advanced Hair Styling Techniques", maxMarks: 100, minMarks: 40, marksSecured: 74 },
  { subject: "Skincare Fundamentals", maxMarks: 100, minMarks: 40, marksSecured: 76 },
  { subject: "Facials and Treatments", maxMarks: 100, minMarks: 40, marksSecured: 72 },
  { subject: "Salon Management and Ethics", maxMarks: 100, minMarks: 40, marksSecured: 75 },
  { subject: "Employability Skills", maxMarks: 100, minMarks: 40, marksSecured: 76 },
  { subject: "Practical Assessment", maxMarks: 200, minMarks: 120, marksSecured: 160 },
];

function formatDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return "";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

function getSubjectsForCert(cert: CertificateData): CertificateSubjectRow[] {
  if (Array.isArray(cert.subjects) && cert.subjects.length > 0) {
    return cert.subjects;
  }
  if (isDcaCourse(cert.courseName, cert.courseCode)) {
    return DCA_DEFAULT_SUBJECTS;
  }
  const cLower = (cert.courseName || "").toLowerCase();
  if (cLower.includes("hair") && cLower.includes("skin")) {
    return HAIR_SKIN_DEFAULT_SUBJECTS;
  }
  const total = cert.totalMarks || 500;
  const obtained =
    cert.marksObtained ??
    Math.round(((cert.percentage ?? 80) / 100) * total);
  const tMax = Math.round(total * 0.6);
  const pMax = total - tMax;
  const tObt = Math.round(obtained * 0.6);
  const pObt = obtained - tObt;
  return [
    {
      subject: `${cert.courseName} — Theory Examination`,
      maxMarks: tMax,
      minMarks: Math.round(tMax * 0.4),
      marksSecured: tObt,
    },
    {
      subject: `${cert.courseName} — Practical Assessment`,
      maxMarks: pMax,
      minMarks: Math.round(pMax * 0.4),
      marksSecured: pObt,
    },
  ];
}

function OrnamentalSheetFrame({ children }: { children: React.ReactNode }) {
  // Subtle repeating EMPIRE micro-pattern background using inline SVG data URI
  const patternSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="22"><text x="4" y="15" font-family="Georgia, serif" font-size="11" font-weight="700" fill="#7A542E" fill-opacity="0.06">EMPIRE</text></svg>`
  );
  // Crisp vector repeating brown floral-chain ornamental border (matches official sample at infinite DPI)
  const borderH = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="14" viewBox="0 0 24 14"><line x1="0" y1="1.5" x2="24" y2="1.5" stroke="#8A5A2B" stroke-width="0.9"/><line x1="0" y1="12.5" x2="24" y2="12.5" stroke="#8A5A2B" stroke-width="0.9"/><circle cx="12" cy="7" r="3.2" fill="none" stroke="#8A5A2B" stroke-width="1.1"/><circle cx="12" cy="7" r="1.2" fill="#8A5A2B"/><path d="M2,7 Q5,3.5 8,7 Q5,10.5 2,7 Z M16,7 Q19,3.5 22,7 Q19,10.5 16,7 Z" fill="none" stroke="#8A5A2B" stroke-width="0.9"/><circle cx="0" cy="7" r="1" fill="#8A5A2B"/><circle cx="24" cy="7" r="1" fill="#8A5A2B"/></svg>`
  );
  const borderV = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="24" viewBox="0 0 14 24"><line x1="1.5" y1="0" x2="1.5" y2="24" stroke="#8A5A2B" stroke-width="0.9"/><line x1="12.5" y1="0" x2="12.5" y2="24" stroke="#8A5A2B" stroke-width="0.9"/><circle cx="7" cy="12" r="3.2" fill="none" stroke="#8A5A2B" stroke-width="1.1"/><circle cx="7" cy="12" r="1.2" fill="#8A5A2B"/><path d="M7,2 Q3.5,5 7,8 Q10.5,5 7,2 Z M7,16 Q3.5,19 7,22 Q10.5,19 7,16 Z" fill="none" stroke="#8A5A2B" stroke-width="0.9"/><circle cx="7" cy="0" r="1" fill="#8A5A2B"/><circle cx="7" cy="24" r="1" fill="#8A5A2B"/></svg>`
  );
  const CornerFlourish = ({ className }: { className: string }) => (
    <svg
      viewBox="0 0 36 36"
      className={`absolute w-[32px] h-[32px] pointer-events-none z-20 ${className}`}
      fill="none"
    >
      <rect x="2" y="2" width="32" height="32" rx="4" fill="#FFFFFF" />
      <path
        d="M18 4 C20 10 26 10 32 18 C26 26 20 26 18 32 C16 26 10 26 4 18 C10 10 16 10 18 4 Z"
        stroke="#7B522D"
        strokeWidth="1.6"
        fill="#A47141"
        fillOpacity="0.22"
      />
      <circle cx="18" cy="18" r="5" fill="#7B522D" />
      <circle cx="18" cy="18" r="2.2" fill="#FFFDF8" />
      <circle cx="8" cy="8" r="2.2" fill="#8A5A2B" />
      <circle cx="28" cy="8" r="2.2" fill="#8A5A2B" />
      <circle cx="8" cy="28" r="2.2" fill="#8A5A2B" />
      <circle cx="28" cy="28" r="2.2" fill="#8A5A2B" />
    </svg>
  );

  return (
    <div
      className="esi-official-a4-sheet relative mx-auto bg-white text-[#1A1A1A] shadow-xl select-none overflow-hidden"
      style={{
        width: "794px",
        minWidth: "794px",
        height: "1122px",
        fontFamily: "Arial, Helvetica, sans-serif",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {/* Load Gothic Old English Font for Official Institute Title */}
      <style>{`@import url('https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&display=swap');`}</style>

      {/* Top, Bottom, Left, Right Crisp Vector Floral-Chain Ornamental Borders */}
      <div
        className="absolute top-[16px] left-[44px] right-[44px] h-[14px] pointer-events-none z-10"
        style={{ backgroundImage: `url("data:image/svg+xml,${borderH}")`, backgroundRepeat: "repeat-x" }}
      />
      <div
        className="absolute bottom-[16px] left-[44px] right-[44px] h-[14px] pointer-events-none z-10"
        style={{ backgroundImage: `url("data:image/svg+xml,${borderH}")`, backgroundRepeat: "repeat-x" }}
      />
      <div
        className="absolute left-[16px] top-[44px] bottom-[44px] w-[14px] pointer-events-none z-10"
        style={{ backgroundImage: `url("data:image/svg+xml,${borderV}")`, backgroundRepeat: "repeat-y" }}
      />
      <div
        className="absolute right-[16px] top-[44px] bottom-[44px] w-[14px] pointer-events-none z-10"
        style={{ backgroundImage: `url("data:image/svg+xml,${borderV}")`, backgroundRepeat: "repeat-y" }}
      />

      {/* 4 Ornate Floral Corner Motifs */}
      <CornerFlourish className="top-[11px] left-[11px]" />
      <CornerFlourish className="top-[11px] right-[11px]" />
      <CornerFlourish className="bottom-[11px] left-[11px]" />
      <CornerFlourish className="bottom-[11px] right-[11px]" />

      {/* Inner Content Canvas with faint repeating EMPIRE pattern */}
      <div
        className="relative z-10 h-full flex flex-col justify-between px-[48px] py-[34px]"
        style={{
          backgroundImage: `url("data:image/svg+xml,${patternSvg}")`,
          backgroundRepeat: "repeat",
        }}
      >
        {/* Official Empire Skills India Center Logo Watermark */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/empire-logo.png"
            alt=""
            aria-hidden="true"
            className="w-[460px] h-auto object-contain opacity-[0.095] select-none"
          />
        </div>

        <div className="relative z-10 flex flex-col justify-between h-full">
          {children}
        </div>
      </div>
    </div>
  );
}

function OfficialHeaderBlock({
  certificateNumber,
  photoUrl,
  studentName,
}: {
  certificateNumber: string;
  photoUrl?: string | null;
  studentName: string;
}) {
  return (
    <div>
      {/* Top Right Sr. No. */}
      <div className="flex justify-end text-[11.5px] font-semibold text-[#222] mb-1">
        <span>क्रमांक संख्या / Sr. No. :&nbsp;</span>
        <span className="font-bold tracking-wide">{certificateNumber}</span>
      </div>

      {/* Main Bilingual Institute Heading */}
      <div className="text-center leading-tight">
        <div className="text-[25px] font-extrabold text-[#16365C] tracking-wide">
          एम्पायर कौशल प्रौद्योगिकी संस्थान
        </div>
        <div
          className="text-[31px] font-normal text-[#16365C] mt-0.5 tracking-wide leading-tight"
          style={{ fontFamily: "'UnifrakturMaguntia', 'Old English Text MT', Georgia, serif" }}
        >
          Empire Institute of Skills Technology
        </div>
        <div className="text-[12.5px] font-semibold text-[#1E1E1E] mt-1">
          An Autonomous Institution, Recognised by Govt. of India
        </div>
        <div className="text-[11px] font-medium text-[#2A2A2A] mt-0.5">
          Registered with the Ministry of Corporate Affairs Government of India, CIN :
          U72900HP2022PTC009633
        </div>
        <div
          className="text-[16px] font-extrabold text-[#111] mt-1.5"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          An ISO 9001:2015 Certified Institute
        </div>
      </div>

      {/* Logo Centered + Student Photo Top-Right */}
      <div className="relative flex items-center justify-center mt-2.5 min-h-[82px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/empire-logo.png"
          alt="Empire Skills India"
          className="h-[64px] w-auto object-contain"
        />

        {/* Student Photo Box (Right) */}
        <div className="absolute right-0 top-0 w-[84px] h-[98px] border border-[#555] bg-white shadow-sm overflow-hidden flex items-center justify-center">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={studentName}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <User className="w-8 h-8 text-slate-300" />
          )}
        </div>
      </div>
    </div>
  );
}

function OfficialFooterBlock({
  issueDate,
  verifyUrl,
  directorStampUrl,
  directorSignUrl,
  controllerSignUrl,
}: {
  issueDate: string;
  verifyUrl: string;
  directorStampUrl?: string;
  directorSignUrl?: string;
  controllerSignUrl?: string;
}) {
  return (
    <div className="space-y-1.5 pt-1">
      {/* Unified Compact Band: Left (Date of Issue + Controller Sign) | Center (QR Code) | Right (Stamp + Director Sign) */}
      <div className="grid grid-cols-12 items-end gap-2 px-1 text-[12px] font-semibold text-[#1E1E1E]">
        {/* Left: Date of Issue on top, Controller Sign below */}
        <div className="col-span-5 flex flex-col justify-between h-full">
          <div className="text-[12px] font-semibold text-[#1E1E1E] mb-2">
            Date of Issue : <span className="font-bold">{formatDDMMYYYY(issueDate)}</span>
          </div>
          <div className="flex flex-col items-start">
            {controllerSignUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={controllerSignUrl}
                alt="Controller of Examination Signature"
                className="h-[34px] w-auto object-contain mix-blend-multiply mb-0.5"
              />
            ) : (
              <div className="h-4" />
            )}
            <p className="leading-tight">Controller of Examination</p>
          </div>
        </div>

        {/* Center: Verification QR Code */}
        <div className="col-span-3 flex justify-center items-end pb-0.5">
          <div data-esi-cert-qr="1" className="p-1 bg-white border border-slate-300">
            <QRCodeSVG value={verifyUrl} size={68} level="M" />
          </div>
        </div>

        {/* Right: Official Stamp + Director Green Signature + Label */}
        <div className="col-span-4 flex flex-col items-end pr-2">
          <div className="flex flex-col items-center">
            {directorStampUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={directorStampUrl}
                alt="Official Institute Stamp"
                className="h-[58px] w-auto object-contain mix-blend-multiply"
              />
            )}
            {directorSignUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={directorSignUrl}
                alt="Director Signature"
                className="h-[34px] w-auto object-contain mix-blend-multiply -mt-2"
              />
            )}
            {!directorStampUrl && !directorSignUrl && <div className="h-4" />}
            <p className="leading-tight mt-0.5">Director</p>
          </div>
        </div>
      </div>

      {/* Official 4 Accreditation Logos Strip (Digital India, Skill India, IAF, EGAC — NO MSME) */}
      <div className="flex justify-center pt-0.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/cert-accreditation-4logos.png"
          alt="Digital India, Skill India, IAF, EGAC Accreditations"
          className="h-[50px] w-auto object-contain mix-blend-multiply"
        />
      </div>

      {/* Corporate Office & Verification Notice (Compact 2 Lines matching Official Sample) */}
      <div className="text-[10.5px] text-[#222] leading-snug">
        <p>
          <span className="font-semibold">Corporate Office :</span> #110/13, Near Police Station
          Paddal Mandi, District Mandi, Himachal Pradesh, India
        </p>
        <p className="text-[10px] font-semibold text-[#B91C1C] mt-0.5">
          *This Certificate can be verified by online visiting www.empireskillsindia.com
        </p>
      </div>
    </div>
  );
}

export function PrintableCertificate({
  certificate,
  showActions = true,
}: {
  certificate: CertificateData;
  showActions?: boolean;
}) {
  const [viewDoc, setViewDoc] = useState<"both" | "diploma" | "marksheet">("both");
  const [directorStampUrl, setDirectorStampUrl] = useState<string>("/cert-assets/official-stamp.png");
  const [directorSignUrl, setDirectorSignUrl] = useState<string>("/cert-assets/director-sign.png?v=2");
  const [controllerSignUrl, setControllerSignUrl] = useState<string>("/cert-assets/controller-sign.png?v=2");
  const [coursePdfTpl, setCoursePdfTpl] = useState<CoursePdfTemplateData | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/site-settings.php?_t=${Date.now()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) {
          if (d.settings.directorStampUrl) setDirectorStampUrl(d.settings.directorStampUrl);
          if (d.settings.directorSignUrl) setDirectorSignUrl(d.settings.directorSignUrl);
          if (d.settings.controllerSignUrl) setControllerSignUrl(d.settings.controllerSignUrl);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (certificate.courseCode) qs.set("courseCode", certificate.courseCode);
    if (certificate.courseName) qs.set("courseName", certificate.courseName);
    if (!qs.toString()) return;
    apiFetch(`/course-templates.php?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.template && (d.template.hasDiplomaPdf || d.template.hasMarksheetPdf)) {
          setCoursePdfTpl(d.template);
        } else {
          setCoursePdfTpl(null);
        }
      })
      .catch(() => {});
  }, [certificate.courseCode, certificate.courseName]);

  const siteBase =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SITE_URL || "https://empireskillsindia.com";

  const verifyUrl = `${siteBase}/verify-certificate?cert=${encodeURIComponent(
    certificate.certificateNumber
  )}`;

  const subjects = getSubjectsForCert(certificate);
  const totalMax = subjects.reduce((s, r) => s + (Number(r.maxMarks) || 0), 0);
  const totalMin = subjects.reduce((s, r) => s + (Number(r.minMarks) || 0), 0);
  const totalSecured = subjects.reduce((s, r) => s + (Number(r.marksSecured) || 0), 0);
  const pct =
    certificate.percentage !== null && certificate.percentage !== undefined
      ? Number(certificate.percentage).toFixed(2)
      : totalMax > 0
      ? ((totalSecured / totalMax) * 100).toFixed(2)
      : "0.00";

  const studyCentre =
    certificate.studyCentre ||
    certificate.franchiseName ||
    "Empire Institute of Skills Technology, Mandi";

  const sessionLabel = certificate.session || "July 2025 To June 2026";
  const subjectsInline = isDcaCourse(certificate.courseName, certificate.courseCode)
    ? DCA_DIPLOMA_SUBJECTS_TEXT
    : subjects.map((s) => s.subject).join(", ");

  function handlePrint(mode: "both" | "diploma" | "marksheet") {
    setViewDoc(mode);
    let styleEl = document.getElementById("esi-portrait-cert-print-style");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "esi-portrait-cert-print-style";
      styleEl.innerHTML = `@media print { @page { size: A4 portrait; margin: 0; } }`;
      document.head.appendChild(styleEl);
    }
    setTimeout(() => {
      document.body.classList.add("print-certificate-mode");
      window.print();
      setTimeout(() => {
        document.body.classList.remove("print-certificate-mode");
      }, 500);
    }, 120);
  }

  async function handleDownloadCustomPdf(which: "diploma" | "marksheet" | "both") {
    if (!coursePdfTpl) return;
    setPdfBusy(which);
    try {
      const qrPng = await generateQrPngDataUrl(verifyUrl);
      const fillPayload = {
        certificateNumber: certificate.certificateNumber,
        enrollmentNumber: certificate.enrollmentNumber,
        studentName: certificate.studentName,
        fatherName: certificate.fatherName,
        dob: certificate.dob,
        courseName: certificate.courseName,
        duration: certificate.duration,
        session: sessionLabel,
        studyCentre,
        issueDate: certificate.issueDate,
        completionDate: certificate.completionDate,
        grade: certificate.grade,
        percentage: Number(pct),
        marksObtained: totalSecured,
        totalMarks: totalMax,
        subjects,
        photoUrl: certificate.photoUrl || null,
        qrPngDataUrl: qrPng,
        directorStampUrl,
        directorSignUrl,
        controllerSignUrl,
      };
      const safeEnr = (certificate.enrollmentNumber || certificate.certificateNumber || "student").replace(/[^A-Z0-9_-]/gi, "_");
      if (which === "diploma" && coursePdfTpl.diplomaPdfUrl) {
        const bytes = await fillPdfTemplateBytes(
          coursePdfTpl.diplomaPdfUrl,
          coursePdfTpl.diplomaFields || [],
          fillPayload
        );
        triggerPdfDownload(bytes, `${safeEnr}_Diploma.pdf`, true);
      } else if (which === "marksheet" && coursePdfTpl.marksheetPdfUrl) {
        const bytes = await fillPdfTemplateBytes(
          coursePdfTpl.marksheetPdfUrl,
          coursePdfTpl.marksheetFields || [],
          fillPayload
        );
        triggerPdfDownload(bytes, `${safeEnr}_Marksheet.pdf`, true);
      } else if (which === "both") {
        const list: Uint8Array[] = [];
        if (coursePdfTpl.diplomaPdfUrl) {
          list.push(
            await fillPdfTemplateBytes(
              coursePdfTpl.diplomaPdfUrl,
              coursePdfTpl.diplomaFields || [],
              fillPayload
            )
          );
        }
        if (coursePdfTpl.marksheetPdfUrl) {
          list.push(
            await fillPdfTemplateBytes(
              coursePdfTpl.marksheetPdfUrl,
              coursePdfTpl.marksheetFields || [],
              fillPayload
            )
          );
        }
        if (list.length > 0) {
          const merged = list.length > 1 ? await mergePdfBytesList(list) : list[0];
          triggerPdfDownload(merged, `${safeEnr}_Diploma_and_Marksheet.pdf`, true);
        }
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to generate custom PDF.");
    } finally {
      setPdfBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {showActions && coursePdfTpl && (coursePdfTpl.hasDiplomaPdf || coursePdfTpl.hasMarksheetPdf) && (
        <div className="no-print bg-emerald-50 border-2 border-emerald-300 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
          <div>
            <p className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
              Custom Course PDF Template Active (Auto-Filled with Student Details &amp; Marks)
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              Is course ka uploaded PDF format automatically student details, photo, QR, stamp,
              signatures aur entered marks ke saath fill ho chuka hai.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {coursePdfTpl.hasDiplomaPdf && (
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => handleDownloadCustomPdf("diploma")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold shadow disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {pdfBusy === "diploma" ? "Filling..." : "Open Filled Diploma PDF"}
              </button>
            )}
            {coursePdfTpl.hasMarksheetPdf && (
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => handleDownloadCustomPdf("marksheet")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {pdfBusy === "marksheet" ? "Filling..." : "Open Filled Marksheet PDF"}
              </button>
            )}
            {coursePdfTpl.hasDiplomaPdf && coursePdfTpl.hasMarksheetPdf && (
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={() => handleDownloadCustomPdf("both")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F07228] hover:bg-[#D65B14] text-white text-xs font-bold shadow disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {pdfBusy === "both" ? "Merging..." : "Download Combined PDF"}
              </button>
            )}
          </div>
        </div>
      )}

      {showActions && (
        <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div>
            <p className="text-xs font-extrabold text-[#0B3D62] uppercase tracking-wider">
              Official A4 Portrait Diploma &amp; Marksheet Ready
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Sr. No.:{" "}
              <strong className="font-mono text-[#D65B14]">
                {certificate.certificateNumber}
              </strong>{" "}
              • Enrollment:{" "}
              <strong className="font-mono text-[#0B3D62]">
                {certificate.enrollmentNumber}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewDoc("diploma")}
                className={`px-3 py-1.5 inline-flex items-center gap-1 ${
                  viewDoc === "diploma"
                    ? "bg-[#0B3D62] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Award className="w-3.5 h-3.5" /> Diploma
              </button>
              <button
                type="button"
                onClick={() => setViewDoc("marksheet")}
                className={`px-3 py-1.5 inline-flex items-center gap-1 border-l border-slate-300 ${
                  viewDoc === "marksheet"
                    ? "bg-[#0B3D62] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Marksheet
              </button>
              <button
                type="button"
                onClick={() => setViewDoc("both")}
                className={`px-3 py-1.5 inline-flex items-center gap-1 border-l border-slate-300 ${
                  viewDoc === "both"
                    ? "bg-[#0B3D62] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Both
              </button>
            </div>

            <a
              href={`/verify-certificate?cert=${encodeURIComponent(
                certificate.certificateNumber
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Verify
            </a>
            <button
              type="button"
              onClick={() => handlePrint("diploma")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8A5A2B] hover:bg-[#704720] text-white text-xs font-bold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Diploma
            </button>
            <button
              type="button"
              onClick={() => handlePrint("marksheet")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E7490] hover:bg-[#0B5E75] text-white text-xs font-bold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Marksheet
            </button>
            <button
              type="button"
              onClick={() => handlePrint("both")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold shadow"
            >
              <Printer className="w-4 h-4" />
              Print Both (PDF)
            </button>
          </div>
        </div>
      )}

      {/* Printable Container (1 or 2 Exact A4 Portrait Sheets) */}
      <div className="overflow-x-auto pb-4">
        <div id="printable-certificate" className="space-y-8 print:space-y-0">
          {/* SHEET 1: OFFICIAL DIPLOMA CERTIFICATE */}
          {(viewDoc === "both" || viewDoc === "diploma") && (
            <OrnamentalSheetFrame>
              <OfficialHeaderBlock
                certificateNumber={certificate.certificateNumber}
                photoUrl={certificate.photoUrl}
                studentName={certificate.studentName}
              />

              {/* DIPLOMA Ribbon & Session */}
              <div className="text-center mt-2">
                <div className="inline-block px-9 py-1.5 bg-[#8E6230] text-white text-[19px] font-extrabold tracking-[0.14em] uppercase rounded-[2px] shadow-sm">
                  DIPLOMA
                </div>
                <p className="text-[13px] font-bold text-[#1E1E1E] mt-2">
                  Session : {sessionLabel}
                </p>
              </div>

              {/* Bilingual Student Details */}
              <div className="space-y-3.5 my-3 text-[13px] text-[#1A1A1A]">
                <div className="grid grid-cols-12 items-start">
                  <div className="col-span-6 leading-snug">
                    <p className="text-[11.5px] font-semibold">प्रमाणित किया जाता है कि</p>
                    <p className="font-bold tracking-wide">CERTIFIED THAT</p>
                  </div>
                  <div className="col-span-6 flex items-baseline gap-3 leading-snug">
                    <div>
                      <p className="text-[11.5px] font-semibold">पंजीकरण संख्या</p>
                      <p className="font-bold tracking-wide">ENROLLMENT NO.</p>
                    </div>
                    <div className="font-extrabold text-[14px] tracking-wide text-[#111]">
                      {certificate.enrollmentNumber}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-snug">
                    <p className="text-[11.5px] font-semibold">श्री/सुश्री</p>
                    <p className="font-bold">MR. /MRS.</p>
                  </div>
                  <div className="col-span-8 text-[15px] font-extrabold text-[#111]">
                    {certificate.studentName}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-snug">
                    <p className="text-[11.5px] font-semibold">पिता का नाम</p>
                    <p className="font-bold">FATHER&apos;S NAME</p>
                  </div>
                  <div className="col-span-8 text-[14.5px] font-bold text-[#111]">
                    {certificate.fatherName}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-snug">
                    <p className="text-[11.5px] font-semibold">पूरा कर लिया है</p>
                    <p className="font-bold">HAVE COMPLETED</p>
                  </div>
                  <div className="col-span-8 text-[14.5px] font-extrabold text-[#111]">
                    {certificate.courseName}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-snug">
                    <p className="text-[11.5px] font-semibold">अध्ययन केन्द्र</p>
                    <p className="font-bold">AT STUDY CENTRE</p>
                  </div>
                  <div className="col-span-8 text-[14px] font-bold text-[#111]">
                    {studyCentre}
                  </div>
                </div>

                {/* Subjects List */}
                <div className="pt-1 leading-relaxed">
                  <p className="text-[11.5px] font-semibold">निम्न विषयों के साथ</p>
                  <p className="text-[12.5px]">
                    <span className="font-bold">WITH THE FOLLOWING SUBJECTS :</span>{" "}
                    <span className="font-medium text-[#111]">{subjectsInline}</span>
                  </p>
                </div>

                {/* Grade & Percentage */}
                <div className="grid grid-cols-12 items-start pt-2">
                  <div className="col-span-3 leading-snug">
                    <p className="text-[11.5px] font-semibold">ग्रेड</p>
                    <p className="text-[14px] font-extrabold">
                      Grade &nbsp;{certificate.grade}
                    </p>
                  </div>
                  <div className="col-span-9 leading-snug">
                    <p className="text-[11.5px] font-semibold">अंक हासिल किये है ।</p>
                    <p className="text-[14px] font-bold">
                      He/She has secured <span className="font-extrabold">{pct} %</span> Marks.
                    </p>
                  </div>
                </div>
              </div>

              <OfficialFooterBlock
                issueDate={certificate.issueDate}
                verifyUrl={verifyUrl}
                directorStampUrl={directorStampUrl}
                directorSignUrl={directorSignUrl}
                controllerSignUrl={controllerSignUrl}
              />
            </OrnamentalSheetFrame>
          )}

          {/* SHEET 2: OFFICIAL SUBJECT-WISE MARKSHEET */}
          {(viewDoc === "both" || viewDoc === "marksheet") && (
            <OrnamentalSheetFrame>
              <OfficialHeaderBlock
                certificateNumber={certificate.certificateNumber}
                photoUrl={certificate.photoUrl}
                studentName={certificate.studentName}
              />

              {/* MARKSHEET Heading & Session */}
              <div className="text-center mt-1">
                <div className="inline-block text-[18px] font-extrabold tracking-[0.12em] uppercase text-[#111] border-b-2 border-[#111] pb-0.5">
                  MARKSHEET
                </div>
                <p className="text-[12.5px] font-bold text-[#1E1E1E] mt-1">
                  Session : {sessionLabel}
                </p>
              </div>

              {/* Bilingual Student Details (Exact Left-Aligned 4-Row Grid) */}
              <div className="space-y-1.5 mt-2 text-[12px] text-[#1A1A1A]">
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-tight pr-2">
                    <p className="text-[10.5px] font-semibold">प्रमाणित किया जाता है कि श्री/सुश्री</p>
                    <p className="font-bold">CERTIFIED THAT SHRI/SUSHRI</p>
                  </div>
                  <div className="col-span-3 font-extrabold text-[13.5px] text-[#111] leading-tight pr-2">
                    {certificate.studentName}
                  </div>
                  <div className="col-span-5 flex items-baseline justify-between leading-tight pl-2">
                    <div>
                      <p className="text-[10.5px] font-semibold">पंजीकरण संख्या</p>
                      <p className="font-bold">ENROLLMENT NO.</p>
                    </div>
                    <div className="font-extrabold text-[13px] text-[#111]">
                      {certificate.enrollmentNumber}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-tight pr-2">
                    <p className="text-[10.5px] font-semibold">पिता का नाम</p>
                    <p className="font-bold">FATHER&apos;S NAME</p>
                  </div>
                  <div className="col-span-3 font-bold text-[13px] text-[#111] leading-tight pr-2">
                    {certificate.fatherName}
                  </div>
                  <div className="col-span-5 flex items-baseline justify-between leading-tight pl-2">
                    <div>
                      <p className="text-[10.5px] font-semibold">प्राप्त किया</p>
                      <p className="font-bold">ACHIEVED</p>
                    </div>
                    <div className="font-extrabold text-[13px] text-[#111]">
                      Grade {certificate.grade}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-tight pr-2">
                    <p className="text-[10.5px] font-semibold">पूरा कर लिया है</p>
                    <p className="font-bold">HAVE COMPLETED</p>
                  </div>
                  <div className="col-span-8 font-extrabold text-[13px] text-[#111]">
                    {certificate.courseName}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-4 leading-tight pr-2">
                    <p className="text-[10.5px] font-semibold">अध्ययन केन्द्र</p>
                    <p className="font-bold">AT STUDY CENTRE</p>
                  </div>
                  <div className="col-span-8 font-bold text-[13px] text-[#111]">
                    {studyCentre}
                  </div>
                </div>
              </div>

              {/* Subject-wise Marks Table */}
              <div className="mt-2">
                <div className="text-[11px] leading-snug mb-1">
                  <p className="font-semibold">विषयवार प्राप्तांक निम्नानुसार अर्जित किए गए है :-</p>
                  <p className="font-bold uppercase">SUBJECT WISE MARKS OBTAINED ARE AS UNDER :-</p>
                </div>

                <table className="w-full border-collapse border border-[#333] text-[12px]">
                  <thead>
                    <tr className="bg-[#F8FAFC]/80">
                      <th className="border border-[#333] py-1.5 px-3 text-center font-extrabold">
                        विषय / SUBJECT
                      </th>
                      <th className="border border-[#333] py-1.5 px-2 text-center font-extrabold w-[92px]">
                        Max
                        <br />
                        Marks
                      </th>
                      <th className="border border-[#333] py-1.5 px-2 text-center font-extrabold w-[92px]">
                        Min
                        <br />
                        Marks
                      </th>
                      <th className="border border-[#333] py-1.5 px-2 text-center font-extrabold w-[104px]">
                        Marks
                        <br />
                        Secured
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((row, idx) => {
                      const rowPad = subjects.length <= 6 ? "py-1.5" : "py-1";
                      return (
                        <tr key={idx}>
                          <td className={`border-x border-[#333] ${rowPad} px-3 font-medium text-[#111]`}>
                            {row.subject}
                          </td>
                          <td className={`border-x border-[#333] ${rowPad} px-2 text-center font-semibold`}>
                            {row.maxMarks}
                          </td>
                          <td className={`border-x border-[#333] ${rowPad} px-2 text-center font-semibold`}>
                            {row.minMarks}
                          </td>
                          <td className={`border-x border-[#333] ${rowPad} px-2 text-center font-bold text-[#111]`}>
                            {row.marksSecured}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t border-[#333] font-extrabold bg-[#F8FAFC]/70">
                      <td className="border border-[#333] py-1.5 px-3">योग / TOTAL</td>
                      <td className="border border-[#333] py-1.5 px-2 text-center">{totalMax}</td>
                      <td className="border border-[#333] py-1.5 px-2 text-center">{totalMin}</td>
                      <td className="border border-[#333] py-1.5 px-2 text-center">
                        {totalSecured}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Performance Grade Legend Table */}
                <table className="w-[82%] mx-auto border-collapse border border-[#333] text-[10.5px] mt-2.5 text-center">
                  <tbody>
                    <tr>
                      <td className="border border-[#333] px-2 py-1 text-left font-bold">
                        Performance
                        <br />
                        Mark Range
                        <br />
                        Grade
                      </td>
                      <td className="border border-[#333] px-2 py-1">
                        <div className="font-bold">Excellent</div>
                        <div>(85%-100%)</div>
                        <div className="font-extrabold">(A+)</div>
                      </td>
                      <td className="border border-[#333] px-2 py-1">
                        <div className="font-bold">Very Good</div>
                        <div>(75%-84%)</div>
                        <div className="font-extrabold">(A)</div>
                      </td>
                      <td className="border border-[#333] px-2 py-1">
                        <div className="font-bold">Good</div>
                        <div>(60%-74%)</div>
                        <div className="font-extrabold">(B)</div>
                      </td>
                      <td className="border border-[#333] px-2 py-1">
                        <div className="font-bold">Satisfactory</div>
                        <div>(40%-59%)</div>
                        <div className="font-extrabold">(C)</div>
                      </td>
                      <td className="border border-[#333] px-2 py-1">
                        <div className="font-bold">Failure</div>
                        <div>(below 40%)</div>
                        <div className="font-extrabold">(F)</div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <OfficialFooterBlock
                issueDate={certificate.issueDate}
                verifyUrl={verifyUrl}
                directorStampUrl={directorStampUrl}
                directorSignUrl={directorSignUrl}
                controllerSignUrl={controllerSignUrl}
              />
            </OrnamentalSheetFrame>
          )}
        </div>
      </div>
    </div>
  );
}
