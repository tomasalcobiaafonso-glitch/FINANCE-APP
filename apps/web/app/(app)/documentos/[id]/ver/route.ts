import { apiRaw } from "@/lib/api";

/** Serve o ficheiro da fatura através da Web (o token da API nunca chega ao browser). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await apiRaw(`/documents/${id}/file`);
  if (!res.ok || !res.body) return new Response("Não encontrado", { status: res.status === 403 ? 403 : 404 });
  const type = res.headers.get("content-type") ?? "application/octet-stream";
  const download = new URL(req.url).searchParams.has("download");
  const name = decodeURIComponent(/filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "fatura");
  return new Response(res.body, {
    headers: {
      "content-type": type,
      "content-disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      // O leitor de PDF do Chrome não abre documentos em sandbox; as imagens ficam isoladas
      ...(type === "application/pdf" ? {} : { "content-security-policy": "sandbox" }),
    },
  });
}
