import { useEffect, useRef, useState } from "react";
import { assinarAvisos, responderAviso } from "../utils/avisos";

// Avisos do Hermes no estilo C aprovado: vidro escuro, roxo e ciano,
// brilho discreto. No tema claro vira vidro lavanda claro, mantendo o
// mesmo desenho. Confirmações e erros em card central; sucesso em faixa
// inferior. Acessível: role dialog/alertdialog, foco inicial, Esc cancela,
// foco volta para quem abriu.
const CSS = `
.hermes-aviso-overlay{position:fixed;inset:0;z-index:900;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,4,18,.66);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}
.hermes-aviso-card{width:min(420px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:22px;padding:21px;color:#eef1ff;background:linear-gradient(155deg,rgba(43,35,102,.94),rgba(8,12,38,.97));border:1px solid #7c6cff;box-shadow:0 0 0 1px rgba(0,229,255,.13),0 24px 70px rgba(0,0,0,.8),0 0 38px rgba(109,92,255,.33);animation:hermesAvisoPop .22s ease;font-family:inherit}
.hermes-aviso-head{display:flex;gap:13px;align-items:center}
.hermes-aviso-eyes{width:54px;height:54px;flex:0 0 54px;border-radius:50%;object-fit:cover;background:#fff;border:2px solid #00e5ff;box-shadow:0 0 22px rgba(0,229,255,.53)}
.hermes-aviso-kicker{font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:900;color:#9be7ff}
.hermes-aviso-title{font-size:20px;font-weight:900;line-height:1.18;margin-top:3px;overflow-wrap:anywhere}
.hermes-aviso-desc{line-height:1.55;font-size:14px;margin:16px 0;color:#c7cdf5;white-space:pre-line;overflow-wrap:anywhere}
.hermes-aviso-actions{display:flex;gap:9px;flex-wrap:wrap}
.hermes-aviso-btn{flex:1 1 130px;min-height:48px;padding:13px 8px;border-radius:12px;font:inherit;font-weight:850;font-size:14px;cursor:pointer;border:1px solid #5962b8;background:rgba(255,255,255,.04);color:#c7cdf5}
.hermes-aviso-btn:focus-visible{outline:3px solid #67e8f9;outline-offset:2px}
.hermes-aviso-danger{border:0;color:#fff;background:linear-gradient(135deg,#ff3d81,#7c3aed);box-shadow:0 0 24px rgba(255,61,129,.33)}
.hermes-aviso-primary{border:0;color:#04101d;background:linear-gradient(135deg,#67e8f9,#a78bfa);box-shadow:0 0 24px rgba(103,232,249,.33)}
.hermes-aviso-toast{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:900;max-width:460px;margin:auto;display:flex;gap:11px;align-items:center;padding:14px 15px;border-radius:16px;color:#eef1ff;background:rgba(20,25,65,.95);border:1px solid rgba(0,229,170,.53);box-shadow:0 0 28px rgba(0,229,170,.2);animation:hermesAvisoPop .22s ease;font-family:inherit}
.hermes-aviso-ic{width:34px;height:34px;flex:0 0 34px;border-radius:50%;display:grid;place-items:center;font-weight:950;background:#00e5aa;color:#04101d}
@keyframes hermesAvisoPop{from{opacity:0;transform:translateY(10px) scale(.98)}}
@media (prefers-reduced-motion:reduce){.hermes-aviso-card,.hermes-aviso-toast{animation:none}}
html.light .hermes-aviso-overlay{background:rgba(38,32,86,.38)}
html.light .hermes-aviso-card{color:#191238;background:linear-gradient(155deg,rgba(255,255,255,.94),rgba(231,228,255,.97));border-color:#a78bfa;box-shadow:0 24px 70px rgba(64,48,160,.35),0 0 38px rgba(124,92,255,.25)}
html.light .hermes-aviso-kicker{color:#6d28d9}
html.light .hermes-aviso-desc{color:#443a75}
html.light .hermes-aviso-btn{border-color:#b7aef0;background:rgba(255,255,255,.65);color:#443a75}
html.light .hermes-aviso-toast{color:#191238;background:rgba(255,255,255,.96);border-color:#00b386;box-shadow:0 18px 44px rgba(64,48,160,.28)}
`;

export default function AvisosHermes() {
  const [fila, setFila] = useState([]);
  const focoAnterior = useRef(null);
  const atual = fila[0];

  useEffect(() => assinarAvisos(setFila), []);

  useEffect(() => {
    if (!atual) return;
    if (atual.tipo === "sucesso") {
      const t = setTimeout(() => responderAviso(atual.id, true), 4200);
      return () => clearTimeout(t);
    }
    focoAnterior.current = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") responderAviso(atual.id, false);
      if (e.key === "Tab") {
        const botoes = [...document.querySelectorAll(".hermes-aviso-card button")];
        if (!botoes.length) return;
        const primeiro = botoes[0];
        const ultimo = botoes[botoes.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      focoAnterior.current?.focus?.();
    };
  }, [atual]);

  if (!atual) return <style>{CSS}</style>;

  if (atual.tipo === "sucesso") {
    return (
      <>
        <style>{CSS}</style>
        <div className="hermes-aviso-toast" role="status" aria-live="polite">
          <div className="hermes-aviso-ic" aria-hidden="true">✓</div>
          <div style={{ minWidth: 0 }}>
            <strong style={{ fontSize: 14 }}>{atual.titulo}</strong>
            {atual.texto && <span style={{ display: "block", fontSize: 12, opacity: 0.78, marginTop: 2 }}>{atual.texto}</span>}
          </div>
          <button type="button" aria-label="Fechar aviso" onClick={() => responderAviso(atual.id, true)}
            style={{ marginLeft: "auto", background: "none", border: 0, color: "inherit", fontSize: 18, cursor: "pointer", padding: 6 }}>×</button>
        </div>
      </>
    );
  }

  const kicker = atual.tipo === "confirmar"
    ? "Hermes · confirmação"
    : atual.perigo ? "Hermes · algo deu errado" : "Hermes · aviso";

  return (
    <>
      <style>{CSS}</style>
      <div className="hermes-aviso-overlay" onClick={() => responderAviso(atual.id, false)}>
        <div
          className="hermes-aviso-card"
          role={atual.perigo ? "alertdialog" : "dialog"}
          aria-modal="true"
          aria-label={atual.titulo}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="hermes-aviso-head">
            <img className="hermes-aviso-eyes" src="/favicon-96x96.png" alt="Olhinhos do Hermes" />
            <div style={{ minWidth: 0 }}>
              <div className="hermes-aviso-kicker">{kicker}</div>
              <div className="hermes-aviso-title">{atual.titulo}</div>
            </div>
          </div>
          {atual.texto && <p className="hermes-aviso-desc">{atual.texto}</p>}
          <div className="hermes-aviso-actions" style={{ marginTop: atual.texto ? 0 : 18 }}>
            {atual.tipo === "confirmar" && (
              <button type="button" className="hermes-aviso-btn" autoFocus={!atual.perigo}
                onClick={() => responderAviso(atual.id, false)}>
                {atual.cancelar}
              </button>
            )}
            <button type="button" autoFocus={atual.tipo !== "confirmar" || atual.perigo}
              className={`hermes-aviso-btn ${atual.perigo && atual.tipo === "confirmar" ? "hermes-aviso-danger" : "hermes-aviso-primary"}`}
              onClick={() => responderAviso(atual.id, true)}>
              {atual.confirmar}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
