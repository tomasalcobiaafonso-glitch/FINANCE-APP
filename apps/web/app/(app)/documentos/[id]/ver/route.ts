import { NextResponse } from "next/server";
import { api } from "@/lib/api";

/** Redireciona para o URL SAS (5 min) do blob privado — o browser nunca vê a chave da storage. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { url } = await api<{ url: string }>(`/documents/${id}/url`);
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
