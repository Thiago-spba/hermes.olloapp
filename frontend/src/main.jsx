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
import { deveProcurarAtualizacao, tempoRestanteAbertura } from "./utils/reabertura.js";

// Monta o app no elemento #root
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AvisosHermes />
    </ErrorBoundary>
  </StrictMode>,
);

// Abertura Órbita Veloz: a animação (inline no index.html, sem
// requisição) fica pelo menos 3 segundos enquanto o app carrega por
// trás; depois sai com um desvanecer curto. Ela só existe na abertura:
// sair para outro app e voltar não mostra a animação de novo, porque
// a página continua a mesma, sem recarregar.
const abertura = document.getElementById("hermes-abertura");
if (abertura) {
  // Só a Órbita Veloz na abertura: fica pelo menos 3 segundos E até o
  // app avisar que está pronto (login resolvido). Sem logotipo, sem
  // </> antigo e sem outra tela de carregamento no meio.
  let tempoMinimoPassou = false;
  let appPronto = Boolean(window.__hermesPronto);
  const sair = () => {
    if (!tempoMinimoPassou || !appPronto) return;
    abertura.classList.add("saindo");
    window.setTimeout(() => abertura.remove(), 320);
  };
  window.addEventListener("hermes-pronto", () => { appPronto = true; sair(); }, { once: true });
  window.setTimeout(() => { tempoMinimoPassou = true; sair(); },
    tempoRestanteAbertura(window.__hermesAberturaInicio));
}

// PWA sem interromper o uso: a busca de versão nova roda só ao abrir
// o app. Voltar de outro app mantém a mesma página — nada de procurar
// atualização ao voltar/reconectar, nada de recarregar a tela no meio
// da conversa. Versão nova publicada entra na abertura seguinte.
// Login (IndexedDB), conversa, rascunho e preferências
// (localStorage) nunca são tocados.
if ("serviceWorker" in navigator) {
  // updateViaCache:'none' — o sw.js é sempre conferido na rede, nunca
  // servido de um cache HTTP antigo.
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registro) => {
    let ultima = null;
    try { ultima = localStorage.getItem("hermes-sw-ultima-busca"); } catch { /* sem armazenamento */ }
    if (!deveProcurarAtualizacao(ultima)) return;
    try { localStorage.setItem("hermes-sw-ultima-busca", String(Date.now())); } catch { /* opcional */ }
    registro.update().catch(() => {});
  }).catch((err) => console.warn("Service Worker falhou:", err));
}
