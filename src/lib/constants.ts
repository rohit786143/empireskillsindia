export interface SyllabusModule {
  moduleTitle: string;
  topics: string[];
}

export interface QualificationItem {
  level: string;
  subject?: string;
  yearFrom?: string;
  yearTo?: string;
  board: string;
  passingYear: string;
  percentage: string;
}

export interface AdmissionExtraDetails {
  relationType?: "S/o" | "D/o" | "W/o" | string;
  correspondenceAddress?: string;
  telephone?: string;
  nationality?: string;
  religion?: string;
  identificationMark?: string;
  hearAbout?: string[];
  hearAboutOther?: string;
  enclosedDocs?: string[];
}

export const RELIGION_OPTIONS = ["Hindu", "Muslim", "Sikh", "Other"] as const;

export const HEAR_ABOUT_OPTIONS = [
  "Poster",
  "Radio",
  "T.V.",
  "Newspaper",
  "Education Fair",
  "Internet",
  "Friend",
  "Other",
] as const;

export const ENCLOSURE_DOCUMENTS = [
  "Matriculation (10th) certificate/Proof of Age",
  "Detailed mark card (10+2) or Equivalent Exam",
  "Detailed mark card of Diploma/Graduation/ or equivalent Exam",
  "Domicile Certificate",
  "Employment registration Card",
  "Reservation (SC/ST/OBC/PH/Ex-Serviceman etc.) Certificate/Caste Certificate",
  "Passport/Aadhar Card/Voter Card/Driving License",
  "Proof of annual parental income from all sources (in case of candidates for Scholarship).",
  "Four Colored passport size photographs",
] as const;

export const PDF_COURSE_CHECKBOXES = [
  "DCA",
  "TallyPrime",
  "Professional Accounts",
  "Stenography (Eng/Hindi)",
  "Fashion Designing",
  "Hair & Skin Care",
  "Basic Computer",
  "CCA",
] as const;

export interface SubjectResultItem {
  subject: string;
  maxMarks: number;
  obtainedMarks: number;
  grade: string;
}

export interface FeeBreakdown {
  registrationFee?: number;
  admissionFee?: number;
  monthlyFee?: number;
  sem1Fee?: number;
  sem2Fee?: number;
  courseFee?: number;
  examFee?: number;
  examFeeNote?: string;
}

export const COURSE_CATEGORIES = [
  "All",
  "Computer & IT",
  "Accounting & Finance",
  "NIELIT Courses",
  "Fashion Designing",
  "Hair & Skin Care",
  "Beauty & Wellness",
  "Stenography",
] as const;

export const COURSE_DURATIONS = [
  "All",
  "1 Month",
  "3 Months",
  "6 Months",
  "1 Year",
  "20 Hours",
  "36 Hours",
  "80 Hours",
  "126 Hours",
  "200 Hours",
] as const;

export const COURSE_ELIGIBILITIES = [
  "All",
  "10th Pass",
  "12th Pass",
  "Graduate",
] as const;

export const ACADEMIC_SESSIONS = [
  "Jan 2027",
  "July 2027",
  "Jan 2028",
  "July 2028",
] as const;

export const QUARTERLY_SESSIONS = [
  "Jan 2027",
  "April 2027",
  "July 2027",
  "Oct 2027",
  "Jan 2028",
  "April 2028",
  "July 2028",
  "Oct 2028",
] as const;

export const ADMIN_ALL_SESSIONS = [
  "Jan 2027",
  "April 2027",
  "July 2027",
  "Oct 2027",
  "Jan 2028",
  "July 2028",
  "Oct 2026",
  "July 2026",
  "April 2026",
  "Jan 2026",
  "Oct 2025",
  "July 2025",
  "April 2025",
  "Jan 2025",
  "July 2024",
  "Jan 2024",
] as const;

const SESSION_MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function isBackSession(sessionStr: string): boolean {
  const s = (sessionStr || "").toLowerCase();
  const yearMatch = s.match(/\b(20\d{2})\b/);
  if (!yearMatch) return false;
  const yr = Number(yearMatch[1]);
  let mo = 1;
  for (const [abbr, num] of Object.entries(SESSION_MONTH_MAP)) {
    if (s.includes(abbr)) {
      mo = num;
      break;
    }
  }
  const now = new Date();
  const curYr = now.getFullYear();
  const curMo = now.getMonth() + 1;
  return yr < curYr || (yr === curYr && mo < curMo);
}

export function getSessionsForDuration(duration?: string): readonly string[] {
  const d = (duration || "").toLowerCase();
  const pool = d.includes("3 month") ? QUARTERLY_SESSIONS : ACADEMIC_SESSIONS;
  const open = pool.filter((s) => !isBackSession(s));
  return open.length > 0 ? open : pool;
}

export function getOfflineSessionsForDuration(duration?: string): string[] {
  const d = (duration || "").toLowerCase();
  const isQuarterly = d.includes("3 month");
  const months = isQuarterly ? ["Jan", "April", "July", "Oct"] : ["Jan", "July"];
  const curYear = new Date().getFullYear();
  // Last 2 years (e.g. 2024, 2025, 2026) + upcoming year (2027)
  const years = [curYear + 1, curYear, curYear - 1, curYear - 2];
  const list: string[] = [];
  for (const y of years) {
    for (const m of months) {
      list.push(`${m} ${y}`);
    }
  }
  return list;
}

export const STUDY_MODES = [
  "Regular",
  "Online",
  "Hybrid",
] as const;

export const INSTITUTE_INFO = {
  name: "EMPIRE SKILLS INDIA",
  tagline: "An ISO 9001:2015 Certified Vocational & Skill Development Institution",
  registrationLine: "Registered with Ministry of Corporate Affairs (MCA), Government of India",
  regNumber: "REG. NO: ESI/IND/2018/09412 | ISO 9001:2015 CERTIFIED",
  helpline: "7560001910 / 9882269009 / 01905356777",
  email: "info@empireskillsindia.com",
  admissionsEmail: "admissions@empireskillsindia.com",
  website: "www.empireskillsindia.com",
  address: "Academic Block, Plot No. 14, Institutional Area, Sector 62, Noida - 201309 (NCR), India",
  officeHours: "Monday – Saturday: 09:30 AM to 06:00 PM IST",
  facebook: "https://www.facebook.com/share/1A9d2LWUKC/",
  instagram: "https://www.instagram.com/empire_skillsindia?utm_source=qr&jplx=MWp1dXZrYmU0OWcycg==",
};
