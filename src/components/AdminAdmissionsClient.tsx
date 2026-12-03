"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  Eye,
  Plus,
  Search,
  Award,
  X,
  User,
  Trash2,
  Printer,
  IndianRupee,
  Building2,
  Pencil,
  Save,
  Upload,
  FileSpreadsheet,
  RotateCcw,
} from "lucide-react";
import {
  ACADEMIC_SESSIONS,
  ADMIN_ALL_SESSIONS,
  isBackSession,
  RELIGION_OPTIONS,
  STUDY_MODES,
} from "@/lib/constants";
import {
  dobToIso,
  formatDisplayDate,
  formatDobTyping,
  formatINR,
} from "@/lib/generators";
import { apiFetch } from "@/lib/api";
import { cleanSignatureToPng } from "@/lib/signatureCleaner";
import { PrintableAdmissionForm } from "./PrintableAdmissionForm";
import {
  AdmissionWizard,
  type FranchiseCenterOption,
} from "./AdmissionWizard";
import { useAdminCenter } from "./AdminCenterContext";

interface FeePaymentEntry {
  id: string;
  amount: number;
  feeType?: string;
  mode: string;
  receiptNo: string;
  date: string;
  remarks?: string;
}

const FEE_HEAD_OPTIONS = [
  "Registration + Admission Fee",
  "Registration Fee",
  "Admission Fee",
  "Monthly Fee (Month 1)",
  "Monthly Fee (Month 2)",
  "Monthly Fee (Month 3)",
  "Monthly Fee (Month 4)",
  "Monthly Fee (Month 5)",
  "Monthly Fee (Month 6)",
  "Monthly Fee (Month 7)",
  "Monthly Fee (Month 8)",
  "Monthly Fee (Month 9)",
  "Monthly Fee (Month 10)",
  "Monthly Fee (Month 11)",
  "Monthly Fee (Month 12)",
  "1st Semester Fee",
  "2nd Semester Fee",
  "Examination Fee",
  "Full Course Fee",
  "Other / Custom",
];

interface ApplicationRow {
  id: string;
  applicationRef: string;
  status: string;
  enrollmentNumber: string | null;
  serialNumber?: string | null;
  courseId: string | null;
  courseName: string;
  courseCode: string;
  session: string;
  studyMode: string;
  fullName: string;
  fatherName: string;
  motherName: string;
  dob: string;
  gender: string;
  category: string;
  aadharNumber: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  qualificationsJson: string;
  extraDetailsJson?: string | null;
  totalFee?: number;
  courseTotalFee?: number;
  discountPercent?: number;
  discountAmount?: number;
  courseFeeBreakdownJson?: string | null;
  feePaid?: number;
  feePaymentsJson?: string | null;
  photoUrl: string | null;
  signatureUrl: string | null;
  marksheetUrl: string | null;
  idProofUrl: string | null;
  isCompleted: boolean;
  grade: string | null;
  percentage: number | null;
  franchiseId?: string | null;
  franchiseName?: string | null;
  franchiseCode?: string | null;
  franchiseForwardFee?: number;
  franchiseRemainingBase?: number;
  franchiseRoyalty15?: number;
  franchiseTotalDue?: number;
  franchisePaidToMain?: number;
  franchisePendingToMain?: number;
  franchisePaymentsJson?: string | null;
  createdAt: string;
}

function isFranchiseRoyaltyApp(app: { franchiseId?: string | null; franchiseCode?: string | null }): boolean {
  return Boolean(app.franchiseId) && (app.franchiseCode || "").toUpperCase() !== "ESI-CTR-001";
}

interface CourseOption {
  id: string;
  code: string;
  title: string;
  category: string;
  duration: string;
  eligibility: string;
  fee: number;
  registrationFee: number;
  feeBreakdownJson?: string | null;
}

export function AdminAdmissionsClient({
  initialApplications,
  courses,
  franchises = [],
}: {
  initialApplications: ApplicationRow[];
  courses: CourseOption[];
  franchises?: FranchiseCenterOption[];
}) {
  const [applications, setApplications] =
    useState<ApplicationRow[]>(initialApplications);
  const { centers, selectedCenterId, setSelectedCenterId } = useAdminCenter();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [courseFilter, setCourseFilter] = useState<string>("ALL");
  const [sessionFilter, setSessionFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ApplicationRow | null>(null);
  const [printFormApp, setPrintFormApp] = useState<ApplicationRow | null>(null);
  const [feeModalApp, setFeeModalApp] = useState<ApplicationRow | null>(null);
  const [feeModalMode, setFeeModalMode] = useState<"APPROVE" | "COLLECT">("APPROVE");
  const [feeTotalInput, setFeeTotalInput] = useState("0");
  const [feeDiscountPct, setFeeDiscountPct] = useState("0");
  const [feeReceiveInput, setFeeReceiveInput] = useState("0");
  const [feeHeadInput, setFeeHeadInput] = useState("Registration + Admission Fee");
  const [feePayMode, setFeePayMode] = useState("Cash");
  const [feeReceiptNo, setFeeReceiptNo] = useState("");
  const [feePayDate, setFeePayDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeRemarks, setFeeRemarks] = useState("");
  const [savingFee, setSavingFee] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Full Student Edit Modal State
  const [editApp, setEditApp] = useState<ApplicationRow | null>(null);
  const [editForm, setEditForm] = useState({
    enrollmentNumber: "",
    serialNumber: "",
    courseId: "",
    session: "",
    studyMode: "Regular",
    franchiseId: "",
    fullName: "",
    relationType: "S/o",
    fatherName: "",
    motherName: "",
    dob: "",
    gender: "Male",
    category: "General",
    religion: "Hindu",
    nationality: "INDIAN",
    identificationMark: "",
    aadharNumber: "",
    mobile: "",
    telephone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    photoUrl: "",
    signatureUrl: "",
    marksheetUrl: "",
    idProofUrl: "",
  });
  const [editExtraRaw, setEditExtraRaw] = useState<Record<string, unknown>>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  function isoToDobDisplay(iso?: string | null): string {
    const s = (iso || "").trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return s;
  }

  function openEditModal(app: ApplicationRow) {
    let extra: Record<string, unknown> = {};
    if (app.extraDetailsJson) {
      try {
        const parsed = JSON.parse(app.extraDetailsJson);
        if (parsed && typeof parsed === "object") extra = parsed;
      } catch {
        extra = {};
      }
    }
    const defaultRel =
      typeof extra.relationType === "string" && extra.relationType
        ? extra.relationType
        : app.gender === "Female"
          ? "D/o"
          : "S/o";

    setEditExtraRaw(extra);
    setEditForm({
      enrollmentNumber: app.enrollmentNumber || "",
      serialNumber: app.serialNumber || "",
      courseId: app.courseId || "",
      session: app.session || "",
      studyMode: app.studyMode || "Regular",
      franchiseId: app.franchiseId || "",
      fullName: app.fullName || "",
      relationType: defaultRel,
      fatherName: app.fatherName || "",
      motherName: app.motherName === "—" ? "" : app.motherName || "",
      dob: isoToDobDisplay(app.dob),
      gender: app.gender || "Male",
      category: app.category || "General",
      religion: typeof extra.religion === "string" && extra.religion ? extra.religion : "Hindu",
      nationality: typeof extra.nationality === "string" && extra.nationality ? extra.nationality : "INDIAN",
      identificationMark: typeof extra.identificationMark === "string" ? extra.identificationMark : "",
      aadharNumber: app.aadharNumber || "",
      mobile: app.mobile || "",
      telephone: typeof extra.telephone === "string" ? extra.telephone : "",
      email: app.email || "",
      address: app.address || "",
      city: app.city || "",
      state: app.state || "",
      pincode: app.pincode || "",
      photoUrl: app.photoUrl || "",
      signatureUrl: app.signatureUrl || "",
      marksheetUrl: app.marksheetUrl || "",
      idProofUrl: app.idProofUrl || "",
    });
    setEditError("");
    setEditApp(app);
  }

  function handleEditDocUpload(
    field: "photoUrl" | "signatureUrl" | "marksheetUrl" | "idProofUrl",
    file: File | null
  ) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setEditError("File size must be under 4 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      if (field === "signatureUrl" && file.type.startsWith("image/")) {
        const cleaned = await cleanSignatureToPng(dataUrl);
        setEditForm((prev) => ({ ...prev, [field]: cleaned }));
        return;
      }
      if (file.type.startsWith("image/")) {
        const img = new Image();
        img.onload = () => {
          const maxDim = field === "photoUrl" || field === "signatureUrl" ? 600 : 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL("image/jpeg", 0.85);
            setEditForm((prev) => ({ ...prev, [field]: compressed }));
            return;
          }
          setEditForm((prev) => ({ ...prev, [field]: dataUrl }));
        };
        img.onerror = () => setEditForm((prev) => ({ ...prev, [field]: dataUrl }));
        img.src = dataUrl;
      } else {
        setEditForm((prev) => ({ ...prev, [field]: dataUrl }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editApp) return;
    setEditError("");
    if (!editForm.fullName.trim()) {
      setEditError("Student Full Name is required.");
      return;
    }
    if (!editForm.fatherName.trim()) {
      setEditError("Father's / Husband's Name is required.");
      return;
    }
    const normalizedDob = dobToIso(editForm.dob);
    setSavingEdit(true);
    try {
      const mergedExtra = {
        ...editExtraRaw,
        relationType: editForm.relationType,
        religion: editForm.religion,
        nationality: editForm.nationality,
        identificationMark: editForm.identificationMark,
        telephone: editForm.telephone,
      };
      const payload: Record<string, unknown> = {
        enrollmentNumber: editForm.enrollmentNumber.trim(),
        serialNumber: editForm.serialNumber.trim(),
        courseId: editForm.courseId || undefined,
        session: editForm.session.trim(),
        studyMode: editForm.studyMode,
        franchiseId: editForm.franchiseId,
        fullName: editForm.fullName.trim(),
        fatherName: editForm.fatherName.trim(),
        motherName: editForm.motherName.trim(),
        dob: normalizedDob,
        gender: editForm.gender,
        category: editForm.category,
        aadharNumber: editForm.aadharNumber.trim(),
        mobile: editForm.mobile.trim(),
        email: editForm.email.trim(),
        address: editForm.address.trim(),
        city: editForm.city.trim(),
        state: editForm.state.trim(),
        pincode: editForm.pincode.trim(),
        extraDetailsJson: JSON.stringify(mergedExtra),
        photoUrl: editForm.photoUrl || null,
        signatureUrl: editForm.signatureUrl || null,
        marksheetUrl: editForm.marksheetUrl || null,
        idProofUrl: editForm.idProofUrl || null,
      };

      const res = await apiFetch(`/admissions.php?id=${encodeURIComponent(editApp.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Failed to update student record.");
        return;
      }
      setApplications((prev) =>
        prev.map((a) => (a.id === editApp.id ? data.application : a))
      );
      if (selected?.id === editApp.id) {
        setSelected(data.application);
      }
      setEditApp(null);
      alert("Student record updated successfully! (Any linked certificate has also been synced.)");
    } catch {
      setEditError("Network error while saving student details.");
    } finally {
      setSavingEdit(false);
    }
  }

  // Offline Student Form State
  const [offlineForm, setOfflineForm] = useState({
    courseId: courses[0]?.id || "",
    session: ACADEMIC_SESSIONS[0] as string,
    enrollmentNumber: "",
    serialNumber: "",
    studyMode: STUDY_MODES[0] as string,
    fullName: "",
    fatherName: "",
    motherName: "",
    dob: "",
    gender: "Male",
    category: "General",
    aadharNumber: "",
    mobile: "",
    email: "",
    address: "",
    photoUrl: "",
  });
  const [savingOffline, setSavingOffline] = useState(false);
  const [offlineError, setOfflineError] = useState("");

  const centerOnlyApps =
    selectedCenterId && selectedCenterId !== "ALL"
      ? applications.filter((a) => a.franchiseId === selectedCenterId)
      : applications;

  const uniqueCourseNames = Array.from(
    new Set(centerOnlyApps.map((a) => a.courseName).filter(Boolean))
  ).sort();

  const uniqueSessions = Array.from(
    new Set(centerOnlyApps.map((a) => a.session).filter(Boolean))
  ).sort();

  const fromIso = /^\d{2}\/\d{2}\/\d{4}$/.test(fromDate.trim()) ? dobToIso(fromDate) : "";
  const toIso = /^\d{2}\/\d{2}\/\d{4}$/.test(toDate.trim()) ? dobToIso(toDate) : "";

  const centerFilteredApps = centerOnlyApps.filter((a) => {
    if (courseFilter && courseFilter !== "ALL" && a.courseName !== courseFilter) return false;
    if (sessionFilter && sessionFilter !== "ALL" && a.session !== sessionFilter) return false;
    if (fromIso || toIso) {
      const appDateIso = (a.createdAt || "").slice(0, 10);
      if (fromIso && appDateIso && appDateIso < fromIso) return false;
      if (toIso && appDateIso && appDateIso > toIso) return false;
    }
    return true;
  });

  const filtered = centerFilteredApps.filter((a) => {
    if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${a.fullName} ${a.fatherName} ${a.motherName} ${a.address} ${a.city} ${a.applicationRef} ${a.enrollmentNumber || ""} ${a.serialNumber || ""} ${a.mobile} ${a.courseName} ${a.session} ${a.franchiseName || ""} ${a.franchiseCode || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  function getRelationLabel(app: ApplicationRow): string {
    const isFemale = (app.gender || "").trim().toLowerCase() === "female";
    try {
      const ex = app.extraDetailsJson ? JSON.parse(app.extraDetailsJson) : null;
      if (ex?.relationType) {
        const rel = String(ex.relationType);
        if (isFemale && rel === "S/o") return "D/o";
        return rel;
      }
    } catch {}
    return isFemale ? "D/o" : "S/o";
  }

  function formatDateDDMMYYYY(raw?: string | null): string {
    const s = (raw || "").trim().slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return s || "—";
  }

  function formatFullAddress(app: ApplicationRow): string {
    return [app.address, app.city, app.state, app.pincode]
      .map((v) => (v || "").trim())
      .filter(Boolean)
      .join(", ");
  }

  function handleDownloadExcel() {
    if (filtered.length === 0) {
      alert("No students match the selected filters to export.");
      return;
    }
    const headers = [
      "Sr. No.",
      "Serial No.",
      "Enrollment No.",
      "Application Ref",
      "Student Name",
      "Relation",
      "Father's Name",
      "Mother's Name",
      "DOB (DD/MM/YYYY)",
      "Gender",
      "Category",
      "Aadhar No.",
      "Mobile",
      "Email",
      "Address",
      "Course Name",
      "Course Code",
      "Session",
      "Study Mode",
      "Study Centre",
      "Admission Date",
      "Status",
      "Total Fee (INR)",
      "Discount (%)",
      "Fee Paid (INR)",
      "Pending Fee (INR)",
    ];

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "").replace(/\r?\n/g, " ");
      if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };

    const rows = filtered.map((app, idx) => {
      const isFrRoyalty = isFranchiseRoyaltyApp(app);
      const totalFee = isFrRoyalty
        ? app.franchiseTotalDue || 500
        : app.totalFee || app.courseTotalFee || 0;
      const paidFee = isFrRoyalty ? app.franchisePaidToMain || 0 : app.feePaid || 0;
      const pendingFee = Math.max(0, totalFee - paidFee);
      return [
        idx + 1,
        app.serialNumber || "",
        app.enrollmentNumber || "",
        app.applicationRef || "",
        app.fullName || "",
        getRelationLabel(app),
        app.fatherName || "",
        app.motherName || "",
        formatDateDDMMYYYY(app.dob),
        app.gender || "",
        app.category || "",
        app.aadharNumber ? `'${app.aadharNumber}` : "",
        app.mobile || "",
        app.email || "",
        formatFullAddress(app),
        app.courseName || "",
        app.courseCode || "",
        app.session || "",
        app.studyMode || "",
        app.franchiseName
          ? `${app.franchiseCode ? `[${app.franchiseCode}] ` : ""}${app.franchiseName}`
          : "Main Centre",
        formatDateDDMMYYYY(app.createdAt),
        app.status || "",
        totalFee,
        app.discountPercent || 0,
        paidFee,
        pendingFee,
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slugPart = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
    const parts = ["ESI_Students"];
    if (courseFilter !== "ALL") parts.push(slugPart(courseFilter));
    if (sessionFilter !== "ALL") parts.push(slugPart(sessionFilter));
    if (fromIso || toIso) parts.push(`${fromIso || "start"}_to_${toIso || "today"}`);
    a.href = url;
    a.download = `${parts.join("_")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function openFeeModal(app: ApplicationRow, mode: "APPROVE" | "COLLECT") {
    const isFrRoyalty = isFranchiseRoyaltyApp(app);
    const baseTotal = isFrRoyalty
      ? app.franchiseTotalDue || 500
      : app.totalFee || app.courseTotalFee || 0;
    const paid = isFrRoyalty ? app.franchisePaidToMain || 0 : app.feePaid || 0;
    const pending = Math.max(0, baseTotal - paid);
    setFeeModalApp(app);
    setFeeModalMode(mode);
    setFeeTotalInput(String(baseTotal));
    setFeeDiscountPct(String(app.discountPercent || 0));
    setFeeReceiveInput("");
    setFeeHeadInput(
      isFrRoyalty
        ? "15% Royalty Settlement"
        : mode === "APPROVE"
          ? "Registration + Admission Fee"
          : "Monthly Fee (Month 1)"
    );
    setFeePayMode(isFrRoyalty ? "UPI" : "Cash");
    setFeeReceiptNo("");
    setFeePayDate(new Date().toISOString().slice(0, 10));
    setFeeRemarks("");
  }

  function parsePayments(json?: string | null): FeePaymentEntry[] {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  async function handleSubmitFeeModal(e: React.FormEvent) {
    e.preventDefault();
    if (!feeModalApp) return;
    setSavingFee(true);
    try {
      const isFrRoyalty = isFranchiseRoyaltyApp(feeModalApp);
      const payload: Record<string, unknown> = {};
      if (!isFrRoyalty) {
        const grossTotal = feeModalApp.courseTotalFee || feeModalApp.totalFee || Number(feeTotalInput || 0);
        const discPct = Math.max(0, Math.min(100, Number(feeDiscountPct || 0)));
        const discAmt = Math.round((grossTotal * discPct) / 100);
        payload.discountPercent = discPct;
        payload.discountAmount = discAmt;
        payload.totalFee = Number(feeTotalInput || 0);
      }
      if (feeModalMode === "APPROVE") {
        payload.action = "APPROVE";
      }
      const receivedAmt = Number(feeReceiveInput || 0);
      if (receivedAmt > 0) {
        const payObj = {
          amount: receivedAmt,
          feeType: feeHeadInput,
          mode: feePayMode,
          receiptNo: feeReceiptNo.trim(),
          date: feePayDate,
          remarks: feeRemarks.trim() || feeHeadInput,
        };
        if (isFrRoyalty) {
          payload.franchisePayment = payObj;
        } else {
          payload.payment = payObj;
        }
      }

      const res = await apiFetch(
        `/admissions.php?id=${encodeURIComponent(feeModalApp.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok && data.application) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === feeModalApp.id ? { ...a, ...data.application } : a
          )
        );
        if (selected?.id === feeModalApp.id) {
          setSelected({ ...selected, ...data.application });
        }
        setFeeModalApp(null);
      }
    } finally {
      setSavingFee(false);
    }
  }

  async function handleAction(id: string, action: "APPROVE" | "REJECT") {
    setBusyId(id);
    try {
      const res = await apiFetch(`/admissions.php?id=${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok && data.application) {
        setApplications((prev) =>
          prev.map((a) => (a.id === id ? { ...a, ...data.application } : a))
        );
        if (selected?.id === id) {
          setSelected({ ...selected, ...data.application });
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this admission record permanently?")) return;
    setBusyId(id);
    try {
      const res = await apiFetch(`/admissions.php?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setApplications((prev) => prev.filter((a) => a.id !== id));
        if (selected?.id === id) setSelected(null);
      }
    } finally {
      setBusyId(null);
    }
  }

  function handleOfflinePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setOfflineForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateOffline(e: React.FormEvent) {
    e.preventDefault();
    setSavingOffline(true);
    setOfflineError("");
    try {
      const res = await apiFetch("/admissions.php", {
        method: "POST",
        body: JSON.stringify({
          ...offlineForm,
          autoApprove: true,
          qualifications: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOfflineError(data.error || "Failed to add student.");
      } else {
        setApplications((prev) => [data.application, ...prev]);
        setAddModalOpen(false);
        setOfflineForm({
          courseId: courses[0]?.id || "",
          session: ACADEMIC_SESSIONS[0] as string,
          enrollmentNumber: "",
          serialNumber: "",
          studyMode: STUDY_MODES[0] as string,
          fullName: "",
          fatherName: "",
          motherName: "",
          dob: "",
          gender: "Male",
          category: "General",
          aadharNumber: "",
          mobile: "",
          email: "",
          address: "",
          photoUrl: "",
        });
      }
    } catch {
      setOfflineError("Network error.");
    } finally {
      setSavingOffline(false);
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B3D62] leading-tight">
            Admission &amp; Student Management
          </h1>
          <p className="text-[11px] text-slate-500">
            Filter by course, session or admission date, edit student records, or export to Excel.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shadow-sm"
            title="Download filtered student list as Excel file"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Download Excel ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B3D62] hover:bg-[#135589] text-white text-[11px] font-bold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Offline Student
          </button>
        </div>
      </div>

      {/* Compact Multi-Filter Bar (Course + Session + Date Range + Study Centre + Search) */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {["ALL", "PENDING", "APPROVED", "REJECTED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold border ${statusFilter === st
                    ? "bg-[#0B3D62] text-white border-[#0B3D62]"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
              >
                {st} (
                {st === "ALL"
                  ? centerFilteredApps.length
                  : centerFilteredApps.filter((a) => a.status === st).length}
                )
              </button>
            ))}
          </div>

          {(courseFilter !== "ALL" ||
            sessionFilter !== "ALL" ||
            fromDate ||
            toDate ||
            search ||
            statusFilter !== "ALL" ||
            selectedCenterId !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setCourseFilter("ALL");
                setSessionFilter("ALL");
                setFromDate("");
                setToDate("");
                setSearch("");
                setStatusFilter("ALL");
                setSelectedCenterId("ALL");
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <select
            value={selectedCenterId}
            onChange={(e) => setSelectedCenterId(e.target.value)}
            className="px-2 py-1.5 text-[11px] font-semibold border border-slate-300 rounded bg-white text-[#0B3D62] focus:outline-none focus:ring-1 focus:ring-[#135589]"
          >
            <option value="ALL">All Centres ({centers.length})</option>
            {centers.map((c) => (
              <option key={c.id} value={c.id}>
                [{c.centerCode}] {c.centerName}
              </option>
            ))}
          </select>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-2 py-1.5 text-[11px] font-semibold border border-slate-300 rounded bg-white text-[#0B3D62] focus:outline-none focus:ring-1 focus:ring-[#135589]"
          >
            <option value="ALL">All Courses ({uniqueCourseNames.length})</option>
            {uniqueCourseNames.map((cn) => (
              <option key={cn} value={cn}>
                {cn}
              </option>
            ))}
          </select>

          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="px-2 py-1.5 text-[11px] font-semibold border border-slate-300 rounded bg-white text-[#0B3D62] focus:outline-none focus:ring-1 focus:ring-[#135589]"
          >
            <option value="ALL">All Sessions ({uniqueSessions.length})</option>
            {uniqueSessions.map((ses) => (
              <option key={ses} value={ses}>
                {ses}
              </option>
            ))}
          </select>

          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={fromDate}
            onChange={(e) => setFromDate(formatDobTyping(e.target.value))}
            placeholder="From: DD/MM/YYYY"
            title="Filter Admission From Date (DD/MM/YYYY)"
            className="px-2 py-1.5 text-[11px] border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-[#135589]"
          />

          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={toDate}
            onChange={(e) => setToDate(formatDobTyping(e.target.value))}
            placeholder="To: DD/MM/YYYY"
            title="Filter Admission To Date (DD/MM/YYYY)"
            className="px-2 py-1.5 text-[11px] border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-[#135589]"
          />

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, father..."
              className="w-full pl-7 pr-2 py-1.5 text-[11px] border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#135589]"
            />
          </div>
        </div>
      </div>

      {/* Compact All-Column Student Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-x-auto">
        <table className="w-full text-[11px] text-left border-collapse">
          <thead className="bg-[#0B3D62] text-white uppercase text-[10px] tracking-wide">
            <tr>
              <th className="py-2 px-2 whitespace-nowrap">Sr. / Enr. No.</th>
              <th className="py-2 px-2">Student Name</th>
              <th className="py-2 px-2">Father / Mother Name</th>
              <th className="py-2 px-2">Course &amp; Session</th>
              <th className="py-2 px-2">Address</th>
              <th className="py-2 px-2 whitespace-nowrap">Fee &amp; Status</th>
              <th className="py-2 px-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-500 text-xs">
                  No applications found matching the selected filter.
                </td>
              </tr>
            ) : (
              filtered.map((app, index) => {
                const isFrRoyalty = isFranchiseRoyaltyApp(app);
                const totalFee = isFrRoyalty
                  ? app.franchiseTotalDue || 500
                  : app.totalFee || app.courseTotalFee || 0;
                const paidFee = isFrRoyalty ? app.franchisePaidToMain || 0 : app.feePaid || 0;
                const pendingFee = Math.max(0, totalFee - paidFee);
                const isCleared = totalFee > 0 && pendingFee === 0;
                const fullAddr = formatFullAddress(app);
                return (
                  <tr key={app.id} className="hover:bg-slate-50 align-top">
                    {/* Sr. No. + Serial No. + Enrollment No. */}
                    <td className="py-2 px-2 font-mono whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded bg-slate-100 border border-slate-300 font-bold text-[10px] text-[#0B3D62]">
                          {index + 1}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {formatDateDDMMYYYY(app.createdAt)}
                        </span>
                      </div>
                      {app.enrollmentNumber && (
                        <div className="font-bold text-emerald-700 text-[10.5px] mt-0.5 leading-tight">
                          {app.enrollmentNumber}
                        </div>
                      )}
                      {app.serialNumber && (
                        <div className="text-[10px] font-bold text-[#D65B14] leading-tight">
                          Sr: {app.serialNumber}
                        </div>
                      )}
                    </td>

                    {/* Student Name + Photo + Mobile + Centre */}
                    <td className="py-2 px-2 min-w-[140px]">
                      <div className="flex items-start gap-1.5">
                        <div className="w-7 h-8 rounded border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center mt-0.5">
                          {app.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={app.photoUrl}
                              alt={app.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <p className="font-bold text-[#0B3D62] text-[11px] leading-snug">
                            {app.fullName}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {app.mobile} • DOB: {formatDateDDMMYYYY(app.dob)}
                          </p>
                          {app.franchiseName && (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#D65B14] font-bold text-[9px] leading-none">
                              <Building2 className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate max-w-[120px]">
                                {app.franchiseCode ? `[${app.franchiseCode}] ` : ""}
                                {app.franchiseName}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Father & Mother Name */}
                    <td className="py-2 px-2 min-w-[125px] leading-snug">
                      <p className="font-semibold text-slate-800 text-[10.5px]">
                        <span className="text-slate-500 font-normal">{getRelationLabel(app)}</span>{" "}
                        {app.fatherName}
                      </p>
                      <p className="text-[10px] text-slate-600 mt-0.5">
                        <span className="text-slate-400">Mother:</span>{" "}
                        {app.motherName && app.motherName !== "—" ? app.motherName : "—"}
                      </p>
                    </td>

                    {/* Course & Session */}
                    <td className="py-2 px-2 min-w-[130px] leading-snug">
                      <p className="font-semibold text-slate-800 text-[10.5px]">{app.courseName}</p>
                      <p className="text-[10px] text-[#0B3D62] font-semibold mt-0.5">
                        {app.session}
                        <span className="text-slate-400 font-normal"> • {app.studyMode}</span>
                      </p>
                    </td>

                    {/* Address */}
                    <td className="py-2 px-2 max-w-[155px] leading-snug">
                      <p
                        className="text-[10px] text-slate-600 line-clamp-3 break-words"
                        title={fullAddr || "—"}
                      >
                        {fullAddr || "—"}
                      </p>
                    </td>

                    {/* Fee & Status Combined Compactly */}
                    <td className="py-2 px-2 whitespace-nowrap leading-tight">
                      <div className="flex items-center gap-1 mb-0.5">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded font-bold text-[9px] ${app.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : app.status === "REJECTED"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                        >
                          {app.status}
                        </span>
                        {app.isCompleted && (
                          <span className="inline-block px-1 py-0.5 rounded bg-blue-100 text-[#135589] font-bold text-[9px]">
                            {app.grade || "DONE"}
                          </span>
                        )}
                      </div>
                      {totalFee <= 0 ? (
                        <span className="text-slate-400 text-[10px]">—</span>
                      ) : isCleared ? (
                        <div>
                          <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold text-[9px]">
                            ✓ CLEARED
                          </span>
                          <div className="text-[9.5px] text-slate-500 mt-0.5">
                            {formatINR(paidFee)} / {formatINR(totalFee)}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="inline-block px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-bold text-[9.5px]">
                            Due: {formatINR(pendingFee)}
                          </span>
                          <div className="text-[9.5px] text-slate-600 mt-0.5">
                            {formatINR(paidFee)} / {formatINR(totalFee)}
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Compact Actions */}
                    <td className="py-2 px-2">
                      <div className="flex items-center justify-end gap-1 flex-wrap max-w-[175px] ml-auto">
                        <button
                          type="button"
                          onClick={() => setPrintFormApp(app)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-[#0B3D62] hover:bg-[#135589] text-white font-bold text-[10px]"
                          title="Download / Print 3-Page Official Admission Form"
                        >
                          <Printer className="w-3 h-3" />
                          Form
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelected(app)}
                          className="p-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                          title="View Details & Documents"
                        >
                          <Eye className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(app)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#0B3D62] border border-sky-200 font-bold text-[10px]"
                          title="Edit All Student Details"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>

                        {app.status !== "APPROVED" && (
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() => openFeeModal(app, "APPROVE")}
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve
                          </button>
                        )}

                        {app.status === "APPROVED" && (
                          <button
                            type="button"
                            onClick={() => openFeeModal(app, "COLLECT")}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded font-bold border text-[10px] ${isCleared
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                                : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                              }`}
                            title={
                              isFrRoyalty
                                ? "Record Franchise Royalty Share / View Settlement Ledger"
                                : "Collect Fee / View Payment Receipts"
                            }
                          >
                            <IndianRupee className="w-3 h-3" />
                            {isFrRoyalty ? "Share" : isCleared ? "Ledger" : "Fee"}
                          </button>
                        )}

                        {app.status === "PENDING" && (
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() => handleAction(app.id, "REJECT")}
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[10px] disabled:opacity-50"
                          >
                            <XCircle className="w-3 h-3" />
                            Reject
                          </button>
                        )}

                        {app.status === "APPROVED" &&
                          ((app.courseCode || "").toUpperCase().includes("NIELIT") ||
                            (app.courseName || "").toUpperCase().includes("NIELIT") ? (
                            <span
                              title="NIELIT course certificates are issued directly by NIELIT"
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[9.5px]"
                            >
                              NIELIT
                            </span>
                          ) : (
                            <Link
                              href={`/admin/certificates/generate?studentId=${app.id}`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-[#F07228] hover:bg-[#D65B14] text-white font-bold text-[10px]"
                              title="Generate Diploma & Marksheet"
                            >
                              <Award className="w-3 h-3" />
                              Cert
                            </Link>
                          ))}

                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleDelete(app.id)}
                          className="p-1 rounded text-red-600 hover:bg-red-50"
                          title="Delete Record"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Approve & Fee Collection / Ledger Modal */}
      {feeModalApp && (() => {
        const isFrRoyalty = isFranchiseRoyaltyApp(feeModalApp);
        const payments = parsePayments(
          isFrRoyalty ? feeModalApp.franchisePaymentsJson : feeModalApp.feePaymentsJson
        );
        const alreadyPaid = isFrRoyalty
          ? feeModalApp.franchisePaidToMain || 0
          : feeModalApp.feePaid || 0;
        const totalNum = isFrRoyalty
          ? feeModalApp.franchiseTotalDue || 500
          : Math.max(0, Number(feeTotalInput || 0));
        const receiveNow = Math.max(0, Number(feeReceiveInput || 0));
        const newTotalPaid = alreadyPaid + receiveNow;
        const newPending = Math.max(0, totalNum - newTotalPaid);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
            onClick={() => setFeeModalApp(null)}
          >
            <div
              className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto border-t-4 border-[#0B3D62] shadow-xl p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-[#0B3D62]">
                    {isFrRoyalty
                      ? feeModalMode === "APPROVE"
                        ? "Approve Franchise Admission & Royalty Share"
                        : "Franchise Admin Share (₹500 + 15% Royalty) Ledger"
                      : feeModalMode === "APPROVE"
                        ? "Approve Admission & Record Fee Payment"
                        : "Fee Ledger & Collect Pending Installment"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {feeModalApp.fullName} — {feeModalApp.courseName} (
                    {feeModalApp.enrollmentNumber || feeModalApp.applicationRef})
                    {isFrRoyalty && feeModalApp.franchiseName
                      ? ` • Centre: ${feeModalApp.franchiseName}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFeeModalApp(null)}
                  className="p-1 rounded hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isFrRoyalty && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-[11px] space-y-1">
                  <p className="font-bold text-[#0B3D62] uppercase">
                    Franchise-to-Admin Share Calculation (₹500 + 15%)
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                    <span>
                      Student Course Fee:{" "}
                      <strong>{formatINR(feeModalApp.totalFee || feeModalApp.courseTotalFee || 0)}</strong>
                    </span>
                    <span>
                      Forward Share: <strong>₹500</strong>
                    </span>
                    <span>
                      15% Royalty (on {formatINR(feeModalApp.franchiseRemainingBase || 0)}):{" "}
                      <strong>{formatINR(feeModalApp.franchiseRoyalty15 || 0)}</strong>
                    </span>
                    <span>
                      Total Admin Share: <strong className="text-[#D65B14]">{formatINR(totalNum)}</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Course Fee Bifurcation Reference Box for Admin */}
              {feeModalApp.courseFeeBreakdownJson && (() => {
                try {
                  const fb = JSON.parse(feeModalApp.courseFeeBreakdownJson) as {
                    registrationFee?: number;
                    admissionFee?: number;
                    monthlyFee?: number;
                    sem1Fee?: number;
                    sem2Fee?: number;
                    examFee?: number;
                    examFeeNote?: string;
                  };
                  return (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 text-[11px] space-y-1">
                      <p className="font-bold text-[#0B3D62] uppercase">
                        Course Fee Bifurcation ({feeModalApp.courseName})
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                        {(fb.registrationFee ?? 0) > 0 && (
                          <span>
                            Registration: <strong>{formatINR(fb.registrationFee!)}</strong>
                          </span>
                        )}
                        {(fb.admissionFee ?? 0) > 0 && (
                          <span>
                            Admission: <strong>{formatINR(fb.admissionFee!)}</strong>
                          </span>
                        )}
                        {(fb.monthlyFee ?? 0) > 0 && (
                          <span>
                            Monthly: <strong>{formatINR(fb.monthlyFee!)}/mo</strong>
                          </span>
                        )}
                        {(fb.sem1Fee ?? 0) > 0 && (
                          <span>
                            1st Sem: <strong>{formatINR(fb.sem1Fee!)}</strong>
                          </span>
                        )}
                        {(fb.sem2Fee ?? 0) > 0 && (
                          <span>
                            2nd Sem: <strong>{formatINR(fb.sem2Fee!)}</strong>
                          </span>
                        )}
                        {((fb.examFee ?? 0) > 0 || fb.examFeeNote) && (
                          <span>
                            Exam Fee:{" "}
                            <strong>
                              {fb.examFeeNote || formatINR(fb.examFee || 0)}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                } catch {
                  return null;
                }
              })()}

              {/* TOP Discount Box — Applies on Overall Course + Exam Fee */}
              {!isFrRoyalty && (() => {
                const grossCourseExam =
                  feeModalApp.courseTotalFee || feeModalApp.totalFee || Number(feeTotalInput || 0);
                const discPctNum = Math.max(0, Math.min(100, Number(feeDiscountPct || 0)));
                const discAmtNum = Math.round((grossCourseExam * discPctNum) / 100);
                const netPayable = Math.max(0, grossCourseExam - discAmtNum);
                const remainingAfterDisc = Math.max(0, netPayable - alreadyPaid);
                return (
                  <div className="bg-emerald-50 border-2 border-emerald-300 rounded-lg p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="font-extrabold text-emerald-900 block">
                          Overall Fee Discount (%) on Course + Exam Total ({formatINR(grossCourseExam)})
                        </label>
                        <span className="text-[10.5px] text-emerald-800/90">
                          Discount applies on full Course + Exam fee; already paid ({formatINR(alreadyPaid)}) is deducted to compute new pending balance.
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={feeDiscountPct}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setFeeDiscountPct(raw);
                            const pctVal = Math.max(0, Math.min(100, Number(raw || 0)));
                            const dAmt = Math.round((grossCourseExam * pctVal) / 100);
                            setFeeTotalInput(String(Math.max(0, grossCourseExam - dAmt)));
                          }}
                          placeholder="0"
                          className="w-20 px-2 py-1.5 border border-emerald-400 rounded bg-white font-extrabold text-emerald-900 text-right"
                        />
                        <span className="font-extrabold text-emerald-900">%</span>
                        <button
                          type="button"
                          disabled={savingFee}
                          onClick={async () => {
                            setSavingFee(true);
                            try {
                              const res = await apiFetch(`/admissions.php?id=${feeModalApp.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({
                                  discountPercent: discPctNum,
                                  discountAmount: discAmtNum,
                                  totalFee: netPayable,
                                }),
                              });
                              if (res.ok) {
                                const data = await res.json();
                                setApplications((prev) =>
                                  prev.map((a) => (a.id === feeModalApp.id ? data.application : a))
                                );
                                setFeeModalApp(data.application);
                                setFeeTotalInput(String(netPayable));
                                alert(`Discount ${discPctNum}% (${formatINR(discAmtNum)}) applied! Net Payable: ${formatINR(netPayable)}, Remaining: ${formatINR(remainingAfterDisc)}`);
                              }
                            } finally {
                              setSavingFee(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] disabled:opacity-50"
                        >
                          {savingFee ? "Saving..." : "Apply Discount"}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 pt-1.5 border-t border-emerald-200">
                      <span>
                        Course + Exam Total: <strong>{formatINR(grossCourseExam)}</strong>
                      </span>
                      <span>
                        Discount ({discPctNum}%):{" "}
                        <strong className="text-emerald-700">-{formatINR(discAmtNum)}</strong>
                      </span>
                      <span>
                        Net Payable: <strong className="text-[#0B3D62]">{formatINR(netPayable)}</strong>
                      </span>
                      <span>
                        New Pending:{" "}
                        <strong className="text-red-700">{formatINR(remainingAfterDisc)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Live Fee Summary */}
              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">
                    {isFrRoyalty ? "Total Admin Share" : "Net Payable Course Fee"}
                  </span>
                  <strong className="text-base text-[#0B3D62]">
                    {formatINR(totalNum)}
                  </strong>
                  {!isFrRoyalty && Number(feeDiscountPct || 0) > 0 && (
                    <span className="block text-[10px] font-semibold text-emerald-700 mt-0.5">
                      Includes {Number(feeDiscountPct)}% Discount
                    </span>
                  )}
                </div>
                <div className="p-3 rounded bg-emerald-50 border border-emerald-200">
                  <span className="text-emerald-700 block">
                    {isFrRoyalty ? "Paid to Admin (After Save)" : "Total Paid (After Save)"}
                  </span>
                  <strong className="text-base text-emerald-800">
                    {formatINR(newTotalPaid)}
                  </strong>
                </div>
                <div
                  className={`p-3 rounded border ${newPending === 0 && totalNum > 0
                      ? "bg-emerald-100 border-emerald-300"
                      : "bg-red-50 border-red-200"
                    }`}
                >
                  <span className="block text-slate-600">
                    {isFrRoyalty ? "Pending Admin Share" : "Pending Balance"}
                  </span>
                  {newPending === 0 && totalNum > 0 ? (
                    <strong className="text-xs font-extrabold text-emerald-800 uppercase">
                      {isFrRoyalty ? "✓ COMPLETE PAYMENT" : "✓ ALL FEE CLEARED"}
                    </strong>
                  ) : (
                    <strong className="text-base text-red-700">
                      {formatINR(newPending)}
                    </strong>
                  )}
                </div>
              </div>

              {/* Existing Payment History */}
              {payments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase text-[#0B3D62]">
                    Previous Fee Receipts ({payments.length})
                  </h4>
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="py-1.5 px-2 text-left">Date</th>
                        <th className="py-1.5 px-2 text-left">Fee Head / Remark</th>
                        <th className="py-1.5 px-2 text-left">Mode</th>
                        <th className="py-1.5 px-2 text-left">Receipt / UTR</th>
                        <th className="py-1.5 px-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-1.5 px-2">{formatDisplayDate(p.date)}</td>
                          <td className="py-1.5 px-2">
                            <span className="font-bold text-[#0B3D62]">
                              {p.feeType || "Course Fee"}
                            </span>
                            {p.remarks && p.remarks !== p.feeType && (
                              <span className="block text-[10px] text-slate-500">
                                {p.remarks}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 font-semibold">{p.mode}</td>
                          <td className="py-1.5 px-2 font-mono">{p.receiptNo || "—"}</td>
                          <td className="py-1.5 px-2 text-right font-bold text-emerald-700">
                            {formatINR(p.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Record Payment Form */}
              <form onSubmit={handleSubmitFeeModal} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isFrRoyalty ? "Total Admin Share (₹500 + 15%)" : "Total Applicable Fee (₹) *"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      disabled={isFrRoyalty}
                      value={isFrRoyalty ? String(totalNum) : feeTotalInput}
                      onChange={(e) => setFeeTotalInput(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-bold disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isFrRoyalty ? "Royalty Received from Franchise Now (₹)" : "Fee Received Now (₹)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={feeReceiveInput}
                      onChange={(e) => setFeeReceiveInput(e.target.value)}
                      placeholder={isFrRoyalty ? "e.g., 2500" : "e.g., 5000"}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-bold text-emerald-800"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#0B3D62] mb-1">
                      {isFrRoyalty ? "Settlement Head *" : "Which Fee Received? (Fee Head) *"}
                    </label>
                    {isFrRoyalty ? (
                      <select
                        value={feeHeadInput}
                        onChange={(e) => setFeeHeadInput(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white font-semibold"
                      >
                        <option value="15% Royalty Settlement">15% Royalty Settlement</option>
                        <option value="Partial Royalty Installment">Partial Royalty Installment</option>
                        <option value="Final Royalty Settlement">Final Royalty Settlement</option>
                        <option value="Initial Forward Fee (₹500)">Initial Forward Fee (₹500)</option>
                      </select>
                    ) : (
                      <select
                        value={feeHeadInput}
                        onChange={(e) => setFeeHeadInput(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded bg-white font-semibold"
                      >
                        {FEE_HEAD_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Payment Mode *
                    </label>
                    <select
                      value={feePayMode}
                      onChange={(e) => setFeePayMode(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {feePayMode === "Cash"
                        ? "Cash Receipt Number"
                        : feePayMode === "UPI"
                          ? "UPI Transaction / UTR No."
                          : "Bank Reference / NEFT / IMPS No."}
                    </label>
                    <input
                      type="text"
                      value={feeReceiptNo}
                      onChange={(e) => setFeeReceiptNo(e.target.value)}
                      placeholder={
                        feePayMode === "Cash"
                          ? "e.g., REC-2026-001"
                          : "e.g., UTR / Txn Reference No."
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={feePayDate}
                      onChange={(e) => setFeePayDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Remarks (Optional)
                    </label>
                    <input
                      type="text"
                      value={feeRemarks}
                      onChange={(e) => setFeeRemarks(e.target.value)}
                      placeholder="e.g., 1st Installment / Final Balance"
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setFeeModalApp(null)}
                    className="px-4 py-2 rounded border border-slate-300 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingFee}
                    className="px-5 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-50"
                  >
                    {savingFee
                      ? "Saving..."
                      : feeModalMode === "APPROVE"
                        ? "Confirm Approval & Save Fee"
                        : "Record Fee Payment"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Full-Screen Printable 3-Page Official Admission Form View */}
      {printFormApp && (
        <div className="space-y-4">
          <div className="no-print flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5">
            <span className="text-xs font-bold text-[#0B3D62]">
              Official 3-Page Admission Form — {printFormApp.fullName} (
              {printFormApp.enrollmentNumber || printFormApp.applicationRef})
            </span>
            <button
              type="button"
              onClick={() => setPrintFormApp(null)}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-[#0B3D62]"
            >
              <X className="w-4 h-4" /> Close Form Preview
            </button>
          </div>
          <PrintableAdmissionForm record={printFormApp} />
        </div>
      )}

      {/* View Application Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto border-t-4 border-[#0B3D62] shadow-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0B3D62]">
                  {selected.fullName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Ref: {selected.applicationRef}
                  {selected.enrollmentNumber
                    ? ` | Enrollment: ${selected.enrollmentNumber}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 rounded hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded border border-slate-200">
              <div>
                <span className="text-slate-500">Course: </span>
                <strong className="text-[#0B3D62]">{selected.courseName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Session / Mode: </span>
                <strong>
                  {selected.session} / {selected.studyMode}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Father&apos;s Name: </span>
                <strong>{selected.fatherName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Mother&apos;s Name: </span>
                <strong>{selected.motherName}</strong>
              </div>
              <div>
                <span className="text-slate-500">DOB / Gender / Category: </span>
                <strong>
                  {formatDisplayDate(selected.dob)} | {selected.gender} |{" "}
                  {selected.category}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Aadhar: </span>
                <strong>{selected.aadharNumber || "—"}</strong>
              </div>
              <div>
                <span className="text-slate-500">Mobile / Email: </span>
                <strong>
                  {selected.mobile} | {selected.email}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Address: </span>
                <strong>
                  {selected.address} {selected.city} {selected.state}{" "}
                  {selected.pincode}
                </strong>
              </div>
            </div>

            {/* Uploaded Documents */}
            <div>
              <h4 className="text-xs font-bold uppercase text-[#0B3D62] mb-2">
                Uploaded Documents
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Passport Photo", url: selected.photoUrl },
                  { label: "Signature", url: selected.signatureUrl },
                  { label: "Marksheet", url: selected.marksheetUrl },
                  { label: "ID Proof", url: selected.idProofUrl },
                ].map((doc) => (
                  <div
                    key={doc.label}
                    className="border border-slate-200 rounded p-2 text-center bg-slate-50"
                  >
                    <p className="text-[10px] font-bold text-slate-600 mb-1.5">
                      {doc.label}
                    </p>
                    {doc.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doc.url}
                        alt={doc.label}
                        className="h-24 mx-auto object-contain rounded bg-white"
                      />
                    ) : (
                      <div className="h-24 flex items-center justify-center text-[10px] text-slate-400">
                        Not uploaded
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  const target = selected;
                  setSelected(null);
                  openEditModal(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Student Data
              </button>
              {selected.status !== "APPROVED" && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selected;
                    setSelected(null);
                    openFeeModal(target, "APPROVE");
                  }}
                  className="px-4 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  Approve &amp; Record Fee
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Offline Student Modal — Exact Same 5-Step Official Admission Form with Mandatory Manual Enrollment & Serial No. */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 flex items-start justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="bg-[#F8FAFC] rounded-xl max-w-5xl w-full my-4 border-t-4 border-[#0B3D62] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B3D62] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold">
                  Add Offline Enrolled Student (Full Official Admission Form)
                </h3>
                <p className="text-[11px] text-sky-200">
                  Same 5-step official admission form with last 2 years&apos; sessions + mandatory
                  manual Enrollment &amp; Serial Numbers (duplicates blocked).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 sm:p-5">
              <Suspense
                fallback={
                  <div className="p-8 text-center text-sm text-slate-500">
                    Loading official admission form...
                  </div>
                }
              >
                <AdmissionWizard
                  courses={courses}
                  franchises={franchises}
                  adminOfflineMode
                  onAdminEnrolled={(newApp) => {
                    setApplications((prev) => [newApp as unknown as ApplicationRow, ...prev]);
                    setAddModalOpen(false);
                    alert(
                      `Offline student submitted successfully!\nApplication has been sent to the selected Study Centre's dashboard for approval & forwarding.\nManual Enrollment No.: ${newApp.enrollmentNumber || "—"}`
                    );
                  }}
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Full Student Data Edit Modal */}
      {editApp && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 flex items-start justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => !savingEdit && setEditApp(null)}
        >
          <div
            className="bg-white rounded-xl max-w-4xl w-full my-4 border-t-4 border-[#0B3D62] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B3D62] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#F07228]" />
                  Edit Student Complete Details
                </h3>
                <p className="text-[11px] text-sky-200">
                  Ref: {editApp.applicationRef} • Any correction here automatically updates the Admission Form, Student Zone, and linked Certificate.
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditApp(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
              {editError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                  {editError}
                </div>
              )}

              {/* Section 1: Academic & Enrollment Details */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B3D62] border-b border-slate-200 pb-1.5">
                  1. Course, Enrollment &amp; Study Centre
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Enrollment Number
                    </label>
                    <input
                      type="text"
                      value={editForm.enrollmentNumber}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, enrollmentNumber: e.target.value.toUpperCase() }))
                      }
                      placeholder="e.g., ESI2627DCA8001"
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Serial Number
                    </label>
                    <input
                      type="text"
                      value={editForm.serialNumber}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, serialNumber: e.target.value.toUpperCase() }))
                      }
                      placeholder="e.g., DCASN8001"
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Course / Programme *
                    </label>
                    <select
                      value={editForm.courseId}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, courseId: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      <option value="">-- Keep Current ({editApp.courseName}) --</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Academic Session
                    </label>
                    <select
                      value={editForm.session}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, session: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      {editForm.session &&
                        !ADMIN_ALL_SESSIONS.includes(editForm.session as (typeof ADMIN_ALL_SESSIONS)[number]) && (
                          <option value={editForm.session}>{editForm.session}</option>
                        )}
                      {ADMIN_ALL_SESSIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Study Mode
                    </label>
                    <select
                      value={editForm.studyMode}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, studyMode: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      {STUDY_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Study Centre / Franchise
                    </label>
                    <select
                      value={editForm.franchiseId}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, franchiseId: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      <option value="">Main / Direct (No Centre)</option>
                      {(franchises.length > 0 ? franchises : centers).map((fr) => (
                        <option key={fr.id} value={fr.id}>
                          [{fr.centerCode}] {fr.centerName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Personal Details */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B3D62] border-b border-slate-200 pb-1.5">
                  2. Personal Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Student&apos;s Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.fullName}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Relation &amp; Father&apos;s / Husband&apos;s Name *
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={editForm.relationType}
                        onChange={(e) =>
                          setEditForm((p) => ({ ...p, relationType: e.target.value }))
                        }
                        className="w-20 shrink-0 px-2 py-2 rounded border border-slate-300 bg-white font-bold text-xs"
                      >
                        <option value="S/o">S/o</option>
                        <option value="D/o">D/o</option>
                        <option value="W/o">W/o</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={editForm.fatherName}
                        onChange={(e) =>
                          setEditForm((p) => ({ ...p, fatherName: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Mother&apos;s Name
                    </label>
                    <input
                      type="text"
                      value={editForm.motherName}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, motherName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Date of Birth (DD/MM/YYYY) *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="DD/MM/YYYY"
                      value={editForm.dob}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, dob: formatDobTyping(e.target.value) }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Gender
                    </label>
                    <select
                      value={editForm.gender}
                      onChange={(e) => {
                        const g = e.target.value;
                        setEditForm((p) => ({
                          ...p,
                          gender: g,
                          relationType:
                            g === "Female" && p.relationType === "S/o"
                              ? "D/o"
                              : g === "Male" && (p.relationType === "D/o" || p.relationType === "W/o")
                                ? "S/o"
                                : p.relationType,
                        }));
                      }}
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={editForm.category}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, category: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      <option value="General">General</option>
                      <option value="OBC">OBC</option>
                      <option value="SC">SC</option>
                      <option value="ST">ST</option>
                      <option value="EWS">EWS</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Religion
                    </label>
                    <select
                      value={editForm.religion}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, religion: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    >
                      {RELIGION_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nationality
                    </label>
                    <input
                      type="text"
                      value={editForm.nationality}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, nationality: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Aadhar Number
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={editForm.aadharNumber}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, aadharNumber: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 md:col-span-3">
                    <label className="block font-bold text-slate-700 mb-1">
                      Identification Mark
                    </label>
                    <input
                      type="text"
                      value={editForm.identificationMark}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, identificationMark: e.target.value }))
                      }
                      placeholder="e.g., Mole on right cheek / NIL"
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Contact & Address */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B3D62] border-b border-slate-200 pb-1.5">
                  3. Contact &amp; Address Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="text"
                      value={editForm.mobile}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, mobile: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Telephone (Optional)
                    </label>
                    <input
                      type="text"
                      value={editForm.telephone}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, telephone: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, email: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 md:col-span-3">
                    <label className="block font-bold text-slate-700 mb-1">
                      Permanent Address
                    </label>
                    <input
                      type="text"
                      value={editForm.address}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, address: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      City / District
                    </label>
                    <input
                      type="text"
                      value={editForm.city}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, city: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      value={editForm.state}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, state: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      PIN Code
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={editForm.pincode}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, pincode: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Photo & Documents */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B3D62] border-b border-slate-200 pb-1.5">
                  4. Photo &amp; Documents (Optional Replace)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {(
                    [
                      { key: "photoUrl", label: "Passport Photo" },
                      { key: "signatureUrl", label: "Signature" },
                      { key: "marksheetUrl", label: "Marksheet" },
                      { key: "idProofUrl", label: "ID Proof" },
                    ] as const
                  ).map((doc) => {
                    const url = editForm[doc.key];
                    return (
                      <div
                        key={doc.key}
                        className="bg-white border border-slate-200 rounded-lg p-2.5 flex flex-col items-center gap-2"
                      >
                        <span className="text-[11px] font-bold text-slate-700">
                          {doc.label}
                        </span>
                        {url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt={doc.label}
                            className="h-20 w-full object-contain rounded bg-slate-50 border border-slate-100"
                          />
                        ) : (
                          <div className="h-20 w-full flex items-center justify-center rounded bg-slate-50 border border-dashed border-slate-300 text-[10px] text-slate-400">
                            Not uploaded
                          </div>
                        )}
                        <label className="w-full cursor-pointer inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-sky-50 hover:bg-sky-100 text-[#0B3D62] border border-sky-200 text-[10px] font-bold">
                          <Upload className="w-3 h-3" />
                          {url ? "Replace" : "Upload"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleEditDocUpload(doc.key, e.target.files?.[0] || null)
                            }
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 sticky bottom-0 bg-white py-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditApp(null)}
                  className="px-4 py-2 rounded border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-[#0B3D62] hover:bg-[#135589] text-white text-xs font-bold disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingEdit ? "Saving Changes..." : "Save Student Details"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
