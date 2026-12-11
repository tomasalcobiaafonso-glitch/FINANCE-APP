import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/comum/estilos.css";
import { ToastProvider } from "@/comum/toast";
import { pedirArmazenamentoPersistente } from "@/comum/util";
import { EstadoProvider } from "./estado";
import { RegistoProvider } from "./registo";
import { App } from "./App";

// Pede ao Android para não apagar os dados quando faltar espaço
void pedirArmazenamentoPersistente();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <ToastProvider>
      <EstadoProvider>
        <RegistoProvider>
          <App />
        </RegistoProvider>
      </EstadoProvider>
    </ToastProvider>
  </StrictMode>,
);
