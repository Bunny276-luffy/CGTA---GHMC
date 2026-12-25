import Link from "next/link";
import type { Metadata } from "next";
import { CommandHeader } from "../../components/CommandHeader";

export const metadata: Metadata = {
  title: "Privacy Notice | CivicTrust (CGTA)",
  description: "What information CivicTrust collects, why, and how it is handled."
};

export default function PrivacyPage() {
  const sections: { title: string; body: string[] }[] = [
    {
      title: "What information is collected",
      body: [
        "Account details you provide at registration: name, email address, optional mobile number, and a scrypt-hashed password (never the password itself).",
        "Grievance content you submit: description, category, severity, address/landmark text, GPS coordinates, and the photo evidence you attach.",
        "Technical records required for the workflow: timestamps, the HMAC-SHA256 hash-chained audit trail of actions taken on your grievances, and — where applicable — the field officer's GPS location when they verify a resolution.",
      ],
    },
    {
      title: "Encryption & Anonymous Whistleblower Protection",
      body: [
        "Sensitive citizen fields (phone, email, name, exact coordinates) are encrypted at rest inside the Privacy Vault using AES-256-GCM with per-field 96-bit random IVs and 128-bit authentication tags.",
        "When Anonymous Whistleblower Mode is enabled, even assigned Ward Officers see only a non-reversible HMAC-SHA256 pseudonym (WB-*). Public feeds expose only CIT-XXXX masked IDs and rounded locations.",
      ],
    },
    {
      title: "Why it is collected",
      body: [
        "Location, photo evidence and timestamps exist so the 18-stage verification engine can assess whether evidence is geographically consistent (<=250m), fresh (<=48h), and free of duplicate (dHash <=6) or ELA splice signals.",
        "Account details exist to authenticate you, enforce strict South India ward/office RBAC isolation, and notify you of workflow progress.",
      ],
    },
    {
      title: "Retention and security",
      body: [
        "Grievances and their audit trails are retained as the tamper-evident accountability record of the workflow. Passwords are stored only as scrypt hashes with per-user salts.",
        "Sessions use HMAC-SHA256 signed HttpOnly cookies; all role-gated actions are authorised server-side and recorded.",
      ],
    },
    {
      title: "Prototype notice",
      body: [
        "CivicTrust is an independent civic accountability prototype modelled on the GHMC civic structure and South India OpenStreetMap office directory. It is not an official government deployment.",
      ],
    },
  ];

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <CommandHeader />

      <main className="flex-grow mx-auto max-w-4xl px-6 py-12 w-full space-y-6 text-left">
        <div className="border-b border-[#CBD5E1] pb-5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#0F172A]">Privacy Notice</h1>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Clear, standalone explanation of what personal information CivicTrust handles, why, and how — consistent with India&apos;s Digital Personal Data Protection Act, 2023 principles.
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
