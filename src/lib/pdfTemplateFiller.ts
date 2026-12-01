import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface PdfFieldPlacement {
  key: string;
  label: string;
  kind: "text" | "image";
  xPct: number; // 0..100 from left
  yPct: number; // 0..100 from top
  fontSize?: number; // pt (for text)
  bold?: boolean;
  color?: string; // hex e.g. "#111111"
  align?: "left" | "center" | "right";
  widthPct?: number; // 0..100 (for image)
  heightPct?: number; // 0..100 (for image)
}

export interface CoursePdfTemplateData {
  courseId: string;
  hasDiplomaPdf: boolean;
  hasMarksheetPdf: boolean;
  diplomaPdfUrl: string | null;
  marksheetPdfUrl: string | null;
  diplomaFields: PdfFieldPlacement[];
  marksheetFields: PdfFieldPlacement[];
  updatedAt?: string | null;
}

export interface PdfFillSubjectRow {
  subject: string;
  maxMarks: number;
  minMarks: number;
  marksSecured: number;
}

export interface PdfFillPayload {
  certificateNumber: string;
  enrollmentNumber: string;
  studentName: string;
  fatherName: string;
  dob?: string | null;
  courseName: string;
  duration: string;
  session?: string | null;
  studyCentre?: string | null;
  issueDate: string;
  completionDate?: string | null;
  grade: string;
  percentage: number;
  marksObtained?: number | null;
  totalMarks?: number | null;
  subjects?: PdfFillSubjectRow[];
  photoUrl?: string | null;
  qrPngDataUrl?: string | null;
  directorStampUrl?: string | null;
  directorSignUrl?: string | null;
  controllerSignUrl?: string | null;
}

export interface FieldCatalogItem {
  key: string;
  label: string;
  kind: "text" | "image";
  sample: string;
  defaultFontSize?: number;
  defaultWidthPct?: number;
  defaultHeightPct?: number;
  group: "student" | "marks" | "media";
}

export function buildFieldCatalog(
  doc: "diploma" | "marksheet",
  courseSubjects: { subject: string; maxMarks: number; minMarks: number }[] = []
): FieldCatalogItem[] {
  const base: FieldCatalogItem[] = [
    { key: "studentName", label: "Student Name", kind: "text", sample: "ROHIT KUMAR", defaultFontSize: 13, group: "student" },
    { key: "fatherName", label: "Father's Name", kind: "text", sample: "PURAN SINGH", defaultFontSize: 12, group: "student" },
    { key: "enrollmentNumber", label: "Enrollment No.", kind: "text", sample: "ESI0127DCA10001", defaultFontSize: 11, group: "student" },
    { key: "serialNumber", label: "Serial / Cert. No.", kind: "text", sample: "SNDCA2710001", defaultFontSize: 11, group: "student" },
    { key: "courseName", label: "Course Name", kind: "text", sample: "Diploma in Computer Application", defaultFontSize: 12, group: "student" },
    { key: "duration", label: "Course Duration", kind: "text", sample: "1 Year", defaultFontSize: 11, group: "student" },
    { key: "session", label: "Academic Session", kind: "text", sample: "Jan 2027", defaultFontSize: 11, group: "student" },
    { key: "studyCentre", label: "Study Centre", kind: "text", sample: "Empire Skills India, Mandi", defaultFontSize: 11, group: "student" },
    { key: "dob", label: "Date of Birth", kind: "text", sample: "15/08/2002", defaultFontSize: 11, group: "student" },
    { key: "issueDate", label: "Date of Issue", kind: "text", sample: "01/12/2026", defaultFontSize: 11, group: "student" },
    { key: "grade", label: "Awarded Grade", kind: "text", sample: "A", defaultFontSize: 12, group: "marks" },
    { key: "percentage", label: "Percentage (%)", kind: "text", sample: "82.50%", defaultFontSize: 11, group: "marks" },
    { key: "totalMaxMarks", label: "Total Max Marks", kind: "text", sample: "500", defaultFontSize: 11, group: "marks" },
    { key: "totalMinMarks", label: "Total Min Marks", kind: "text", sample: "200", defaultFontSize: 11, group: "marks" },
    { key: "totalMarksObtained", label: "Total Marks Obtained", kind: "text", sample: "412", defaultFontSize: 11, group: "marks" },
    { key: "photo", label: "Student Photo", kind: "image", sample: "PHOTO", defaultWidthPct: 12, defaultHeightPct: 11, group: "media" },
    { key: "qrCode", label: "Verification QR Code", kind: "image", sample: "QR", defaultWidthPct: 11, defaultHeightPct: 8, group: "media" },
    { key: "officialStamp", label: "Official Stamp", kind: "image", sample: "STAMP", defaultWidthPct: 13, defaultHeightPct: 9, group: "media" },
    { key: "directorSign", label: "Director Sign (Green)", kind: "image", sample: "DIR SIGN", defaultWidthPct: 15, defaultHeightPct: 5, group: "media" },
    { key: "controllerSign", label: "Controller Sign", kind: "image", sample: "CTRL SIGN", defaultWidthPct: 14, defaultHeightPct: 5, group: "media" },
  ];

  if (doc === "marksheet") {
    const subCount = Math.max(courseSubjects.length, 6);
    for (let i = 0; i < subCount; i++) {
      const subName = courseSubjects[i]?.subject || `Subject ${i + 1}`;
      const shortName = subName.length > 26 ? `${subName.slice(0, 24)}…` : subName;
      base.push({
        key: `sub_${i}_marks`,
        label: `Sub ${i + 1} Marks (${shortName})`,
        kind: "text",
        sample: "82",
        defaultFontSize: 11,
        group: "marks",
      });
    }
  }

  return base;
}

function formatDateDDMMYYYY(raw?: string | null): string {
  const s = (raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  }
  return s;
}

function hexToRgb(hex?: string) {
  const clean = (hex || "#111111").replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return rgb(r, g, b);
    }
  }
  return rgb(0.07, 0.07, 0.07);
}

function resolveTextValue(key: string, data: PdfFillPayload): string {
  const subs = data.subjects || [];
  const totMax = subs.length > 0
    ? subs.reduce((s, r) => s + (Number(r.maxMarks) || 0), 0)
    : Number(data.totalMarks || 0);
  const totMin = subs.length > 0
    ? subs.reduce((s, r) => s + (Number(r.minMarks) || 0), 0)
    : Math.round(totMax * 0.4);
  const totObt = subs.length > 0
    ? subs.reduce((s, r) => s + (Number(r.marksSecured) || 0), 0)
    : Number(data.marksObtained || 0);

  if (key.startsWith("sub_") && key.endsWith("_marks")) {
    const idx = Number(key.replace("sub_", "").replace("_marks", ""));
    const row = subs[idx];
    return row ? String(row.marksSecured ?? "") : "";
  }

  switch (key) {
    case "studentName":
      return (data.studentName || "").toUpperCase();
    case "fatherName":
      return (data.fatherName || "").toUpperCase();
    case "enrollmentNumber":
      return (data.enrollmentNumber || "").toUpperCase();
    case "serialNumber":
      return (data.certificateNumber || "").toUpperCase();
    case "courseName":
      return data.courseName || "";
    case "duration":
      return data.duration || "";
    case "session":
      return data.session || "";
    case "studyCentre":
      return data.studyCentre || "Empire Institute of Skills Technology, Mandi";
    case "dob":
      return formatDateDDMMYYYY(data.dob);
    case "issueDate":
      return formatDateDDMMYYYY(data.issueDate);
    case "grade":
      return data.grade || "";
    case "percentage":
      return `${Number(data.percentage || 0).toFixed(2)}%`;
    case "totalMaxMarks":
      return totMax > 0 ? String(totMax) : "";
    case "totalMinMarks":
      return totMin > 0 ? String(totMin) : "";
    case "totalMarksObtained":
      return totObt > 0 ? String(totObt) : "";
    default:
      return "";
  }
}

function resolveImageSource(key: string, data: PdfFillPayload): string | null {
  switch (key) {
    case "photo":
      return data.photoUrl || null;
    case "qrCode":
      return data.qrPngDataUrl || null;
    case "officialStamp":
      return data.directorStampUrl || "/cert-assets/official-stamp.png";
    case "directorSign":
      return data.directorSignUrl || "/cert-assets/director-sign.png?v=2";
    case "controllerSign":
      return data.controllerSignUrl || "/cert-assets/controller-sign.png?v=2";
    default:
      return null;
  }
}

async function imageUrlToPngBytes(src: string): Promise<Uint8Array | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 300;
    canvas.height = img.naturalHeight || 300;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    const b64 = dataUrl.split(",")[1];
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export async function generateQrPngDataUrl(url: string): Promise<string | null> {
  // Uses QR SVG rendered in DOM if available, or generates a crisp QR canvas fallback via qrcode SVG
  try {
    const svgEl = document.querySelector<SVGSVGElement>("[data-esi-cert-qr='1'] svg");
    if (!svgEl) return null;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const objUrl = URL.createObjectURL(svgBlob);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = objUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, 240, 240);
      ctx.drawImage(img, 10, 10, 220, 220);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export async function fillPdfTemplateBytes(
  pdfUrl: string,
  fields: PdfFieldPlacement[],
  data: PdfFillPayload
): Promise<Uint8Array> {
  const resp = await fetch(pdfUrl, { credentials: "include" });
  if (!resp.ok) {
    throw new Error(`Could not load PDF template (HTTP ${resp.status}).`);
  }
  const pdfBytes = await resp.arrayBuffer();
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const page = pdfDoc.getPages()[0];
  if (!page) throw new Error("Uploaded PDF has no pages.");

  const { width, height } = page.getSize();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  for (const field of fields) {
    if (field.kind === "text") {
      const text = resolveTextValue(field.key, data);
      if (!text) continue;
      const size = Math.max(6, Math.min(36, Number(field.fontSize || 11)));
      const font = field.bold !== false ? fontBold : fontRegular;
      const textWidth = font.widthOfTextAtSize(text, size);
      let x = (field.xPct / 100) * width;
      if (field.align === "center") x -= textWidth / 2;
      else if (field.align === "right") x -= textWidth;
      // Convert top-down percentage to PDF bottom-up baseline
      const y = height - (field.yPct / 100) * height - size * 0.8;

      page.drawText(text, {
        x: Math.max(4, Math.min(width - 4, x)),
        y: Math.max(4, Math.min(height - 4, y)),
        size,
        font,
        color: hexToRgb(field.color),
      });
    } else if (field.kind === "image") {
      const src = resolveImageSource(field.key, data);
      if (!src) continue;
      const pngBytes = await imageUrlToPngBytes(src);
      if (!pngBytes) continue;
      const embedded = await pdfDoc.embedPng(pngBytes);
      const boxW = ((field.widthPct || 12) / 100) * width;
      const boxH = ((field.heightPct || 10) / 100) * height;
      const scale = Math.min(boxW / embedded.width, boxH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const x = (field.xPct / 100) * width + (boxW - drawW) / 2;
      const y = height - (field.yPct / 100) * height - boxH + (boxH - drawH) / 2;
      page.drawImage(embedded, {
        x: Math.max(0, x),
        y: Math.max(0, y),
        width: drawW,
        height: drawH,
      });
    }
  }

  return await pdfDoc.save();
}

export async function mergePdfBytesList(list: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of list) {
    const src = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const p of copied) merged.addPage(p);
  }
  return await merged.save();
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string, openInTab = false) {
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  if (openInTab) {
    window.open(url, "_blank", "noopener,noreferrer");
  } else {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
