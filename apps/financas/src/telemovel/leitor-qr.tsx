import { useEffect, useRef, useState } from "react";
import { QrCode, X } from "lucide-react";
import { lerQrDe, lerQrFatura, type FaturaQr } from "@/comum/qr-fatura";

/** Câmara em ecrã inteiro à procura do QR da fatura. Fecha sozinha quando o lê. */
export function LeitorQr({ onLido, onFechar }: { onLido: (f: FaturaQr) => void; onFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"a-abrir" | "a-procurar" | "outro-qr" | "sem-camara">("a-abrir");

  useEffect(() => {
    let fluxo: MediaStream | null = null;
    let vivo = true;
    let espera = 0;
    const canvas = document.createElement("canvas");
    const procurar = async () => {
      if (!vivo || !video.current) return;
      if (video.current.readyState >= 2) {
        const t = await lerQrDe(video.current, canvas);
        if (!vivo) return;
        const f = t ? lerQrFatura(t) : null;
        if (f) { navigator.vibrate?.(60); onLido(f); return; }
        if (t) setEstado("outro-qr");
      }
      espera = window.setTimeout(procurar, 180);
    };
    (async () => {
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!vivo) return fluxo.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = fluxo;
        await video.current!.play();
        setEstado("a-procurar");
        void procurar();
      } catch {
        if (vivo) setEstado("sem-camara");
      }
    })();
    return () => { vivo = false; clearTimeout(espera); fluxo?.getTracks().forEach((t) => t.stop()); };
  }, [onLido]);

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white" role="dialog" aria-label="Ler QR da fatura">
      <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="size-64 rounded-3xl border-4 border-white/90 shadow-[0_0_0_100vmax_rgba(0,0,0,.45)]" />
      </div>
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <p className="flex items-center gap-2 font-medium"><QrCode className="size-5" /> QR da fatura</p>
        <button onClick={onFechar} aria-label="Fechar" className="grid size-10 place-items-center rounded-full bg-white/15"><X className="size-5" /></button>
      </div>
      <p className="absolute inset-x-6 bottom-[calc(2.5rem+env(safe-area-inset-bottom))] rounded-2xl bg-black/60 px-4 py-3 text-center text-sm">
        {estado === "a-abrir" && "A abrir a câmara…"}
        {estado === "a-procurar" && "Aponte para o QR code no fundo da fatura."}
        {estado === "outro-qr" && "Esse QR não é de uma fatura portuguesa. Procure o quadrado no fim do talão."}
        {estado === "sem-camara" && "Não foi possível abrir a câmara. Em alternativa, fotografe a fatura: a app lê o QR da fotografia."}
      </p>
    </div>
  );
}
