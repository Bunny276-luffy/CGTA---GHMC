"use client";

import React, { useState, useEffect } from "react";
import {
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />
      <div className="border-b border-[#CBD5E1] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-2.5">
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-slate-600">
            Open Civic Data Ledger · Real-Time Database Aggregates
          </span>
          <div className="flex items-center gap-3">
            {chain && (
              <span
                className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${
                  chain.valid
                    ? "text-[#15803D] bg-green-50 border-green-300"
                    : "text-[#DC2626] bg-red-50 border-red-300"
                }`}
              >
                <Lock className="h-3 w-3" />
                {chain.valid ? "HMAC Chain Valid" : "Chain Tamper Alert"}
              </span>
            )}
            <button
              type="button"
              onClick={load}
              className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[11px] font-mono font-bold text-[#0F172A] flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3 w-3 text-[#1D4ED8] ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <main className="flex-grow mx-auto max-w-7xl px-6 py-10 w-full space-y-8 text-left">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#CBD5E1] pb-6">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#1D4ED8] font-bold">
              Open Civic Data Ledger
            </p>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              South India &amp; GHMC Public Accountability Ledger
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Live aggregate statistics computed directly from the ledger. All public feed records are
              PII-redacted to <span className="font-mono font-bold text-[#0F172A]">CIT-XXXX</span> masked IDs.
            </p>
          </div>
          {data?.generatedAt && (
            <span className="text-[11px] font-mono text-slate-600">
              Snapshot: {new Date(data.generatedAt).toLocaleString()}
            </span>
          )}
        </div>

        {dbUnavailable && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-300 flex items-center gap-3 text-xs font-semibold text-[#DC2626]">
            <AlertTriangle className="h-4 w-4 text-[#DC2626] flex-shrink-0" />
            <span>Database unavailable — live statistics cannot be loaded. No placeholder figures are shown.</span>
          </div>
        )}

        {!dbUnavailable && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-1 shadow-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider">Total Grievances</span>
                <Layers className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#0F172A]">{complaints?.total ?? 0}</p>
            </div>
            <div className="rounded-xl border border-green-300 bg-green-50 p-5 space-y-1 shadow-sm">
              <div className="flex items-center justify-between text-[#15803D]">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider">Resolved &amp; Closed</span>
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#15803D]">{complaints?.resolved ?? 0}</p>
            </div>
            <div className="rounded-xl border border-orange-300 bg-orange-50 p-5 space-y-1 shadow-sm">
              <div className="flex items-center justify-between text-[#EA580C]">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider">Locked in TPA Review</span>
                <ShieldAlert className="h-4 w-4 text-[#EA580C]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#EA580C]">{complaints?.tpaReview ?? 0}</p>
            </div>
            <div className="rounded-xl border border-blue-300 bg-blue-50 p-5 space-y-1 shadow-sm">
              <div className="flex items-center justify-between text-[#1D4ED8]">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider">Real OSM Offices</span>
                <Building2 className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1D4ED8]">
                {(southIndia?.totalOffices ?? 0).toLocaleString()}
              </p>
              <p className="text-[10px] font-mono font-semibold text-slate-700">
                {(southIndia?.majorOffices ?? 0).toLocaleString()} major · {(southIndia?.minorOffices ?? 0).toLocaleString()} minor
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#1D4ED8]" />
                  South India Municipal &amp; Local Office Coverage
                </span>
                <span className="text-[10px] font-mono font-semibold text-slate-600">
                  Source: southern-zone-latest.osm.pbf
                </span>
              </div>
              {stateRows.length === 0 ? (
                <div className="p-6 text-xs text-slate-600 text-center">
                  South India civic office database not yet populated.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-5 py-3 font-bold uppercase tracking-wider">State / UT</th>
                        <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Major</th>
                        <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Minor</th>
                        <th className="text-right px-5 py-3 font-bold uppercase tracking-wider">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {stateRows.map((s) => (
                        <tr key={s.stateCode} className="hover:bg-blue-50/40">
                          <td className="px-5 py-3 text-[#0F172A] font-sans font-semibold">
                            {s.state} <span className="font-mono text-[10px] text-slate-600 ml-1">({s.stateCode})</span>
                          </td>
                          <td className="px-4 py-3 text-right text-[#1D4ED8] font-bold">{s.major.toLocaleString()}</td>
                          <td className="px-4 py-3 text-right text-[#15803D] font-bold">{s.minor.toLocaleString()}</td>
                          <td className="px-5 py-3 text-right text-[#0F172A] font-extrabold">{s.total.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  PII-Redacted Public Grievance Feed
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-600">CIT-XXXX Masked</span>
              </div>
              {publicFeed.length === 0 ? (
                <div className="p-6 text-xs text-slate-600 text-center">
                  No complaints recorded on the ledger yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {publicFeed.map((item, i) => (
                    <div key={`${item.maskedId}-${i}`} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[#1D4ED8]">{item.maskedId}</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-[#CBD5E1] text-[10px] font-mono font-bold text-slate-700">
                            {item.intakeChannel || "WEB_APP"}
                          </span>
                          <span className="text-[#0F172A] font-medium">{item.category}</span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {item.wardName} {item.stateCode ? `· ${item.stateCode}` : ""}
                        </p>
                      </div>
                      <span
                        className={`self-start sm:self-center px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          item.status === "CLOSED" || item.status === "RESOLVED"
                            ? "border-green-300 bg-green-50 text-[#15803D]"
                            : item.status === "TPA_REVIEW"
                            ? "border-orange-300 bg-orange-50 text-[#EA580C]"
                            : "border-yellow-400 bg-yellow-50 text-[#CA8A04]"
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

          <div className="lg:col-span-5 space-y-6">
            {complaints && (
              <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
                <div className="px-5 py-4 border-b border-slate-200 bg-[#F8FAFC]">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#1D4ED8]" />
                    Grievance Lifecycle
                  </span>
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {[
                    { label: "Submitted", value: complaints.submitted, color: "text-[#0F172A]" },
                    { label: "Assigned to Officer", value: complaints.assigned, color: "text-[#1D4ED8]" },
                    { label: "In Progress", value: complaints.inProgress, color: "text-[#CA8A04]" },
                    { label: "Resolved / Closed", value: complaints.resolved, color: "text-[#15803D]" },
                    { label: "Locked in TPA Review", value: complaints.tpaReview, color: "text-[#EA580C]" },
                  ].map((row) => (
                    <div key={row.label} className="px-5 py-3 flex justify-between items-center text-slate-800">
                      <span className="font-medium">{row.label}</span>
                      <span className={`font-mono font-extrabold ${row.color}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {verification && (
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4 shadow-sm">
                <div className="border-b border-slate-200 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    18-Stage Verification Metrics
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Strict EXIF freshness (&lt;=48h), GPS (&lt;=250m), dHash (&lt;=6), and ELA anomaly detection.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 font-mono">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]">
                    <span className="text-[10px] font-bold uppercase text-slate-600 block">Audited</span>
                    <span className="text-lg font-extrabold text-[#0F172A]">{verification.evidenceAudited}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-300">
                    <span className="text-[10px] font-bold uppercase text-[#1D4ED8] block">Avg Trust</span>
                    <span className="text-lg font-extrabold text-[#1D4ED8]">{verification.avgTrustScore}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-orange-50 border border-orange-300">
                    <span className="text-[10px] font-bold uppercase text-[#EA580C] block">Duplicates</span>
                    <span className="text-lg font-extrabold text-[#EA580C]">{verification.duplicatesFlagged}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 border border-red-300">
                    <span className="text-[10px] font-bold uppercase text-[#DC2626] block">Manipulation</span>
                    <span className="text-lg font-extrabold text-[#DC2626]">{verification.manipulationFlagged}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 bg-[#F8FAFC]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  By Category
                </span>
              </div>
              {categories.length === 0 ? (
                <div className="p-5 text-xs text-slate-600 text-center">No categories recorded yet.</div>
              ) : (
                <div className="divide-y divide-slate-200 text-xs">
                  {categories.map((c) => (
                    <div key={c.category} className="px-5 py-3 flex justify-between items-center text-slate-800">
                      <span className="font-medium">{c.category}</span>
                      <span className="font-mono font-extrabold text-[#0F172A]">{c.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {chain && (
              <div className={`rounded-xl border p-5 space-y-2.5 text-xs shadow-sm ${
                chain.valid ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"
              }`}>
                <h3 className={`font-bold uppercase tracking-wider flex items-center gap-2 ${
                  chain.valid ? "text-[#15803D]" : "text-[#DC2626]"
                }`}>
                  <Lock className="h-3.5 w-3.5" />
                  Audit Chain Integrity ({chain.algorithm})
                </h3>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-[#0F172A]">
                  <div>Total Logs: <span className="font-bold">{chain.totalEntries}</span></div>
                  <div>Verified: <span className="text-[#15803D] font-bold">{chain.verifiedEntries}</span></div>
                </div>
                {chain.headHash && (
                  <p className="text-[10px] font-mono text-slate-700 break-all bg-white border border-[#CBD5E1] rounded p-2">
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
