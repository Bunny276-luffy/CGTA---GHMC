"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { ShieldCheck, Mail, Lock, User, AlertCircle, Eye, EyeOff, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { TurnstileWidget } from "./TurnstileWidget";
import { CommandHeader } from "./CommandHeader";

interface RoleAuthConfig {
  role: "CITIZEN" | "OFFICER" | "ADMIN" | "DEPT_HEAD" | "THIRD_PARTY_AUDITOR";
  title: string;
  subtitle: string;
  description: string;
  portalRedirect: string;
  allowRegistration: boolean;
  badge: string;
}

const ROLE_CONFIGS: Record<string, RoleAuthConfig> = {
  CITIZEN: {
    role: "CITIZEN",
    badge: "CITIZEN DESK",
    title: "Citizen Portal Sign In",
    subtitle: "South India & GHMC Omnichannel Grievance Platform",
    description:
      "Authenticate to file geotagged civic grievances, use anonymous whistleblower protection, and track dual-tier municipal resolution.",
    portalRedirect: "/citizen",
    allowRegistration: true,
  },
  OFFICER: {
    role: "OFFICER",
    badge: "FIELD OPERATIONS",
    title: "Field Officer Workspace",
    subtitle: "On-site resolution proof and 80m geofence lock",
    description:
      "Authorized municipal field officers only. Submit timestamped before-and-after repair evidence within 80m of the original incident.",
    portalRedirect: "/officer",
    allowRegistration: false,
  },
  ADMIN: {
    role: "ADMIN",
    badge: "COMMAND CONSOLE",
    title: "Municipal Command Console",
    subtitle: "System oversight and SLA governance",
    description:
      "Authorized municipal administrators only. Manage jurisdiction assignments, monitor SLA escalations, and inspect ledger health.",
    portalRedirect: "/admin",
    allowRegistration: false,
  },
  DEPT_HEAD: {
    role: "DEPT_HEAD",
    badge: "DEPARTMENT OVERSIGHT",
    title: "Department Head Portal",
    subtitle: "Cross-ward workload and escalation control",
    description:
      "Authorized department heads only. Review departmental resolution performance, breached SLAs, and officer queues.",
    portalRedirect: "/dept-head",
    allowRegistration: false,
  },
  THIRD_PARTY_AUDITOR: {
    role: "THIRD_PARTY_AUDITOR",
    badge: "INDEPENDENT AUDIT",
    title: "Third-Party Auditor Desk",
    subtitle: "Paper-resolution fraud adjudication and HMAC chain verification",
    description:
      "Independent statutory auditors only. Inspect locked TPA_REVIEW disputes, side-by-side forensic photo diffs, and HMAC-SHA256 audit chains.",
    portalRedirect: "/auditor",
    allowRegistration: false,
  },
};

export function RoleAuthPage({ roleKey }: { roleKey: string }) {
  const router = useRouter();
  const pathname = usePathname();

  const config = ROLE_CONFIGS[roleKey] || ROLE_CONFIGS.CITIZEN;

  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  useEffect(() => {
    if (pathname === "/register") {
      setIsLogin(false);
    }
  }, [pathname]);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("error") === "unauthorized") {
      setError("Access denied: this account role is not authorized for the requested portal.");
    }
  }, [pathname]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const payload = isLogin
        ? { email, password, captchaToken }
        : { email, password, name, role: config.role, captchaToken };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Authentication failed");
      }

      const userRole = data.user.role?.toUpperCase();
      const allowedRoles =
        config.role === "DEPT_HEAD"
          ? ["DEPT_HEAD", "ADMIN"]
          : config.role === "ADMIN"
          ? ["ADMIN", "DEPT_HEAD"]
          : [config.role];

      if (!allowedRoles.includes(userRole)) {
        throw new Error(
          `Access denied. Your account role (${userRole}) does not match this portal.`
        );
      }

      localStorage.setItem("user", JSON.stringify(data.user));

      if (userRole === "ADMIN") router.push("/admin");
      else if (userRole === "OFFICER") router.push("/officer");
      else if (userRole === "DEPT_HEAD") router.push("/dept-head");
      else if (userRole === "THIRD_PARTY_AUDITOR") router.push("/auditor");
      else router.push("/citizen");
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-slate-100">
      <CommandHeader />
      <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[#1E2633] bg-[#12161F] p-6 sm:p-8 shadow-xl space-y-6 text-left">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
          <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-300">
            {config.badge}
          </span>
        </div>

        <div className="flex flex-col items-start space-y-3 border-b border-slate-800 pb-5">
          <div className="h-10 w-10 rounded-lg border border-indigo-500/30 bg-indigo-950/60 text-indigo-400 flex items-center justify-center">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100">{config.title}</h1>
            <p className="text-xs text-slate-400 mt-1">{config.subtitle}</p>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/60 border border-slate-800 rounded-lg p-3.5">
          {config.description}
        </p>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-950/40 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-200 font-medium">
            <AlertCircle className="h-4 w-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && config.allowRegistration && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  placeholder="Enter your legal name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="email"
                required
                placeholder="name@domain.gov.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 text-xs outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type={showPassword ? "text" : "password"}
                required
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 text-xs outline-none focus:border-indigo-500"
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
            action={isLogin ? "login" : "register"}
            onVerify={(token) => setCaptchaToken(token)}
            onExpire={() => setCaptchaToken(null)}
            onError={() => setCaptchaToken(null)}
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? "Authenticating..." : isLogin ? "Sign In" : "Register Citizen Account"}
          </button>
        </form>

        {config.allowRegistration && (
          <div className="text-center pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                setError(null);
                setCaptchaToken(null);
              }}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
            >
              {isLogin ? "New citizen? Create a verified account" : "Already have an account? Sign in"}
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
          <Link href="/login" className="hover:text-slate-300">Citizen</Link>
          <Link href="/officer/login" className="hover:text-slate-300">Officer</Link>
          <Link href="/dept-head/login" className="hover:text-slate-300">Dept Head</Link>
          <Link href="/auditor/login" className="hover:text-slate-300">Auditor</Link>
          <Link href="/admin/login" className="hover:text-slate-300">Admin</Link>
        </div>
      </div>
      </div>
    </div>
  );
}
