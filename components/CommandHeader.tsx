"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShieldCheck,
  LogOut,
  Menu,
  X,
  UserPlus,
  LogIn,
} from "lucide-react";

interface ActiveUser {
  id: string;
  name: string;
  email: string;
  role: string;
  staffId?: string | null;
}

const NAV_ITEMS = [
  { href: "/citizen", label: "Citizen / Omnichannel" },
  { href: "/officer", label: "Ward Officer" },
  { href: "/dept-head", label: "Dept Head" },
  { href: "/auditor", label: "Third-Party Auditor" },
  { href: "/admin", label: "Admin" },
  { href: "/public-stats", label: "Public Ledger" },
];

const ROLE_LABELS: Record<string, string> = {
  CITIZEN: "Citizen",
  OFFICER: "Officer",
  DEPT_HEAD: "Dept Head",
  THIRD_PARTY_AUDITOR: "Auditor",
  ADMIN: "Admin",
};

export function CommandHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ActiveUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
        if (active && res.ok) {
          const data = await res.json();
          setUser(data?.user || null);
        } else if (active) {
          setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("user");
    }
    setUser(null);
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#1E2633] bg-[#0B0E14]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 h-14">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
          <div className="h-8 w-8 rounded-md border border-[#2A3446] bg-[#12161F] flex items-center justify-center">
            <ShieldCheck className="h-4.5 w-4.5 text-indigo-400" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-bold tracking-[0.08em] text-slate-100">
                CIVIC<span className="text-indigo-400">TRUST</span>
              </span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#12161F] border border-[#1E2633] text-[9px] font-mono font-semibold text-slate-400">
                CGTA-GHMC
              </span>
            </div>
            <p className="text-[9px] font-mono text-slate-500 hidden xl:block">
              South India Governance Command
            </p>
          </div>
        </Link>

        {/* Primary Panel Navigation */}
        <nav className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold tracking-wide transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#192131] text-slate-100 border border-[#2A3446]"
                    : "text-slate-400 hover:text-slate-200 hover:bg-[#12161F] border border-transparent"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Auth Controls */}
        <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
          {checked && user ? (
            <>
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-[#1E2633] bg-[#12161F]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-200">
                  {ROLE_LABELS[user.role?.toUpperCase()] || user.role}
                </span>
                {user.staffId && (
                  <span className="text-[10px] font-mono text-indigo-300 border-l border-[#1E2633] pl-2">
                    {user.staffId}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 py-1.5 rounded-md border border-[#2A3446] bg-[#12161F] hover:bg-[#1A2230] text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-md border border-[#2A3446] bg-[#12161F] hover:bg-[#1A2230] text-[11px] font-semibold text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-3 py-1.5 rounded-md border border-indigo-500 bg-indigo-600 hover:bg-indigo-500 text-[11px] font-semibold text-white flex items-center gap-1.5 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Sign Up
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="lg:hidden h-8 w-8 rounded-md border border-[#2A3446] bg-[#12161F] flex items-center justify-center text-slate-300"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#1E2633] bg-[#0B0E14] px-4 py-3 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2 rounded-md text-xs font-semibold border ${
                  pathname === item.href
                    ? "bg-[#192131] text-white border-[#2A3446]"
                    : "bg-[#12161F] text-slate-300 border-[#1E2633]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-[#1E2633] flex items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="w-full py-2 rounded-md border border-rose-500/30 bg-rose-950/30 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out ({ROLE_LABELS[user.role?.toUpperCase()] || user.role})
              </button>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 py-2 text-center rounded-md border border-[#2A3446] bg-[#12161F] text-xs font-semibold text-slate-200"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 py-2 text-center rounded-md border border-indigo-500 bg-indigo-600 text-xs font-semibold text-white"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
