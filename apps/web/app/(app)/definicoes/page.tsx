import { Card } from "@/components/ui/card";

export default function Definicoes() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Definições</h1>
      <Card className="space-y-5">
        <Setting title="Permitir edição mútua" desc="Quando ativo, cada um pode editar os dados do outro na versão Web. Na app móvel a edição dos dados do parceiro está sempre bloqueada." />
        <Setting title="Divisão por defeito" desc="Percentagem aplicada a novas despesas partilhadas (ex.: 50/50, 60/40 proporcional aos rendimentos)." value="50 / 50" />
        <Setting title="Autenticação de dois fatores" desc="TOTP (Google Authenticator, 1Password…) + códigos de recuperação." value="Ativa" />
      </Card>
    </div>
  );
}

function Setting({ title, desc, value }: { title: string; desc: string; value?: string }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div><p className="font-medium">{title}</p><p className="text-sm text-ink-2">{desc}</p></div>
      {value ? <span className="text-sm font-medium">{value}</span> : (
        <label className="relative inline-flex cursor-pointer items-center">
          <input type="checkbox" className="peer sr-only" aria-label={title} />
          <span className="h-6 w-11 rounded-full bg-surface-2 transition peer-checked:bg-brand after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
        </label>
      )}
    </div>
  );
}
