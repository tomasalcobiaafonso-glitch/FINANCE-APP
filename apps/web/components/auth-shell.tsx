export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-8">
        <div className="grid size-10 place-items-center rounded-xl bg-brand font-semibold text-white">€</div>
        <div>
          <h1 className="text-xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
