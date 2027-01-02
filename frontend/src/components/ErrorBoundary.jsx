import { Component } from "react";

// Ultima linha de defesa: erro inesperado de renderizacao mostra tela de
// recuperacao em vez de tela escura em branco. Nao apaga conversa nem login;
// "Limpar dados locais da tela" so remove preferencias salvas no aparelho.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  componentDidCatch(erro) {
    console.error("[Hermes] erro de tela recuperado:", erro?.message || erro);
    // Libera a abertura Órbita Veloz para a tela de recuperação aparecer.
    window.__hermesPronto = true;
    window.dispatchEvent(new Event("hermes-pronto"));
  }

  limparPreferenciasLocais = () => {
    try {
      for (const chave of [
        "hermes-model",
        "hermes-theme",
        "hermes-doc-mode",
        "hermes-humanize", "hermes-humanize-mode",
        "hermes-doc-title",
        "hermes-rate",
        "hermes-fontsize",
        "hermes-voice", "hermes-voz-automatica",
        "hermes-projects",
        "hermes-conv-id", "hermes-ajudante", "hermes-modo-estudo", "hermes-modo-aula",
        "hermes-base-conhecimento", "hermes-tela-ativa", "hermes-rascunho", "hermes-rolagem-conversa",
      ]) localStorage.removeItem(chave);
    } catch { /* recarrega mesmo assim */ }
    window.location.reload();
  };

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <main style={{
        minHeight: "100dvh", display: "grid", placeItems: "center",
        background: "#071a14", color: "#e0f5f0", padding: 24,
        fontFamily: "system-ui, sans-serif", textAlign: "center",
      }}>
        <section style={{ maxWidth: 420 }}>
          <div aria-hidden="true" style={{ fontSize: 44 }}>👀</div>
          <h1 style={{ fontSize: 24 }}>O Hermes tropeçou nesta tela</h1>
          <p style={{ color: "#a8d8cc", lineHeight: 1.5 }}>
            Sua conversa e seu login não foram apagados. Recarregue para
            continuar; se repetir, limpe só as preferências salvas neste aparelho.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => window.location.reload()}
              style={{ padding: "12px 18px", borderRadius: 10, border: 0, fontWeight: 700, cursor: "pointer" }}>
              Recarregar o Hermes
            </button>
            <button type="button" onClick={this.limparPreferenciasLocais}
              style={{ padding: "12px 18px", borderRadius: 10, cursor: "pointer" }}>
              Limpar preferências locais
            </button>
          </div>
        </section>
      </main>
    );
  }
}
