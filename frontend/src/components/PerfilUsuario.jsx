import { useState, useEffect } from "react";
import { getPerfil, savePerfil, deletePerfil } from "../services/api";
import { confirmarHermes, sucessoHermes } from "../utils/avisos";

// Perguntas do perfil: cada pessoa escolhe como quer ser atendida (vale para todas as IAs)
const PERGUNTAS = [
  { campo: "tamanho", titulo: "Tamanho das respostas", opcoes: [["curta", "Curta"], ["media", "Média"], ["detalhada", "Detalhada"]] },
  { campo: "tom", titulo: "Tom da conversa", opcoes: [["direto", "Direto"], ["amigavel", "Amigável"], ["divertido", "Divertido"], ["formal", "Formal"]] },
  { campo: "explicacao", titulo: "Como prefere a explicação", opcoes: [["resultado", "Só o resultado"], ["passo", "Passo a passo"], ["exemplos", "Com exemplos do dia a dia"]] },
  { campo: "nivel", titulo: "Seu nível geral", opcoes: [["iniciante", "Iniciante"], ["intermediario", "Intermediário"], ["avancado", "Avançado"]] },
  { campo: "emojis", titulo: "Emojis", opcoes: [["nenhum", "Nenhum"], ["poucos", "Poucos"], ["muitos", "Muitos"]] },
  { campo: "sugestoes", titulo: "Sugerir o próximo passo?", opcoes: [["sim", "Sim"], ["nao", "Não"]] },
];

const VAZIO = { nome: "", extra: "" };

// Perguntas em que da para escolher uma 2a opcao (a 1a vale sempre; a 2a o Hermes oferece uma vez)
const DUPLAS = ["tamanho", "tom", "explicacao"];

const PerfilUsuario = ({ isDark, onClose, onToggleTheme }) => {
  const [perfil, setPerfil] = useState(VAZIO);
  const [salvo, setSalvo] = useState(JSON.stringify(VAZIO));
  const [estado, setEstado] = useState("carregando"); // carregando | pronto | salvando | erro
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vivo = true;
    getPerfil()
      .then((r) => {
        if (!vivo) return;
        const p = { ...VAZIO, ...(r.perfil || {}) };
        setPerfil(p);
        setSalvo(JSON.stringify(p));
        setEstado("pronto");
      })
      .catch(() => {
        if (!vivo) return;
        setEstado("erro");
        setAviso("Não consegui carregar o perfil. Tente de novo.");
      });
    return () => { vivo = false; };
  }, []);

  const escolher = (campo, valor) => {
    setPerfil((p) => {
      if (!DUPLAS.includes(campo)) return { ...p, [campo]: p[campo] === valor ? undefined : valor };
      const k2 = campo + "2";
      const n = { ...p };
      if (p[campo] === valor) { n[campo] = p[k2]; n[k2] = undefined; }      // tira a 1ª: a 2ª sobe
      else if (p[k2] === valor) { n[k2] = undefined; }                       // tira a 2ª
      else if (!p[campo]) { n[campo] = valor; }                              // primeira escolha = 1ª
      else { n[k2] = valor; }                                                // outra escolha = 2ª
      return n;
    });
    setAviso("");
  };

  const limpoParaEnviar = () => {
    const o = {};
    Object.entries(perfil).forEach(([k, v]) => { if (v) o[k] = v; });
    return o;
  };

  const salvar = async () => {
    setEstado("salvando");
    setAviso("");
    try {
      const r = await savePerfil(limpoParaEnviar());
      const p = { ...VAZIO, ...(r.perfil || {}) };
      setPerfil(p);
      setSalvo(JSON.stringify(p));
      setEstado("pronto");
      setAviso("Perfil salvo."); sucessoHermes("Perfil salvo", "O Hermes já vai usar suas preferências.");
    } catch (e) {
      setEstado("erro");
      setAviso(e.message || "Não consegui salvar. Tente de novo.");
    }
  };

  const apagar = async () => {
    if (!(await confirmarHermes({ titulo: "Apagar o seu perfil?", texto: "O Hermes volta a atender do jeito padrão.", confirmar: "Apagar perfil", perigo: true }))) return;
    setEstado("salvando");
    try {
      await deletePerfil();
      setPerfil(VAZIO);
      setSalvo(JSON.stringify(VAZIO));
      setEstado("pronto");
      setAviso("Perfil apagado."); sucessoHermes("Perfil apagado");
    } catch (e) {
      setEstado("erro");
      setAviso(e.message || "Não consegui apagar.");
    }
  };

  const c = {
    box: isDark ? "#071a14" : "#ffffff",
    border: isDark ? "#143d2e" : "#b0ddd4",
    text: isDark ? "#e0f5f0" : "#071a14",
    sub: isDark ? "#7aada0" : "#2a6b5a",
    field: isDark ? "#0d2e1f" : "#f2fbf8",
    on: "#00a878",
  };
  const ocupado = estado === "carregando" || estado === "salvando";
  const alterado = JSON.stringify({ ...VAZIO, ...Object.fromEntries(Object.entries(perfil).filter(([, v]) => v)) }) !== salvo;

  const input = { width: "100%", boxSizing: "border-box", background: c.field, color: c.text, border: `1px solid ${c.border}`, borderRadius: "10px", padding: "10px 12px", fontSize: "14px", fontFamily: "inherit", outline: "none" };

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: "560px", maxHeight: "94vh", display: "flex", flexDirection: "column", background: c.box, color: c.text, border: `1px solid ${c.border}`, borderRadius: "14px", boxShadow: "0 12px 40px rgba(0,0,0,0.35)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${c.border}` }}>
          <span style={{ fontWeight: 700, fontSize: "16px" }}>🙋 Meu perfil</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {onToggleTheme && (
              <button onClick={onToggleTheme} aria-label={isDark ? "Modo claro" : "Modo escuro"} title={isDark ? "Modo claro" : "Modo escuro"} style={{ background: "transparent", border: `1px solid ${c.border}`, borderRadius: "8px", color: c.text, fontSize: "16px", cursor: "pointer", lineHeight: 1, padding: "5px 8px" }}>{isDark ? "☀️" : "🌙"}</button>
            )}
            <button onClick={onClose} aria-label="Fechar" style={{ background: "transparent", border: "none", color: c.sub, fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>✕</button>
          </div>
        </div>

        <div style={{ padding: "14px 16px", overflowY: "auto" }}>
          <p style={{ margin: "0 0 12px 0", fontSize: "13px", color: c.sub, lineHeight: 1.5 }}>
            Escolha como quer ser atendido. Vale para todas as IAs do Hermes e só você vê. Em Tamanho, Tom e Explicação você pode marcar uma 2ª opção: o Hermes usa a 1ª e pergunta uma vez, no começo da conversa, se você quer a 2ª. Não escreva senhas, dados de saúde ou de dinheiro.
          </p>

          <div style={{ marginBottom: "14px" }}>
            <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>Como quer ser chamado?</div>
            <input value={perfil.nome || ""} maxLength={40} onChange={(e) => { setPerfil((p) => ({ ...p, nome: e.target.value })); setAviso(""); }} placeholder="Seu nome" style={input} disabled={estado === "carregando"} />
          </div>

          {PERGUNTAS.map((q) => (
            <div key={q.campo} style={{ marginBottom: "14px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>{q.titulo}</div>
              <div role="radiogroup" aria-label={q.titulo} style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {q.opcoes.map(([valor, rotulo]) => {
                  const dupla = DUPLAS.includes(q.campo);
                  const ordem = perfil[q.campo] === valor ? 1 : dupla && perfil[q.campo + "2"] === valor ? 2 : 0;
                  const marcado = ordem > 0;
                  return (
                    <button
                      key={valor}
                      role={dupla ? "checkbox" : "radio"}
                      aria-checked={marcado}
                      aria-label={ordem ? `${rotulo}, opção ${ordem}` : rotulo}
                      onClick={() => escolher(q.campo, valor)}
                      disabled={estado === "carregando"}
                      style={{ display: "flex", alignItems: "center", gap: "6px", background: marcado ? (isDark ? "#0d3d2c" : "#d8f3ea") : "transparent", color: marcado ? (isDark ? "#00e5aa" : "#007a55") : c.text, border: `1px solid ${marcado ? c.on : c.border}`, borderRadius: "20px", padding: "7px 14px", fontSize: "13px", fontWeight: marcado ? 700 : 400, cursor: "pointer" }}
                    >
                      {dupla && marcado ? (
                        <span style={{ width: "16px", height: "16px", borderRadius: "50%", background: c.on, color: "#fff", fontSize: "10px", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{ordem}</span>
                      ) : (
                        <span style={{ width: "14px", height: "14px", borderRadius: "50%", border: `2px solid ${marcado ? c.on : c.sub}`, background: marcado ? c.on : "transparent", boxShadow: marcado ? `inset 0 0 0 2px ${isDark ? "#0d3d2c" : "#d8f3ea"}` : "none", flexShrink: 0 }} />
                      )}
                      {rotulo}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>Algo mais que eu deva saber? (só sobre o jeito de conversar)</div>
            <textarea value={perfil.extra || ""} maxLength={500} onChange={(e) => { setPerfil((p) => ({ ...p, extra: e.target.value })); setAviso(""); }} placeholder="Ex.: prefiro matemática escrita como no quadro, com linguagem simples." style={{ ...input, minHeight: "90px", resize: "vertical", lineHeight: 1.5 }} disabled={estado === "carregando"} />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "6px", fontSize: "12px", color: c.sub }}>
              <span style={{ color: estado === "erro" ? "#e5484d" : aviso ? "#00a878" : c.sub }}>{aviso}</span>
              <span>{(perfil.extra || "").length}/500</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", justifyContent: "space-between", padding: "12px 16px", borderTop: `1px solid ${c.border}` }}>
          <button onClick={apagar} disabled={ocupado} style={{ background: "transparent", color: "#e5484d", border: "none", fontSize: "13px", cursor: ocupado ? "default" : "pointer" }}>Apagar perfil</button>
          <div style={{ display: "flex", gap: "10px" }}>
            <button onClick={onClose} style={{ background: "transparent", color: c.sub, border: `1px solid ${c.border}`, borderRadius: "8px", padding: "9px 16px", fontSize: "14px", cursor: "pointer" }}>Fechar</button>
            <button onClick={salvar} disabled={ocupado || !alterado} style={{ background: ocupado || !alterado ? (isDark ? "#143d2e" : "#cfe9e1") : "#00a878", color: ocupado || !alterado ? c.sub : "#ffffff", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "14px", fontWeight: 700, cursor: ocupado || !alterado ? "default" : "pointer" }}>
              {estado === "salvando" ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PerfilUsuario;
