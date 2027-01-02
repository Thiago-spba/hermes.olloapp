import { memo, useState, useEffect, useRef, createContext, useContext } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import { paraTextoLimpo } from "../utils/textoLimpo";
import { textoDaMensagem } from "../utils/mensagemTexto";
import { saveGrade, gerarAudioVoz } from "../services/api";
import { prepararParaFala, tocarAudioServidor, mensagemErroVoz } from "../utils/voz";
import { avisarHermes } from "../utils/avisos";

// jsPDF e uma biblioteca pesada -- carregada sob demanda so quando o
// usuario clica em baixar, em vez de inflar o bundle inicial pra todo mundo
const handleExportPdf = async (message) => {
  const { exportMessageToPdf } = await import("../utils/exportPdf");
  exportMessageToPdf(message, { title: "HERMES" });
};

const TableContext = createContext(false);

// Converte delimitadores LaTeX para o formato que o KaTeX entende
const normalizarLatex = (texto) => {
  if (!texto) return texto;
  let t = texto;
  t = t.replace(/\\\[([\s\S]+?)\\\]/g, function (_, m) { return "$$" + m.trim() + "$$"; });
  t = t.replace(/\\\(([\s\S]+?)\\\)/g, function (_, m) { return "$" + m.trim() + "$"; });
  // "R$ 180" e dinheiro, nao inicio de formula: protege o cifrao (fora de blocos de codigo)
  t = t.split(/(```[\s\S]*?```|`[^`\n]*`)/).map(function (parte, i) {
    return i % 2 === 1 ? parte : parte.replace(/R\$(?=\s?\d)/g, "R\\$");
  }).join("");
  return t;
};


const MODELS_LABEL = {
  "thiago-jr": "⚡ Jr",
  "thiago-senior": "🧠 Sênior",
  "thiago-doutor": "🎓 Doutor",
  "thiago-especialista": "🔬 Especialista",
  "thiago-supremo": "👑 Supremo",
  auto: "🤖 Auto",
};

const MD_STYLES = `
  .hermes-md { font-size: inherit; }
  .hermes-md p { margin: 0 0 6px 0; }
  .hermes-md ul, .hermes-md ol { padding-left: 20px; margin: 4px 0 8px 0; }
  .hermes-md li { margin-bottom: 4px; }
  .hermes-md strong { color: inherit; }
  .hermes-md code { background: rgba(0,229,170,0.15); padding: 2px 6px; border-radius: 4px; font-size: 0.88em; font-family: monospace; }
  .hermes-md pre { background: rgba(0,0,0,0.3); padding: 10px; border-radius: 8px; overflow-x: auto; margin: 8px 0; }
  .hermes-md pre code { background: none; padding: 0; }
  .hermes-md h1, .hermes-md h2, .hermes-md h3 { margin: 8px 0 4px 0; }
  .hermes-md blockquote { border-left: 3px solid #00e5aa; padding-left: 10px; margin: 6px 0; opacity: 0.8; }
  .hermes-md .table-wrap { overflow-x: auto; max-width: 100%; margin: 8px 0; -webkit-overflow-scrolling: touch; }
  .hermes-md table { border-collapse: collapse; width: 100%; }
  .hermes-md th, .hermes-md td { border: 1px solid rgba(0,150,100,0.45); padding: 8px 12px; font-size: 0.9em; white-space: normal; word-break: break-word; color: inherit; vertical-align: top; }
  .hermes-md th { background: rgba(0,160,110,0.25); font-weight: 600; }
  .hermes-md .katex-display { overflow-x: auto; margin: 8px 0; }
  .hermes-md .katex { font-size: 1em; }
`;

const ECGLine = () => (
  <div style={{ width: "100%", height: "48px", overflow: "hidden", WebkitMaskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)", maskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)" }}>
    <style>{`
      @keyframes ecgScroll {
        0% { transform: translateX(0); }
        100% { transform: translateX(-50%); }
      }
    `}</style>
    <svg
      viewBox="0 0 600 48"
      preserveAspectRatio="none"
      style={{
        width: "200%",
        height: "100%",
        animation: "ecgScroll 1.8s linear infinite",
        display: "block",
      }}
    >
      <polyline
        points="0,24 30,24 45,24 55,4 65,44 75,10 85,24 100,24 130,24 145,24 155,4 165,44 175,10 185,24 200,24 230,24 245,24 255,4 265,44 275,10 285,24 300,24 330,24 345,24 355,4 365,44 375,10 385,24 400,24 430,24 445,24 455,4 465,44 475,10 485,24 500,24 530,24 545,24 555,4 565,44 575,10 585,24 600,24"
        fill="none"
        stroke="#00e5aa"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ filter: "drop-shadow(0 0 4px #00e5aa)", animation: "ecgGlow 1.8s ease-in-out infinite" }}
      />
    </svg>
  </div>
);

// Card visual do arquivo anexado na mensagem do usuário
const FileCard = ({ file, isDark }) => {
  if (!file) return null;
  const isImage = file.type?.startsWith("image/");
  const isPDF = file.type === "application/pdf";
  const sizeKB = file.size ? (file.size / 1024).toFixed(1) : "—";
  const shortName =
    file.name?.length > 28 ? file.name.substring(0, 28) + "..." : file.name;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "6px 10px",
        borderRadius: "8px",
        marginBottom: "6px",
        backgroundColor: isDark ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.06)",
        border: `1px solid ${isDark ? "#1a5c3a" : "#7aada0"}`,
      }}
    >
      {isImage ? (
        <img
          src={file.data}
          alt={file.name}
          style={{
            maxWidth: "220px",
            maxHeight: "220px",
            width: "auto",
            height: "auto",
            borderRadius: "8px",
            objectFit: "contain",
            flexShrink: 0,
            cursor: "pointer",
          }}
          onClick={() => window.open(file.data, "_blank")}
        />
      ) : isPDF ? (
        <div
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "6px",
            flexShrink: 0,
            backgroundColor: isDark ? "#1a0a0a" : "#fde8e8",
            border: `1px solid ${isDark ? "#5c1a1a" : "#f5a0a0"}`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1px",
          }}
        >
          <span style={{ fontSize: "16px", lineHeight: 1 }}>📄</span>
          <span
            style={{
              fontSize: "7px",
              fontWeight: "700",
              color: isDark ? "#ff6b6b" : "#cc2222",
            }}
          >
            PDF
          </span>
        </div>
      ) : (
        <span style={{ fontSize: "24px", flexShrink: 0 }}>💻</span>
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "2px",
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: "12px",
            fontWeight: "600",
            color: isDark ? "#e0f5f0" : "#071a14",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {shortName}
        </span>
        <span style={{ fontSize: "10px", color: "#7aada0" }}>
          {isImage ? "Imagem" : isPDF ? "PDF" : "Arquivo"} • {sizeKB} KB
        </span>
      </div>
    </div>
  );
};

// Aviso do servidor: a IA gratuita falhou e o usuario escolhe para qual IA ir
const MARCADOR_ESCOLHER_IA = "⟦ESCOLHER_IA⟧";
// Rotulo "via <modelo>" que o servidor poe no fim das respostas da Quebra-Galho
const VIA_RE = /\n*⟦VIA:([^⟧]*)⟧/;
const OPCOES_OUTRA_IA = [
  ["thiago-jr", "⚙️ Thiago Jr", "grátis"],
  ["thiago-analiza", "🔎 Thiago Analiza", "grátis"],
  ["thiago-senior", "🧠 Thiago Sênior", "grátis"],
  ["thiago-doutor", "🎓 Thiago Doutor", "usa crédito"],
];
// Com imagem, Jr/Senior (so texto) nao entram: so visao gratis ou paga confirmada.
const OPCOES_IMAGEM = [
  ["thiago-analiza", "🔎 Thiago Analiza", "imagem grátis"],
  ["thiago-quebra-galho", "🛠️ Quebra-Galho", "imagem grátis"],
  ["thiago-doutor", "🎓 Thiago Doutor", "imagem usa crédito"],
];


// Ícones das ações da resposta: só o desenho, nome fica no title/aria.
const IconeAcao = ({ tipo }) => {
  const comum = { width: 23, height: 23, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (tipo === "copiar") return (<svg {...comum}><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>);
  if (tipo === "copiado" || tipo === "grade-salva") return (<svg {...comum}><path d="M4 12.5 9.5 18 20 6.5" /></svg>);
  if (tipo === "ouvir") return (<svg {...comum}><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none" /><path d="M15 9.5a4 4 0 0 1 0 5" /><path d="M17.5 7a7.5 7.5 0 0 1 0 10" /></svg>);
  if (tipo === "pausar") return (<svg {...comum}><path d="M8 5v14M16 5v14" strokeWidth={2.6} /></svg>);
  if (tipo === "continuar") return (<svg {...comum}><path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" /></svg>);
  if (tipo === "parar") return (<svg {...comum}><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" /></svg>);
  if (tipo === "gerando") return (<svg {...comum}><circle cx="12" cy="12" r="8.5" strokeOpacity="0.25" /><path d="M20.5 12a8.5 8.5 0 0 0-8.5-8.5"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" /></path></svg>);
  if (tipo === "pdf") return (<svg {...comum}><path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v4h4" /><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5" /></svg>);
  if (tipo === "grade") return (<svg {...comum}><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
  if (tipo === "erro") return (<svg {...comum}><path d="M6 6l12 12M18 6L6 18" /></svg>);
  return null;
};

const ChatMessage = memo(({ message, isDark, docMode = false, ajudanteMode = false, podeEscolher = false, onEscolherIA }) => {
  // content antigo pode nao ser string (array/objeto): normaliza antes de
  // includes/match/replace, senao a conversa retomada derruba a tela inteira.
  const conteudoTexto = textoDaMensagem(message.content);
  const temEscolha = message.role === "assistant" && conteudoTexto.includes(MARCADOR_ESCOLHER_IA);
  const viaModelo = message.role === "assistant" ? (conteudoTexto.match(VIA_RE) || [])[1] : null;
  const textoPuro = conteudoTexto.replace(new RegExp(VIA_RE.source, "g"), "");
  const conteudoVisivel = temEscolha ? textoPuro.split(MARCADOR_ESCOLHER_IA).join("").trimEnd() : textoPuro;
  const escolhaDeImagem = temEscolha && conteudoVisivel.includes("📷");
  const opcoesOutraIA = escolhaDeImagem ? OPCOES_IMAGEM : OPCOES_OUTRA_IA;
  const [escolheu, setEscolheu] = useState(false);
  const isUser = message.role === "user";
  const isError = message.role === "error";
  const isThinking = message.role === "thinking";
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [gerandoVoz, setGerandoVoz] = useState(false);
  const audioVozRef = useRef(null);
  const abortVozRef = useRef(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  // Ajudante: guarda esta resposta (a grade organizada pela IA) como a grade do usuario
  const [gradeEstado, setGradeEstado] = useState("");
  const handleSalvarGrade = async () => {
    if (gradeEstado === "salvando") return;
    setGradeEstado("salvando");
    try {
      await saveGrade(paraTextoLimpo(textoPuro));
      setGradeEstado("salva");
    } catch {
      setGradeEstado("erro");
    }
    setTimeout(() => setGradeEstado(""), 3000);
  };

  // Copia a mensagem inteira em texto limpo (sem #, ** e $; matematica como no quadro)
  const handleCopyMsg = async () => {
    const text = paraTextoLimpo(textoPuro);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback para navegadores sem permissao de clipboard
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* ignora */ }
      document.body.removeChild(ta);
    }
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  // Saiu da tela: cancela geração e para o áudio desta mensagem.
  useEffect(() => () => {
    abortVozRef.current?.abort();
    audioVozRef.current?.parar();
  }, []);

  // Ouvir: áudio gerado no servidor (Gemini TTS pt-BR natural), sem voz
  // do aparelho. Erro avisa o motivo; nunca troca de voz em silêncio.
  const handleSpeak = async () => {
    if (gerandoVoz) return;
    if (speaking) {
      if (paused) audioVozRef.current?.continuar();
      else audioVozRef.current?.pausar();
      return;
    }
    const texto = prepararParaFala(paraTextoLimpo(textoPuro));
    if (!texto) {
      avisarHermes({ titulo: "Voz não saiu", texto: mensagemErroVoz("SEM_TEXTO") });
      return;
    }
    setGerandoVoz(true);
    const controleAbort = new AbortController();
    abortVozRef.current = controleAbort;
    try {
      const blob = await gerarAudioVoz(texto, controleAbort.signal);
      audioVozRef.current = tocarAudioServidor(blob, {
        onEstado: (estado) => {
          if (estado === "falando") { setSpeaking(true); setPaused(false); }
          else if (estado === "pausado") { setSpeaking(true); setPaused(true); }
          else { setSpeaking(false); setPaused(false); audioVozRef.current = null; }
        },
        onErro: (codigo) => {
          setSpeaking(false); setPaused(false);
          avisarHermes({ titulo: "Voz não saiu", texto: mensagemErroVoz(codigo) });
        },
      });
    } catch (err) {
      if (err?.name !== "AbortError") {
        avisarHermes({ titulo: "Voz não saiu", texto: err?.message || mensagemErroVoz(err?.code) });
      }
    } finally {
      setGerandoVoz(false);
      if (abortVozRef.current === controleAbort) abortVozRef.current = null;
    }
  };

  const handleStop = (e) => {
    e.stopPropagation();
    abortVozRef.current?.abort();
    audioVozRef.current?.parar();
    setSpeaking(false); setPaused(false); setGerandoVoz(false);
  };

  return (
    <div
      style={{
        ...styles.wrapper,
        justifyContent: docMode ? "flex-start" : isUser ? "flex-end" : "flex-start",
      }}
    >
      <style>{MD_STYLES}</style>
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css"
      />
      {!isUser && !docMode && (
        <img
          src="/favicon-96x96.png"
          alt="Agente IA"
          style={{
            ...styles.avatar,
            borderColor: isDark ? "#143d2e" : "#b0ddd4",
          }}
        />
      )}
      <div
        style={docMode ? {
          ...styles.bubble,
          width: "100%",
          maxWidth: "100%",
          backgroundColor: "transparent",
          border: "none",
          borderRadius: 0,
          padding: "14px 0",
          minWidth: undefined,
        } : {
          ...styles.bubble,
          backgroundColor: isError
            ? "#2a0a0a"
            : isUser
              ? isDark
                ? "#0d2e1f"
                : "#ccede5"
              : isDark
                ? "#0a2218"
                : "#e0f5ef",
          borderColor: isError
            ? "#ff4455"
            : isUser
              ? isDark
                ? "#1a5c3a"
                : "#7aada0"
              : isDark
                ? "#143d2e"
                : "#b0ddd4",
          borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
          minWidth: isThinking ? "220px" : undefined,
        }}
      >
        {isThinking ? (
          <ECGLine />
        ) : (
          <>
            {/* Card(s) do arquivo anexado — só na mensagem do usuário */}
            {isUser && message.files?.length > 1 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {message.files.map((f, i) => (
                  <FileCard key={`${f.name}-${i}`} file={f} isDark={isDark} />
                ))}
              </div>
            ) : (
              isUser && message.file && (
                <FileCard file={message.file} isDark={isDark} />
              )
            )}

            {/* Texto da mensagem — oculta se só tem arquivo sem texto */}
            {(message.content || !message.file) && (
              <div
                className="hermes-md"
                style={{
                  ...styles.text,
                  color: docMode
                    ? (isError ? "#cc2222" : "#1a1a1a")
                    : isError ? "#ff6677" : isDark ? "#e0f5f0" : "#071a14",
                  fontWeight: docMode && isUser ? "700" : undefined,
                }}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkMath, remarkGfm]}
                  rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
                  components={{
                    code({ node, inline, className, children, ...props }) {
                      const [copied, setCopied] = useState(false);
                      const text = String(children).replace(/\n$/, "");
                      const isInTable = useContext(TableContext);
                      if (inline || isInTable) return <code className={className} {...props}>{children}</code>;
                      const isTexto = /language-(texto|text|txt)\b/.test(className || "");
                      const claro = docMode || !isDark;
                      return (
                        <div style={{ margin: "12px 0", borderRadius: "10px", overflow: "hidden", border: `1px solid ${docMode ? "#ccc" : claro ? "rgba(0,150,100,0.35)" : "rgba(0,229,170,0.15)"}` }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 14px", background: docMode ? "#eeeeee" : claro ? "rgba(0,150,100,0.12)" : "rgba(0,0,0,0.35)", borderBottom: `1px solid ${docMode ? "#ccc" : "rgba(0,229,170,0.1)"}` }}>
                            <span style={{ fontSize: "11px", color: docMode ? "#555555" : claro ? "#0a6b4d" : "rgba(0,229,170,0.5)", fontFamily: "monospace", letterSpacing: "0.5px" }}>{isTexto ? "texto" : "codigo"}</span>
                            <button onClick={() => { navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }} style={{ display: "flex", alignItems: "center", gap: "5px", background: copied ? "#00e5aa" : docMode ? "#ffffff" : claro ? "#ffffff" : "rgba(0,229,170,0.1)", border: `1px solid ${docMode ? "#bbb" : claro ? "rgba(0,150,100,0.45)" : "rgba(0,229,170,0.25)"}`, borderRadius: "6px", color: copied ? "#071a14" : docMode ? "#333333" : claro ? "#0a6b4d" : "#00e5aa", fontSize: "12px", fontWeight: "600", padding: "4px 12px", cursor: "pointer", transition: "all 0.2s" }}>
                              {copied ? "Copiado" : "Copiar"}
                            </button>
                          </div>
                          <pre style={{ margin: 0, padding: "14px", background: docMode ? "#f7f7f7" : claro ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.25)", color: docMode ? "#1a1a1a" : "inherit", overflowX: isTexto ? "hidden" : "auto", ...(isTexto ? { whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit", fontSize: "15px", lineHeight: 1.5 } : {}) }}><code className={className} style={isTexto ? { fontFamily: "inherit", fontSize: "1em" } : undefined} {...props}>{children}</code></pre>
                        </div>
                      );
                    },
                    // evita a caixa cinza dupla: o bloco de codigo ja tem a sua propria moldura
                    pre({ children }) { return <>{children}</>; },
                      table({ children }) { return <div className="table-wrap"><table>{children}</table></div>; },
                    td({ children, ...props }) { return <TableContext.Provider value={true}><td {...props}>{children}</td></TableContext.Provider>; },
                    th({ children, ...props }) { return <TableContext.Provider value={true}><th {...props}>{children}</th></TableContext.Provider>; },
                    }}
                >
                  {normalizarLatex(conteudoVisivel)}
                </ReactMarkdown>
              </div>
            )}
            {viaModelo && (
              <div style={{ marginTop: "6px", fontSize: "11px", opacity: 0.6 }}>via {viaModelo}</div>
            )}
            {temEscolha && podeEscolher && !escolheu && onEscolherIA && (
              <div style={{ margin: "10px 0 4px", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${docMode ? "#ccc" : isDark ? "rgba(0,229,170,0.25)" : "rgba(0,150,100,0.4)"}`, background: isDark ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.7)", color: isDark ? "#e0f5f0" : "#071a14" }}>
                <div style={{ fontSize: "14px", fontWeight: 600, marginBottom: "8px" }}>Quer tentar com outra IA?</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {opcoesOutraIA.map(([k, nome, nota]) => (
                    <button key={k} onClick={() => { setEscolheu(true); onEscolherIA(k); }} style={{ padding: "7px 12px", borderRadius: "18px", border: `1px solid ${isDark ? "#143d2e" : "#b0ddd4"}`, background: "transparent", color: "inherit", fontSize: "13px", cursor: "pointer" }}>
                      {nome} <span style={{ fontSize: "11px", opacity: 0.65 }}>· {nota}</span>
                    </button>
                  ))}
                  {!escolhaDeImagem && (
                    <button onClick={() => { setEscolheu(true); onEscolherIA("thiago-quebra-galho"); }} style={{ padding: "7px 12px", borderRadius: "18px", border: `1px dashed ${isDark ? "#143d2e" : "#b0ddd4"}`, background: "transparent", color: "inherit", fontSize: "13px", cursor: "pointer" }}>
                      ↻ Tentar de novo
                    </button>
                  )}
                </div>
              </div>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "6px 10px",
                marginTop: "4px",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                <span
                  style={{
                    ...styles.time,
                    color: docMode ? "#888888" : isDark ? "#3d6b5e" : "#7aada0",
                  }}
                >
                  {message.time}
                </span>
                {message.modelKey && !isUser && !isError && (
                  <span
                    style={{
                      fontSize: "10px",
                      color: "#00e5aa",
                      opacity: 0.6,
                      backgroundColor: isDark ? "#071a14" : "#e0f5ef",
                      padding: "1px 5px",
                      borderRadius: "4px",
                      border: "1px solid rgba(0,229,170,0.2)",
                    }}
                  >
                    {MODELS_LABEL[message.modelKey] || message.modelKey}
                  </span>
                )}
              </div>
              {!isError && message.content && (
                <div
                  role="group"
                  aria-label="Ações da resposta"
                  style={{
                    display: "flex",
                    marginLeft: "auto",
                    background: docMode ? "#ffffff" : isDark ? "rgba(7,26,20,0.55)" : "#ffffff",
                    border: `1px solid ${docMode ? "#cccccc" : isDark ? "#1f5a45" : "#cfe6e0"}`,
                    borderRadius: "15px",
                    overflow: "hidden",
                    boxShadow: "0 3px 10px rgba(13,90,80,0.08)",
                  }}
                >
                  <button
                    onClick={handleCopyMsg}
                    title={copiedMsg ? "Copiado" : "Copiar resposta"}
                    aria-label={copiedMsg ? "Resposta copiada" : "Copiar resposta"}
                    style={{ ...styles.acaoChat, background: copiedMsg ? "#00e5aa" : "transparent", color: copiedMsg ? "#071a14" : isDark ? "#00e5aa" : "#0d6e63" }}
                  >
                    <IconeAcao tipo={copiedMsg ? "copiado" : "copiar"} />
                  </button>
                  {ajudanteMode && !isUser && !docMode && (
                    <button
                      onClick={handleSalvarGrade}
                      title="Salvar como minha grade"
                      aria-label="Salvar como minha grade"
                      style={{ ...styles.acaoChat, ...styles.acaoChatDivisor(isDark, docMode), background: gradeEstado === "salva" ? "#00e5aa" : "transparent", color: gradeEstado === "salva" ? "#071a14" : gradeEstado === "erro" ? "#e5484d" : isDark ? "#00e5aa" : "#0d6e63" }}
                    >
                      <IconeAcao tipo={gradeEstado === "salva" ? "grade-salva" : gradeEstado === "erro" ? "erro" : gradeEstado === "salvando" ? "gerando" : "grade"} />
                    </button>
                  )}
                  {!isUser && (<>
                  <button
                    onClick={handleSpeak}
                    title={gerandoVoz ? "Gerando a voz no servidor" : speaking ? (paused ? "Continuar a leitura" : "Pausar a leitura") : "Ouvir resposta"}
                    aria-label={gerandoVoz ? "Gerando a voz" : speaking ? (paused ? "Continuar a leitura" : "Pausar a leitura") : "Ouvir resposta"}
                    style={{ ...styles.acaoChat, ...styles.acaoChatDivisor(isDark, docMode), background: "linear-gradient(135deg,#0aa58c,#0782c8)", color: "#ffffff" }}
                  >
                    <IconeAcao tipo={gerandoVoz ? "gerando" : speaking ? (paused ? "continuar" : "pausar") : "ouvir"} />
                  </button>
                  {(speaking || gerandoVoz) && (
                    <button
                      onClick={handleStop}
                      title="Parar a leitura"
                      aria-label="Parar a leitura"
                      style={{ ...styles.acaoChat, ...styles.acaoChatDivisor(isDark, docMode), background: "transparent", color: "#ff4455" }}
                    >
                      <IconeAcao tipo="parar" />
                    </button>
                  )}
                  <button
                    onClick={() => handleExportPdf(message)}
                    title="Baixar PDF"
                    aria-label="Baixar PDF"
                    style={{ ...styles.acaoChat, ...styles.acaoChatDivisor(isDark, docMode), background: "transparent", color: isDark ? "#00e5aa" : "#0d6e63" }}
                  >
                    <IconeAcao tipo="pdf" />
                  </button>
                  </>)}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
});

ChatMessage.displayName = "ChatMessage";

const styles = {
  // Ações da resposta (Copiar/Ouvir/PDF): só ícones lado a lado numa
  // barra segmentada, alvo de toque grande no celular.
  acaoChat: {
    width: "58px",
    height: "54px",
    padding: 0,
    border: "none",
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  },
  acaoChatDivisor: (isDark, docMode) => ({
    borderLeft: `1px solid ${docMode ? "#e2e2e2" : isDark ? "#1f5a45" : "#e2f0ec"}`,
  }),
  wrapper: {
    display: "flex",
    alignItems: "flex-end",
    gap: "8px",
    marginBottom: "12px",
    padding: "0 12px",
    animation: "msgIn 0.35s ease both",
  },
  avatar: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    objectFit: "cover",
    flexShrink: 0,
    border: "1px solid",
    boxShadow: "0 0 8px rgba(0,229,255,0.15)",
    transition: "border-color 0.3s ease",
  },
  bubble: {
    maxWidth: "80%",
    padding: "10px 14px",
    border: "1px solid",
    wordBreak: "break-word",
    overflowWrap: "break-word",
    transition: "background-color 0.3s ease, border-color 0.3s ease",
  },
  text: {
    fontSize: "var(--font-size-base)",
    lineHeight: "1.6",
    transition: "color 0.3s ease",
  },
  time: { display: "block", fontSize: "10px", transition: "color 0.3s ease" },
};

export default ChatMessage;





