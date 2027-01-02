const ChaveLigaDesliga = ({ rotulo, descricao, icone, ligado, onChange, isDark, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={ligado}
    aria-label={`${rotulo}: ${ligado ? "ligado" : "desligado"}`}
    disabled={disabled}
    onClick={() => onChange(!ligado)}
    className="hermes-menu-item"
    style={{
      width: "100%", minHeight: 54, padding: "10px 16px", background: "transparent",
      border: "none", borderBottom: `1px solid ${isDark ? "#143d2e" : "#b0ddd4"}`,
      cursor: disabled ? "not-allowed" : "pointer", textAlign: "left", display: "flex",
      alignItems: "center", gap: 10, color: isDark ? "#e0f5f0" : "#071a14", opacity: disabled ? .55 : 1,
    }}
  >
    {icone && <span aria-hidden="true" style={{ fontSize: 18, width: 24, textAlign: "center" }}>{icone}</span>}
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{rotulo}</span>
      {descricao && <span style={{ display: "block", fontSize: 10.5, lineHeight: 1.35, color: isDark ? "#7aada0" : "#2a6b5a" }}>{descricao}</span>}
    </span>
    <span style={{ fontSize: 10, fontWeight: 800, color: ligado ? "#00c896" : isDark ? "#7aada0" : "#2a6b5a" }}>
      {ligado ? "LIGADO" : "DESLIGADO"}
    </span>
    <span aria-hidden="true" style={{
      width: 44, height: 24, borderRadius: 999, flex: "0 0 44px", position: "relative",
      background: ligado ? "linear-gradient(135deg,#00e5aa,#00b8ff)" : isDark ? "#1a4a30" : "#c0ddd4",
      transition: "background .2s ease",
    }}>
      <span style={{
        position: "absolute", top: 3, left: ligado ? 23 : 3, width: 18, height: 18,
        borderRadius: "50%", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,.35)",
        transition: "left .2s ease",
      }} />
    </span>
  </button>
);

export default ChaveLigaDesliga;
