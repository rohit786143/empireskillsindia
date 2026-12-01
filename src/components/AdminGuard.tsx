"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminShell } from "./AdminShell";
import { apiFetch } from "@/lib/api";

export interface AdminUserSession {
  userId: string;
  name: string;
  email: string;
  role: string;
}

const ADMIN_CACHE_KEY = "esi_admin_session_cache";
const ADMIN_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function readCachedAdmin(): AdminUserSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user: AdminUserSession; ts: number };
    if (parsed?.user?.userId && Date.now() - Number(parsed.ts || 0) < ADMIN_CACHE_TTL_MS) {
      return parsed.user;
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearAdminSessionCache() {
  try {
    sessionStorage.removeItem(ADMIN_CACHE_KEY);
    sessionStorage.removeItem("esi_admin_centers_cache");
  } catch {
    // ignore
  }
}

export function AdminGuard({
  children,
}: {
  children: React.ReactNode | ((admin: AdminUserSession) => React.ReactNode);
}) {
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUserSession | null>(() => readCachedAdmin());
  const [checking, setChecking] = useState<boolean>(() => !readCachedAdmin());

  useEffect(() => {
    let active = true;
    apiFetch("/auth.php?action=me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.authenticated && data.user) {
          setAdmin(data.user);
          try {
            sessionStorage.setItem(
              ADMIN_CACHE_KEY,
              JSON.stringify({ user: data.user, ts: Date.now() })
            );
          } catch {
            // ignore
          }
        } else {
          clearAdminSessionCache();
          setAdmin(null);
          router.replace("/admin/login");
        }
      })
      .catch(() => {
        if (active && !readCachedAdmin()) {
          router.replace("/admin/login");
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  if (checking || !admin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC] text-sm font-semibold text-[#0B3D62]">
        Verifying Institute Owner session...
      </div>
    );
  }

  return (
    <AdminShell adminName={admin.name} adminEmail={admin.email}>
      {typeof children === "function" ? children(admin) : children}
    </AdminShell>
  );
}
