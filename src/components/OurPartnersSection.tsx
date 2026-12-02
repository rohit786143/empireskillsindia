"use client";

import React, { useEffect, useState } from "react";
import { Handshake } from "lucide-react";
import { apiFetch } from "@/lib/api";

export interface PartnerLogo {
  id: string;
  name: string;
  logoUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export function OurPartnersSection() {
  const [partners, setPartners] = useState<PartnerLogo[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("esi_public_partners_cache");
      if (cached) {
        const p = JSON.parse(cached) as { items: PartnerLogo[]; ts: number };
        if (Array.isArray(p?.items) && Date.now() - Number(p.ts || 0) < 5 * 60 * 1000) {
          setPartners(p.items);
          setLoaded(true);
        }
      }
    } catch {
      // ignore
    }
    apiFetch("/partners.php")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.partners && Array.isArray(d.partners)) {
          setPartners(d.partners);
          try {
            sessionStorage.setItem(
              "esi_public_partners_cache",
              JSON.stringify({ items: d.partners, ts: Date.now() })
            );
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded || partners.length === 0) return null;

  // Ensure enough items so the infinite marquee fills wide screens smoothly
  const repeated =
    partners.length >= 6
      ? partners
      : Array.from({ length: Math.ceil(6 / partners.length) }).flatMap(() => partners);

  const track = [...repeated, ...repeated];
  const durationSec = Math.max(18, repeated.length * 4);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-white border border-slate-200 rounded-2xl py-7 px-4 sm:px-8 shadow-sm overflow-hidden">
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#135589] bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
            <Handshake className="w-3.5 h-3.5" />
            Associated &amp; Hiring Organizations
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B3D62] mt-2">
            We Are Associated With
          </h2>
        </div>

        <style>{`
          @keyframes esiPartnerMarquee {
            0% { transform: translateX(0%); }
            100% { transform: translateX(-50%); }
          }
          .esi-partner-track {
            display: flex;
            width: max-content;
            animation: esiPartnerMarquee ${durationSec}s linear infinite;
          }
          .esi-partner-viewport:hover .esi-partner-track {
            animation-play-state: paused;
          }
        `}</style>

        <div className="esi-partner-viewport relative overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent z-10" />

          <div className="esi-partner-track gap-5 py-2">
            {track.map((p, idx) => (
              <div
                key={`${p.id}-${idx}`}
                className="w-40 sm:w-44 h-24 bg-slate-50/70 hover:bg-white border border-slate-200 hover:border-[#0B3D62]/40 rounded-xl p-3 flex items-center justify-center shrink-0 shadow-xs transition-all"
                title={p.name || "Our Partner"}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.logoUrl}
                  alt={p.name || "Partner Logo"}
                  loading="lazy"
                  decoding="async"
                  className="max-h-16 max-w-full object-contain"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
