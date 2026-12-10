import { Card } from "@/components/ui/card";
import { TransactionForm } from "@/components/transaction-form";
import { api } from "@/lib/data";

export default async function Novo() {
  const [categories, accounts] = await Promise.all([api<any[]>("/categories"), api<any[]>("/accounts?view=personal")]);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Novo movimento</h1>
      <Card><TransactionForm categories={categories} accounts={accounts.filter((a) => !a.isArchived)} /></Card>
    </div>
  );
}
