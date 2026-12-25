import Link from "next/link";
import type { Metadata } from "next";
import { CommandHeader } from "../../components/CommandHeader";

export const metadata: Metadata = {
  title: "Terms of Use | CivicTrust (CGTA)",
  description: "The terms that govern use of the CivicTrust platform."
};

export default function TermsPage() {
  const sections: { title: string; body: string[] }[] = [
    {
      title: "What CivicTrust is",
      body: [
        "CivicTrust is an evidence-backed civic grievance and accountability platform. This deployment (CGTA-GHMC) is a project implementation modelled on the GHMC 6-zone / 30-circle / 150-ward structure and OpenStreetMap South India civic offices.",
        "It is a prototype. It is not an official GHMC or Government of Telangana service, and no grievance submitted here is routed to a real municipal workflow.",
      ],
    },
    {
      title: "Acceptable use",
      body: [
        "Submit only truthful reports with evidence you have the right to use. Do not upload images of other people's private property or persons without consent, do not attempt to submit manipulated evidence, and do not use the platform to harass or target anyone.",
        "Attempts to bypass verification (edited evidence, false locations, duplicate filings) are recorded as verification signals and may route the submission to Third-Party Auditor review (TPA_REVIEW).",
      ],
    },
    {
      title: "Verification and decisions",
      body: [
        "The 18-stage verification engine produces an evidence-based trust assessment and explainable reports. Machine learning assists triage; deterministic rules and authorised human reviewers remain authoritative for every workflow decision.",
      ],
    },
    {
      title: "No guarantee of service",
      body: [
        "The platform is provided as-is for demonstration and evaluation. Resolution timelines shown are configured SLA policy targets, not commitments by any government body.",
        "Emergency situations must be reported through official government channels, not this platform.",
      ],
    },
    {
      title: "Accounts & RBAC",
      body: [
        "You are responsible for activity on your account. Registration supports Citizen and Staff roles (OFFICER, DEPT_HEAD, THIRD_PARTY_AUDITOR) with strict ward/office isolation. ADMIN accounts cannot be self-registered.",
      ],
    },
  ];

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />

      <main className="flex-grow mx-auto max-w-4xl px-6 py-12 w-full space-y-6 text-left">
        <div className="border-b border-[#CBD5E1] pb-5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0F172A]">Terms of Use</h1>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            The terms that govern use of this CivicTrust implementation.
          </p>
        </div>

        {sections.map((s) => (
          <section key={s.title} className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-2 shadow-sm">
            <h2 className="text-xs font-bold text-[#1D4ED8] uppercase tracking-wider">{s.title}</h2>
            {s.body.map((p, i) => (
              <p key={i} className="text-xs text-slate-700 leading-relaxed">{p}</p>
            ))}
          </section>
        ))}

        <Link href="/" className="inline-block text-xs font-bold text-[#1D4ED8] hover:underline">
          &larr; Back to Governance Portal
        </Link>
      </main>

      <footer className="border-t border-[#CBD5E1] bg-white py-6 text-center text-[10px] font-mono font-semibold text-slate-600 uppercase tracking-wider">
        CivicTrust (CGTA) — independent prototype. Not affiliated with GHMC.
      </footer>
    </div>
  );
}
