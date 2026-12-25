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
    accent: "text-[#1D4ED8] bg-blue-50 border-blue-300",
    badgeStyle: "bg-blue-50 border-blue-300 text-[#1D4ED8]",
    linkColor: "text-[#1D4ED8]",
  },
  {
    href: "/officer",
    badge: "OFFICER",
    title: "Ward Officer Field Console",
    desc: "Ward-scoped queue, live on-site GPS lock (<=80m), and before-vs-after repair verification.",
    icon: Wrench,
    accent: "text-[#15803D] bg-green-50 border-green-300",
    badgeStyle: "bg-green-50 border-green-300 text-[#15803D]",
    linkColor: "text-[#15803D]",
  },
  {
    href: "/dept-head",
    badge: "DEPT_HEAD",
    title: "Department Head Oversight",
    desc: "SLA breach tracking, circle/zone workload balancing, and officer assignment routing.",
    icon: BarChart3,
    accent: "text-[#CA8A04] bg-yellow-50 border-yellow-400",
    badgeStyle: "bg-yellow-50 border-yellow-400 text-[#CA8A04]",
    linkColor: "text-[#CA8A04]",
  },
  {
    href: "/auditor",
    badge: "TPA_AUDITOR",
    title: "Third-Party Auditor Desk",
    desc: "Side-by-side forensic diff for locked TPA_REVIEW disputes and live HMAC-SHA256 hash-chain audit.",
    icon: FileSearch,
    accent: "text-[#EA580C] bg-orange-50 border-orange-300",
    badgeStyle: "bg-orange-50 border-orange-300 text-[#EA580C]",
    linkColor: "text-[#EA580C]",
  },
  {
    href: "/admin",
    badge: "ADMIN",
    title: "Municipal Admin Console",
    desc: "System health telemetry, rate limits, office directory governance, and staff account oversight.",
    icon: ShieldCheck,
    accent: "text-[#DC2626] bg-red-50 border-red-300",
    badgeStyle: "bg-red-50 border-red-300 text-[#DC2626]",
    linkColor: "text-[#DC2626]",
  },
  {
    href: "/public-stats",
    badge: "OPEN LEDGER",
    title: "Public Transparency Ledger",
    desc: "14,241 real OSM South India offices, live lifecycle stats, and PII-redacted CIT-XXXX complaint feed.",
    icon: Database,
    accent: "text-[#0F172A] bg-slate-100 border-slate-300",
    badgeStyle: "bg-slate-100 border-slate-300 text-[#0F172A]",
    linkColor: "text-[#0F172A]",
  },
];

export default function Home() {
  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      <CommandHeader />

      <main>
        <HeroSection />

        {/* Unified Role Gateway */}
        <section className="py-14 border-t border-[#CBD5E1] bg-[#F8FAFC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 text-left">
                <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#1D4ED8] font-bold">
                  Unified Role Gateway
                </p>
                <h2 className="text-2xl md:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  Access Every Governance Workstation
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/register"
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold uppercase tracking-wider"
                >
                  Create Account
                </Link>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold uppercase tracking-wider"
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
                    className="group rounded-xl border border-[#CBD5E1] bg-white hover:border-[#1D4ED8] hover:shadow-md p-5 flex flex-col justify-between gap-4 transition-all text-left"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className={`h-9 w-9 rounded-lg border flex items-center justify-center ${ws.accent}`}>
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider ${ws.badgeStyle}`}>
                          {ws.badge}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                          {ws.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {ws.desc}
                        </p>
                      </div>
                    </div>
                    <div className={`flex items-center gap-1.5 text-[11px] font-mono font-bold ${ws.linkColor}`}>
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
