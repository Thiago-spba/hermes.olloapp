import { useState } from "react";
import { MODELS, API_URL } from "../services/api";
import { CSS_ESTILO_C } from "../utils/estiloC";


// Nome fixo: alternar Quebra-Galho/Estagiario parecia troca de IA sozinha.
const NomeModelo = ({ name }) => <>{name}</>;

const ModelSelector = ({ selectedModel, onModelChange, isDark }) => {
  const [open, setOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const current = MODELS[selectedModel] || MODELS["thiago-jr"];

  const c = {
    bg: isDark ? "#0d2e1f" : "#ffffff",
    border: isDark ? "#143d2e" : "#b0ddd4",
    text: isDark ? "#e0f5f0" : "#071a14",
    sub: isDark ? "#7aada0" : "#2a6b5a",
    hover: isDark ? "#143d2e" : "#e0f5ef",
  };

  const handleSelectModel = (key) => {
    if (key === "thiago-supremo") {
      setShowPasswordModal(true);
      setPassword("");
      setPasswordError(false);
      setShowPassword(false);
      setOpen(false);
    } else {
      onModelChange(key);
      setOpen(false);
    }
  };

  const handlePasswordConfirm = async () => {
    try {
      const response = await fetch(`${API_URL}/api/auth/verify-supremo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (data.valid) {
        onModelChange("thiago-supremo");
        setShowPasswordModal(false);
        setPassword("");
        setPasswordError(false);
        setShowPassword(false);
      } else {
        setPasswordError(true);
        setPassword("");
      }
    } catch (err) {
      setPasswordError(true);
      setPassword("");
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {/* Modal de senha */}
      {showPasswordModal && (
        <div className="hermes-c-overlay" role="dialog" aria-modal="true" aria-label="Senha do Supremo">
          <style>{CSS_ESTILO_C}</style>
          <div className="hermes-c-card" style={{ width: "min(360px,100%)" }}>
            <div style={{ textAlign: "center", marginBottom: "16px" }}>
              <div style={{ fontSize: "32px", marginBottom: "8px" }}>👑</div>
              <div
                style={{
                  fontSize: "15px",
                  fontWeight: "700",
                  }}
              >
                Thiago Supremo
              </div>
              <div
                style={{
                  fontSize: "11px",
                  marginTop: "4px", opacity: .8,
                }}
              >
                Digite a senha para ativar
              </div>
            </div>
            <div style={{ position: "relative", marginBottom: "6px" }}>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPasswordError(false);
                }}
                onKeyDown={(e) => e.key === "Enter" && handlePasswordConfirm()}
                placeholder="Senha"
                autoFocus
                className="hermes-c-input"
                style={{ paddingRight: "42px", borderColor: passwordError ? "#ff3d81" : undefined }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                style={{
                  position: "absolute",
                  right: "8px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "15px",
                  padding: "4px",
                  lineHeight: 1,
                  color: isDark ? "#7aada0" : "#2a6b5a",
                }}
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
            {passwordError && (
              <div
                style={{
                  fontSize: "11px",
                  color: "#ff4455",
                  marginBottom: "10px",
                  textAlign: "center",
                }}
              >
                Senha incorreta
              </div>
            )}
            <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
              <button
                type="button" className="hermes-c-btn" style={{ flex: 1 }}
                onClick={() => {
                  setShowPasswordModal(false);
                  setPassword("");
                  setPasswordError(false);
                  setShowPassword(false);
                }}
              >
                Cancelar
              </button>
              <button
                type="button" className="hermes-c-btn hermes-c-primary" style={{ flex: 1 }}
                onClick={handlePasswordConfirm}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "4px 10px",
          borderRadius: "20px",
          fontSize: "12px",
          backgroundColor: isDark ? "#0d2e1f" : "#e0f5ef",
          border: `1px solid ${c.border}`,
          cursor: "pointer",
          color: isDark ? "#00e5ff" : "#0099bb",
          fontWeight: "600",
          whiteSpace: "nowrap",
        }}
      >
        <span><NomeModelo name={current.name} /></span>
        <span style={{ fontSize: "9px", opacity: 0.7 }}>
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <>
          <div
            onClick={() => setOpen(false)}
            style={{ position: "fixed", inset: 0, zIndex: 98 }}
          />
          <div
            style={{
              position: "absolute",
              bottom: "36px",
              left: 0,
              zIndex: 200,
              backgroundColor: c.bg,
              border: `1px solid ${c.border}`,
              borderRadius: "12px",
              minWidth: "200px",
              overflow: "hidden",
              boxShadow: isDark
                ? "0 8px 32px rgba(0,0,0,0.6)"
                : "0 8px 32px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                padding: "8px 12px",
                fontSize: "10px",
                color: c.sub,
                borderBottom: `1px solid ${c.border}`,
                letterSpacing: "0.5px",
                textTransform: "uppercase",
              }}
            >
              Selecionar modelo
            </div>

            {Object.entries(MODELS).map(([key, model]) => (
              <button
                key={key}
                onClick={() => handleSelectModel(key)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  backgroundColor:
                    selectedModel === key
                      ? isDark
                        ? "#0a2218"
                        : "#e0f5ef"
                      : "transparent",
                  border: "none",
                  borderBottom: `1px solid ${c.border}`,
                  cursor: "pointer",
                  textAlign: "left",
                  fontSize: "13px",
                  color:
                    selectedModel === key
                      ? isDark
                        ? "#00e5ff"
                        : "#0099bb"
                      : c.text,
                  fontWeight: selectedModel === key ? "700" : "400",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.backgroundColor = c.hover)
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.backgroundColor =
                    selectedModel === key
                      ? isDark
                        ? "#0a2218"
                        : "#e0f5ef"
                      : "transparent")
                }
              >
                <span>
                  <NomeModelo name={model.name} />
                  {key === "thiago-supremo" ? " 🔒" : ""}
                  {key === "thiago-quebra-galho" && <span style={{ fontSize: "10px", opacity: 0.65 }}> · não usar dados importantes</span>}
                  {(key === "thiago-analiza" || key === "thiago-quebra-galho") && <span style={{ fontSize: "10px", opacity: 0.65 }}> · lê imagem grátis</span>}
                  {(key === "thiago-jr" || key === "thiago-senior") && <span style={{ fontSize: "10px", opacity: 0.65 }}> · só texto</span>}
                </span>
                <span
                  style={{
                    fontSize: "9px",
                    padding: "2px 6px",
                    borderRadius: "10px",
                    backgroundColor: model.free
                      ? isDark
                        ? "#143d2e"
                        : "#ccede5"
                      : isDark
                        ? "#1a1a2e"
                        : "#e8e0ff",
                    color: model.free
                      ? isDark
                        ? "#00e5aa"
                        : "#007a55"
                      : isDark
                        ? "#a78bfa"
                        : "#6d28d9",
                    fontWeight: "700",
                  }}
                >
                  {model.free ? "GRÁTIS" : "PREMIUM"}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default ModelSelector;
