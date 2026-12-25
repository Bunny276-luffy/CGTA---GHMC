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
    <div className="min-h-[calc(100vh-56px)] bg-[#0B0E14] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#1E2633] bg-[#12161F] p-6 space-y-5 text-left">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg border border-amber-500/30 bg-amber-950/30 flex items-center justify-center text-amber-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
              Role Authorization Required
            </p>
            <h2 className="text-base font-bold text-slate-100">{requiredRole} Portal</h2>
          </div>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          {message ||
            `Access to ${targetPath} requires an authenticated ${requiredRole} session. Sign in or create a verified account to continue.`}
        </p>
        <div className="flex gap-2.5">
          <Link
            href={`/login?next=${encodeURIComponent(targetPath)}`}
            className="flex-1 min-h-[42px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
          <Link
            href={`/register?next=${encodeURIComponent(targetPath)}`}
            className="flex-1 min-h-[42px] rounded-lg border border-[#2A3446] bg-[#0B0E14] hover:bg-[#192131] text-slate-200 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Sign Up
          </Link>
        </div>
      </div>
    </div>
  );
}
