import type { Movimento } from "./esquema";

export interface Resumo { total: number; novos: number; alterados: number; apagados: number; iguais: number }

/** Compara a exportação nova com a última importada dessa pessoa (para o ecrã "Confirmar importação"). */
export function compararMovimentos(antes: Movimento[] | null | undefined, depois: Movimento[]): Resumo {
  const ant = new Map((antes ?? []).map((m) => [m.id, JSON.stringify(m)]));
  let novos = 0, alterados = 0, iguais = 0;
  for (const m of depois) {
    const a = ant.get(m.id);
    if (a === undefined) novos++;
    else if (a === JSON.stringify(m)) iguais++;
    else alterados++;
    ant.delete(m.id);
  }
  return { total: depois.length, novos, alterados, apagados: ant.size, iguais };
}
