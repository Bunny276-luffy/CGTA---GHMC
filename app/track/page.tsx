"use client";

import React from "react";
import { CommandHeader } from "../../components/CommandHeader";
import CivicTracker from "../../components/CivicTracker";

export default function TrackPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />

      <main className="flex-grow mx-auto max-w-7xl px-6 py-12 w-full space-y-8">
        <div className="space-y-2 text-left border-b border-[#CBD5E1] pb-6">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#1D4ED8] font-bold">
            Public Verification Lookup
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0F172A] tracking-tight">
            Track a Grievance
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
            Enter the tracking ID issued when a grievance was filed (for example{" "}
            <span className="font-mono font-bold text-[#1D4ED8]">CGTA-2026-9FCA46</span>) to inspect its
            verified lifecycle, dual-tier office routing, and 18-stage evidence trust report.
          </p>
        </div>

        <CivicTracker />
      </main>

      <footer className="border-t border-[#CBD5E1] bg-white py-6 text-center text-[10px] font-mono font-semibold text-slate-600 uppercase tracking-wider">
        CivicTrust (CGTA---GHMC) — South India Omnichannel Accountability Platform
      </footer>
    </div>
  );
}
