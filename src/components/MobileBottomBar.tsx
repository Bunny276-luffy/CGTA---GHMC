"use client";

import React from "react";
import Link from "next/link";
import {
  PlusCircle,
  Search,
  BarChart3,
  Home
} from "lucide-react";

export default function MobileBottomBar() {
  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-[#CBD5E1] px-3 py-2 text-[#0F172A] shadow-lg">
      <div className="grid grid-cols-4 items-center gap-1 text-center">
        <Link
          href="/"
          className="flex flex-col items-center justify-center py-1 rounded-lg text-slate-700 hover:text-[#1D4ED8] transition-all min-h-[44px]"
        >
          <Home className="h-4 w-4 mb-0.5 text-[#1D4ED8]" />
          <span className="text-[10px] font-bold">Home</span>
        </Link>

        <Link
          href="/citizen"
          className="flex flex-col items-center justify-center py-1 rounded-lg text-slate-700 hover:text-[#1D4ED8] transition-all min-h-[44px]"
        >
          <PlusCircle className="h-4 w-4 mb-0.5 text-[#15803D]" />
          <span className="text-[10px] font-bold">Report</span>
        </Link>

        <Link
          href="/track"
          className="flex flex-col items-center justify-center py-1 rounded-lg text-slate-700 hover:text-[#1D4ED8] transition-all min-h-[44px]"
        >
          <Search className="h-4 w-4 mb-0.5 text-[#1D4ED8]" />
          <span className="text-[10px] font-bold">Track</span>
        </Link>

        <Link
          href="/public-stats"
          className="flex flex-col items-center justify-center py-1 rounded-lg text-slate-700 hover:text-[#1D4ED8] transition-all min-h-[44px]"
        >
          <BarChart3 className="h-4 w-4 mb-0.5 text-[#EA580C]" />
          <span className="text-[10px] font-bold">Ledger</span>
        </Link>
      </div>
    </div>
  );
}
