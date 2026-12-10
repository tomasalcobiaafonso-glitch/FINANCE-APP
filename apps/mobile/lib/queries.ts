import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<any>("/me"), staleTime: Infinity });
export const useCategories = () => useQuery({ queryKey: ["categories"], queryFn: () => api<any[]>("/categories"), staleTime: 3600_000 });
export const useDaily = (view: string) => useQuery({ queryKey: ["daily", view], queryFn: () => api<any>(`/dashboards/daily?view=${view}`) });
export const useMonthly = (view: string) => useQuery({ queryKey: ["monthly", view], queryFn: () => api<any>(`/dashboards/monthly?view=${view}`) });
export const useSettlement = () => useQuery({ queryKey: ["settlement"], queryFn: () => api<any>("/settlements/balance") });
export const useGoals = () => useQuery({ queryKey: ["goals"], queryFn: () => api<any[]>("/goals") });

/** Criação otimista: o movimento aparece de imediato; sincroniza em background. */
export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api("/transactions", { method: "POST", body: JSON.stringify(body) }),
    onSettled: () => qc.invalidateQueries({ predicate: (q) => ["daily", "monthly", "transactions", "settlement"].includes(q.queryKey[0] as string) }),
  });
}
