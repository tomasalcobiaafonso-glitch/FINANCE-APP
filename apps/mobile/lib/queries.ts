import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export type View = "personal" | "partner" | "joint";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<any>("/me"), staleTime: Infinity });
export const useCategories = () => useQuery({ queryKey: ["categories"], queryFn: () => api<any[]>("/categories"), staleTime: 3600_000 });
export const useDaily = (view: View) => useQuery({ queryKey: ["daily", view], queryFn: () => api<any>(`/dashboards/daily?view=${view}`) });
export const useMonthly = (view: View) => useQuery({ queryKey: ["monthly", view], queryFn: () => api<any>(`/dashboards/monthly?view=${view}`) });
export const useSettlement = () => useQuery({ queryKey: ["settlement"], queryFn: () => api<any>("/settlements/balance") });
export const useGoals = () => useQuery({ queryKey: ["goals"], queryFn: () => api<any[]>("/goals") });
export const useNetWorth = () => useQuery({ queryKey: ["networth", "joint"], queryFn: () => api<any>("/net-worth?view=joint") });
export const useBudgets = () => useQuery({ queryKey: ["budgets"], queryFn: () => api<any[]>("/budgets") });
export const useBudgetStatus = (id?: string) => useQuery({ queryKey: ["budget", id], queryFn: () => api<any>(`/budgets/${id}/status`), enabled: !!id });
export const useTransaction = (id: string) => useQuery({ queryKey: ["transaction", id], queryFn: () => api<any>(`/transactions/${id}`) });

export interface TxFilters { view: View; q?: string; type?: "EXPENSE" | "INCOME"; shared?: boolean; hasDocument?: boolean }

export function useTransactions(f: TxFilters) {
  return useInfiniteQuery({
    queryKey: ["transactions", f],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ view: f.view, limit: "40" });
      if (f.q) p.set("q", f.q);
      if (f.type) p.set("type", f.type);
      if (f.shared) p.set("shared", "true");
      if (f.hasDocument) p.set("hasDocument", "true");
      if (pageParam) p.set("cursor", pageParam);
      return api<{ items: any[]; nextCursor: string | null }>(`/transactions?${p}`);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

const FINANCE_KEYS = ["daily", "monthly", "transactions", "transaction", "settlement", "budget", "goals", "networth"];
const invalidateFinance = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ predicate: (q) => FINANCE_KEYS.includes(q.queryKey[0] as string) });

export function useSaveTransaction(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      id ? api(`/transactions/${id}`, { method: "PATCH", body: JSON.stringify(body) }) : api("/transactions", { method: "POST", body: JSON.stringify(body) }),
    onSettled: () => invalidateFinance(qc),
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api(`/transactions/${id}`, { method: "DELETE" }), onSettled: () => invalidateFinance(qc) });
}

export function useContribute(goalId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (amount: number) => api(`/goals/${goalId}/contributions`, { method: "POST", body: JSON.stringify({ amount }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["goals"] }),
  });
}

export function useSettle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { toUserId: string; amount: number }) => api("/settlements", { method: "POST", body: JSON.stringify(b) }),
    onSettled: () => invalidateFinance(qc),
  });
}
