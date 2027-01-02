import { useState, useEffect } from "react";
import { getGrade, saveGrade } from "../services/api";
import { sucessoHermes } from "../utils/avisos";

const MAX = 8000;

// Tela "Minha grade" do Ajudante: cada usuario ve e edita so a propria grade
const AjudanteGrade = ({ isDark, onClose }) => {
  const [texto, setTexto] = useState("");
  const [original, setOriginal] = useState("");
  const [estado, setEstado] = useState("carregando"); // carregando | pronto | salvando | erro
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vivo = true;
    getGrade()
      .then((r) => {
        if (!vivo) return;
        setTexto(r.grade || "");
        setOriginal(r.grade || "");
        setEstado("pronto");
      })
      .catch(() => {
        if (!vivo) return;
        setEstado("erro");
        setAviso("Não consegui carregar a grade. Tente de novo.");
      });
    return () => { vivo = false; };
  }, []);

  const salvar = async () => {
    setEstado("salvando");
    setAviso("");
    try {
      await saveGrade(texto);
      setOriginal(texto.trim());
      setTexto(texto.trim());
      setEstado("pronto");
      setAviso("Grade salva."); sucessoHermes("Grade salva");
    } catch (e) {
      setEstado("erro");
      setAviso(e.message || "Não consegui salvar. Tente de novo.");
    }
  };

  const c = {
    overlay: "rgba(0,0,0,0.55)",
    box: isDark ? "#071a14" : "#ffffff",
    border: isDark ? "#143d2e" : "#b0ddd4",
    text: isDark ? "#e0f5f0" : "#071a14",
    sub: isDark ? "#7aada0" : "#2a6b5a",
    field: isDark ? "#0d2e1f" : "#f2fbf8",
  };
  const alterado = texto.trim() !== original.trim();
  const ocupado = estado === "carregando" || estado === "salvando";

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: c.overlay, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: "560px", maxHeight: "92vh", display: "flex", flexDirection: "column", background: c.box, color: c.text, border: `1px solid ${c.border}`, borderRadius: "14px", boxShadow: "0 12px 40px rgba(0,0,0,0.35)", overflow: "hidden" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${c.border}` }}>
          <span style={{ fontWeight: 700, fontSize: "16px" }}>📅 Minha grade</span>
          <button onClick={onClose} aria-label="Fechar" style={{ background: "transparent", border: "none", color: c.sub, fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ padding: "14px 16px", overflowY: "auto" }}>
          <p style={{ margin: "0 0 10px 0", fontSize: "13px", color: c.sub, lineHeight: 1.5 }}>
            Escreva sua grade da semana (dia, horário, turma e matéria). Você também pode anexar uma foto, PDF ou texto no chat com o Ajudante ligado e tocar em <strong>“Salvar como minha grade”</strong>. Só você vê esta grade.
          </p>
          <textarea
            value={texto}
            onChange={(e) => { setTexto(e.target.value.slice(0, MAX)); setAviso(""); }}
            disabled={ocupado && estado === "carregando"}
            placeholder={estado === "carregando" ? "Carregando..." : "Segunda\n7h10 – 8h00  Matemática 7º B\n..."}
            style={{ width: "100%", minHeight: "260px", boxSizing: "border-box", resize: "vertical", background: c.field, color: c.text, border: `1px solid ${c.border}`, borderRadius: "10px", padding: "12px", fontSize: "14px", lineHeight: 1.5, fontFamily: "inherit", outline: "none" }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "6px", fontSize: "12px", color: c.sub }}>
            <span style={{ color: estado === "erro" ? "#e5484d" : aviso ? "#00a878" : c.sub }}>{aviso}</span>
            <span>{texto.length}/{MAX}</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", padding: "12px 16px", borderTop: `1px solid ${c.border}` }}>
          <button onClick={onClose} style={{ background: "transparent", color: c.sub, border: `1px solid ${c.border}`, borderRadius: "8px", padding: "9px 16px", fontSize: "14px", cursor: "pointer" }}>
            Fechar
          </button>
          <button
            onClick={salvar}
            disabled={ocupado || !alterado}
            style={{ background: ocupado || !alterado ? (isDark ? "#143d2e" : "#cfe9e1") : "#00a878", color: ocupado || !alterado ? c.sub : "#ffffff", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "14px", fontWeight: 700, cursor: ocupado || !alterado ? "default" : "pointer" }}
          >
            {estado === "salvando" ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AjudanteGrade;
