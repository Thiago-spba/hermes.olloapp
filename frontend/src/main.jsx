// ============================================
// HERMES AI — Ponto de entrada da aplicação
// Monta o React e registra o Service Worker PWA
// ============================================

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import AvisosHermes from "./components/AvisosHermes.jsx";
import { deveProcurarAtualizacao } from "./utils/reabertura.js";

// Monta o app no elemento #root
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AvisosHermes />
    </ErrorBoundary>
  </StrictMode>,
);

// PWA permanente: registra sem esperar a tela e NUNCA recarrega ao voltar
// para o app. Versão nova é procurada só de tempos em tempos (não a cada
// troca de tela) e entra na próxima abertura natural, com o app fechado.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").then((registro) => {
    const procurarAtualizacao = () => {
      if (document.visibilityState !== "visible") return;
      let ultima = null;
      try { ultima = localStorage.getItem("hermes-sw-ultima-busca"); } catch { /* sem armazenamento */ }
      if (!deveProcurarAtualizacao(ultima)) return;
      try { localStorage.setItem("hermes-sw-ultima-busca", String(Date.now())); } catch { /* opcional */ }
      registro.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", procurarAtualizacao);
    window.addEventListener("online", procurarAtualizacao);
  }).catch((err) => console.warn("Service Worker falhou:", err));
}
