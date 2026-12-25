"use client";

import React from "react";
import { CommandHeader } from "../../components/CommandHeader";
import CivicTracker from "../../components/CivicTracker";

export default function TrackPage() {
  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col workstation-dark">
      <CommandHeader />

      <main className="flex-grow mx-auto max-w-7xl px-6 py-12 w-full space-y-8">
        <div className="space-y-2 text-left border-b border-[#1E2633] pb-6">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
            Public Verification Lookup
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-100 tracking-tight">
            Track a Grievance
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            Enter the tracking ID issued when a grievance was filed (for example{" "}
            <span className="font-mono text-indigo-300">CGTA-2026-9FCA46</span>) to inspect its
            verified lifecycle, dual-tier office routing, and 18-stage evidence trust report.
          </p>
        </div>

        <CivicTracker />
      </main>

      <footer className="border-t border-[#1E2633] py-6 text-center text-[10px] font-mono text-slate-500 uppercase tracking-wider">
        CivicTrust (CGTA---GHMC) — South India Omnichannel Accountability Platform
      </footer>
    </div>
  );
}
