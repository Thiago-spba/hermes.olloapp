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

// Monta o app no elemento #root
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AvisosHermes />
    </ErrorBoundary>
  </StrictMode>,
);

// PWA rápido: registra sem esperar a tela terminar e procura atualização
// ao voltar para o app. Se uma versão nova assumir, recarrega uma única vez.
if ("serviceWorker" in navigator) {
  const jaTinhaControle = Boolean(navigator.serviceWorker.controller);
  let recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!jaTinhaControle || recarregou) return;
    recarregou = true;
    window.location.reload();
  });
  navigator.serviceWorker.register("/sw.js").then((registro) => {
    const procurarAtualizacao = () => { if (document.visibilityState === "visible") registro.update().catch(() => {}); };
    document.addEventListener("visibilitychange", procurarAtualizacao);
    window.addEventListener("online", procurarAtualizacao);
  }).catch((err) => console.warn("Service Worker falhou:", err));
}
