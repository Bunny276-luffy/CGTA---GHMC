"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  UserPlus,
} from "lucide-react";
import { CommandHeader } from "@/components/CommandHeader";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const ROLE_HOME: Record<string, string> = {
  CITIZEN: "/citizen",
  OFFICER: "/officer",
  DEPT_HEAD: "/dept-head",
  THIRD_PARTY_AUDITOR: "/auditor",
  ADMIN: "/admin",
};

const ROUTE_HINT: Record<string, string> = {
  "/citizen": "Citizen Portal",
  "/officer": "Ward Officer Field Workspace",
  "/dept-head": "Department Head Oversight Console",
  "/auditor": "Independent Third-Party Auditor Desk",
  "/admin": "System Administrator Console",
};

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const errParam = searchParams.get("error") || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (errParam === "unauthorized") {
      setError(
        `Access restricted: your current account role is not authorized for ${
          ROUTE_HINT[nextPath] || nextPath || "that portal"
        }. Sign in with the required role.`
      );
    }
  }, [errParam, nextPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password, captchaToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Authentication failed.");
      }

      if (typeof window !== "undefined") {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      const role = String(data.user?.role || "").toUpperCase();
      const home = ROLE_HOME[role] || "/citizen";

      // Honor ?next= only if safe internal path and role matches
      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "";
      const allowedTarget =
        safeNext &&
        ((safeNext.startsWith("/citizen") && role === "CITIZEN") ||
          (safeNext.startsWith("/officer") && role === "OFFICER") ||
          (safeNext.startsWith("/dept-head") && (role === "DEPT_HEAD" || role === "ADMIN")) ||
          (safeNext.startsWith("/auditor") && role === "THIRD_PARTY_AUDITOR") ||
          (safeNext.startsWith("/admin") && (role === "ADMIN" || role === "DEPT_HEAD")));

      router.push(allowedTarget ? safeNext : home);
    } catch (err: any) {
      setError(err?.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      <CommandHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-[#1E2633] bg-[#12161F] p-6 sm:p-8 space-y-6 text-left">
          <div className="flex items-start gap-3 border-b border-[#1E2633] pb-5">
            <div className="h-10 w-10 rounded-lg border border-indigo-500/30 bg-indigo-950/40 flex items-center justify-center text-indigo-400 flex-shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-400 font-semibold">
                Unified Portal Authentication
              </p>
              <h1 className="text-xl font-bold text-slate-100 tracking-tight mt-0.5">
                Sign In to CivicTrust
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {nextPath && ROUTE_HINT[nextPath]
                  ? `Sign in to continue to ${ROUTE_HINT[nextPath]}.`
                  : "Single sign-in for Citizens, Ward Officers, Dept Heads, Auditors, and Admins."}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-950/30 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.gov.in"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-[#1E2633] bg-[#0B0E14] text-slate-100 placeholder:text-slate-600 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] pl-10 pr-10 rounded-lg border border-[#1E2633] bg-[#0B0E14] text-slate-100 placeholder:text-slate-600 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-500 hover:text-slate-300"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <TurnstileWidget
              action="login"
              onVerify={(t) => setCaptchaToken(t)}
              onExpire={() => setCaptchaToken(null)}
              onError={() => setCaptchaToken(null)}
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              {loading ? "Authenticating..." : "Sign In"}
            </button>
          </form>

          <div className="pt-4 border-t border-[#1E2633] flex flex-col gap-2 text-center">
            <Link
              href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}
              className="w-full min-h-[40px] rounded-lg border border-[#2A3446] bg-[#0B0E14] hover:bg-[#192131] text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <UserPlus className="h-3.5 w-3.5 text-indigo-400" />
              Create Citizen or Staff Account
            </Link>
            <p className="text-[10px] font-mono text-slate-500">
              HMAC-SHA256 HttpOnly Session · scrypt Salted Passwords
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-xs font-mono text-slate-400">
          Loading authentication console...
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
