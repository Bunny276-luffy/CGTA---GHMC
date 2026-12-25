"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  Lock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Eye,
  FileSearch,
} from "lucide-react";
import { fetchSessionUser } from "@/lib/client-auth";
import { CommandHeader } from "@/components/CommandHeader";
import { RoleAccessGate } from "@/components/RoleAccessGate";

interface AuditorComplaint {
  id: string;
  trackingId: string;
  title: string;
  description: string;
  category: string;
  status: string;
  severity: string;
  address: string;
  anonymous: boolean;
  whistleblowerPseudonym: string | null;
  intakeChannel: string;
  stateCode: string;
  municipalityName: string;
  wardName: string | null;
  nearestOfficeName: string | null;
  parentOfficeName: string | null;
  beforePhotoUrl: string | null;
  resolutionPhotoUrl: string | null;
  beforeAfterDelta: any;
  auditorVerdict: string | null;
  closedByTpa: boolean;
  rejectionCount: number;
  createdAt: string;
  trustScore: number | null;
  forgeryScore: number | null;
  duplicateDetected: boolean;
  explainableReport: string | null;
}

interface ChainReport {
  valid: boolean;
  algorithm: string;
  totalEntries: number;
  verifiedEntries: number;
  legacyEntries: number;
  brokenAtId: string | null;
  brokenReason: string | null;
  headHash: string | null;
  checkedAt?: string;
}

export default function AuditorPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<AuditorComplaint[]>([]);
  const [history, setHistory] = useState<AuditorComplaint[]>([]);
  const [selected, setSelected] = useState<AuditorComplaint | null>(null);
  const [chain, setChain] = useState<ChainReport | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [rationale, setRationale] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const res = await fetch("/api/auditor/queue", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      setQueue(data.queue || []);
      setHistory(data.history || []);
      if (data.chain) setChain(data.chain);
      if ((data.queue || []).length > 0 && !selected) {
        setSelected(data.queue[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    (async () => {
      const sessionUser = await fetchSessionUser(["THIRD_PARTY_AUDITOR"]);
      if (!sessionUser) {
        router.push("/auditor/login");
        return;
      }
      setUser(sessionUser);
      await loadQueue();
    })();
  }, [router, loadQueue]);

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await fetch("/api/auditor/verify-chain");
      if (res.ok) {
        setChain(await res.json());
      }
    } finally {
      setVerifyingChain(false);
    }
  };

  const submitVerdict = async (verdict: "APPROVED_RESOLUTION" | "REJECTED_PAPER_FRAUD") => {
    if (!selected) return;
    if (rationale.trim().length < 5) {
      setFeedback({ ok: false, msg: "Enter an audit rationale (minimum 5 characters) before issuing a verdict." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/auditor/verdict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          complaintId: selected.id,
          verdict,
          rationale: rationale.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.message || "Failed to record verdict." });
      } else {
        setFeedback({
          ok: true,
          msg: `Verdict ${verdict} recorded. Ticket ${selected.trackingId} moved to ${data.status}. HMAC Chain: ${data.chainOk ? "VALID" : "ALERT"}.`,
        });
        setRationale("");
        setSelected(null);
        await loadQueue();
      }
    } catch (e: any) {
      setFeedback({ ok: false, msg: e?.message || "Network error." });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center font-mono text-xs font-bold">
        Loading independent auditor console...
      </div>
    );
  }

  if (!loading && !user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        <CommandHeader />
        <RoleAccessGate requiredRole="Third-Party Auditor" targetPath="/auditor" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />
      <div className="border-b border-[#CBD5E1] bg-white">
        <div className="mx-auto max-w-7xl px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSearch className="h-4.5 w-4.5 text-[#EA580C]" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#EA580C]">
              Independent Third-Party Auditor Desk
            </span>
            <span className="text-[11px] font-mono text-slate-600 hidden sm:inline">
              {user?.name || "Independent Auditor"}
            </span>
          </div>
          <button
            type="button"
            onClick={handleVerifyChain}
            disabled={verifyingChain}
            className="px-3 py-1.5 rounded-lg border border-[#1D4ED8] bg-blue-50 hover:bg-blue-100 text-[11px] font-mono font-bold text-[#1D4ED8] flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3 w-3 ${verifyingChain ? "animate-spin" : ""}`} />
            Verify Hash Chain
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-7xl w-full px-6 py-8 space-y-6 text-left">
        {chain && (
          <div
            className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm ${
              chain.valid
                ? "border-green-300 bg-green-50"
                : "border-red-300 bg-red-50"
            }`}
          >
            <div className="flex items-start gap-3">
              <Lock className={`h-5 w-5 mt-0.5 ${chain.valid ? "text-[#15803D]" : "text-[#DC2626]"}`} />
              <div>
                <p className={`text-xs font-bold uppercase tracking-wider ${chain.valid ? "text-[#15803D]" : "text-[#DC2626]"}`}>
                  {chain.valid ? "HMAC-SHA256 Audit Ledger Chain Intact" : "TAMPER ALERT: Hash Chain Broken"}
                </p>
                <p className="text-[11px] font-mono text-slate-700 mt-0.5">
                  Entries: {chain.totalEntries} · Verified: {chain.verifiedEntries} · Legacy: {chain.legacyEntries}
                  {chain.brokenReason ? ` · ${chain.brokenReason}` : ""}
                </p>
              </div>
            </div>
            {chain.headHash && (
              <span className="text-[10px] font-mono text-slate-700 bg-white border border-[#CBD5E1] px-2.5 py-1 rounded break-all max-w-md">
                HEAD: {chain.headHash.slice(0, 32)}...
              </span>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-xl border p-3.5 text-xs font-semibold flex items-center gap-2 ${
              feedback.ok
                ? "border-green-300 bg-green-50 text-[#15803D]"
                : "border-red-300 bg-red-50 text-[#DC2626]"
            }`}
          >
            {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            <span>{feedback.msg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-[#EA580C]" />
                  TPA_REVIEW Queue
                </h2>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-orange-50 border border-orange-300 text-[#EA580C]">
                  {queue.length}
                </span>
              </div>
              {queue.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-600">
                  No cases currently locked in TPA_REVIEW.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                  {queue.map((item) => {
                    const active = selected?.id === item.id;
                    return (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => setSelected(item)}
                        className={`w-full text-left px-4 py-3.5 transition-colors space-y-1 ${
                          active ? "bg-blue-50 border-l-4 border-[#1D4ED8]" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold text-[#1D4ED8]">{item.trackingId}</span>
                          <span className="text-[10px] font-mono font-bold text-[#EA580C]">{item.intakeChannel}</span>
                        </div>
                        <p className="text-xs font-bold text-[#0F172A] line-clamp-1">{item.title}</p>
                        <p className="text-[11px] text-slate-600">
                          {item.wardName || item.nearestOfficeName || item.address}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC]">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Recently Adjudicated ({history.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-200 max-h-56 overflow-y-auto text-xs">
                  {history.map((h) => (
                    <div key={h.id} className="px-4 py-2.5 flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0F172A]">{h.trackingId}</span>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                          h.status === "CLOSED"
                            ? "border-green-300 bg-green-50 text-[#15803D]"
                            : "border-red-300 bg-red-50 text-[#DC2626]"
                        }`}
                      >
                        {h.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {!selected ? (
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-12 text-center text-xs text-slate-600 space-y-2 shadow-sm">
                <Eye className="h-6 w-6 text-slate-500 mx-auto" />
                <p>Select a locked TPA_REVIEW grievance to inspect side-by-side forensic evidence.</p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-extrabold text-[#1D4ED8]">{selected.trackingId}</span>
                      <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-300 text-[10px] font-mono font-bold text-[#EA580C]">
                        LOCKED: TPA_REVIEW
                      </span>
                      {selected.anonymous && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-[#CBD5E1] text-[10px] font-mono font-bold text-[#0F172A]">
                          {selected.whistleblowerPseudonym || "WHISTLEBLOWER"}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-extrabold text-[#0F172A]">{selected.title}</h2>
                    <p className="text-xs text-slate-700">{selected.description}</p>
                  </div>
                  <div className="text-right font-mono text-[11px] text-slate-700 space-y-0.5">
                    <div>State: <span className="font-bold text-[#0F172A]">{selected.stateCode}</span></div>
                    <div>Trust: <span className="font-bold text-[#1D4ED8]">{selected.trustScore ?? "n/a"}</span></div>
                    <div>Disputes: <span className="font-bold text-[#EA580C]">{selected.rejectionCount}</span></div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-600 block">Minor Local Office</span>
                    <span className="font-bold text-[#0F172A]">{selected.nearestOfficeName || selected.wardName || "Unassigned"}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1]">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-600 block">Parent Major Office</span>
                    <span className="font-bold text-[#0F172A]">{selected.parentOfficeName || selected.municipalityName}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 block">
                      Before Evidence (Citizen Submission)
                    </span>
                    {selected.beforePhotoUrl ? (
                      <img
                        src={selected.beforePhotoUrl}
                        alt="Citizen before evidence"
                        className="w-full h-56 object-cover rounded-md border border-[#CBD5E1] bg-white"
                      />
                    ) : (
                      <div className="h-56 rounded-md border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs text-slate-500">
                        No before photo attached ({selected.intakeChannel})
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 block">
                      After Evidence (Officer Resolution Claim)
                    </span>
                    {selected.resolutionPhotoUrl ? (
                      <img
                        src={selected.resolutionPhotoUrl}
                        alt="Officer resolution claim"
                        className="w-full h-56 object-cover rounded-md border border-[#CBD5E1] bg-white"
                      />
                    ) : (
                      <div className="h-56 rounded-md border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs text-slate-500">
                        No resolution photo submitted
                      </div>
                    )}
                  </div>
                </div>

                {selected.beforeAfterDelta && (
                  <div className="rounded-lg border border-orange-300 bg-orange-50 p-4 space-y-2.5">
                    <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#EA580C]">
                      Before-vs-After Forensic Diff Telemetry
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                      <div className="bg-white border border-orange-200 rounded p-2">
                        <span className="text-[10px] text-slate-600 block font-bold">dHash Delta</span>
                        <span className="text-[#0F172A] font-extrabold">
                          {selected.beforeAfterDelta.dHashDistance ?? "n/a"}
                        </span>
                      </div>
                      <div className="bg-white border border-orange-200 rounded p-2">
                        <span className="text-[10px] text-slate-600 block font-bold">Luminance Delta</span>
                        <span className="text-[#0F172A] font-extrabold">
                          {selected.beforeAfterDelta.luminanceDelta ?? "n/a"}
                        </span>
                      </div>
                      <div className="bg-white border border-orange-200 rounded p-2">
                        <span className="text-[10px] text-slate-600 block font-bold">GPS Offset (&lt;=80m)</span>
                        <span className={selected.beforeAfterDelta.onSiteGpsOk ? "text-[#15803D] font-extrabold" : "text-[#DC2626] font-extrabold"}>
                          {selected.beforeAfterDelta.gpsDistanceMeters != null
                            ? `${selected.beforeAfterDelta.gpsDistanceMeters}m`
                            : (selected.beforeAfterDelta.onSiteGpsOk ? "OK" : "FAIL")}
                        </span>
                      </div>
                      <div className="bg-white border border-orange-200 rounded p-2">
                        <span className="text-[10px] text-slate-600 block font-bold">Paper Fraud Flag</span>
                        <span className={selected.beforeAfterDelta.paperResolutionSuspected ? "text-[#DC2626] font-extrabold" : "text-[#15803D] font-extrabold"}>
                          {selected.beforeAfterDelta.paperResolutionSuspected ? "SUSPECTED" : "CLEAR"}
                        </span>
                      </div>
                    </div>
                    {Array.isArray(selected.beforeAfterDelta.triageSignals) && selected.beforeAfterDelta.triageSignals.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {selected.beforeAfterDelta.triageSignals.map((sig: string) => (
                          <span key={sig} className="px-2 py-0.5 rounded bg-red-50 border border-red-300 text-[10px] font-mono font-bold text-[#DC2626]">
                            {sig}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selected.explainableReport && (
                  <p className="text-xs text-slate-700 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-3 font-mono">
                    {selected.explainableReport}
                  </p>
                )}

                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-700">
                    Binding Audit Rationale (recorded to HMAC-SHA256 ledger)
                  </label>
                  <textarea
                    rows={2}
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                    placeholder="Document evidence findings, GPS offset verification, or why this resolution is approved or rejected as paper fraud..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                  />
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitVerdict("APPROVED_RESOLUTION")}
                      className="flex-1 min-h-[44px] rounded-lg bg-[#15803D] hover:bg-green-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Resolution (Close)
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitVerdict("REJECTED_PAPER_FRAUD")}
                      className="flex-1 min-h-[44px] rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Paper Fraud (Reopen)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
