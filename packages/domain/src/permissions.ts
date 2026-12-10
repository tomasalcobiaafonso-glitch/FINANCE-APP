/**
 * Matriz de permissões — fonte única de verdade, usada pelo backend (guard) e pelas UIs
 * (para esconder botões). O backend é SEMPRE quem decide.
 */
export type Platform = "WEB" | "MOBILE";
export type Action = "read" | "create" | "update" | "delete";

export interface Actor {
  userId: string;
  householdId: string;
  platform: Platform;
}

export interface OwnedRecord {
  ownerId: string;
  householdId: string;
}

export interface HouseholdPolicy {
  allowMutualEdit: boolean;
}

export type Decision = { allowed: true } | { allowed: false; reason: string };

export function can(actor: Actor, action: Action, record: OwnedRecord, policy: HouseholdPolicy): Decision {
  if (actor.householdId !== record.householdId) return { allowed: false, reason: "Registo de outro agregado" };
  if (action === "read") return { allowed: true }; // ambos veem tudo do agregado
  if (record.ownerId === actor.userId) return { allowed: true };
  // Dados do parceiro: só edição na Web e só com "Permitir edição mútua" ativo
  if (actor.platform === "WEB" && policy.allowMutualEdit) return { allowed: true };
  return {
    allowed: false,
    reason: actor.platform === "MOBILE" ? "Na app móvel só pode alterar os seus próprios dados" : "Edição mútua desativada",
  };
}

/** Configuração (categorias, KPIs, layouts, automações, orçamentos) — apenas na Web. */
export function canConfigure(actor: Actor): Decision {
  return actor.platform === "WEB" ? { allowed: true } : { allowed: false, reason: "Configuração disponível apenas na versão Web" };
}

export type ViewMode = "personal" | "partner" | "joint";

/** Filtro de ownerIds para cada modo de visualização. */
export function ownersForView(mode: ViewMode, me: string, partner: string): string[] {
  return mode === "personal" ? [me] : mode === "partner" ? [partner] : [me, partner];
}
