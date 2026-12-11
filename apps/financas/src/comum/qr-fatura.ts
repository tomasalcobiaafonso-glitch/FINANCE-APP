/**
 * QR code das faturas portuguesas (Portaria n.º 195/2020): campos "CHAVE:valor" separados por "*".
 *   A = NIF do emitente · B = NIF do adquirente · D = tipo de documento · F = data (AAAAMMDD)
 *   G = n.º do documento · H = ATCUD · N = total do IVA · O = total com impostos
 * O QR não traz o nome da loja: a app aprende "NIF → loja" quando o utilizador a escreve uma vez.
 */
export interface FaturaQr {
  nif: string;
  data: string | null; // AAAA-MM-DD
  totalCentimos: number;
  tipoDocumento: string | null; // FT, FS, FR, NC…
  numero: string | null;
  atcud: string | null;
}

export function lerQrFatura(texto: string): FaturaQr | null {
  if (!texto || !texto.includes("*") || !/(^|\*)A:/.test(texto)) return null;
  const campos = new Map<string, string>();
  for (const parte of texto.trim().split("*")) {
    const i = parte.indexOf(":");
    if (i > 0) campos.set(parte.slice(0, i).trim(), parte.slice(i + 1).trim());
  }
  const nif = campos.get("A") ?? "";
  const total = campos.get("O");
  if (!/^\d{9}$/.test(nif) || !total || !/^\d+([.,]\d{1,2})?$/.test(total)) return null;
  const f = campos.get("F") ?? "";
  const data = /^\d{8}$/.test(f) ? `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}` : null;
  const valida = data && !Number.isNaN(Date.parse(`${data}T12:00:00Z`)) && new Date(`${data}T12:00:00Z`).toISOString().startsWith(data);
  return {
    nif, data: valida ? data : null,
    totalCentimos: Math.round(Number(total.replace(",", ".")) * 100),
    tipoDocumento: campos.get("D") ?? null, numero: campos.get("G") ?? null, atcud: campos.get("H") ?? null,
  };
}

// ------------------------------------------------------------------ descodificar a partir de uma imagem

type Detetor = { detect: (fonte: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
let detetor: Detetor | null | undefined;
async function detetorNativo(): Promise<Detetor | null> {
  if (detetor !== undefined) return detetor;
  const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detetor; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  try { detetor = BD && (await BD.getSupportedFormats?.())?.includes("qr_code") ? new BD({ formats: ["qr_code"] }) : null; } catch { detetor = null; }
  return detetor;
}

/** Lê um QR de um frame de vídeo, canvas ou imagem: usa o leitor do Android (BarcodeDetector) e, se não houver, o jsQR. */
export async function lerQrDe(fonte: HTMLVideoElement | HTMLCanvasElement | ImageBitmap, canvas = document.createElement("canvas")): Promise<string | null> {
  const nativo = await detetorNativo();
  if (nativo) {
    try { const r = await nativo.detect(fonte); if (r[0]?.rawValue) return r[0].rawValue; } catch { /* tenta o jsQR */ }
  }
  const largura = fonte instanceof HTMLVideoElement ? fonte.videoWidth : fonte.width;
  const altura = fonte instanceof HTMLVideoElement ? fonte.videoHeight : fonte.height;
  if (!largura || !altura) return null;
  const { default: jsQR } = await import("jsqr");
  // Tenta em dois tamanhos: o QR pode ser pequeno numa fotografia grande
  for (const max of [1000, 1800]) {
    const k = Math.min(1, max / Math.max(largura, altura));
    canvas.width = Math.round(largura * k); canvas.height = Math.round(altura * k);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
    const r = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
    if (r?.data) return r.data;
    if (k === 1) break;
  }
  return null;
}

/** QR de fatura numa fotografia (ou null). PDFs não são lidos. */
export async function lerQrDeFicheiro(f: Blob): Promise<FaturaQr | null> {
  if (!f.type.startsWith("image/") || f.type === "image/heic") return null;
  try {
    const img = await createImageBitmap(f);
    const t = await lerQrDe(img);
    img.close();
    return t ? lerQrFatura(t) : null;
  } catch {
    return null;
  }
}
