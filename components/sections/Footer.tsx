"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Award, Lock } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-[#CBD5E1] bg-white text-[#0F172A] relative z-15 text-left py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">

        <div className="md:col-span-4 space-y-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8]">
              <ShieldCheck className="h-4.5 w-4.5 text-white" />
            </div>
            <div>
              <span className="text-xs font-extrabold tracking-wider text-[#0F172A] font-mono uppercase block">
                CIVIC<span className="text-[#1D4ED8]">TRUST</span> (CGTA)
              </span>
              <span className="text-[10px] text-slate-600 font-mono">South India Civic Governance Platform</span>
            </div>
          </div>

          <p className="text-[11px] text-slate-700 leading-relaxed max-w-xs">
            An evidence-backed civic grievance and accountability system with an 18-stage verification
            engine, real OSM South India dual-tier routing (14,241 offices), role-based workflows, and an
            HMAC-SHA256 hash-chained audit ledger. Modelled on the GHMC 6-zone / 30-circle / 150-ward structure.
          </p>

          <div className="pt-1 flex items-start gap-2 text-[10px] font-mono font-semibold text-[#EA580C] bg-orange-50 border border-orange-300 rounded-lg p-2.5 max-w-xs">
            <Award className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
            <span>Non-governmental civic accountability prototype — not an official GHMC or Government of Telangana portal.</span>
          </div>
        </div>

        <div className="md:col-span-2 space-y-3 font-mono text-[11px]">
          <span className="text-[#0F172A] font-bold uppercase tracking-wider block border-b border-slate-200 pb-1">Portals</span>
          <ul className="space-y-2 text-slate-700">
            <li><Link href="/citizen" className="hover:text-[#1D4ED8] font-medium">Citizen / Omnichannel</Link></li>
            <li><Link href="/officer" className="hover:text-[#15803D] font-medium">Ward Officer</Link></li>
            <li><Link href="/dept-head" className="hover:text-[#CA8A04] font-medium">Dept Head</Link></li>
            <li><Link href="/auditor" className="hover:text-[#EA580C] font-medium">Third-Party Auditor</Link></li>
            <li><Link href="/admin" className="hover:text-[#DC2626] font-medium">Admin Console</Link></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3 font-mono text-[11px]">
          <span className="text-[#0F172A] font-bold uppercase tracking-wider block border-b border-slate-200 pb-1">Citizen Access</span>
          <ul className="space-y-2 text-slate-700">
            <li><Link href="/login" className="hover:text-[#1D4ED8] font-medium">Sign In</Link></li>
            <li><Link href="/register" className="hover:text-[#1D4ED8] font-medium">Create Account</Link></li>
            <li><Link href="/track" className="hover:text-[#1D4ED8] font-medium">Track Grievance</Link></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3 font-mono text-[11px]">
          <span className="text-[#0F172A] font-bold uppercase tracking-wider block border-b border-slate-200 pb-1">Transparency</span>
          <ul className="space-y-2 text-slate-700">
            <li><Link href="/public-stats" className="hover:text-[#1D4ED8] font-medium">Public Ledger</Link></li>
            <li><Link href="/#platform-capabilities" className="hover:text-[#1D4ED8] font-medium">Verification Pipeline</Link></li>
            <li><Link href="/#faq" className="hover:text-[#1D4ED8] font-medium">Platform FAQ</Link></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3 font-mono text-[11px]">
          <span className="text-[#0F172A] font-bold uppercase tracking-wider block border-b border-slate-200 pb-1">Legal</span>
          <ul className="space-y-2 text-slate-700">
            <li><Link href="/privacy" className="hover:text-[#1D4ED8] font-medium">Privacy Notice</Link></li>
            <li><Link href="/terms" className="hover:text-[#1D4ED8] font-medium">Terms of Use</Link></li>
          </ul>
          <p className="text-[10px] text-slate-600 leading-relaxed">
            For genuine emergencies, contact official municipal helplines.
          </p>
        </div>

      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 border-t border-slate-200 mt-10 pt-5 flex flex-col sm:flex-row justify-between items-center text-[10px] font-mono text-slate-600 uppercase tracking-wider gap-3">
        <span>CivicTrust (CGTA---GHMC) — Independent Civic Accountability Prototype.</span>
        <span className="flex items-center gap-1.5 text-[#15803D] font-bold">
          <Lock className="h-3 w-3" /> AES-256-GCM • HMAC-SHA256 Chain • RBAC
        </span>
      </div>
    </footer>
  );
}
