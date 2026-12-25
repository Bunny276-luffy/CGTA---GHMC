"use client";

import React from "react";
import Link from "next/link";
import { CommandHeader } from "../components/CommandHeader";
import HeroSection from "../components/sections/Hero";
import MetricsSection from "../components/sections/Metrics";
import AlternatingFeatures from "../components/sections/AlternatingFeatures";
import FAQSection from "../components/sections/FAQ";
import CallToAction from "../components/sections/CallToAction";
import Footer from "../components/sections/Footer";
import {
  Users,
  Wrench,
  BarChart3,
  FileSearch,
  ShieldCheck,
  Database,
  ArrowRight,
} from "lucide-react";

const ROLE_WORKSPACES = [
  {
    href: "/citizen",
    badge: "CITIZEN",
    title: "Citizen Omnichannel Desk",
    desc: "Web App, Keypad SMS, WhatsApp, EN/TE/HI voice dictation, IndexedDB offline outbox, and Anonymous Whistleblower protection.",
    icon: Users,
  },
  {
    href: "/officer",
    badge: "OFFICER",
    title: "Ward Officer Field Console",
    desc: "Ward-scoped queue, live on-site GPS lock (<=80m), and before-vs-after repair verification.",
    icon: Wrench,
  },
  {
    href: "/dept-head",
    badge: "DEPT_HEAD",
    title: "Department Head Oversight",
    desc: "SLA breach tracking, circle/zone workload balancing, and officer assignment routing.",
    icon: BarChart3,
  },
  {
    href: "/auditor",
    badge: "TPA_AUDITOR",
    title: "Third-Party Auditor Desk",
    desc: "Side-by-side forensic diff for locked TPA_REVIEW disputes and live HMAC-SHA256 hash-chain audit.",
    icon: FileSearch,
  },
  {
    href: "/admin",
    badge: "ADMIN",
    title: "Municipal Admin Console",
    desc: "System health telemetry, rate limits, office directory governance, and staff account oversight.",
    icon: ShieldCheck,
  },
  {
    href: "/public-stats",
    badge: "OPEN LEDGER",
    title: "Public Transparency Ledger",
    desc: "14,241 real OSM South India offices, live lifecycle stats, and PII-redacted CIT-XXXX complaint feed.",
    icon: Database,
  },
];

export default function Home() {
  return (
    <div className="relative min-h-screen bg-[#0B0E14] text-slate-100 overflow-x-hidden workstation-dark">
      <CommandHeader />

      <main>
        <HeroSection />

        {/* Unified Role Gateway */}
        <section className="py-16 border-t border-[#1E2633] bg-[#0B0E14]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 text-left">
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-indigo-400 font-semibold">
                  Unified Role Gateway
                </p>
                <h2 className="text-2xl md:text-3xl font-bold text-slate-100 tracking-tight">
                  Access Every Governance Workstation
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/register"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold uppercase tracking-wider"
                >
                  Create Account
                </Link>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-lg border border-[#2A3446] bg-[#12161F] hover:bg-[#192131] text-slate-200 text-xs font-semibold uppercase tracking-wider"
                >
                  Sign In
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ROLE_WORKSPACES.map((ws) => {
                const Icon = ws.icon;
                return (
                  <Link
                    key={ws.href}
                    href={ws.href}
                    className="group rounded-xl border border-[#1E2633] bg-[#12161F] hover:border-indigo-500/50 p-5 flex flex-col justify-between gap-4 transition-colors text-left"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="h-9 w-9 rounded-lg border border-[#2A3446] bg-[#0B0E14] flex items-center justify-center text-indigo-400">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#1E2633] text-[9px] font-mono font-semibold text-slate-400 uppercase tracking-wider">
                          {ws.badge}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-100 group-hover:text-indigo-300 transition-colors">
                          {ws.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {ws.desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-indigo-400">
                      Open Portal <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        <MetricsSection />
        <AlternatingFeatures />
        <FAQSection />
        <CallToAction />
      </main>

      <Footer />
    </div>
  );
}
