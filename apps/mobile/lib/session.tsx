import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { logout as apiLogout, setSignedOutHandler, tokens } from "./api";

type Status = "loading" | "signedOut" | "signedIn";
const Ctx = createContext<{ status: Status; signIn: (a: string, r: string) => Promise<void>; signOut: () => Promise<void> }>(null as any);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const qc = useQueryClient();
  useEffect(() => {
    setSignedOutHandler(() => { qc.clear(); setStatus("signedOut"); });
    tokens.load().then((has) => setStatus(has ? "signedIn" : "signedOut"));
  }, [qc]);
  const value = {
    status,
    signIn: async (a: string, r: string) => { await tokens.set(a, r); setStatus("signedIn"); },
    signOut: async () => { await apiLogout(); qc.clear(); setStatus("signedOut"); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
