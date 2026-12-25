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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-[#CBD5E1] bg-white p-6 sm:p-8 space-y-6 text-left shadow-sm">
          <div className="flex items-start gap-3 border-b border-slate-200 pb-5">
            <div className="h-10 w-10 rounded-lg border border-blue-300 bg-blue-50 flex items-center justify-center text-[#1D4ED8] flex-shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#1D4ED8] font-bold">
                Unified Portal Authentication
              </p>
              <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                Sign In to CivicTrust
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                {nextPath && ROUTE_HINT[nextPath]
                  ? `Sign in to continue to ${ROUTE_HINT[nextPath]}.`
                  : "Single sign-in for Citizens, Ward Officers, Dept Heads, Auditors, and Admins."}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg border border-red-300 bg-red-50 flex items-start gap-2.5 text-xs font-semibold text-[#DC2626]">
              <AlertCircle className="h-4 w-4 text-[#DC2626] flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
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
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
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
                  className="w-full min-h-[44px] pl-10 pr-10 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-500 hover:text-[#0F172A]"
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
              className="w-full min-h-[44px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              {loading ? "Authenticating..." : "Sign In"}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 flex flex-col gap-2 text-center">
            <Link
              href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : "/register"}
              className="w-full min-h-[40px] rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-blue-50 hover:border-[#1D4ED8] text-[#0F172A] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Create Citizen or Staff Account
            </Link>
            <p className="text-[10px] font-mono text-slate-600">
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
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs font-mono text-slate-600">
          Loading authentication console...
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
