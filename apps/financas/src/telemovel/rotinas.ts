/**
 * Contas do telemóvel sem interface: dias seguidos, despesas fixas por tratar e indicadores do mês.
 * Tudo com datas "AAAA-MM-DD" (dia do calendário local), como no resto da app.
 */
import type { Movimento, Recorrente } from "@fc/formato";

const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diasNoMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
const mesDe = (dia: string) => dia.slice(0, 7);
export const mudarMes = (mes: string, n: number) => {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

// ------------------------------------------------------------------ dias seguidos 🐥

export interface DiasSeguidos {
  /** Dias seguidos até hoje (ou até ontem, se hoje ainda não registou: a série continua viva até ao fim do dia). */
  atual: number;
  registouHoje: boolean;
  recorde: number;
}

/** Conta um dia quando há pelo menos um movimento com essa data ou quando foi marcado "Hoje não gastei nada". */
export function diasSeguidos(movimentos: Pick<Movimento, "data">[], semGastos: string[], hoje: string): DiasSeguidos {
  const dias = new Set<string>(semGastos.filter((d) => d <= hoje));
  for (const m of movimentos) if (m.data <= hoje) dias.add(m.data);
  const registouHoje = dias.has(hoje);
  let atual = 0;
  for (let d = registouHoje ? hoje : somarDias(hoje, -1); dias.has(d); d = somarDias(d, -1)) atual++;
  let recorde = 0, serie = 0, anterior = "";
  for (const d of [...dias].sort()) {
    serie = anterior && somarDias(anterior, 1) === d ? serie + 1 : 1;
    recorde = Math.max(recorde, serie);
    anterior = d;
  }
  return { atual, registouHoje, recorde };
}

/** Frase do pintinho para a série atual (muda nos marcos). */
export function fraseDoPintinho(n: number, registouHoje: boolean): { emoji: string; texto: string } {
  if (n === 0) return { emoji: "🐣", texto: "Registe hoje para começar uma série!" };
  if (!registouHoje) return { emoji: "🐥", texto: `${n} ${n === 1 ? "dia" : "dias"} seguidos — registe hoje para não perder a série!` };
  if (n >= 100) return { emoji: "🐥", texto: `${n} dias seguidos! Lendário. 🏆` };
  if (n >= 30) return { emoji: "🐥", texto: `${n} dias seguidos! Um mês inteiro sem falhar! 🔥` };
  if (n >= 7) return { emoji: "🐥", texto: `${n} dias seguidos! Mais de uma semana! 🔥` };
  if (n >= 3) return { emoji: "🐥", texto: `${n} dias seguidos! Continue assim!` };
  return { emoji: "🐥", texto: `${n} ${n === 1 ? "dia" : "dias"} seguido${n === 1 ? "" : "s"}! O pintinho está contente.` };
}

export const MARCOS = [3, 7, 14, 30, 50, 100, 200, 365];

// ------------------------------------------------------------------ despesas e receitas fixas

/** Dia em que a fixa calha neste mês (dia 31 em fevereiro → 28/29). */
export const diaNoMes = (r: Pick<Recorrente, "dia">, mes: string) => `${mes}-${String(Math.min(r.dia, diasNoMes(mes))).padStart(2, "0")}`;

/** As fixas deste mês que já chegaram ao dia e ainda não foram registadas nem saltadas. */
export function fixasPorTratar(recorrentes: Recorrente[], hoje: string) {
  const mes = mesDe(hoje);
  return recorrentes.filter((r) => r.ativo && (r.ultimoMes ?? "") < mes && diaNoMes(r, mes) <= hoje);
}

/** Próxima data da fixa: a deste mês se ainda não foi tratada (pode já ter passado), senão a do mês seguinte. */
export function proximaData(r: Pick<Recorrente, "dia" | "ultimoMes">, hoje: string) {
  const mes = mesDe(hoje);
  return diaNoMes(r, (r.ultimoMes ?? "") < mes ? mes : mudarMes(mes, 1));
}

/** Mês a marcar como tratado quando a fixa é criada a partir de um movimento (o desse movimento). */
export const mesJaTratado = (dataMovimento: string) => mesDe(dataMovimento);

// ------------------------------------------------------------------ indicadores essenciais do mês

export interface Indicadores {
  gasto: number;
  recebido: number;
  mediaDiaria: number;
  /** Previsão do gasto até ao fim do mês: ritmo das despesas variáveis + fixas ainda por pagar. */
  previsao: number;
  /** Média dos últimos 3 meses completos com despesas (null sem histórico). */
  media3: number | null;
  compras: number;
  ticketMedio: number;
  taxaPoupanca: number | null;
  /** Dias até ao próximo ordenado (da fixa "Salário" ou do dia habitual), null se não se sabe. */
  diasAteOrdenado: number | null;
  comFatura: number;
  diasDecorridos: number;
}

const SALARIO = "salario";

export function indicadores(movimentos: Movimento[], recorrentes: Recorrente[], hoje: string): Indicadores {
  const mes = mesDe(hoje);
  const doMes = movimentos.filter((m) => mesDe(m.data) === mes && m.data <= hoje);
  const despesas = doMes.filter((m) => m.tipo === "despesa");
  const gasto = despesas.reduce((s, m) => s + m.valorCentimos, 0);
  const recebido = doMes.filter((m) => m.tipo === "receita").reduce((s, m) => s + m.valorCentimos, 0);
  const diasDecorridos = Number(hoje.slice(8, 10));
  const total = diasNoMes(mes);

  // Fixas: as já registadas não entram no ritmo diário; as que faltam somam-se inteiras
  const fixasDespesa = recorrentes.filter((r) => r.ativo && r.tipo === "despesa");
  const ehFixa = (m: Movimento) => fixasDespesa.some((r) => r.categoria.codigo === m.categoria.codigo && (r.loja ?? "") === (m.loja ?? "") && r.valorCentimos === m.valorCentimos);
  const variaveis = despesas.filter((m) => !ehFixa(m)).reduce((s, m) => s + m.valorCentimos, 0);
  const fixasEmFalta = fixasDespesa.filter((r) => (r.ultimoMes ?? "") < mes).reduce((s, r) => s + r.valorCentimos, 0);
  const previsao = Math.round(gasto + (variaveis / diasDecorridos) * (total - diasDecorridos) + fixasEmFalta);

  const anteriores = [1, 2, 3].map((n) => mudarMes(mes, -n))
    .map((ms) => movimentos.filter((m) => m.tipo === "despesa" && mesDe(m.data) === ms).reduce((s, m) => s + m.valorCentimos, 0))
    .filter((v) => v > 0);
  const media3 = anteriores.length ? Math.round(anteriores.reduce((a, b) => a + b, 0) / anteriores.length) : null;

  return {
    gasto, recebido, diasDecorridos,
    mediaDiaria: Math.round(gasto / diasDecorridos),
    previsao,
    media3,
    compras: despesas.length,
    ticketMedio: despesas.length ? Math.round(gasto / despesas.length) : 0,
    taxaPoupanca: recebido > 0 ? Math.round(((recebido - gasto) / recebido) * 100) : null,
    diasAteOrdenado: diasAteOrdenado(movimentos, recorrentes, hoje),
    comFatura: despesas.length ? Math.round((despesas.filter((m) => m.faturas.length > 0).length / despesas.length) * 100) : 0,
  };
}

const entre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

function diasAteOrdenado(movimentos: Movimento[], recorrentes: Recorrente[], hoje: string): number | null {
  const fixa = recorrentes.find((r) => r.ativo && r.tipo === "receita" && r.categoria.codigo === SALARIO);
  if (fixa) return Math.max(0, entre(hoje, proximaData(fixa, hoje)));
  // Sem fixa: o dia do mês em que o ordenado costuma cair (o mais recente)
  const ultimo = movimentos.filter((m) => m.tipo === "receita" && m.categoria.codigo === SALARIO).sort((a, b) => b.data.localeCompare(a.data))[0];
  if (!ultimo) return null;
  return Math.max(0, entre(hoje, proximaData({ dia: Number(ultimo.data.slice(8, 10)), ultimoMes: mesDe(ultimo.data) }, hoje)));
}

export const ehSalario = (m: Pick<Movimento, "tipo" | "categoria">) => m.tipo === "receita" && m.categoria.codigo === SALARIO;
