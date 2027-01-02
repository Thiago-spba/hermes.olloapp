import { useState, useRef, useEffect } from "react";
import { transcribeAudio } from "../services/api";
import { avisarHermes } from "../utils/avisos";
import { deveUsarReconhecimentoNavegador, mensagemErroTranscricao } from "../utils/transcription";

const AudioRecorder = ({ onAudioReady, onTranscriptReady, onTranscribingChange, onError, isDark, disabled }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  const durationRef = useRef(0);
  const recognitionRef = useRef(null);
  const browserTranscriptRef = useRef("");
  const recognitionActiveRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current?.state === "recording")
        mediaRecorderRef.current.stop();
      recognitionActiveRef.current = false;
      try { recognitionRef.current?.stop(); } catch { /* ja parado */ }
      if (streamRef.current)
        streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const formatDuration = (s) => {
    const m = Math.floor(s / 60)
      .toString()
      .padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return m + ":" + sec;
  };

  // Converte para WAV mono 16 kHz: audio longo nao estoura o limite do
  // endpoint como acontecia com 48 kHz estereo (~20 s). Mistura os canais
  // e reamostra por interpolacao simples, suficiente para fala.
  const audioBufferToWav = (buffer) => {
    const sampleRate = 16000;
    const duracao = buffer.length / buffer.sampleRate;
    const total = Math.max(1, Math.floor(duracao * sampleRate));
    const mono = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const pos = (i / sampleRate) * buffer.sampleRate;
      const idx = Math.min(buffer.length - 1, Math.floor(pos));
      const frac = pos - idx;
      let soma = 0;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const canal = buffer.getChannelData(ch);
        const a = canal[idx] || 0;
        const b = canal[Math.min(buffer.length - 1, idx + 1)] || a;
        soma += a + (b - a) * frac;
      }
      mono[i] = soma / Math.max(1, buffer.numberOfChannels);
    }
    const dataSize = total * 2;
    const arrayBuffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(arrayBuffer);
    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);
    for (let i = 0; i < total; i++) {
      const sample = Math.max(-1, Math.min(1, mono[i]));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
    }
    return arrayBuffer;
  };

  const convertToWav = async (blob) => {
    const arrayBuffer = await blob.arrayBuffer();
    const audioCtx = new AudioContext();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const wavBuffer = audioBufferToWav(audioBuffer);
    await audioCtx.close();
    return new Blob([wavBuffer], { type: "audio/wav" });
  };

  const startBrowserTranscription = () => {
    browserTranscriptRef.current = "";
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    // Celular: reconhecimento + gravador disputam o microfone e a gravacao
    // sai muda. La quem transcreve e o servidor, do arquivo gravado.
    if (!deveUsarReconhecimentoNavegador(navigator.userAgent, Boolean(Recognition))) return;
    try {
      const recognition = new Recognition();
      recognition.lang = "pt-BR";
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            const text = event.results[i][0]?.transcript?.trim();
            if (text) browserTranscriptRef.current = `${browserTranscriptRef.current} ${text}`.trim();
          }
        }
      };
      recognition.onerror = () => { /* Groq/áudio atual são a reserva */ };
      recognition.onend = () => {
        if (!recognitionActiveRef.current) return;
        try { recognition.start(); } catch { /* reserva no fim da gravação */ }
      };
      recognitionRef.current = recognition;
      recognitionActiveRef.current = true;
      recognition.start();
    } catch {
      recognitionActiveRef.current = false;
      recognitionRef.current = null;
    }
  };

  const stopBrowserTranscription = async () => {
    recognitionActiveRef.current = false;
    try { recognitionRef.current?.stop(); } catch { /* ja parado */ }
    recognitionRef.current = null;
    // Pequena espera para o navegador entregar o último trecho final.
    await new Promise((resolve) => setTimeout(resolve, 350));
    return browserTranscriptRef.current.trim();
  };

  const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const recordedDuration = durationRef.current;
        try {
          const blob = new Blob(chunksRef.current, { type: mimeType });
          if (blob.size < 1000) {
            await stopBrowserTranscription();
            onError?.("A gravação ficou vazia. Toque no microfone e fale de novo.");
            return;
          }
          const original = {
            data: await readAsDataUrl(blob),
            type: mimeType,
            duration: recordedDuration,
            name: "gravacao_" + Date.now() + (mimeType.includes("mp4") ? ".m4a" : ".webm"),
          };

          // 1) Desktop: navegador, grátis. Se deu texto, ele vai editável ao
          // campo e o áudio NÃO é anexado, para não transcrever em dobro.
          const browserText = await stopBrowserTranscription();
          if (browserText && onTranscriptReady) {
            onTranscriptReady(browserText);
            return;
          }

          // 2) Servidor (Groq): primeiro o arquivo original gravado
          // (WebM/M4A, pequeno e sem conversão). Se falhar, converte para
          // WAV 16 kHz e tenta de novo antes de desistir.
          if (onTranscriptReady) {
            onTranscribingChange?.(true);
            let ultimoErro = null;
            const tentativas = [original];
            try {
              const wavBlob = await convertToWav(blob);
              tentativas.push({
                data: await readAsDataUrl(wavBlob),
                type: "audio/wav",
                duration: recordedDuration,
                name: "gravacao_" + Date.now() + ".wav",
              });
            } catch (err) {
              console.error("Erro ao converter audio para WAV:", err);
            }
            try {
              for (const tentativa of tentativas) {
                try {
                  const base64 = tentativa.data.includes(",") ? tentativa.data.split(",")[1] : tentativa.data;
                  const texto = await transcribeAudio(base64, tentativa.type);
                  if (texto) {
                    onTranscriptReady(texto);
                    return;
                  }
                  ultimoErro = Object.assign(new Error("transcricao vazia"), { code: "SEM_FALA" });
                } catch (err) {
                  ultimoErro = err;
                  console.error("Transcricao falhou nesta tentativa:", err?.code || err?.status || err?.message);
                }
              }
            } finally {
              onTranscribingChange?.(false);
            }
            onError?.(mensagemErroTranscricao(ultimoErro));
          }

          // 3) Reserva: áudio guardado para "Transcrever de novo", marcado
          // para nunca ser enviado sozinho como mensagem vazia.
          onAudioReady({ ...original, transcriptionFailed: true });
        } finally {
          recognitionActiveRef.current = false;
          try { recognitionRef.current?.stop(); } catch { /* ja parado */ }
          stream.getTracks().forEach((t) => t.stop());
          durationRef.current = 0;
          setDuration(0);
        }
      };

      mediaRecorderRef.current = mediaRecorder;
      durationRef.current = 0;
      setDuration(0);
      mediaRecorder.start(250);
      startBrowserTranscription();
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setDuration((prev) => {
          if (prev >= 300) {
            stopRecording();
            return prev;
          }
          durationRef.current = prev + 1;
          return prev + 1;
        });
      }, 1000);
    } catch (error) {
      const msg = error.name === "NotAllowedError"
        ? "Permissão de microfone negada. Libere o microfone no navegador ou anexe um arquivo de áudio."
        : "Não consegui gravar: " + error.message;
      if (onError) onError(msg); else avisarHermes({ titulo: "Microfone", texto: msg, perigo: true });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === "recording")
      mediaRecorderRef.current.stop();
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRecording(false);
  };

  const handleClick = () => {
    if (disabled) return;
    if (isRecording) stopRecording();
    else startRecording();
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled}
      style={{
        border: "none",
        borderRadius: "8px",
        fontSize: "18px",
        padding: "4px 6px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "all 0.2s ease",
        flexShrink: 0,
        height: "28px",
        minWidth: isRecording ? "64px" : "28px",
        backgroundColor: isRecording ? "#ff4455" : "transparent",
        color: isRecording ? "#ffffff" : isDark ? "#7aada0" : "#2a6b5a",
        opacity: disabled ? 0.4 : 1,
        cursor: disabled ? "not-allowed" : "pointer",
        boxShadow: isRecording ? "0 0 10px rgba(255,68,85,0.5)" : "none",
      }}
      aria-label={isRecording ? "Parar" : "Gravar"}
    >
      {isRecording ? (
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            fontSize: "11px",
            fontWeight: "600",
            fontFamily: "monospace",
          }}
        >
          <span style={{ fontSize: "8px", color: "#fff" }}>●</span>
          {formatDuration(duration)}
        </span>
      ) : (
        "🎤"
      )}
    </button>
  );
};

export default AudioRecorder;
