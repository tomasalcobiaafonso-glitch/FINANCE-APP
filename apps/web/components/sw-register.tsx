"use client";
import { useEffect } from "react";

/** Regista o service worker (notificações + página offline). Só funciona em HTTPS (Tailscale) ou localhost. */
export function SwRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
