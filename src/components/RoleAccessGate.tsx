"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, LogIn, UserPlus } from "lucide-react";

export function RoleAccessGate({
  requiredRole,
  targetPath,
  message,
}: {
  requiredRole: string;
  targetPath: string;
  message?: string;
}) {
  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-5 text-left shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg border border-orange-300 bg-orange-50 flex items-center justify-center text-[#EA580C]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#EA580C] font-bold">
              Role Authorization Required
            </p>
            <h2 className="text-base font-bold text-[#0F172A]">{requiredRole} Portal</h2>
          </div>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">
          {message ||
            `Access to ${targetPath} requires an authenticated ${requiredRole} session. Sign in or create a verified account to continue.`}
        </p>
        <div className="flex gap-2.5">
          <Link
            href={`/login?next=${encodeURIComponent(targetPath)}`}
            className="flex-1 min-h-[42px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
          <Link
            href={`/register?next=${encodeURIComponent(targetPath)}`}
            className="flex-1 min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#1D4ED8]" />
            Sign Up
          </Link>
        </div>
      </div>
    </div>
  );
}
