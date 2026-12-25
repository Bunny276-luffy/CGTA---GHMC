"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  TrendingUp,
  Layers,
  Building2,
  Lock,
  RefreshCw,
} from "lucide-react";
import { CommandHeader } from "../../components/CommandHeader";
import Link from "next/link";

interface PublicStats {
  complaints: {
    total: number;
    submitted: number;
    assigned: number;
    inProgress: number;
    resolved: number;
    tpaReview: number;
  };
  categories: { category: string; count: number }[];
  verification: {
    evidenceAudited: number;
    avgTrustScore: number;
    highTrust: number;
    lowTrust: number;
    duplicatesFlagged: number;
    manipulationFlagged: number;
  };
  auditChain?: {
    valid: boolean;
    algorithm: string;
    totalEntries: number;
    verifiedEntries: number;
    legacyEntries: number;
    headHash: string | null;
  } | null;
  southIndia?: {
    available: boolean;
    totalOffices: number;
    majorOffices: number;
    minorOffices: number;
    gazetteerPlaces: number;
    byState: Array<{ stateCode: string; state: string; tier: string; count: number }>;
    byClassification: Array<{ tier: string; classification: string; count: number }>;
  };
  publicFeed?: Array<{
    maskedId: string;
    wardId: string;
    wardName: string;
    category: string;
    severity: string;
    status: string;
    description: string;
    intakeChannel?: string;
    stateCode?: string;
    municipalityName?: string;
    createdAt: string;
    anonymous?: boolean;
  }>;
  generatedAt: string;
}

export default function PublicStatsPage() {
  const [data, setData] = useState<PublicStats | null>(null);
  const [dbUnavailable, setDbUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setDbUnavailable(false);
    try {
      const res = await fetch("/api/public/stats");
      if (res.ok) {
        setData(await res.json());
      } else if (res.status >= 500) {
        setDbUnavailable(true);
      }
    } catch {
      setDbUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const complaints = data?.complaints;
  const verification = data?.verification;
  const categories = data?.categories ?? [];
  const southIndia = data?.southIndia;
  const chain = data?.auditChain;
  const publicFeed = data?.publicFeed ?? [];

  // Aggregate by state
  const stateRows = (() => {
    if (!southIndia?.byState) return [];
    const map = new Map<string, { stateCode: string; state: string; major: number; minor: number; total: number }>();
    for (const r of southIndia.byState) {
      const cur = map.get(r.stateCode) || { stateCode: r.stateCode, state: r.state, major: 0, minor: 0, total: 0 };
      if (r.tier === "MAJOR") cur.major += r.count;
      else cur.minor += r.count;
      cur.total += r.count;
      map.set(r.stateCode, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  })();

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      <CommandHeader />
      <div className="border-b border-[#1E2633] bg-[#0B0E14]/90">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-3">
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-400">
            Open Civic Data Ledger · Real-Time SQLite Aggregates
          </span>
          <div className="flex items-center gap-3">
            {chain && (
              <span
                className={`text-[10px] font-mono font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${
                  chain.valid
                    ? "text-emerald-300 bg-emerald-950/40 border-emerald-500/30"
                    : "text-rose-300 bg-rose-950/40 border-rose-500/30"
                }`}
              >
                <Lock className="h-3 w-3" />
                {chain.valid ? "HMAC Chain Valid" : "Chain Tamper Alert"}
              </span>
            )}
            <button
              type="button"
              onClick={load}
              className="h-8 px-3 rounded-lg border border-[#2A3446] bg-[#12161F] hover:bg-[#192131] text-[11px] font-mono text-slate-300 flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <main className="flex-grow mx-auto max-w-7xl px-6 py-10 w-full space-y-8 text-left">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
              Open Civic Data Ledger
            </p>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-100 tracking-tight">
              South India &amp; GHMC Public Accountability Ledger
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Live aggregate statistics computed directly from SQLite. All public feed records are
              PII-redacted to <span className="font-mono text-slate-200">CIT-XXXX</span> masked IDs.
            </p>
          </div>
          {data?.generatedAt && (
            <span className="text-[11px] font-mono text-slate-500">
              Snapshot: {new Date(data.generatedAt).toLocaleString()}
            </span>
          )}
        </div>

        {dbUnavailable && (
          <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-500/30 flex items-center gap-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-400 flex-shrink-0" />
            <span>Database unavailable — live statistics cannot be loaded. No placeholder figures are shown.</span>
          </div>
        )}

        {/* Top KPI Row */}
        {!dbUnavailable && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-mono uppercase tracking-wider">Total Grievances</span>
                <Layers className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">{complaints?.total ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-mono uppercase tracking-wider">Resolved &amp; Closed</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-emerald-300">{complaints?.resolved ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-mono uppercase tracking-wider">Locked in TPA Review</span>
                <ShieldAlert className="h-4 w-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-amber-300">{complaints?.tpaReview ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-mono uppercase tracking-wider">Real OSM Offices</span>
                <Building2 className="h-4 w-4 text-slate-300" />
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">
                {(southIndia?.totalOffices ?? 0).toLocaleString()}
              </p>
              <p className="text-[10px] font-mono text-slate-500">
                {(southIndia?.majorOffices ?? 0).toLocaleString()} major · {(southIndia?.minorOffices ?? 0).toLocaleString()} minor
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* South India Office Coverage Table */}
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-400" />
                  South India Municipal &amp; Local Office Coverage
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  Source: southern-zone-latest.osm.pbf
                </span>
              </div>
              {stateRows.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  South India civic office database not yet populated.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="text-left px-5 py-3 font-semibold uppercase tracking-wider">State / UT</th>
                        <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Major</th>
                        <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Minor</th>
                        <th className="text-right px-5 py-3 font-semibold uppercase tracking-wider">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {stateRows.map((s) => (
                        <tr key={s.stateCode} className="hover:bg-slate-900/60">
                          <td className="px-5 py-3 text-slate-200 font-sans font-medium">
                            {s.state} <span className="font-mono text-[10px] text-slate-500 ml-1">({s.stateCode})</span>
                          </td>
                          <td className="px-4 py-3 text-right text-indigo-300">{s.major.toLocaleString()}</td>
                          <td className="px-4 py-3 text-right text-emerald-300">{s.minor.toLocaleString()}</td>
                          <td className="px-5 py-3 text-right text-slate-100 font-bold">{s.total.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* PII-Redacted Public Feed */}
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  PII-Redacted Public Grievance Feed
                </span>
                <span className="text-[10px] font-mono text-slate-500">CIT-XXXX Masked</span>
              </div>
              {publicFeed.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  No complaints recorded on the ledger yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {publicFeed.map((item, i) => (
                    <div key={`${item.maskedId}-${i}`} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-indigo-300">{item.maskedId}</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300">
                            {item.intakeChannel || "WEB_APP"}
                          </span>
                          <span className="text-slate-400">{item.category}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {item.wardName} {item.stateCode ? `· ${item.stateCode}` : ""}
                        </p>
                      </div>
                      <span
                        className={`self-start sm:self-center px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                          item.status === "CLOSED" || item.status === "RESOLVED"
                            ? "border-emerald-500/30 bg-emerald-950/40 text-emerald-300"
                            : item.status === "TPA_REVIEW"
                            ? "border-amber-500/30 bg-amber-950/40 text-amber-300"
                            : "border-slate-700 bg-slate-900 text-slate-300"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-5 space-y-6">
            {/* Lifecycle Distribution */}
            {complaints && (
              <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-indigo-400" />
                    Grievance Lifecycle
                  </span>
                </div>
                <div className="divide-y divide-slate-800/80 text-xs">
                  {[
                    { label: "Submitted", value: complaints.submitted },
                    { label: "Assigned to Officer", value: complaints.assigned },
                    { label: "In Progress", value: complaints.inProgress },
                    { label: "Resolved / Closed", value: complaints.resolved },
                    { label: "Locked in TPA Review", value: complaints.tpaReview },
                  ].map((row) => (
                    <div key={row.label} className="px-5 py-3 flex justify-between items-center text-slate-300">
                      <span>{row.label}</span>
                      <span className="font-mono font-bold text-slate-100">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 18-Stage Verification Stats */}
            {verification && (
              <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    18-Stage Verification Metrics
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Strict EXIF freshness (&lt;=48h), GPS (&lt;=250m), dHash (&lt;=6), and ELA anomaly detection.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 font-mono">
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">Audited</span>
                    <span className="text-lg font-bold text-slate-100">{verification.evidenceAudited}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">Avg Trust</span>
                    <span className="text-lg font-bold text-indigo-300">{verification.avgTrustScore}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">Duplicates</span>
                    <span className="text-lg font-bold text-amber-300">{verification.duplicatesFlagged}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">Manipulation</span>
                    <span className="text-lg font-bold text-rose-300">{verification.manipulationFlagged}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Category Breakdown */}
            <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  By Category
                </span>
              </div>
              {categories.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 text-center">No categories recorded yet.</div>
              ) : (
                <div className="divide-y divide-slate-800/80 text-xs">
                  {categories.map((c) => (
                    <div key={c.category} className="px-5 py-3 flex justify-between items-center text-slate-300">
                      <span>{c.category}</span>
                      <span className="font-mono font-bold text-slate-100">{c.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HMAC Chain Summary */}
            {chain && (
              <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 space-y-2.5 text-xs">
                <h3 className="font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-emerald-400" />
                  Audit Chain Integrity ({chain.algorithm})
                </h3>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-300">
                  <div>Total Logs: <span className="text-white font-bold">{chain.totalEntries}</span></div>
                  <div>Verified: <span className="text-emerald-300 font-bold">{chain.verifiedEntries}</span></div>
                </div>
                {chain.headHash && (
                  <p className="text-[10px] font-mono text-slate-500 break-all bg-slate-950/60 border border-slate-800 rounded p-2">
                    HEAD: {chain.headHash}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
