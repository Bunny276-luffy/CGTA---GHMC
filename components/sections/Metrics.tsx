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
    metric: "6 States & UTs · 150 GHMC Wards",
    icon: Building2,
  },
  {
    code: "02",
    badge: "18-Stage Verification",
    title: "Anti-Fraud Evidence Gate",
    description:
      "Single-use verification tokens, ELA splice analysis, dHash duplicate blocking (Hamming <= 6), EXIF GPS consistency (<= 250m), and 48-hour timestamp freshness run server-side on every submission.",
    metric: "Zero-Tolerance Replay Guards",
    icon: ShieldCheck,
  },
  {
    code: "03",
    badge: "Paper-Resolution Lock",
    title: "Independent TPA Arbitration",
    description:
      "Officer resolution requires live on-site GPS within 80m, post-complaint EXIF timestamp, and structural before-vs-after visual delta. Suspected paper resolutions lock straight into TPA_REVIEW.",
    metric: "HMAC-SHA256 Hash-Chained Ledger",
    icon: Lock,
  },
  {
    code: "04",
    badge: "Omnichannel Access",
    title: "Web, Keypad SMS & WhatsApp",
    description:
      "Reaches citizens with or without smartphones via Web App (EN/TE/HI voice dictation + IndexedDB offline outbox), deterministic keypad SMS routing, and structured WhatsApp intake.",
    metric: "AES-256-GCM Privacy Vault",
    icon: Radio,
  },
];

export default function ServiceToSocietySection() {
  return (
    <section className="py-20 border-y border-slate-800/80 bg-[#0B1221] relative z-10">
      <div className="mx-auto max-w-7xl px-6 space-y-12">
        <div className="max-w-2xl space-y-2.5 text-left">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
            Institutional Controls
          </p>
          <h2 className="text-2xl md:text-4xl font-bold text-slate-100 tracking-tight">
            Built for Verifiable Civic Accountability
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Deterministic rules govern every jurisdictional routing decision, evidence gate, and closure sign-off.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.code}
                className="rounded-xl border border-slate-800 bg-[#0F172A] p-5 flex flex-col justify-between gap-5 text-left hover:border-slate-700 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="h-9 w-9 rounded-lg border border-slate-700 bg-slate-950 flex items-center justify-center text-indigo-400">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                      CTRL-{item.code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-400">
                      {item.badge}
                    </span>
                    <h3 className="text-base font-semibold text-slate-100 mt-0.5">{item.title}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                </div>
                <div className="pt-3 border-t border-slate-800/80 text-[11px] font-mono text-slate-300">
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
