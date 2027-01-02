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
import { deveProcurarAtualizacao, deveRecarregarNovaVersao } from "./utils/reabertura.js";

// Monta o app no elemento #root
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AvisosHermes />
    </ErrorBoundary>
  </StrictMode>,
);

// PWA que atualiza de verdade, sem apagar login nem dados.
// Antes: a busca de versão nova só rodava ao voltar para a tela e com
// trava de 6 horas, e a versão nova esperava o app fechar — o menu
// antigo ficava preso mesmo depois de publicar e limpar o cache.
// Agora: procura ao abrir, ao voltar e ao reconectar; versão nova
// ativa já e a página recarrega uma única vez para entrar o menu
// novo. Login (IndexedDB), conversa, rascunho e preferências
// (localStorage) não são tocados.
if ("serviceWorker" in navigator) {
  const tinhaControlador = Boolean(navigator.serviceWorker.controller);

  const recarregarUmaVez = () => {
    let ultima = null;
    try { ultima = sessionStorage.getItem("hermes-sw-recarga"); } catch { /* sem armazenamento */ }
    if (!deveRecarregarNovaVersao(ultima)) return;
    try { sessionStorage.setItem("hermes-sw-recarga", String(Date.now())); } catch { /* opcional */ }
    window.location.reload();
  };

  // HTML novo publicado (mesmo com sw.js igual): o service worker
  // avisa e a tela recarrega uma vez já com a versão nova.
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.tipo === "hermes-nova-versao") recarregarUmaVez();
  });

  // Service worker novo assumiu o controle: recarrega uma vez para o
  // JavaScript novo entrar. Na primeira instalação não recarrega.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (tinhaControlador) recarregarUmaVez();
  });

  // updateViaCache:'none' — o sw.js é sempre conferido na rede, nunca
  // servido de um cache HTTP antigo.
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registro) => {
    // Versão nova já esperando: manda ativar agora.
    if (registro.waiting && tinhaControlador) {
      registro.waiting.postMessage({ tipo: "hermes-skip-waiting" });
    }
    registro.addEventListener("updatefound", () => {
      const instalando = registro.installing;
      if (!instalando) return;
      instalando.addEventListener("statechange", () => {
        if (instalando.state === "installed" && tinhaControlador) {
          (registro.waiting || instalando).postMessage({ tipo: "hermes-skip-waiting" });
        }
      });
    });

    const procurarAtualizacao = () => {
      if (document.visibilityState !== "visible") return;
      let ultima = null;
      try { ultima = localStorage.getItem("hermes-sw-ultima-busca"); } catch { /* sem armazenamento */ }
      if (!deveProcurarAtualizacao(ultima)) return;
      try { localStorage.setItem("hermes-sw-ultima-busca", String(Date.now())); } catch { /* opcional */ }
      registro.update().catch(() => {});
    };
    // Ao abrir também procura — não só ao voltar para a tela.
    procurarAtualizacao();
    document.addEventListener("visibilitychange", procurarAtualizacao);
    window.addEventListener("online", procurarAtualizacao);
  }).catch((err) => console.warn("Service Worker falhou:", err));
}
