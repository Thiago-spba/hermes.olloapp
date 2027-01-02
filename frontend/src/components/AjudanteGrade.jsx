import { useEffect, useRef, useState } from "react";
import { getGrade, saveGrade, lerGradeArquivo } from "../services/api";
import { sucessoHermes } from "../utils/avisos";
import { CSS_ESTILO_C } from "../utils/estiloC";

const MAX = 8000;

// Minha grade: escrever, colar ou anexar foto/PDF/texto direto.
// O arquivo vira texto para conferir; só salva quando tocar em Salvar.
const AjudanteGrade = ({ onClose }) => {
  const [texto, setTexto] = useState("");
  const [original, setOriginal] = useState("");
  const [estado, setEstado] = useState("carregando");
  const [aviso, setAviso] = useState("");
  const arquivoRef = useRef(null);

  useEffect(() => {
    let vivo = true;
    getGrade().then((r) => { if (!vivo) return; setTexto(r.grade || ""); setOriginal(r.grade || ""); setEstado("pronto"); })
      .catch(() => { if (!vivo) return; setEstado("erro"); setAviso("Não consegui carregar a grade. Tente de novo."); });
    return () => { vivo = false; };
  }, []);

  const salvar = async () => {
    setEstado("salvando"); setAviso("");
    try {
      await saveGrade(texto);
      setOriginal(texto.trim()); setTexto(texto.trim()); setEstado("pronto");
      setAviso("Grade salva."); sucessoHermes("Grade salva");
    } catch (e) { setEstado("erro"); setAviso(e.message || "Não consegui salvar. Tente de novo."); }
  };

  const anexar = async (file) => {
    if (!file) return;
    setEstado("lendo"); setAviso("Lendo o arquivo...");
    try {
      const r = await lerGradeArquivo(file);
      setTexto((r.grade || "").slice(0, MAX)); setEstado("pronto");
      setAviso("Confira o texto lido e toque em Salvar. Se algo estiver [?], corrija antes.");
    } catch (e) { setEstado("erro"); setAviso(e.message || "Não consegui ler esse arquivo."); }
  };

  const alterado = texto.trim() !== original.trim();
  const ocupado = ["carregando", "salvando", "lendo"].includes(estado);

  return (
    <div className="hermes-c-overlay" onClick={onClose}>
      <style>{CSS_ESTILO_C}</style>
      <div className="hermes-c-card" role="dialog" aria-modal="true" aria-label="Minha grade" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div><div className="hermes-c-kicker">Hermes · ajudante</div><div className="hermes-c-title">📅 Minha grade</div></div>
          <button type="button" className="hermes-c-btn" aria-label="Fechar" onClick={onClose}>✕</button>
        </div>
        <p className="hermes-c-sub">Escreva, cole ou anexe foto/PDF da grade da semana. Foto é lida pela IA gratuita Analiza e volta como texto para você conferir. Só você vê esta grade.</p>
        <input ref={arquivoRef} type="file" accept="image/*,application/pdf,.txt,text/plain" hidden
          onChange={(e) => { anexar(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className="hermes-c-btn hermes-c-primary" style={{ width: "100%", marginBottom: 12 }} disabled={ocupado}
          onClick={() => arquivoRef.current?.click()}>
          {estado === "lendo" ? "Lendo arquivo..." : "📎 Anexar foto, PDF ou texto da grade"}
        </button>
        <textarea className="hermes-c-input" value={texto} disabled={estado === "carregando"}
          onChange={(e) => { setTexto(e.target.value.slice(0, MAX)); setAviso(""); }}
          placeholder={estado === "carregando" ? "Carregando..." : "Segunda\n7h10 – 8h00  Matemática 7º B\n..."}
          style={{ minHeight: 260, resize: "vertical", lineHeight: 1.5 }} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
          <span className="hermes-c-sub" style={{ color: estado === "erro" ? "#ff7aa8" : undefined }}>{aviso}</span>
          <span className="hermes-c-sub">{texto.length}/{MAX}</span>
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
          <button type="button" className="hermes-c-btn" onClick={onClose}>Fechar</button>
          <button type="button" className="hermes-c-btn hermes-c-primary" disabled={ocupado || !alterado} onClick={salvar}>
            {estado === "salvando" ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AjudanteGrade;
