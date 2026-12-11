import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/comum/estilos.css";
import { ToastProvider } from "@/comum/toast";
import { pedirArmazenamentoPersistente } from "@/comum/util";
import { EstadoProvider } from "./estado";
import { App } from "./App";

void pedirArmazenamentoPersistente();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <ToastProvider>
      <EstadoProvider>
        <App />
      </EstadoProvider>
    </ToastProvider>
  </StrictMode>,
);
