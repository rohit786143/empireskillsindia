"use client";

import React, { useEffect, useState } from "react";
import { Briefcase, Building2, MapPin, CheckCircle2, GraduationCap } from "lucide-react";
import { apiFetch } from "@/lib/api";

export interface PlacedStudent {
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

type PlacementStyle = "classic" | "portrait" | "horizontal" | "dark-executive" | "minimal";

function PlacementCard({ p, style }: { p: PlacedStudent; style: PlacementStyle }) {
  // Style 2: Full Portrait Poster
  if (style === "portrait") {
    return (
      <div className="group w-[235px] sm:w-[245px] shrink-0 bg-white border border-slate-200 hover:border-[#F07228] rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all flex flex-col">
        <div className="relative h-52 bg-slate-200 overflow-hidden">
          {p.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photoUrl}
              alt={p.studentName}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0B3D62] to-[#135589] flex items-center justify-center text-white font-extrabold text-4xl">
              {p.studentName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#061E34] via-[#061E34]/75 to-transparent" />
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-extrabold uppercase shadow">
            <CheckCircle2 className="w-2.5 h-2.5" /> Placed
          </span>
          <div className="absolute bottom-2.5 inset-x-3 text-white">
            <h3 className="text-sm font-extrabold leading-tight line-clamp-1">{p.studentName}</h3>
            {p.designation && (
              <p className="text-[11px] text-amber-200 line-clamp-1 mt-0.5">{p.designation}</p>
            )}
          </div>
        </div>
        <div className="p-3 space-y-2 flex-1 flex flex-col justify-between bg-white">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B3D62] truncate w-full">
              <Building2 className="w-3.5 h-3.5 text-[#F07228] shrink-0" />
              <span className="truncate">{p.companyName}</span>
            </div>
            {p.courseName && (
              <p className="text-[10.5px] text-slate-500 line-clamp-1">{p.courseName}</p>
            )}
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
            <span className="inline-flex items-center gap-0.5 text-slate-500 font-semibold truncate">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              {p.location || "India"}
            </span>
            {p.packageText && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold">
                {p.packageText}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Style 3: Executive ID Card (Horizontal)
  if (style === "horizontal") {
    return (
      <div className="group w-[315px] sm:w-[340px] shrink-0 bg-white border border-slate-200 hover:border-[#0B3D62] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex items-stretch">
        <div className="w-24 sm:w-28 bg-slate-100 relative shrink-0">
          {p.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photoUrl}
              alt={p.studentName}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full bg-[#0B3D62] flex items-center justify-center text-white font-extrabold text-2xl">
              {p.studentName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-600/95 text-white text-[8.5px] font-extrabold uppercase">
            <CheckCircle2 className="w-2.5 h-2.5" /> Placed
          </span>
        </div>
        <div className="p-3 flex-1 min-w-0 flex flex-col justify-between gap-1.5">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B3D62] truncate">{p.studentName}</h3>
            {p.designation && (
              <p className="text-[11px] font-semibold text-slate-600 truncate">{p.designation}</p>
            )}
            <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF7ED] border border-amber-200 text-[#C2410C] font-extrabold text-[10.5px] max-w-full">
              <Building2 className="w-3 h-3 shrink-0" />
              <span className="truncate">{p.companyName}</span>
            </div>
            {p.courseName && (
              <p className="text-[10px] text-slate-500 mt-1 line-clamp-1">{p.courseName}</p>
            )}
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px]">
            <span className="inline-flex items-center gap-0.5 text-slate-500 font-semibold truncate">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              {p.location || "India"}
            </span>
            {p.packageText && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold shrink-0">
                {p.packageText}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Style 4: Dark Royal Gold
  if (style === "dark-executive") {
    return (
      <div className="group w-[235px] sm:w-[245px] shrink-0 bg-gradient-to-b from-[#071D32] via-[#0B2C4A] to-[#071D32] border border-amber-400/35 hover:border-amber-400 rounded-2xl p-4 shadow-md hover:shadow-xl transition-all flex flex-col items-center text-center text-white relative">
        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9px] font-extrabold uppercase">
          <CheckCircle2 className="w-2.5 h-2.5" /> Placed
        </span>
        <div className="w-20 h-20 rounded-full p-[3px] bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-500 shadow-lg mt-1">
          {p.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photoUrl}
              alt={p.studentName}
              loading="lazy"
              decoding="async"
              className="w-full h-full rounded-full object-cover object-top bg-slate-900"
            />
          ) : (
            <div className="w-full h-full rounded-full bg-[#135589] flex items-center justify-center text-amber-200 font-extrabold text-xl">
              {p.studentName.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
        <h3 className="text-sm font-extrabold text-white mt-3 line-clamp-1">{p.studentName}</h3>
        {p.designation && (
          <p className="text-[11px] text-amber-200/90 line-clamp-1 mt-0.5">{p.designation}</p>
        )}
        <div className="mt-2.5 w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-extrabold text-amber-300 inline-flex items-center justify-center gap-1">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{p.companyName}</span>
        </div>
        {p.courseName && (
          <p className="text-[10.5px] text-sky-200/80 mt-2 line-clamp-2 leading-snug">
            {p.courseName}
          </p>
        )}
        <div className="mt-auto pt-3 w-full border-t border-white/10 flex items-center justify-between text-[10px]">
          <span className="inline-flex items-center gap-0.5 text-slate-300 truncate">
            <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
            {p.location || "India"}
          </span>
          {p.packageText && (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-extrabold shrink-0">
              {p.packageText}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Style 5: Clean Minimal White
  if (style === "minimal") {
    return (
      <div className="group w-[230px] sm:w-[240px] shrink-0 bg-white border border-slate-200 border-t-4 border-t-[#F07228] hover:shadow-md rounded-xl p-4 transition-all flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-slate-200 shadow-xs">
          {p.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photoUrl}
              alt={p.studentName}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full bg-slate-100 flex items-center justify-center text-[#0B3D62] font-extrabold text-lg">
              {p.studentName.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
        <h3 className="text-sm font-extrabold text-[#0B3D62] mt-2.5 line-clamp-1">{p.studentName}</h3>
        {p.designation && (
          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{p.designation}</p>
        )}
        <div className="mt-2 text-xs font-extrabold text-[#D65B14] line-clamp-1">
          {p.companyName}
        </div>
        {p.courseName && (
          <p className="text-[10px] text-slate-500 mt-1 line-clamp-2 leading-snug">{p.courseName}</p>
        )}
        <div className="mt-auto pt-2.5 w-full border-t border-slate-100 flex items-center justify-between text-[10px]">
          <span className="text-slate-500 font-semibold truncate">{p.location || "India"}</span>
          {p.packageText && (
            <span className="font-extrabold text-emerald-700">{p.packageText}</span>
          )}
        </div>
      </div>
    );
  }

  // Style 1 (Default): Classic Navy Badge
  return (
    <div className="group w-[235px] sm:w-[245px] shrink-0 bg-white border border-slate-200 hover:border-[#F07228]/60 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col">
      <div className="relative bg-gradient-to-br from-[#0B3D62] to-[#135589] pt-5 pb-3 px-3 flex flex-col items-center">
        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-extrabold uppercase tracking-wider shadow">
          <CheckCircle2 className="w-2.5 h-2.5" />
          Placed
        </span>
        <div className="w-20 h-20 rounded-full p-0.5 bg-gradient-to-tr from-[#F07228] to-amber-300 shadow-md">
          {p.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photoUrl}
              alt={p.studentName}
              loading="lazy"
              decoding="async"
              className="w-full h-full rounded-full object-cover object-top bg-white"
            />
          ) : (
            <div className="w-full h-full rounded-full bg-slate-100 flex items-center justify-center text-[#0B3D62] font-extrabold text-xl">
              {p.studentName.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
        <h3 className="text-sm font-extrabold text-white mt-2.5 text-center leading-tight line-clamp-1">
          {p.studentName}
        </h3>
        {p.designation && (
          <p className="text-[11px] text-sky-100 text-center mt-0.5 line-clamp-1">
            {p.designation}
          </p>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-2 text-center bg-white">
        <div className="space-y-1.5">
          <div className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF7ED] border border-amber-200 text-[#C2410C] font-extrabold text-[11px] w-full">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{p.companyName}</span>
          </div>
          {p.courseName && (
            <p className="text-[10.5px] text-slate-600 font-medium flex items-center justify-center gap-1 line-clamp-2 leading-snug">
              <GraduationCap className="w-3 h-3 text-[#135589] shrink-0" />
              <span>{p.courseName}</span>
            </p>
          )}
        </div>

        {(p.location || p.packageText) && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px]">
            {p.location ? (
              <span className="inline-flex items-center gap-0.5 text-slate-500 font-semibold truncate">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                {p.location}
              </span>
            ) : (
              <span />
            )}
            {p.packageText && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold shrink-0">
                {p.packageText}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function OurPlacementsSection() {
  const [placements, setPlacements] = useState<PlacedStudent[]>([]);
  const [style, setStyle] = useState<PlacementStyle>("classic");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("esi_public_placements_cache");
      if (cached) {
        const p = JSON.parse(cached) as {
          items: PlacedStudent[];
          style?: PlacementStyle;
          ts: number;
        };
        if (Array.isArray(p?.items) && Date.now() - Number(p.ts || 0) < 5 * 60 * 1000) {
          setPlacements(p.items);
          if (p.style) setStyle(p.style);
          setLoaded(true);
        }
      }
    } catch {
      // ignore
    }
    apiFetch("/placements.php")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.placements && Array.isArray(d.placements)) {
          const nextStyle: PlacementStyle = d.style || "classic";
          setPlacements(d.placements);
          setStyle(nextStyle);
          try {
            sessionStorage.setItem(
              "esi_public_placements_cache",
              JSON.stringify({ items: d.placements, style: nextStyle, ts: Date.now() })
            );
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded || placements.length === 0) return null;

  const baseList =
    placements.length >= 5
      ? placements
      : Array.from({ length: Math.ceil(5 / placements.length) }).flatMap(() => placements);
  const track = [...baseList, ...baseList];
  const durationSec = Math.max(24, baseList.length * 4);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-gradient-to-br from-[#F8FAFC] via-white to-[#FFF7ED]/50 border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-sm overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-7">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#D65B14] bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
              <Briefcase className="w-3.5 h-3.5" />
              Career Success &amp; Placement Cell
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B3D62] mt-2">
              Our Placed Students
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
              Proud alumni of Empire Skills India working across leading corporate, banking, IT,
              education, and wellness organizations across India.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            100% Placement Assistance &amp; Career Support
          </div>
        </div>

        <style>{`
          @keyframes esiPlacementsMarquee {
            0% { transform: translateX(0%); }
            100% { transform: translateX(-50%); }
          }
          .esi-placements-track {
            display: flex;
            width: max-content;
            animation: esiPlacementsMarquee ${durationSec}s linear infinite;
          }
          .esi-placements-viewport:hover .esi-placements-track {
            animation-play-state: paused;
          }
        `}</style>

        <div className="esi-placements-viewport relative overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#F8FAFC] to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#FFF7ED] to-transparent z-10" />

          <div className="esi-placements-track gap-4 py-1">
            {track.map((p, idx) => (
              <PlacementCard key={`${p.id}-${idx}`} p={p} style={style} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
