import { MODELS } from "../services/api";
import { avisoPrivacidadeIA } from "../utils/privacidadeIA";
import { textoHumanizar } from "../utils/humanizar";

// Card profissional do Hermes: aparece somente na troca de IA, nao e
// editavel e nao grava preferencia nenhuma. Confirmar troca; cancelar mantem.
const PrivacyCard = ({ modelKey, humanizeMode = "off", isDark, onConfirm, onCancel }) => {
  const aviso = avisoPrivacidadeIA(modelKey);
  const modelo = MODELS[modelKey];
  if (!aviso || !modelo) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Privacidade ao usar ${modelo.name}`}
      onClick={onCancel}
      style={{
        position: "fixed", inset: 0, zIndex: 600,
        background: isDark ? "rgba(3,4,18,0.66)" : "rgba(38,32,86,0.38)", backdropFilter: "blur(9px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: "18px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(420px, 100%)", borderRadius: "22px", overflow: "hidden",
          background: isDark
            ? "linear-gradient(155deg, rgba(43,35,102,0.94), rgba(8,12,38,0.97))"
            : "linear-gradient(155deg, rgba(255,255,255,0.94), rgba(231,228,255,0.97))",
          border: `1px solid ${isDark ? "#7c6cff" : "#a78bfa"}`,
          boxShadow: isDark ? "0 24px 70px rgba(0,0,0,0.8), 0 0 38px rgba(109,92,255,0.33)" : "0 24px 70px rgba(64,48,160,0.35), 0 0 38px rgba(124,92,255,0.25)",
          color: isDark ? "#eef1ff" : "#191238",
          fontFamily: "inherit",
        }}
      >
        <div style={{ padding: "22px 22px 0", display: "flex", gap: "14px", alignItems: "center" }}>
          <img
            src="/favicon-96x96.png"
            alt="Olhinhos do Hermes"
            style={{
              width: "58px", height: "58px", borderRadius: "50%", objectFit: "cover",
              border: `2px solid ${aviso.cor}`,
              boxShadow: `0 0 18px ${aviso.cor}66`,
              background: "#fff",
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "10px", letterSpacing: "2px", textTransform: "uppercase", color: isDark ? "#9be7ff" : "#6d28d9", fontWeight: 800 }}>
              Hermes · privacidade
            </div>
            <div style={{ fontSize: "19px", fontWeight: 800, lineHeight: 1.2, marginTop: "3px" }}>
              {modelo.name}
            </div>
            <div style={{ fontSize: "12px", color: isDark ? "#c7cdf5" : "#443a75", marginTop: "2px" }}>
              {aviso.provedor} · {modelo.free ? "grátis" : "usa crédito"}
            </div>
          </div>
        </div>

        <div style={{ padding: "18px 22px 22px" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: "7px",
            padding: "6px 10px", borderRadius: "999px",
            border: `1px solid ${aviso.cor}`, color: aviso.cor,
            background: isDark ? "rgba(0,0,0,0.28)" : "rgba(255,255,255,0.72)",
            fontSize: "12px", fontWeight: 800,
          }}>
            <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: aviso.cor, boxShadow: `0 0 9px ${aviso.cor}` }} />
            {aviso.nivel}
          </div>

          <p style={{ margin: "15px 0 0", fontSize: "14px", lineHeight: 1.55 }}>
            {aviso.texto}
          </p>
          {aviso.imagem && (
            <p style={{ margin: "12px 0 0", fontSize: "13px", lineHeight: 1.5 }}>
              <strong>📷 Imagem:</strong> {aviso.imagem}
            </p>
          )}
          <p style={{ margin: "12px 0 0", fontSize: "13px", lineHeight: 1.5 }}>
            <strong>✍️ Humanizar:</strong> {textoHumanizar(humanizeMode, modelKey)}
          </p>
          <p style={{
            margin: "13px 0 0", padding: "11px 12px", borderRadius: "12px",
            background: isDark ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.72)",
            border: `1px solid ${isDark ? "#143d2e" : "#b0ddd4"}`,
            fontSize: "13px", lineHeight: 1.45, fontWeight: 650,
          }}>
            {aviso.cuidado}
          </p>

          <div style={{ display: "flex", gap: "10px", marginTop: "18px" }}>
            <button
              type="button"
              onClick={onCancel}
              style={{
                flex: 1, padding: "12px 10px", borderRadius: "12px", cursor: "pointer",
                background: "transparent", color: isDark ? "#c7cdf5" : "#443a75",
                border: `1px solid ${isDark ? "#143d2e" : "#7aada0"}`,
                fontSize: "13px", fontWeight: 700,
              }}
            >
              Escolher outra
            </button>
            <button
              type="button"
              autoFocus
              onClick={onConfirm}
              style={{
                flex: 1.25, padding: "12px 10px", borderRadius: "12px", cursor: "pointer",
                background: "linear-gradient(135deg, #67e8f9, #a78bfa)",
                color: "#04101d", border: "none",
                fontSize: "13px", fontWeight: 850,
                boxShadow: "0 8px 24px rgba(0,229,170,0.28)",
              }}
            >
              Entendi, usar esta IA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyCard;
