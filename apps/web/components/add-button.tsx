"use client";
import { Plus } from "lucide-react";
import { useQuickAdd } from "./quick-add";
import { cn } from "@/lib/utils";

export function AddButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { open } = useQuickAdd();
  return (
    <button onClick={() => open()} className={cn("inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white active:scale-95", className)}>
      <Plus className="size-4" /> {children}
    </button>
  );
}
