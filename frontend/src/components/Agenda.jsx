import { useCallback, useEffect, useState } from "react";
import { listarAgenda, criarCompromisso, editarCompromisso, excluirCompromisso } from "../services/api";
import { formatarQuando, paraInputLocal, rotuloRepeticao } from "../utils/agenda";
import { CSS_ESTILO_C } from "../utils/estiloC";
import { confirmarHermes, sucessoHermes } from "../utils/avisos";

// Agenda de compromissos: pop-up no app aberto quando vence, com
// Feito / Adiar 1 hora / Ignorar hoje. Sem push com app fechado por
// enquanto (nao ha infraestrutura de push no Hermes) -- dito na tela.
export const AgendaPopup = ({ item, onAcao }) => {
  if (!item) return null;
  return (
    <div className="hermes-c-overlay" role="alertdialog" aria-modal="true" aria-label={`Compromisso: ${item.title}`}>
      <style>{CSS_ESTILO_C}</style>
      <div className="hermes-c-card" style={{ width: "min(420px,100%)" }}>
        <div className="hermes-c-kicker">Hermes · compromisso</div>
        <div className="hermes-c-title">{item.title}</div>
        <p className="hermes-c-sub">{formatarQuando(item.starts_at)} · {rotuloRepeticao(item.repeat)}</p>
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" autoFocus className="hermes-c-btn hermes-c-primary" style={{ flex: "1 1 110px" }} onClick={() => onAcao(item, "feito")}>Feito</button>
          <button type="button" className="hermes-c-btn" style={{ flex: "1 1 110px" }} onClick={() => onAcao(item, "adiar")}>Adiar 1 hora</button>
          <button type="button" className="hermes-c-btn" style={{ flex: "1 1 110px" }} onClick={() => onAcao(item, "ignorar")}>Ignorar hoje</button>
        </div>
      </div>
    </div>
  );
};

const Agenda = ({ onClose, onMudou }) => {
  const [itens, setItens] = useState([]);
  const [estado, setEstado] = useState("carregando");
  const [erro, setErro] = useState("");
  const [editando, setEditando] = useState(null);
  const [title, setTitle] = useState("");
  const [quando, setQuando] = useState(paraInputLocal());
  const [repeat, setRepeat] = useState("none");
  const [notif, setNotif] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");

  const carregar = useCallback(async () => {
    try { const r = await listarAgenda(); setItens(r.itens || []); setEstado("pronto"); }
    catch { setEstado("erro"); setErro("Não consegui carregar a agenda."); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async () => {
    setErro("");
    const dados = { title: title.trim(), starts_at: new Date(quando).toISOString(), repeat };
    try {
      if (editando) await editarCompromisso(editando, dados); else await criarCompromisso(dados);
      setTitle(""); setEditando(null); setRepeat("none"); setQuando(paraInputLocal());
      await carregar(); onMudou?.(); sucessoHermes("Compromisso salvo");
    } catch (e) { setErro(e.message || "Não consegui salvar."); }
  };
  const editar = (c) => { setEditando(c.id); setTitle(c.title); setQuando(paraInputLocal(c.starts_at)); setRepeat(c.repeat); };
  const excluir = async (c) => {
    if (!(await confirmarHermes({ titulo: "Excluir compromisso?", texto: `"${c.title}" sairá da sua agenda.`, confirmar: "Excluir", perigo: true }))) return;
    await excluirCompromisso(c.id); await carregar(); onMudou?.();
  };
  const pedirNotificacao = async () => {
    if (typeof Notification === "undefined") return;
    setNotif(await Notification.requestPermission());
  };

  return (
    <div className="hermes-c-overlay" onClick={onClose}>
      <style>{CSS_ESTILO_C}</style>
      <div className="hermes-c-card" role="dialog" aria-modal="true" aria-label="Minha agenda" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div><div className="hermes-c-kicker">Hermes · agenda</div><div className="hermes-c-title">📆 Meus compromissos</div></div>
          <button type="button" className="hermes-c-btn" aria-label="Fechar" onClick={onClose}>✕</button>
        </div>
        <p className="hermes-c-sub">Quando chegar a hora, o Hermes mostra um pop-up aqui no app com <strong>Feito</strong>, <strong>Adiar 1 hora</strong> e <strong>Ignorar hoje</strong>. Com o app totalmente fechado ainda não há aviso no celular.</p>
        {notif === "default" && (
          <button type="button" className="hermes-c-btn" style={{ marginBottom: 12 }} onClick={pedirNotificacao}>Permitir notificação neste aparelho</button>
        )}
        <div style={{ display: "grid", gap: 9 }}>
          <input className="hermes-c-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Compromisso (ex.: Igreja)" aria-label="Compromisso" />
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
            <input className="hermes-c-input" style={{ flex: "1 1 190px" }} type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} aria-label="Dia e hora" />
            <select className="hermes-c-input" style={{ flex: "1 1 140px" }} value={repeat} onChange={(e) => setRepeat(e.target.value)} aria-label="Repetir">
              <option value="none">Uma vez</option><option value="daily">Todo dia</option><option value="weekly">Toda semana</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 9 }}>
            <button type="button" className="hermes-c-btn hermes-c-primary" style={{ flex: 1 }} disabled={!title.trim()} onClick={salvar}>{editando ? "Salvar alteração" : "Adicionar compromisso"}</button>
            {editando && <button type="button" className="hermes-c-btn" onClick={() => { setEditando(null); setTitle(""); }}>Cancelar</button>}
          </div>
          {erro && <p className="hermes-c-sub" style={{ color: "#ff7aa8", margin: 0 }}>{erro}</p>}
        </div>
        <div style={{ display: "grid", gap: 9, marginTop: 16 }}>
          {estado === "carregando" && <p className="hermes-c-sub">Carregando...</p>}
          {estado === "pronto" && itens.length === 0 && <p className="hermes-c-sub">Nenhum compromisso ainda.</p>}
          {itens.map((c) => (
            <div key={c.id} style={{ display: "flex", gap: 9, alignItems: "center", border: "1px solid rgba(124,108,255,.45)", borderRadius: 14, padding: "10px 12px", opacity: c.status === "done" ? .55 : 1 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ overflowWrap: "anywhere" }}>{c.title}</strong>
                <div className="hermes-c-sub">{formatarQuando(c.starts_at)} · {rotuloRepeticao(c.repeat)}{c.status === "done" ? " · feito" : ""}</div>
              </div>
              <button type="button" className="hermes-c-btn" onClick={() => editar(c)}>Editar</button>
              <button type="button" className="hermes-c-btn" aria-label={`Excluir ${c.title}`} onClick={() => excluir(c)}>Excluir</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Agenda;
