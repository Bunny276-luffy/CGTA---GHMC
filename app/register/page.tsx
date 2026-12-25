"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { CommandHeader } from "@/components/CommandHeader";
import { OfficePicker, SelectedJurisdictionScope } from "@/components/OfficePicker";
import { TurnstileWidget } from "@/components/TurnstileWidget";

type StaffRole = "OFFICER" | "DEPT_HEAD" | "THIRD_PARTY_AUDITOR";

const ROLE_DEST: Record<string, string> = {
  CITIZEN: "/citizen",
  OFFICER: "/officer",
  DEPT_HEAD: "/dept-head",
  THIRD_PARTY_AUDITOR: "/auditor",
};

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { score, label: "Weak", color: "bg-[#DC2626]" };
  if (score === 2) return { score, label: "Fair", color: "bg-[#EA580C]" };
  if (score === 3) return { score, label: "Good", color: "bg-[#1D4ED8]" };
  return { score, label: "Strong", color: "bg-[#15803D]" };
}

function RegisterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "staff" ? "staff" : "citizen";

  const [mode, setMode] = useState<"citizen" | "staff">(initialMode);
  const [staffRole, setStaffRole] = useState<StaffRole>("OFFICER");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+91");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [scope, setScope] = useState<SelectedJurisdictionScope | null>(null);
  const [defaultAnonymous, setDefaultAnonymous] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdStaffInfo, setCreatedStaffInfo] = useState<{
    staffId: string;
    role: string;
    dest: string;
  } | null>(null);

  const strength = passwordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "staff" && !scope) {
      setError("Please select your assigned South India Municipal Office or GHMC Ward.");
      return;
    }

    setLoading(true);
    try {
      const role = mode === "citizen" ? "CITIZEN" : staffRole;
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() === "+91" ? "" : phone.trim(),
          password,
          role,
          municipalityCode: scope?.municipalityCode || null,
          wardId: scope?.wardId || null,
          wardName: scope?.wardName || null,
          officeId: scope?.officeId || null,
          officeName: scope?.officeName || null,
          defaultAnonymous: mode === "citizen" ? defaultAnonymous : false,
          captchaToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Registration failed.");
      }

      if (typeof window !== "undefined") {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      const dest = ROLE_DEST[role] || "/citizen";
      if (mode === "staff" && data.user?.staffId) {
        setCreatedStaffInfo({ staffId: data.user.staffId, role, dest });
        setTimeout(() => router.push(dest), 1600);
      } else {
        router.push(dest);
      }
    } catch (err: any) {
      setError(err?.message || "Unable to create account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-xl rounded-xl border border-[#CBD5E1] bg-white p-6 sm:p-8 space-y-6 text-left shadow-sm">
          <div className="flex items-start gap-3 border-b border-slate-200 pb-5">
            <div className="h-10 w-10 rounded-lg border border-blue-300 bg-blue-50 flex items-center justify-center text-[#1D4ED8] flex-shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#1D4ED8] font-bold">
                Verified Account Provisioning
              </p>
              <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                Create CivicTrust Account
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Real scrypt-hashed accounts with strict South India ward &amp; office RBAC isolation.
              </p>
            </div>
          </div>

          {createdStaffInfo ? (
            <div className="rounded-xl border border-green-300 bg-green-50 p-6 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-[#15803D] mx-auto" />
              <h2 className="text-base font-bold text-[#15803D]">
                Staff Account Provisioned
              </h2>
              <p className="text-xs text-slate-700">
                Role: <span className="font-mono font-bold text-[#0F172A]">{createdStaffInfo.role}</span>
              </p>
              <div className="inline-block px-4 py-2 rounded-lg border border-green-400 bg-white font-mono text-sm font-bold text-[#15803D]">
                Staff ID: {createdStaffInfo.staffId}
              </div>
              <p className="text-[11px] font-mono text-slate-600">
                Redirecting to {createdStaffInfo.dest}...
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]">
                <button
                  type="button"
                  onClick={() => {
                    setMode("citizen");
                    setError(null);
                  }}
                  className={`py-2.5 px-3 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === "citizen"
                      ? "bg-[#1D4ED8] text-white"
                      : "text-slate-700 hover:text-[#0F172A]"
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  Citizen Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("staff");
                    setError(null);
                  }}
                  className={`py-2.5 px-3 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === "staff"
                      ? "bg-[#1D4ED8] text-white"
                      : "text-slate-700 hover:text-[#0F172A]"
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Staff Account
                </button>
              </div>

              {error && (
                <div className="p-3.5 rounded-lg border border-red-300 bg-red-50 flex items-start gap-2.5 text-xs font-semibold text-[#DC2626]">
                  <AlertCircle className="h-4 w-4 text-[#DC2626] flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "staff" && (
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Official Governance Role
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "OFFICER", label: "Ward Officer" },
                          { id: "DEPT_HEAD", label: "Dept Head" },
                          { id: "THIRD_PARTY_AUDITOR", label: "TPA Auditor" },
                        ] as const
                      ).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setStaffRole(r.id)}
                          className={`min-h-[40px] px-2 rounded-lg border text-[11px] font-bold transition-colors ${
                            staffRole === r.id
                              ? "border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]"
                              : "border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Full Legal Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter full name"
                        className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Mobile Number (+91)
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+919848012345"
                        className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs font-mono outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    {mode === "staff" ? "Official Email Address" : "Email Address"}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={mode === "staff" ? "officer@ghmc.gov.in" : "you@example.com"}
                      className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Password (min 8 chars, letters + numbers)
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full min-h-[42px] pl-9 pr-10 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-slate-500 hover:text-[#0F172A]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1 flex gap-1 h-1.5">
                        {[1, 2, 3, 4].map((i) => (
                          <span
                            key={i}
                            className={`flex-1 rounded-full ${
                              i <= strength.score ? strength.color : "bg-slate-200"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-mono font-bold text-slate-600">{strength.label}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    {mode === "staff"
                      ? "Assigned South India Municipal Office / GHMC Ward (Required)"
                      : "Default South India Ward / Municipality (Optional)"}
                  </label>
                  <OfficePicker mode={mode} value={scope} onChange={setScope} />
                </div>

                {mode === "citizen" && (
                  <label className="p-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultAnonymous}
                      onChange={(e) => setDefaultAnonymous(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#1D4ED8]"
                    />
                    <span className="text-[11px] text-slate-700 leading-relaxed">
                      <strong className="flex items-center gap-1.5 text-[#0F172A]">
                        <EyeOff className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        Default Anonymous Whistleblower Mode
                      </strong>
                      Masks your identity even from assigned Ward Officers using a non-reversible HMAC-SHA256 pseudonym.
                    </span>
                  </label>
                )}

                <TurnstileWidget
                  action="register"
                  onVerify={(t) => setCaptchaToken(t)}
                  onExpire={() => setCaptchaToken(null)}
                  onError={() => setCaptchaToken(null)}
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                >
                  {loading
                    ? "Provisioning Account..."
                    : mode === "staff"
                    ? `Create ${staffRole.replaceAll("_", " ")} Account`
                    : "Create Citizen Account"}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 text-center">
                <Link
                  href="/login"
                  className="text-xs font-bold text-[#1D4ED8] hover:text-[#1E40AF] hover:underline"
                >
                  Already have an account? Sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs font-mono text-slate-600">
          Loading registration form...
        </div>
      }
    >
      <RegisterInner />
    </Suspense>
  );
}
