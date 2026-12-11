import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/comum/estilos.css";
import { ToastProvider } from "@/comum/toast";
import { pedirArmazenamentoPersistente } from "@/comum/util";
import { Fundo, iniciarPreferencias } from "@/comum/preferencias";
import { EstadoProvider } from "./estado";
import { App } from "./App";

iniciarPreferencias("pc");

// Pede ao browser para não apagar os dados quando faltar espaço
void pedirArmazenamentoPersistente();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <Fundo />
    <ToastProvider>
      <EstadoProvider>
        <App />
      </EstadoProvider>
    </ToastProvider>
  </StrictMode>,
);
