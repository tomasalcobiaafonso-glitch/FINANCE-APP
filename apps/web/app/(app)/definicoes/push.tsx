"use client";
import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff } from "lucide-react";
import { useToast } from "@/components/toast";
import { pushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/quick-actions";

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

type State = "loading" | "unsupported" | "insecure" | "denied" | "off" | "on";

/** Ativa as notificações Web Push neste telemóvel/computador (alertas de orçamento e objetivos). */
export function PushSettings() {
  const toast = useToast();
  const [state, setState] = useState<State>("loading");
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!window.isSecureContext) return setState("insecure");
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      setState((await reg?.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, []);

  const enable = () => start(async () => {
    const key = await pushPublicKey();
    if (!key.ok || !key.data.publicKey) { toast({ text: "O servidor não tem as chaves de notificações configuradas (VAPID).", tone: "error" }); return; }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key.data.publicKey) });
    const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    const r = await savePushSubscription(json);
    if (!r.ok) { toast({ text: r.error, tone: "error" }); await sub.unsubscribe(); return; }
    setState("on");
    toast({ text: "Notificações ativas 🔔" });
  });

  const disable = () => start(async () => {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setState("off");
  });

  const test = () => start(async () => {
    const r = await sendTestPush();
    toast(r.ok ? { text: r.data.push ? "Enviada — deve chegar em segundos" : "Nenhum dispositivo registado" } : { text: r.error, tone: "error" });
  });

  const msg: Record<State, string> = {
    loading: "…",
    unsupported: "Este navegador não suporta notificações. No Android, instale a app pelo Chrome (menu ⋮ → Instalar app).",
    insecure: "As notificações exigem HTTPS. Abra a app pelo endereço https://…ts.net do Tailscale.",
    denied: "As notificações estão bloqueadas. Ative-as nas definições do Android para esta app.",
    off: "Recebam um aviso quando um orçamento chega aos 80%, 90% ou 100% ou quando atingem um objetivo.",
    on: "Ativas neste dispositivo.",
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">{msg[state]}</p>
      <div className="flex flex-wrap gap-2">
        {state === "off" && <button disabled={pending} onClick={enable} className="flex items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-white"><Bell className="size-4" /> Ativar notificações</button>}
        {state === "on" && (
          <>
            <button disabled={pending} onClick={test} className="rounded-full bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">Enviar teste</button>
            <button disabled={pending} onClick={disable} className="flex items-center gap-2 rounded-full px-4 py-2.5 text-sm text-ink-2"><BellOff className="size-4" /> Desativar</button>
          </>
        )}
      </div>
    </div>
  );
}
