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

const ROLE_BADGE_STYLE: Record<string, string> = {
  CITIZEN: "border-blue-300 bg-blue-50 text-blue-800",
  OFFICER: "border-green-300 bg-green-50 text-green-800",
  DEPT_HEAD: "border-yellow-400 bg-yellow-50 text-yellow-800",
  THIRD_PARTY_AUDITOR: "border-orange-300 bg-orange-50 text-orange-800",
  ADMIN: "border-red-300 bg-red-50 text-red-800",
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

  const roleKey = user?.role?.toUpperCase() || "";

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-300 bg-white shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 h-14">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
          <div className="h-8 w-8 rounded-md bg-[#1D4ED8] flex items-center justify-center">
            <ShieldCheck className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[14px] font-extrabold tracking-[0.04em] text-[#0F172A]">
                CIVIC<span className="text-[#1D4ED8]">TRUST</span>
              </span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#CBD5E1] text-[9px] font-mono font-bold text-[#334155]">
                CGTA-GHMC
              </span>
            </div>
            <p className="text-[9px] font-mono font-semibold text-slate-600 hidden xl:block">
              South India Governance Portal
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
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold tracking-wide transition-colors whitespace-nowrap border ${
                  active
                    ? "bg-[#1D4ED8] text-white border-[#1E40AF]"
                    : "text-[#0F172A] hover:text-[#1D4ED8] hover:bg-blue-50 border-transparent"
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
              <div
                className={`flex items-center gap-2 px-2.5 py-1 rounded-md border ${
                  ROLE_BADGE_STYLE[roleKey] || "border-slate-300 bg-slate-50 text-slate-800"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-[#15803D]" />
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider">
                  {ROLE_LABELS[roleKey] || user.role}
                </span>
                {user.staffId && (
                  <span className="text-[10px] font-mono font-bold border-l border-current/25 pl-2">
                    {user.staffId}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 py-1.5 rounded-md border border-[#CBD5E1] bg-white hover:bg-red-50 hover:border-red-300 hover:text-[#DC2626] text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-md border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5 text-[#1D4ED8]" />
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-3 py-1.5 rounded-md border border-[#1E40AF] bg-[#1D4ED8] hover:bg-[#1E40AF] text-[11px] font-bold text-white flex items-center gap-1.5 transition-colors"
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
          className="lg:hidden h-9 w-9 rounded-md border border-[#CBD5E1] bg-white flex items-center justify-center text-[#0F172A]"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#CBD5E1] bg-white px-4 py-3 space-y-2 shadow-md">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2 rounded-md text-xs font-bold border ${
                  pathname === item.href
                    ? "bg-[#1D4ED8] text-white border-[#1E40AF]"
                    : "bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-[#CBD5E1] flex items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="w-full py-2 rounded-md border border-red-300 bg-red-50 text-[#DC2626] text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out ({ROLE_LABELS[roleKey] || user.role})
              </button>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 py-2 text-center rounded-md border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 py-2 text-center rounded-md border border-[#1E40AF] bg-[#1D4ED8] text-xs font-bold text-white"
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
