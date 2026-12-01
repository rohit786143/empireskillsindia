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

export function OurPlacementsSection() {
  const [placements, setPlacements] = useState<PlacedStudent[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("esi_public_placements_cache");
      if (cached) {
        const p = JSON.parse(cached) as { items: PlacedStudent[]; ts: number };
        if (Array.isArray(p?.items) && Date.now() - Number(p.ts || 0) < 5 * 60 * 1000) {
          setPlacements(p.items);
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
          setPlacements(d.placements);
          try {
            sessionStorage.setItem(
              "esi_public_placements_cache",
              JSON.stringify({ items: d.placements, ts: Date.now() })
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
              <div
                key={`${p.id}-${idx}`}
                className="group w-[235px] sm:w-[245px] shrink-0 bg-white border border-slate-200 hover:border-[#F07228]/60 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
              >
                {/* Top Navy Accent + Portrait */}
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

                {/* Placement Details */}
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
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
