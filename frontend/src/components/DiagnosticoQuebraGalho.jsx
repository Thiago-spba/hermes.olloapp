import { useCallback, useEffect, useState } from "react";
import { getDiagnosticoQuebraGalho } from "../services/api";

const NOMES = {
  freellm: "FreeLLMAPI Vision",
  openrouter: "OpenRouter gratuito",
  cloudflare: "Cloudflare",
  google: "Google Flash-Lite",
};
const simNao = (v) => v ? "Sim" : "Não";

export default function DiagnosticoQuebraGalho({ isDark, onClose }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      setDados(await getDiagnosticoQuebraGalho());
    } catch (e) {
      setErro(e?.message || "Não consegui carregar o diagnóstico.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const texto = isDark ? "#e0f5f0" : "#071a14";
  const muted = isDark ? "#7aada0" : "#2a6b5a";
  const borda = isDark ? "#1a5c3a" : "#b0ddd4";

  return (
    <div role="dialog" aria-modal="true" aria-label="Diagnóstico do Quebra-Galho"
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.62)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: "min(620px, 100%)", maxHeight: "88vh", overflowY: "auto", background: isDark ? "#0d2e1f" : "#fff", color: texto, border: `1px solid ${borda}`, borderRadius: 16, padding: 18, boxShadow: "0 18px 50px rgba(0,0,0,0.35)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 19 }}>🛠️ Diagnóstico do Quebra-Galho</h2>
            <p style={{ margin: "6px 0 0", color: muted, fontSize: 13 }}>
              Só nomes e Sim/Não. Nenhuma chave, foto ou conversa aparece aqui.
            </p>
          </div>
          <button onClick={onClose} aria-label="Fechar diagnóstico"
            style={{ border: `1px solid ${borda}`, background: "transparent", color: texto, borderRadius: 8, padding: "6px 10px", cursor: "pointer" }}>Fechar</button>
        </div>

        {carregando && <p>Carregando…</p>}
        {erro && <p role="alert" style={{ color: "#ff8a80" }}>{erro}</p>}

        {dados && !carregando && (
          <>
            <p style={{ fontSize: 14 }}>
              <strong>Rotas de imagem:</strong>{" "}
              {dados.rotasImagem?.length ? dados.rotasImagem.map((id) => NOMES[id] || id).join(" → ") : "nenhuma configurada"}
              <br />
              <strong>Cai em IA paga sozinho:</strong> {simNao(dados.pagoAutomatico)}
            </p>

            {Object.entries(dados.provedores || {}).map(([id, provedor]) => (
              <section key={id} style={{ borderTop: `1px solid ${borda}`, padding: "12px 0" }}>
                <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>{NOMES[id] || id}</h3>
                <div style={{ fontSize: 13, color: muted }}>
                  Configurado: <strong style={{ color: texto }}>{simNao(provedor.configurado)}</strong>
                  {" · "}Visão: <strong style={{ color: texto }}>{simNao(provedor.visaoConfigurada)}</strong>
                </div>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                  {Object.entries(provedor.variaveis || {}).map(([nome, presente]) => (
                    <li key={nome}><code>{nome}</code>: {simNao(presente)}</li>
                  ))}
                </ul>
              </section>
            ))}

            <section style={{ borderTop: `1px solid ${borda}`, paddingTop: 12 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>Segurança do guardado</h3>
              <p style={{ margin: 0, fontSize: 13, color: muted }}>
                Criptografia no servidor: <strong style={{ color: texto }}>{simNao(dados.segurancaDados?.configurada)}</strong>
                {dados.segurancaDados?.invalida ? " (chave inválida no servidor)" : ""}
                <br />
                Protege o banco parado e cópias dele. Não é ponta a ponta: a IA escolhida
                recebe o texto da pergunta para responder. Conversa anônima não guarda histórico.
              </p>
            </section>

            <section style={{ borderTop: `1px solid ${borda}`, paddingTop: 12 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>Últimos erros</h3>
              {dados.ultimosErros?.length ? (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {dados.ultimosErros.map((e, i) => (
                    <li key={`${e.em}-${i}`}>
                      {NOMES[e.provedor] || e.provedor} · <code>{e.codigo}</code>
                      {e.imagem ? " · imagem" : " · texto"}
                      {e.em ? ` · ${new Date(e.em).toLocaleString("pt-BR")}` : ""}
                    </li>
                  ))}
                </ul>
              ) : <p style={{ margin: 0, color: muted, fontSize: 13 }}>Nenhum erro registrado desde que o servidor ligou.</p>}
            </section>
          </>
        )}

        <button onClick={carregar} disabled={carregando}
          style={{ marginTop: 16, border: "none", borderRadius: 9, padding: "9px 14px", cursor: carregando ? "wait" : "pointer", background: "#00c896", color: "#071a14", fontWeight: 700 }}>
          Atualizar diagnóstico
        </button>
      </div>
    </div>
  );
}
