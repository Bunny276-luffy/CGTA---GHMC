"use client";

import React, { useState, useEffect } from "react";
import { Search, MapPin, Building2, CheckCircle2 } from "lucide-react";

interface JurisdictionPick {
  label: string;
  lat: number;
  lng: number;
  stateCode: string;
  wardName?: string;
  minorOfficeName?: string;
  majorOfficeName?: string;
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

export function JurisdictionSearch({
  onSelect,
}: {
  onSelect: (pick: JurisdictionPick) => void;
}) {
  const [query, setQuery] = useState("");
  const [stateCode, setStateCode] = useState("ALL");
  const [results, setResults] = useState<{ wards: any[]; offices: any[]; places: any[] }>({
    wards: [],
    offices: [],
    places: [],
  });
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState<any | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults({ wards: [], offices: [], places: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/public/jurisdictions?q=${encodeURIComponent(query.trim())}&state=${stateCode}&limit=6`
        );
        if (res.ok) {
          setResults(await res.json());
          setOpen(true);
        }
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, stateCode]);

  const chooseCoords = async (label: string, lat: number, lng: number, sc: string) => {
    setOpen(false);
    setQuery(label);
    let minorName: string | undefined;
    let majorName: string | undefined;
    let wardName: string | undefined;
    try {
      const res = await fetch(`/api/public/jurisdictions?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = await res.json();
        setResolved(data);
        minorName = data.nearestMinorOffice?.name;
        majorName = data.nearestMajorOffice?.name;
        wardName = data.ward?.name;
      }
    } catch {
      // ignore
    }
    onSelect({ label, lat, lng, stateCode: sc, wardName, minorOfficeName: minorName, majorOfficeName: majorName });
  };

  const hasResults =
    results.wards.length > 0 || results.offices.length > 0 || results.places.length > 0;

  return (
    <div className="space-y-2.5 relative">
      <div className="flex flex-col sm:flex-row gap-2">
        <select
          value={stateCode}
          onChange={(e) => setStateCode(e.target.value)}
          className="sm:w-44 min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-medium outline-none focus:border-[#1D4ED8]"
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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city, GHMC ward, office, or 6-digit PIN code (e.g. Kukatpally, 560001, Kochi)..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-slate-400 text-xs outline-none focus:border-[#1D4ED8]"
          />
          {loading && (
            <span className="absolute right-3 top-3 text-[10px] font-mono text-slate-500">Searching...</span>
          )}
        </div>
      </div>

      {open && hasResults && (
        <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl border border-[#CBD5E1] bg-white shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-200 text-xs">
          {results.wards.map((w) => (
            <button
              type="button"
              key={w.id}
              onClick={() =>
                chooseCoords(`GHMC Ward ${w.wardNumber}: ${w.name} (${w.zone})`, w.lat, w.lng, "TS")
              }
              className="w-full px-4 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 text-[#0F172A] font-medium">
                <MapPin className="h-3.5 w-3.5 text-[#1D4ED8] flex-shrink-0" />
                Ward {w.wardNumber}: {w.name}
                <span className="text-slate-500 font-normal">({w.zone} · {w.circleName})</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-[#1D4ED8]">GHMC</span>
            </button>
          ))}
          {results.offices.map((o) => (
            <button
              type="button"
              key={o.id}
              onClick={() =>
                chooseCoords(`${o.name}${o.city ? `, ${o.city}` : ""}`, o.latitude, o.longitude, o.stateCode)
              }
              className="w-full px-4 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 text-[#0F172A] font-medium">
                <Building2 className={`h-3.5 w-3.5 flex-shrink-0 ${o.tier === "MAJOR" ? "text-[#EA580C]" : "text-[#15803D]"}`} />
                <span className="line-clamp-1">{o.name}</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-slate-600 flex-shrink-0">
                {o.tier} · {o.stateCode}
              </span>
            </button>
          ))}
          {results.places.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() =>
                chooseCoords(`${p.name}, ${p.state}${p.pincode ? ` (${p.pincode})` : ""}`, p.latitude, p.longitude, p.stateCode)
              }
              className="w-full px-4 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 text-slate-800">
                <MapPin className="h-3.5 w-3.5 text-slate-500 flex-shrink-0" />
                {p.name} <span className="text-slate-500">· {p.state}</span>
              </span>
              <span className="text-[10px] font-mono text-slate-600">{p.placeType}</span>
            </button>
          ))}
        </div>
      )}

      {resolved && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-mono font-bold uppercase text-[9px] text-[#15803D] block">Minor Local Office</span>
              <span className="text-[#0F172A] font-semibold">
                {resolved.nearestMinorOffice?.name || resolved.ward?.name || "Nearest local ward"}
              </span>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Building2 className="h-3.5 w-3.5 text-[#1D4ED8] mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-mono font-bold uppercase text-[9px] text-[#1D4ED8] block">Parent Major Office</span>
              <span className="text-[#0F172A] font-semibold">
                {resolved.nearestMajorOffice?.name || resolved.municipalityName}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
