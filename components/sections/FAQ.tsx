"use client";

import React, { useState } from "react";
import { ChevronDown, ShieldCheck, MapPin, Layers, FileCheck2, Scale } from "lucide-react";

interface FAQItem {
  q: string;
  a: string;
  category: string;
  icon: React.ReactNode;
}

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs: FAQItem[] = [
    {
      q: "How does dual-tier South India jurisdiction routing work?",
      a: "Every complaint submitted via Web App, Keypad SMS, WhatsApp, or PIN code lookup resolves against our indexed OpenStreetMap South India civic office database (Telangana, Andhra Pradesh, Karnataka, Tamil Nadu, Kerala, and Puducherry) plus all 150 GHMC wards across 6 zones and 30 circles. Each grievance is routed simultaneously to both the nearest minor local ward/panchayat office and its parent major municipal corporation, collectorate, or utility division.",
      category: "Jurisdiction Routing",
      icon: <MapPin className="h-4 w-4 text-indigo-400" />,
    },
    {
      q: "How strict is the 18-stage evidence and EXIF anti-fraud verification?",
      a: "All uploaded photos pass magic-byte validation, quality scoring, JPEG Error Level Analysis (ELA) splice detection, strict EXIF GPS consistency (within 250m of reported coordinates; stripped EXIF flags mandatory on-site officer verification), strict EXIF freshness (within 48h, rejecting future-dated or stale recycled images), and perceptual dHash duplicate blocking (Hamming distance <= 6).",
      category: "18-Stage Verification",
      icon: <FileCheck2 className="h-4 w-4 text-emerald-400" />,
    },
    {
      q: "How does CivicTrust prevent fake officer 'paper resolutions'?",
      a: "When an officer attempts to resolve a ticket, the resolution photo must be taken within 80m of the original incident, carry a timestamp strictly after complaint creation (when EXIF is present), and clear perceptual dHash and structural luminance change checks. Any suspected paper resolution is automatically locked and routed straight to the independent Third-Party Auditor queue (TPA_REVIEW).",
      category: "Paper-Resolution Lock",
      icon: <Layers className="h-4 w-4 text-amber-400" />,
    },
    {
      q: "How is citizen privacy protected in public feeds and whistleblower reports?",
      a: "All citizen PII (phone, email, name, exact coordinates) is encrypted at rest using AES-256-GCM with per-field random nonces. Public transparency feeds expose only CIT-XXXX masked IDs and rounded locations. When Anonymous Whistleblower Mode is toggled, even assigned Ward Officers only see a non-reversible HMAC-SHA256 pseudonym.",
      category: "Privacy Vault",
      icon: <ShieldCheck className="h-4 w-4 text-slate-300" />,
    },
    {
      q: "How can anyone verify that the audit ledger has not been tampered with?",
      a: "Every governance action is appended to audit_logs as an HMAC-SHA256 hash chain linking prev_hash to record_hash from GENESIS to the latest entry. Citizens and independent auditors can run a full cryptographic chain verification anytime via the Auditor Portal or GET /api/auditor/verify-chain.",
      category: "HMAC Audit Chain",
      icon: <Scale className="h-4 w-4 text-rose-400" />,
    },
  ];

  return (
    <section id="faq" className="py-24 border-t border-slate-800/80 bg-[#080D1A] relative z-10">
      <div className="mx-auto max-w-4xl px-6 space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
            Governance Architecture
          </p>
          <h2 className="text-2xl md:text-4xl font-bold text-slate-100 tracking-tight">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Technical guarantees behind dual-tier routing, 18-stage evidence verification, privacy encryption, and tamper-evident auditing.
          </p>
        </div>

        <div className="space-y-3 text-left">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className={`rounded-xl border transition-colors ${
                  isOpen
                    ? "bg-[#111A2E] border-indigo-500/40"
                    : "bg-[#0F172A] border-slate-800 hover:border-slate-700"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex justify-between items-center text-left gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="p-2 rounded-lg border border-slate-800 bg-slate-950/70">
                      {faq.icon}
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 block">
                        {faq.category}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-100 leading-snug">
                        {faq.q}
                      </h4>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform duration-200 flex-shrink-0 ${
                      isOpen ? "rotate-180 text-indigo-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-800/80">
                    <p className="text-xs md:text-sm text-slate-300 leading-relaxed pl-11">
                      {faq.a}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
