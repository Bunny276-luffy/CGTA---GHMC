"use client";

import React, { useState, useEffect } from "react";
import { Search, Building2, MapPin, CheckCircle2 } from "lucide-react";

export interface SelectedJurisdictionScope {
  municipalityCode: string;
  wardId?: string | null;
  wardName?: string | null;
  officeId?: string | null;
  officeName?: string | null;
  label: string;
}

const STATES = [
  { code: "ALL", label: "All South India" },
  { code: "TS", label: "Telangana" },
  { code: "AP", label: "Andhra Pradesh" },
  { code: "KA", label: "Karnataka" },
  { code: "TN", label: "Tamil Nadu" },
  { code: "KL", label: "Kerala" },
  { code: "PY", label: "Puducherry" },
];

export function OfficePicker({
  mode,
  value,
  onChange,
  placeholder,
}: {
  mode: "citizen" | "staff";
  value: SelectedJurisdictionScope | null;
  onChange: (scope: SelectedJurisdictionScope | null) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(value?.label || "");
  const [stateCode, setStateCode] = useState("ALL");
  const [results, setResults] = useState<{ wards: any[]; offices: any[]; places: any[] }>({
    wards: [],
    offices: [],
    places: [],
  });
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults({ wards: [], offices: [], places: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/public/jurisdictions?q=${encodeURIComponent(q)}&state=${stateCode}&limit=8`
        );
        if (res.ok) {
          setResults(await res.json());
          setOpen(true);
        }
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query, stateCode]);

  const hasResults =
    results.wards.length > 0 || results.offices.length > 0 || results.places.length > 0;

  return (
    <div className="space-y-2 relative">
      <div className="flex flex-col sm:flex-row gap-2">
        <select
          value={stateCode}
          onChange={(e) => setStateCode(e.target.value)}
          className="sm:w-40 min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-medium outline-none focus:border-[#1D4ED8]"
        >
          {STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={query}
            onFocus={() => hasResults && setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (value) onChange(null);
            }}
            placeholder={
              placeholder ||
              (mode === "staff"
                ? "Search 14,241 Major/Minor offices or 150 GHMC wards..."
                : "Search city, GHMC ward, or 6-digit PIN code...")
            }
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
          />
          {loading && (
            <span className="absolute right-3 top-3 text-[10px] font-mono text-slate-500">
              Searching...
            </span>
          )}
        </div>
      </div>

      {open && hasResults && (
        <div className="absolute z-40 left-0 right-0 mt-1 rounded-lg border border-[#CBD5E1] bg-white shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-200 text-xs">
          {results.wards.map((w) => {
            const label = `GHMC Ward ${w.wardNumber}: ${w.name} (${w.zone})`;
            return (
              <button
                type="button"
                key={w.id}
                onClick={() => {
                  onChange({
                    municipalityCode: "GHMC",
                    wardId: w.id,
                    wardName: w.name,
                    officeId: null,
                    officeName: `GHMC ${w.zone} Zone - ${w.circleName} Circle`,
                    label,
                  });
                  setQuery(label);
                  setOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 text-[#0F172A] font-medium">
                  <MapPin className="h-3.5 w-3.5 text-[#1D4ED8] flex-shrink-0" />
                  <span>{label}</span>
                </span>
                <span className="text-[10px] font-mono font-bold text-[#1D4ED8]">WARD</span>
              </button>
            );
          })}
          {results.offices.map((o) => {
            const label = `${o.name}${o.city ? `, ${o.city}` : ""} (${o.stateCode})`;
            return (
              <button
                type="button"
                key={o.id}
                onClick={() => {
                  onChange({
                    municipalityCode: `${o.stateCode}-ULB`,
                    wardId: null,
                    wardName: null,
                    officeId: o.id,
                    officeName: o.name,
                    label,
                  });
                  setQuery(label);
                  setOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 text-[#0F172A] min-w-0 font-medium">
                  <Building2
                    className={`h-3.5 w-3.5 flex-shrink-0 ${
                      o.tier === "MAJOR" ? "text-[#EA580C]" : "text-[#15803D]"
                    }`}
                  />
                  <span className="truncate">{o.name}</span>
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-600 flex-shrink-0">
                  {o.tier} · {o.stateCode}
                </span>
              </button>
            );
          })}
          {mode === "citizen" &&
            results.places.map((p) => {
              const label = `${p.name}, ${p.state}${p.pincode ? ` (${p.pincode})` : ""}`;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    onChange({
                      municipalityCode: `${p.stateCode}-ULB`,
                      wardId: null,
                      wardName: p.name,
                      officeId: null,
                      officeName: null,
                      label,
                    });
                    setQuery(label);
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 text-slate-800">
                    <MapPin className="h-3.5 w-3.5 text-slate-500 flex-shrink-0" />
                    <span>{label}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-600 uppercase">
                    {p.placeType}
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {value && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-green-300 bg-green-50 text-[11px] font-semibold text-[#15803D]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] flex-shrink-0" />
          <span className="truncate">Assigned scope: {value.label}</span>
        </div>
      )}
    </div>
  );
}
