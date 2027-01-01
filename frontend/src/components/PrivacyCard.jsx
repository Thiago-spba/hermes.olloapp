import { MODELS } from "../services/api";
import { avisoPrivacidadeIA } from "../utils/privacidadeIA";

// Card profissional do Hermes: aparece somente na troca de IA, nao e
// editavel e nao grava preferencia nenhuma. Confirmar troca; cancelar mantem.
const PrivacyCard = ({ modelKey, isDark, onConfirm, onCancel }) => {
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
        background: "rgba(2,12,9,0.72)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: "18px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(420px, 100%)", borderRadius: "22px", overflow: "hidden",
          background: isDark
            ? "linear-gradient(160deg, #0d2e1f 0%, #071a14 72%)"
            : "linear-gradient(160deg, #ffffff 0%, #e0f5ef 100%)",
          border: `1px solid ${isDark ? "rgba(0,229,255,0.35)" : "#7aada0"}`,
          boxShadow: "0 24px 70px rgba(0,0,0,0.55), 0 0 32px rgba(0,229,255,0.16)",
          color: isDark ? "#e0f5f0" : "#071a14",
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
            <div style={{ fontSize: "10px", letterSpacing: "2px", textTransform: "uppercase", color: isDark ? "#00e5ff" : "#0099bb", fontWeight: 800 }}>
              Hermes · privacidade
            </div>
            <div style={{ fontSize: "19px", fontWeight: 800, lineHeight: 1.2, marginTop: "3px" }}>
              {modelo.name}
            </div>
            <div style={{ fontSize: "12px", color: isDark ? "#7aada0" : "#2a6b5a", marginTop: "2px" }}>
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
                background: "transparent", color: isDark ? "#7aada0" : "#2a6b5a",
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
                background: "linear-gradient(135deg, #00e5ff, #00e5aa)",
                color: "#071a14", border: "none",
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
