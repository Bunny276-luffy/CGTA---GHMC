"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: (error?: any) => void;
          theme?: "light" | "dark" | "auto";
          size?: "normal" | "compact";
          action?: string;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    onTurnstileLoaded?: () => void;
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: (error?: any) => void;
  theme?: "light" | "dark" | "auto";
  action?: string;
  className?: string;
}

export function TurnstileWidget({
  onVerify,
  onExpire,
  onError,
  theme = "light",
  action = "login",
  className = "",
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const isProduction = process.env.NODE_ENV === "production";

  // Handle Turnstile explicit rendering
  const renderWidget = useCallback(() => {
    if (!containerRef.current || !window.turnstile || !siteKey) return;
    if (widgetIdRef.current) {
      try {
        window.turnstile.remove(widgetIdRef.current);
      } catch {
        // Ignore if widget is already detached
      }
      widgetIdRef.current = null;
    }

    try {
      const widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme,
        action,
        callback: (token: string) => {
          onVerify(token);
        },
        "expired-callback": () => {
          onExpire?.();
        },
        "error-callback": (err: any) => {
          onError?.(err);
        },
      });
      widgetIdRef.current = widgetId;
    } catch (err) {
      console.error("Turnstile render error:", err);
      setLoadError(true);
      onError?.(err);
    }
  }, [siteKey, theme, action, onVerify, onExpire, onError]);

  // Load Cloudflare Turnstile script
  useEffect(() => {
    if (!siteKey) return;

    if (window.turnstile) {
      setScriptLoaded(true);
      return;
    }

    const SCRIPT_ID = "cf-turnstile-script";
    const existingScript = document.getElementById(SCRIPT_ID);

    if (existingScript) {
      existingScript.addEventListener("load", () => setScriptLoaded(true));
      existingScript.addEventListener("error", () => setLoadError(true));
      return;
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;

    script.onload = () => setScriptLoaded(true);
    script.onerror = () => setLoadError(true);

    document.head.appendChild(script);

    return () => {
      // Script tag remains shared across components
    };
  }, [siteKey]);

  // Render or re-render widget when script is ready
  useEffect(() => {
    if (scriptLoaded) {
      renderWidget();
    }

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore removal error
        }
        widgetIdRef.current = null;
      }
    };
  }, [scriptLoaded, renderWidget]);

  // Fallback behavior when site key is not configured
  if (!siteKey) {
    if (!isProduction) {
      return (
        <div className={`p-2.5 rounded-lg bg-[#0B0E14] border border-[#1E2633] text-[11px] font-mono text-slate-400 flex items-center justify-between gap-2 ${className}`}>
          <span>Turnstile check (local dev mode)</span>
          <button
            type="button"
            onClick={() => onVerify("dev-turnstile-simulated-token")}
            className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300 font-semibold text-[10px] uppercase tracking-wider"
          >
            Verify
          </button>
        </div>
      );
    }

    return (
      <div className={`p-3 rounded-lg bg-rose-50 border border-rose-300 text-xs text-rose-900 font-medium ${className}`}>
        Security verification configuration required (NEXT_PUBLIC_TURNSTILE_SITE_KEY missing).
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={`p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 ${className}`}>
        Verification challenge service temporarily unreachable. Please check your network connection or refresh.
      </div>
    );
  }

  return (
    <div className={`my-3 flex justify-center ${className}`}>
      <div ref={containerRef} />
    </div>
  );
}
