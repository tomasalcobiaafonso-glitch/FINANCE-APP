import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/comum/estilos.css";
import { ToastProvider } from "@/comum/toast";
import { pedirArmazenamentoPersistente } from "@/comum/util";
import { Fundo, iniciarPreferencias } from "@/comum/preferencias";
import { EstadoProvider } from "./estado";
import { RegistoProvider } from "./registo";
import { App } from "./App";
import { Festas } from "@/comum/festa";

// Aparência escolhida neste aparelho (antes de desenhar, para não piscar)
iniciarPreferencias("telemovel");

// Pede ao browser para não apagar os dados quando faltar espaço
void pedirArmazenamentoPersistente();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <Fundo />
    <ToastProvider>
      <EstadoProvider>
        <RegistoProvider>
          <App />
        </RegistoProvider>
        <Festas />
      </EstadoProvider>
    </ToastProvider>
  </StrictMode>,
);
