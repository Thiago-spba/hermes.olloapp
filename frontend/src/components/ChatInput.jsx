import { useState, useRef, useEffect, useCallback } from "react";
import FileAttachment from "./FileAttachment";
import FilePreview from "./FilePreview";
import AudioRecorder from "./AudioRecorder";
import AudioPreview from "./AudioPreview";
import DiagnosticoQuebraGalho from "./DiagnosticoQuebraGalho";
import { ehArquivoAudio, erroAudioArquivo, mergeTranscript, mimeAudioArquivo } from "../utils/transcription";
import { transcribeAudio } from "../services/api";
import { avisarHermes } from "../utils/avisos";

// ✅ ECG animado ocupando toda a largura do campo
const Heartbeat = ({ isDark }) => {
  const color = isDark ? "#00e5ff" : "#00c896";
  return (
    <div style={{ flex: 1, height: "40px", overflow: "hidden", WebkitMaskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)", maskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)" }}>
      <style>{`
        @keyframes ecgScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
      <svg
        viewBox="0 0 600 40"
        preserveAspectRatio="none"
        style={{
          width: "200%",
          height: "100%",
          animation: "ecgScroll 1.8s linear infinite",
          display: "block",
        }}
      >
        <polyline
          points="0,20 30,20 45,20 55,4 65,36 75,10 85,20 100,20 130,20 145,20 155,4 165,36 175,10 185,20 200,20 230,20 245,20 255,4 265,36 275,10 285,20 300,20 330,20 345,20 355,4 365,36 375,10 385,20 400,20 430,20 445,20 455,4 465,36 475,10 485,20 500,20 530,20 545,20 555,4 565,36 575,10 585,20 600,20"
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 4px ${color})`, animation: "ecgGlow 1.8s ease-in-out infinite" }}
        />
      </svg>
    </div>
  );
};

// ============ CAMERA MODAL ============
const CameraModal = ({ onCapture, onClose, isDark }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [facingMode, setFacingMode] = useState("environment");
  const [flash, setFlash] = useState(false);
  const [preview, setPreview] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [error, setError] = useState(null);
  const [torch, setTorch] = useState(false);
  const [gridOn, setGridOn] = useState(false);

  const startCamera = useCallback(async (facing) => {
    if (streamRef.current)
      streamRef.current.getTracks().forEach((t) => t.stop());
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setError(null);
    } catch (e) {
      setError("Câmera não disponível ou permissão negada.");
    }
  }, []);

  useEffect(() => {
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setHasMultipleCameras(
          devices.filter((d) => d.kind === "videoinput").length > 1,
        );
      })
      .catch(() => {});
    startCamera(facingMode);
    return () => {
      if (streamRef.current)
        streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    setTorch(false);
    startCamera(next);
  };

  const toggleTorch = async () => {
    try {
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track) return;
      const newTorch = !torch;
      await track.applyConstraints({ advanced: [{ torch: newTorch }] });
      setTorch(newTorch);
    } catch {}
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    setFlash(true);
    setTimeout(() => setFlash(false), 200);
    setPreview(canvas.toDataURL("image/jpeg", 0.92));
  };

  const handleConfirm = () => {
    if (!preview) return;
    onCapture({
      name: "📷 Foto capturada",
      type: "image/jpeg",
      size: 0,
      icon: "📷",
      data: preview,
    });
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 999,
        backgroundColor: "rgba(0,0,0,0.95)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {flash && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "white",
            zIndex: 1000,
            opacity: 0.8,
          }}
        />
      )}
      <div
        style={{
          width: "100%",
          maxWidth: "600px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
        }}
      >
        <button
          onClick={onClose}
          style={{
            background: "rgba(255,255,255,0.1)",
            border: "none",
            borderRadius: "50%",
            width: "40px",
            height: "40px",
            cursor: "pointer",
            color: "white",
            fontSize: "18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          ✕
        </button>
        <span
          style={{
            color: "white",
            fontSize: "14px",
            fontWeight: "600",
            letterSpacing: "1px",
          }}
        >
          {preview ? "CONFIRMAR FOTO" : "CÂMERA"}
        </span>
        <button
          onClick={() => setGridOn((v) => !v)}
          style={{
            background: gridOn
              ? "rgba(0,229,255,0.3)"
              : "rgba(255,255,255,0.1)",
            border: gridOn ? "1px solid #00e5ff" : "none",
            borderRadius: "50%",
            width: "40px",
            height: "40px",
            cursor: "pointer",
            color: gridOn ? "#00e5ff" : "white",
            fontSize: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          ⊞
        </button>
      </div>
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "600px",
          aspectRatio: "4/3",
          backgroundColor: "#000",
          overflow: "hidden",
        }}
      >
        {error ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <span style={{ fontSize: "40px" }}>📷</span>
            <span
              style={{
                color: "#ff6677",
                fontSize: "13px",
                textAlign: "center",
                padding: "0 20px",
              }}
            >
              {error}
            </span>
          </div>
        ) : preview ? (
          <img
            src={preview}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: facingMode === "user" ? "scaleX(-1)" : "none",
              }}
            />
            {gridOn && (
              <svg
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  pointerEvents: "none",
                }}
              >
                <line
                  x1="33%"
                  y1="0"
                  x2="33%"
                  y2="100%"
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="1"
                />
                <line
                  x1="66%"
                  y1="0"
                  x2="66%"
                  y2="100%"
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1="33%"
                  x2="100%"
                  y2="33%"
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1="66%"
                  x2="100%"
                  y2="66%"
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="1"
                />
              </svg>
            )}
            {["tl", "tr", "bl", "br"].map((pos) => (
              <div
                key={pos}
                style={{
                  position: "absolute",
                  top: pos.startsWith("t") ? "12px" : "auto",
                  bottom: pos.startsWith("b") ? "12px" : "auto",
                  left: pos.endsWith("l") ? "12px" : "auto",
                  right: pos.endsWith("r") ? "12px" : "auto",
                  width: "20px",
                  height: "20px",
                  borderTop: pos.startsWith("t") ? "2px solid #00e5ff" : "none",
                  borderBottom: pos.startsWith("b")
                    ? "2px solid #00e5ff"
                    : "none",
                  borderLeft: pos.endsWith("l") ? "2px solid #00e5ff" : "none",
                  borderRight: pos.endsWith("r") ? "2px solid #00e5ff" : "none",
                }}
              />
            ))}
          </>
        )}
      </div>
      {!preview && !error && (
        <div
          style={{
            width: "100%",
            maxWidth: "600px",
            padding: "10px 24px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span style={{ color: "#7aada0", fontSize: "11px" }}>1x</span>
          <input
            type="range"
            min="1"
            max="3"
            step="0.1"
            value={zoom}
            onChange={async (e) => {
              const val = parseFloat(e.target.value);
              setZoom(val);
              try {
                const track = streamRef.current?.getVideoTracks()[0];
                const caps = track?.getCapabilities?.();
                if (caps?.zoom)
                  await track.applyConstraints({ advanced: [{ zoom: val }] });
              } catch {}
            }}
            style={{ flex: 1, accentColor: "#00e5ff" }}
          />
          <span style={{ color: "#7aada0", fontSize: "11px" }}>3x</span>
          <span
            style={{
              color: "#00e5ff",
              fontSize: "12px",
              fontWeight: "700",
              minWidth: "30px",
            }}
          >
            {zoom.toFixed(1)}x
          </span>
        </div>
      )}
      <div
        style={{
          width: "100%",
          maxWidth: "600px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-around",
          padding: "16px 24px 24px",
        }}
      >
        {preview ? (
          <>
            <button
              onClick={() => setPreview(null)}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "none",
                borderRadius: "12px",
                padding: "12px 24px",
                color: "white",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              ↩ Repetir
            </button>
            <button
              onClick={handleConfirm}
              style={{
                background: "linear-gradient(135deg, #00e5ff, #00c896)",
                border: "none",
                borderRadius: "12px",
                padding: "12px 32px",
                color: "#071a14",
                fontSize: "14px",
                fontWeight: "700",
                cursor: "pointer",
              }}
            >
              ✓ Usar foto
            </button>
          </>
        ) : (
          <>
            <button
              onClick={toggleTorch}
              style={{
                background: torch
                  ? "rgba(255,220,0,0.2)"
                  : "rgba(255,255,255,0.1)",
                border: torch ? "1px solid #ffdd00" : "none",
                borderRadius: "50%",
                width: "48px",
                height: "48px",
                cursor: "pointer",
                fontSize: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              🔦
            </button>
            <button
              onClick={handleCapture}
              style={{
                width: "72px",
                height: "72px",
                borderRadius: "50%",
                background: "white",
                border: "4px solid rgba(0,229,255,0.6)",
                cursor: "pointer",
                outline: "none",
                boxShadow: "0 0 20px rgba(0,229,255,0.4)",
                transition: "transform 0.1s",
              }}
              onMouseDown={(e) =>
                (e.currentTarget.style.transform = "scale(0.92)")
              }
              onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
            />
            {hasMultipleCameras && (
              <button
                onClick={toggleCamera}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "50%",
                  width: "48px",
                  height: "48px",
                  cursor: "pointer",
                  fontSize: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                🔄
              </button>
            )}
            {!hasMultipleCameras && <div style={{ width: "48px" }} />}
          </>
        )}
      </div>
      <canvas ref={canvasRef} style={{ display: "none" }} />
    </div>
  );
};

// ============ CHAT INPUT ============
const VISION_MODELS = ["thiago-analiza", "thiago-quebra-galho", "thiago-doutor", "thiago-especialista", "thiago-supremo"];
const MAX_IMAGES = 5;

const ChatInput = ({ onSend, isLoading, isDark, selectedModel }) => {
  const [text, setText] = useState("");
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [attachedAudio, setAttachedAudio] = useState(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [showDiagnostico, setShowDiagnostico] = useState(false);
  const [useRAG, setUseRAG] = useState(false);
  const [showRAGCard, setShowRAGCard] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    const handleDragOver = (e) => {
      e.preventDefault();
      if (!isLoading) setIsDragging(true);
    };
    const handleDragLeave = (e) => {
      if (!e.relatedTarget) setIsDragging(false);
    };
    const handleDrop = (e) => {
      e.preventDefault();
      setIsDragging(false);
    };
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    return () => {
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, [isLoading]);

  const adjustHeight = (el) => {
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  };
  const handleChange = (e) => {
    setText(e.target.value);
    adjustHeight(e.target);
  };
  const isMobile =
    typeof navigator !== "undefined" &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const handleKeyDown = (e) => {
    // No celular o Enter pula linha; envio so pelo botao.
    // No desktop o Enter envia e Shift+Enter pula linha.
    if (e.key === "Enter" && !e.shiftKey && !isMobile) {
      e.preventDefault();
      handleSend();
    }
  };

  // Anexa arquivos novos. PDF/texto/codigo sempre substitui (anexo unico).
  // Imagens se acumulam com as ja anexadas, ate MAX_IMAGES.
  const addFiles = async (newFiles) => {
    if (!newFiles || !newFiles.length) return;
    setAudioError("");
    const audioFile = newFiles.find((f) => ehArquivoAudio(f));
    if (audioFile) {
      const erro = erroAudioArquivo(audioFile);
      if (erro) { setAudioError(erro); return; }
      const mime = mimeAudioArquivo(audioFile.name, audioFile.type);
      const base64 = String(audioFile.data || "").includes(",")
        ? String(audioFile.data).split(",")[1]
        : String(audioFile.data || "");
      setIsTranscribing(true);
      try {
        const texto = await transcribeAudio(base64, mime);
        if (!texto) throw new Error("transcricao vazia");
        handleTranscriptReady(texto);
      } catch {
        // Erro visivel e audio preservado: da para enviar assim mesmo.
        setAttachedFiles([]);
        setAttachedAudio({ data: audioFile.data, type: mime, name: audioFile.name, duration: 0 });
        setAudioError("Não consegui transcrever este áudio. Ele ficou anexado: você pode enviar assim ou tentar outro arquivo.");
      } finally {
        setIsTranscribing(false);
      }
      return;
    }
    setAttachedAudio(null);
    const allNewAreImages = newFiles.every((f) => f.type?.startsWith("image/"));
    if (!allNewAreImages) {
      setAttachedFiles(newFiles.slice(0, 1));
      return;
    }
    setAttachedFiles((prev) => {
      const prevAllImages = prev.length > 0 && prev.every((f) => f.type?.startsWith("image/"));
      const base = prevAllImages ? prev : [];
      return [...base, ...newFiles].slice(0, MAX_IMAGES);
    });
  };

  const removeFileAt = (index) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTranscriptReady = (transcript) => {
    setAttachedAudio(null);
    setText((prev) => mergeTranscript(prev, transcript));
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        adjustHeight(textareaRef.current);
        textareaRef.current.focus();
      }
    });
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if ((!trimmed && !attachedFiles.length && !attachedAudio) || isLoading || isTranscribing) return;
    const hasImage = attachedFiles.some((f) => f.type?.startsWith("image/"));
    if (hasImage && !VISION_MODELS.includes(selectedModel)) {
      avisarHermes({ titulo: "Esta IA não lê imagem", texto: "Não vou trocar sozinho para uma IA paga.\nGrátis: Thiago Analiza ou Quebra-Galho.\nPago: Thiago Doutor, Especialista ou Supremo." });
      return;
    }
    onSend(trimmed, attachedFiles, attachedAudio, useRAG);
    setText("");
    setAttachedFiles([]);
    setAttachedAudio(null);
    setShowTools(false);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  const hasContent = text.trim() || attachedFiles.length > 0 || attachedAudio;

  return (
    <>
      {showDiagnostico && <DiagnosticoQuebraGalho isDark={isDark} onClose={() => setShowDiagnostico(false)} />}
      {showCamera && (
        <CameraModal
          onCapture={(f) => addFiles([f])}
          onClose={() => setShowCamera(false)}
          isDark={isDark}
        />
      )}

      {isDragging && (
        <div
          style={{
            ...styles.dropOverlay,
            backgroundColor: isDark
              ? "rgba(7,26,20,0.95)"
              : "rgba(240,250,247,0.95)",
          }}
          onDrop={(e) => {
            e.preventDefault();
            const files = Array.from(e.dataTransfer.files || []);
            if (files.length) {
              Promise.all(
                files.map(
                  (file) =>
                    new Promise((resolve) => {
                      const reader = new FileReader();
                      reader.onload = (ev) =>
                        resolve({
                          name: file.name,
                          type: file.type,
                          size: file.size,
                          icon: file.type?.startsWith("image/") ? "🖼️" : "📄",
                          data: ev.target.result,
                        });
                      reader.readAsDataURL(file);
                    })
                )
              ).then(addFiles);
            }
            setIsDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
        >
          <div style={styles.dropContent}>
            <span style={styles.dropIcon}>📂</span>
            <p
              style={{
                ...styles.dropText,
                color: isDark ? "#e0f5f0" : "#071a14",
              }}
            >
              Solte o arquivo aqui
            </p>
            <p style={styles.dropHint}>Imagens, áudio, PDF, TXT, código</p>
          </div>
        </div>
      )}

      <div
        style={{
          ...styles.container,
          backgroundColor: isDark ? "#0a2218" : "#e8f5f0",
          borderTopColor: isDark ? "#143d2e" : "#b0ddd4",
        }}
      >
        {attachedFiles.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {attachedFiles.map((f, i) => (
              <FilePreview
                key={`${f.name}-${i}`}
                file={f}
                onRemove={() => removeFileAt(i)}
                isDark={isDark}
              />
            ))}
          </div>
        )}
        {isTranscribing && (
          <div style={{ fontSize: "12px", color: isDark ? "#7aada0" : "#2a6b5a", padding: "2px 4px" }}>
            Transcrevendo áudio...
          </div>
        )}
        {audioError && (
          <div role="alert" style={{ fontSize: "12px", color: "#ff8a80", padding: "2px 4px" }}>
            {audioError}
          </div>
        )}
        {attachedAudio && (
          <AudioPreview
            audio={attachedAudio}
            onRemove={() => setAttachedAudio(null)}
            isDark={isDark}
          />
        )}

        <div
          style={{
            ...styles.inputWrapper,
            backgroundColor: isDark ? "#0d2e1f" : "#ffffff",
            borderColor: isLoading
              ? isDark
                ? "#00e5ff44"
                : "#00c89644"
              : hasContent
                ? "#00e5ff55"
                : isDark
                  ? "#1a4a30"
                  : "#c0ddd4",
            boxShadow: isLoading
              ? `0 0 0 1px ${isDark ? "#00e5ff22" : "#00c89622"}, 0 0 20px ${isDark ? "rgba(0,229,255,0.15)" : "rgba(0,200,150,0.15)"}`
              : hasContent
                ? isDark
                  ? "0 0 0 1px #00e5ff22, inset 0 1px 3px rgba(0,0,0,0.2)"
                  : "0 0 0 1px #00e5ff33"
                : isDark
                  ? "inset 0 1px 3px rgba(0,0,0,0.2)"
                  : "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          {/* MENU FERRAMENTAS */}
          <div style={{ position: "relative", display: "flex", alignItems: "center", flexShrink: 0 }}>
            {showTools && (
              <>
                <div onClick={() => setShowTools(false)} style={{ position: "fixed", inset: 0, zIndex: 10 }} />
                <div style={{
                  position: "absolute",
                  bottom: "48px",
                  left: 0,
                  zIndex: 20,
                  backgroundColor: isDark ? "#0d2e1f" : "#ffffff",
                  border: `1px solid ${isDark ? "#1a5c3a" : "#b0ddd4"}`,
                  borderRadius: "12px",
                  padding: "6px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                  minWidth: "160px",
                }}>
                  {/* ANEXAR */}
                  <FileAttachment
                    onFileSelect={(files) => { addFiles(files); setShowTools(false); }}
                    isDark={isDark}
                    disabled={isLoading || !!attachedAudio || attachedFiles.length >= MAX_IMAGES}
                    showLabel={true}
                  />
                  <button type="button" onClick={() => { setShowDiagnostico(true); setShowTools(false); }}
                    style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px", borderRadius: "8px", cursor: "pointer", border: "none", background: "transparent", textAlign: "left", width: "100%" }}>
                    <span style={{ fontSize: "18px" }}>🩺</span>
                    <span style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
                      <span style={{ fontSize: "13px", color: isDark ? "#e0f5f0" : "#071a14" }}>Diagnóstico Quebra-Galho</span>
                      <span style={{ fontSize: "10px", color: isDark ? "#7aada0" : "#2a6b5a" }}>rotas de imagem e últimos erros</span>
                    </span>
                  </button>
                  {/* CAMERA */}
                  <div onClick={() => { if (!isLoading && attachedFiles.length < MAX_IMAGES && !attachedAudio) { setShowCamera(true); setShowTools(false); } }}
                    style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px", borderRadius: "8px", cursor: "pointer", opacity: isLoading || attachedFiles.length >= MAX_IMAGES || !!attachedAudio ? 0.4 : 1 }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = isDark ? "#143d2e" : "#f0faf7"}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}>
                    <span style={{ fontSize: "18px" }}>📷</span>
                    <span style={{ fontSize: "13px", color: isDark ? "#e0f5f0" : "#071a14" }}>Câmera</span>
                  </div>
                  {/* BASE DE CONHECIMENTO — TOGGLE */}
                  <div onClick={() => setUseRAG(v => !v)}
                    style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "8px 10px", borderRadius: "8px", cursor: "pointer", backgroundColor: useRAG ? (isDark ? "rgba(0,229,255,0.08)" : "rgba(0,200,150,0.08)") : "transparent" }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = isDark ? "#143d2e" : "#f0faf7"}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = useRAG ? (isDark ? "rgba(0,229,255,0.08)" : "rgba(0,200,150,0.08)") : "transparent"}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "16px" }}>🎓</span>
                      <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
                        <span style={{ fontSize: "12px", fontWeight: "600", color: isDark ? "#e0f5f0" : "#071a14" }}>Base de conhecimento</span>
                        <span style={{ fontSize: "10px", color: useRAG ? (isDark ? "#00e5ff" : "#007a55") : (isDark ? "#3d6b5e" : "#7aada0") }}>
                          {useRAG ? "Ativa — buscando nos documentos" : "Inativa — sem consultar documentos"}
                        </span>
                      </div>
                    </div>
                    {/* SWITCH */}
                    <div style={{
                      width: "36px", height: "20px", borderRadius: "10px", flexShrink: 0,
                      backgroundColor: useRAG ? (isDark ? "#00e5ff" : "#00c896") : (isDark ? "#1a4a30" : "#c0ddd4"),
                      position: "relative", transition: "background-color 0.25s ease", cursor: "pointer",
                    }}>
                      <div style={{
                        position: "absolute", top: "3px",
                        left: useRAG ? "19px" : "3px",
                        width: "14px", height: "14px", borderRadius: "50%",
                        backgroundColor: "white",
                        transition: "left 0.25s ease",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                      }} />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* SETA + MICROFONE */}
            <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
              <AudioRecorder
                onAudioReady={(a) => { setAttachedAudio(a); setAttachedFiles([]); }}
                onTranscriptReady={handleTranscriptReady}
                onTranscribingChange={setIsTranscribing}
                onError={setAudioError}
                isDark={isDark}
                disabled={isLoading || isTranscribing || attachedFiles.length > 0}
              />
              <button
                onClick={() => setShowTools(v => !v)}
                disabled={isLoading}
                title="Ferramentas"
                style={{
                  background: showTools ? (isDark ? "rgba(0,229,255,0.15)" : "rgba(0,200,150,0.15)") : "transparent",
                  border: "none",
                  cursor: isLoading ? "not-allowed" : "pointer",
                  padding: "2px 3px",
                  borderRadius: "6px",
                  fontSize: "10px",
                  color: useRAG ? (isDark ? "#00e5ff" : "#007a55") : (isDark ? "#7aada0" : "#2a6b5a"),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  transition: "all 0.2s",
                  transform: showTools ? "rotate(180deg)" : "rotate(0deg)",
                  fontWeight: "700",
                }}
              >
                ▲
              </button>
            </div>
          </div>



          {isLoading ? (
            <Heartbeat isDark={isDark} />
          ) : (
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                const imageFiles = Array.from(items)
                  .filter((item) => item.type.startsWith("image/"))
                  .map((item) => item.getAsFile())
                  .filter(Boolean);
                if (!imageFiles.length) return;
                e.preventDefault();
                Promise.all(
                  imageFiles.map(
                    (file, i) =>
                      new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onload = (ev) =>
                          resolve({
                            name: `imagem_colada_${i + 1}.png`,
                            type: file.type,
                            size: file.size,
                            icon: "🖼️",
                            data: ev.target.result,
                          });
                        reader.readAsDataURL(file);
                      })
                  )
                ).then(addFiles);
              }}
              placeholder={
                attachedAudio
                  ? "Adicione contexto ao audio..."
                  : attachedFiles.length > 0
                    ? "Pergunte sobre o arquivo..."
                    : "Digite sua mensagem..."
              }
              disabled={isLoading}
              rows={1}
              style={{
                ...styles.textarea,
                color: isDark ? "#e0f5f0" : "#071a14",
              }}
            />
          )}

          <button
            onClick={handleSend}
            disabled={isLoading || isTranscribing || !hasContent}
            className="hermes-send-btn"
            style={{
              ...styles.sendButton,
              background:
                isLoading || !hasContent
                  ? isDark
                    ? "#1a3a28"
                    : "#c0ddd4"
                  : "linear-gradient(135deg, #00e5ff 0%, #00c896 50%, #00e5aa 100%)",
              opacity: isLoading || !hasContent ? 0.5 : 1,
              cursor: isLoading || !hasContent ? "not-allowed" : "pointer",
              boxShadow: hasContent
                ? "0 2px 12px rgba(0,229,170,0.4), 0 0 20px rgba(0,229,255,0.2)"
                : "none",
              transform: hasContent ? "scale(1)" : "scale(0.95)",
            }}
            aria-label="Enviar mensagem"
          >
            {isLoading ? (
              <span style={{ fontSize: "14px" }}>⏳</span>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M14 8L2 2l2.5 6L2 14l12-6z"
                  fill="#071a14"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>

        <p style={{ ...styles.hint, color: isDark ? "#3d6b5e" : "#7aada0" }}>
          {isLoading
            ? "Hermes esta pensando..."
            : "Enter para enviar • Shift+Enter para nova linha"}
        </p>
      </div>
    </>
  );
};

const styles = {
  container: {
    padding: "12px 16px",
    paddingBottom: "calc(12px + env(safe-area-inset-bottom))",
    borderTop: "1px solid",
    flexShrink: 0,
    transition: "background-color 0.3s ease",
  },
  inputWrapper: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    border: "1px solid",
    borderRadius: "14px",
    padding: "8px 10px",
    transition: "all 0.3s ease",
    minHeight: "54px",
  },
  textarea: {
    flex: 1,
    backgroundColor: "transparent",
    border: "none",
    outline: "none",
    fontSize: "15px",
    lineHeight: "1.5",
    resize: "none",
    fontFamily: "inherit",
    transition: "color 0.3s ease",
    padding: "2px 4px",
  },
  sendButton: {
    border: "none",
    borderRadius: "10px",
    width: "38px",
    height: "38px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transition: "all 0.2s ease",
  },
  hint: {
    fontSize: "10px",
    marginTop: "6px",
    textAlign: "center",
    transition: "color 0.3s ease",
  },
  dropOverlay: {
    position: "fixed",
    inset: 0,
    zIndex: 999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "2px dashed #00e5ff",
    borderRadius: "12px",
    margin: "16px",
  },
  dropContent: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    pointerEvents: "none",
  },
  dropIcon: { fontSize: "48px" },
  dropText: { fontSize: "20px", fontWeight: "600" },
  dropHint: { fontSize: "13px", color: "#7aada0" },
};

export default ChatInput;






