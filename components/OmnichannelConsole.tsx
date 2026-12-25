"use client";

import React, { useState } from "react";
import { Smartphone, MessageSquare, Send, CheckCircle2, AlertCircle, Building2, MapPin } from "lucide-react";

export function OmnichannelConsole({ mode }: { mode: "sms" | "whatsapp" }) {
  const [phone, setPhone] = useState("+919848012345");
  const [text, setText] = useState(
    mode === "sms"
      ? "CIVIC POTHOLE KUKATPALLY Near JNTU"
      : "Garbage dumping near Indiranagar Bengaluru 560038"
  );
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSms = mode === "sms";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setResponse(null);
    try {
      const payload: any = { from: phone.trim(), text: text.trim() };
      if (lat.trim() && lng.trim()) {
        const parsedLat = Number(lat);
        const parsedLng = Number(lng);
        if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
          payload.lat = parsedLat;
          payload.lng = parsedLng;
        }
      }
      const res = await fetch(isSms ? "/api/intake/sms" : "/api/intake/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Intake submission failed.");
      } else {
        setResponse(data);
      }
    } catch (err: any) {
      setError(err?.message || "Network error.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-5 text-left shadow-sm">
      <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
        <div className="h-9 w-9 rounded-lg border border-blue-300 bg-blue-50 flex items-center justify-center text-[#1D4ED8]">
          {isSms ? <Smartphone className="h-4.5 w-4.5" /> : <MessageSquare className="h-4.5 w-4.5" />}
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            {isSms ? "Keypad SMS Intake Console (Feature Phones)" : "WhatsApp Structured Intake Console"}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {isSms
              ? "Zero-smartphone EN/TE/HI SMS routing against all 150 GHMC wards and South India pincodes/landmarks."
              : "Structured text + optional location pin routing directly into the live civic ledger."}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1">
              Sender Phone
            </label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1">
              Optional Pin Latitude
            </label>
            <input
              type="text"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="e.g. 17.4401"
              className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1">
              Optional Pin Longitude
            </label>
            <input
              type="text"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="e.g. 78.3489"
              className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-slate-700 mb-1">
            {isSms ? "SMS Message Body (e.g. CIVIC WATERLEAK 500032 or TE POTHOLE UPPAL)" : "WhatsApp Message Body"}
          </label>
          <textarea
            rows={2}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="min-h-[42px] px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {sending ? "Routing..." : isSms ? "Dispatch Keypad SMS" : "Send WhatsApp Report"}
        </button>
      </form>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs font-semibold text-[#DC2626] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-[#DC2626] flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {response && (
        <div className="rounded-xl border border-green-300 bg-green-50 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-2 font-bold text-[#15803D] uppercase tracking-wider">
              <CheckCircle2 className="h-4 w-4" />
              Receipt Issued &amp; Persisted
            </span>
            <span className="font-mono text-slate-700">PIN: <strong className="text-[#0F172A]">{response.pin}</strong></span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
            <div className="p-2.5 rounded-lg bg-white border border-[#CBD5E1]">
              <span className="text-[9px] text-slate-500 block uppercase font-bold">Tracking ID</span>
              <span className="text-[#1D4ED8] font-bold">{response.trackingId}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#CBD5E1]">
              <span className="text-[9px] text-slate-500 block uppercase font-bold">Category / State</span>
              <span className="text-[#0F172A] font-semibold">{response.category} · {response.jurisdiction?.stateCode || "TS"}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#CBD5E1] flex items-start gap-2">
              <MapPin className="h-3.5 w-3.5 text-[#15803D] mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-[9px] text-slate-500 block uppercase font-bold">Nearest Minor Local Office</span>
                <span className="text-[#0F172A] font-sans font-semibold">
                  {response.jurisdiction?.nearestMinorOffice?.name || response.jurisdiction?.ward?.name || "Resolved local office"}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#CBD5E1] flex items-start gap-2">
              <Building2 className="h-3.5 w-3.5 text-[#1D4ED8] mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-[9px] text-slate-500 block uppercase font-bold">Parent Major Office</span>
                <span className="text-[#0F172A] font-sans font-semibold">
                  {response.jurisdiction?.nearestMajorOffice?.name || response.jurisdiction?.municipalityName || "Municipal HQ"}
                </span>
              </div>
            </div>
          </div>
          <p className="text-[11px] font-mono text-slate-700">{response.instructions || response.message}</p>
        </div>
      )}
    </div>
  );
}
