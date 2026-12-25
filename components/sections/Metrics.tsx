"use client";

import React from "react";
import { Building2, ShieldCheck, Lock, Radio } from "lucide-react";

const PILLARS = [
  {
    code: "01",
    badge: "South India Coverage",
    title: "Dual-Tier Office Routing",
    description:
      "Every complaint across TS, AP, KA, TN, KL, and PY resolves to both the nearest minor local ward or panchayat office and its parent major municipal corporation, collectorate, or utility division.",
    metric: "14,241 Offices · 150 GHMC Wards",
    icon: Building2,
    accent: "text-[#1D4ED8] bg-blue-50 border-blue-300",
    metricColor: "text-[#1D4ED8]",
  },
  {
    code: "02",
    badge: "18-Stage Verification",
    title: "Anti-Fraud Evidence Gate",
    description:
      "Single-use verification tokens, ELA splice analysis, dHash duplicate blocking (Hamming <= 6), EXIF GPS consistency (<= 250m), and 48-hour timestamp freshness run server-side on every submission.",
    metric: "Zero-Tolerance Replay Guards",
    icon: ShieldCheck,
    accent: "text-[#15803D] bg-green-50 border-green-300",
    metricColor: "text-[#15803D]",
  },
  {
    code: "03",
    badge: "Paper-Resolution Lock",
    title: "Independent TPA Arbitration",
    description:
      "Officer resolution requires live on-site GPS within 80m, post-complaint EXIF timestamp, and structural before-vs-after visual delta. Suspected paper resolutions lock straight into TPA_REVIEW.",
    metric: "HMAC-SHA256 Hash-Chained Ledger",
    icon: Lock,
    accent: "text-[#EA580C] bg-orange-50 border-orange-300",
    metricColor: "text-[#EA580C]",
  },
  {
    code: "04",
    badge: "Omnichannel Access",
    title: "Web, Keypad SMS & WhatsApp",
    description:
      "Reaches citizens with or without smartphones via Web App (EN/TE/HI voice dictation + IndexedDB offline outbox), deterministic keypad SMS routing, and structured WhatsApp intake.",
    metric: "AES-256-GCM Privacy Vault",
    icon: Radio,
    accent: "text-[#0F172A] bg-slate-100 border-slate-300",
    metricColor: "text-[#0F172A]",
  },
];

export default function ServiceToSocietySection() {
  return (
    <section className="py-16 border-y border-[#CBD5E1] bg-white relative z-10">
      <div className="mx-auto max-w-7xl px-6 space-y-10">
        <div className="max-w-2xl space-y-2 text-left">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#1D4ED8] font-bold">
            Institutional Controls
          </p>
          <h2 className="text-2xl md:text-3xl font-extrabold text-[#0F172A] tracking-tight">
            Built for Verifiable Civic Accountability
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Deterministic rules govern every jurisdictional routing decision, evidence gate, and closure sign-off.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.code}
                className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-5 flex flex-col justify-between gap-5 text-left"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`h-9 w-9 rounded-lg border flex items-center justify-center ${item.accent}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider">
                      CTRL-{item.code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-600">
                      {item.badge}
                    </span>
                    <h3 className="text-base font-bold text-[#0F172A] mt-0.5">{item.title}</h3>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{item.description}</p>
                </div>
                <div className={`pt-3 border-t border-slate-200 text-[11px] font-mono font-bold ${item.metricColor}`}>
                  {item.metric}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
