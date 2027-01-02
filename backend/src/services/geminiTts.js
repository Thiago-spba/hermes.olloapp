import { createHash } from "node:crypto"

// Botão Ouvir com voz de servidor (Gemini TTS), sem voz do aparelho.
// A chave já existe no servidor (GEMINI_API_KEY e nomes alternativos que o
// Hermes já usa); aqui só lemos o nome da variável, nunca expomos o valor.
// Modelo Flash-Lite: o indicado pela documentação para leitura em voz alta
// (read-aloud), rápido e econômico. Voz Sulafat (quente) lendo em português
// brasileiro natural; estilo curto e constante para não arrastar.

export const MODELO_TTS_PADRAO = "gemini-3.8-flash-lite-tts"
export const VOZ_TTS_PADRAO = "Sulafat"
export const ESTILO_TTS = "natural Brazilian Portuguese, warm and clear, conversational pace"
export const MAX_CARACTERES_VOZ = 8000
const MAX_PEDACO = 1600
// Trechos gerados ao mesmo tempo: resposta longa não espera um trecho por vez.
// Teto baixo para não estourar o limite de requisições simultâneas do provedor;
// se der limite (429) no paralelo, os trechos que falharam são refeitos em série.
export const CONCORRENCIA_PEDACOS_VOZ = 3
const SAMPLE_RATE = 24000
const TIMEOUT_MS = 60000
// Cache em memória do servidor, separado por usuário: ouvir a mesma resposta
// de novo não gasta cota outra vez. Só o áudio fica guardado (chave é hash),
// com teto de itens, bytes e tempo.
const CACHE_MAX_ITENS = 40
const CACHE_MAX_BYTES = 64 * 1024 * 1024
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
// Trava de uso por usuário (gerações novas, sem contar cache): protege a
// cota gratuita de cliques repetidos ou abuso.
const LIMITE_GERACOES_HORA = 60
const MAX_SIMULTANEAS_USUARIO = 2

const texto = (v) => (typeof v === "string" ? v.trim() : "")

export function chaveGemini(env = process.env) {
  return texto(env.GEMINI_API_KEY) || texto(env.GOOGLE_AI_API_KEY) || texto(env.GOOGLE_API_KEY)
}

export function configVozGemini(env = process.env) {
  const modeloBruto = texto(env.GEMINI_TTS_MODEL)
  const vozBruta = texto(env.GEMINI_TTS_VOICE)
  return {
    // Só nomes simples de modelo/voz vindos do .env; qualquer outra coisa
    // volta ao padrão em vez de montar pedido estranho para o provedor.
    modelo: /^[a-z0-9][a-z0-9._-]{2,80}$/i.test(modeloBruto) ? modeloBruto : MODELO_TTS_PADRAO,
    voz: /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(vozBruta) ? vozBruta : VOZ_TTS_PADRAO,
    variaveis: {
      GEMINI_API_KEY: Boolean(texto(env.GEMINI_API_KEY)),
      GOOGLE_AI_API_KEY: Boolean(texto(env.GOOGLE_AI_API_KEY)),
      GOOGLE_API_KEY: Boolean(texto(env.GOOGLE_API_KEY)),
      GEMINI_TTS_MODEL: Boolean(modeloBruto),
      GEMINI_TTS_VOICE: Boolean(vozBruta),
    },
  }
}

export function diagnosticoVozGemini(env = process.env) {
  const { modelo, voz, variaveis } = configVozGemini(env)
  return { configurado: Boolean(chaveGemini(env)), modelo, voz, variaveis }
}

// Limpa marcas que a voz leria de forma estranha, igual ao preparo da tela.
export function prepararTextoVoz(textoBruto) {
  return String(textoBruto || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/R\$\s*/g, "reais ")
    .replace(/(\d)\s*%/g, "$1 por cento")
    .replace(/\s*[→⇒]\s*/g, ", para ")
    .replace(/\s*[·×]\s*/g, " vezes ")
    .replace(/\s*÷\s*/g, " dividido por ")
    .replace(/\s*=\s*/g, " igual a ")
    .replace(/[#*_`~^<>[\]{}|]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

// Pedaços por frase/parágrafo: resposta longa vira chamadas paralelas e o PCM
// é juntado num WAV só, sem cortar palavra no meio.
export function dividirTextoVoz(textoLimpo, max = MAX_PEDACO) {
  const frases = String(textoLimpo || "").match(/[^.!?…\n]+[.!?…]+["”)]?\s*|[^.!?…\n]+(?:\n+|$)/g) || []
  const pedacos = []
  let atual = ""
  const empurrar = () => { if (atual.trim()) pedacos.push(atual.trim()); atual = "" }
  for (const fraseBruta of frases) {
    let frase = fraseBruta.trim()
    while (frase.length > max) {
      empurrar()
      const corte = Math.max(frase.lastIndexOf(", ", max), frase.lastIndexOf("; ", max), frase.lastIndexOf(" ", max))
      const fim = corte > 200 ? corte + 1 : max
      pedacos.push(frase.slice(0, fim).trim())
      frase = frase.slice(fim).trim()
    }
    if (!frase) continue
    if (atual && atual.length + 1 + frase.length > max) empurrar()
    atual = atual ? `${atual} ${frase}` : frase
  }
  empurrar()
  return pedacos
}

// PCM cru (16-bit mono 24 kHz) -> WAV tocável no celular.
export function pcmParaWav(pcm, sampleRate = SAMPLE_RATE) {
  const cabecalho = Buffer.alloc(44)
  cabecalho.write("RIFF", 0)
  cabecalho.writeUInt32LE(36 + pcm.length, 4)
  cabecalho.write("WAVE", 8)
  cabecalho.write("fmt ", 12)
  cabecalho.writeUInt32LE(16, 16)
  cabecalho.writeUInt16LE(1, 20) // PCM
  cabecalho.writeUInt16LE(1, 22) // mono
  cabecalho.writeUInt32LE(sampleRate, 24)
  cabecalho.writeUInt32LE(sampleRate * 2, 28)
  cabecalho.writeUInt16LE(2, 32)
  cabecalho.writeUInt16LE(16, 34)
  cabecalho.write("data", 36)
  cabecalho.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([cabecalho, pcm])
}

function erroVoz(codigo, status) {
  const e = new Error(codigo)
  e.code = codigo
  e.status = status
  return e
}

function extrairAudioBase64(json) {
  const passos = Array.isArray(json?.steps) ? json.steps : []
  for (let i = passos.length - 1; i >= 0; i -= 1) {
    const conteudos = Array.isArray(passos[i]?.content) ? passos[i].content : []
    for (let j = conteudos.length - 1; j >= 0; j -= 1) {
      const item = conteudos[j]
      if (item?.type === "audio" && typeof item.data === "string" && item.data) return item.data
    }
  }
  // Formato de conveniência de alguns SDKs/respostas.
  const direto = json?.output_audio?.data || json?.outputAudio?.data
  return typeof direto === "string" && direto ? direto : ""
}

async function gerarPedacoPcm(pedaco, { chave, modelo, voz, fetchImpl, timeoutMs }) {
  const controle = new AbortController()
  const timer = setTimeout(() => controle.abort(), timeoutMs)
  let resposta
  try {
    resposta = await fetchImpl("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
      signal: controle.signal,
      body: JSON.stringify({
        model: modelo,
        input: [{
          type: "user_input",
          content: [{
            type: "text",
            text: pedaco,
            annotations: [{ type: "speech_metadata", style: ESTILO_TTS }],
          }],
        }],
        // PCM cru para juntar pedaços sem cabeçalho no meio; o WAV é montado aqui.
        response_format: { type: "audio", mime_type: "audio/l16", sample_rate: SAMPLE_RATE },
        generation_config: { speech_config: [{ voice: voz }] },
      }),
    })
  } catch (e) {
    if (e?.name === "AbortError") throw erroVoz("TEMPO_LIMITE", 504)
    throw erroVoz("PROVEDOR", 502)
  } finally {
    clearTimeout(timer)
  }
  if (!resposta.ok) {
    // Nunca repassa corpo do provedor (pode trazer detalhe interno).
    if (resposta.status === 429) throw erroVoz("LIMITE", 429)
    if (resposta.status === 401 || resposta.status === 403) throw erroVoz("SEM_CHAVE", 503)
    throw erroVoz("PROVEDOR", 502)
  }
  let json
  try { json = await resposta.json() } catch { throw erroVoz("PROVEDOR", 502) }
  const base64 = extrairAudioBase64(json)
  if (!base64) throw erroVoz("PROVEDOR", 502)
  const pcm = Buffer.from(base64, "base64")
  if (pcm.length < 100) throw erroVoz("PROVEDOR", 502)
  return pcm
}

// Gera os trechos em paralelo (teto CONCORRENCIA_PEDACOS_VOZ), guardando cada
// PCM na sua posição para o WAV sair na ordem do texto mesmo se um trecho
// terminar antes do anterior. Se o provedor responder limite (429) no
// paralelo, só os trechos que falharam por limite são refeitos em série, um
// por vez; se a série também der limite, o erro LIMITE sobe como antes.
// Qualquer outro erro (chave, tempo, provedor) sobe sem nova tentativa.
async function gerarPedacosPcm(pedacos, opcoes) {
  const pcms = new Array(pedacos.length)
  const falhas = []
  let proximo = 0
  const trabalhador = async () => {
    while (proximo < pedacos.length) {
      const indice = proximo
      proximo += 1
      try {
        pcms[indice] = await gerarPedacoPcm(pedacos[indice], opcoes)
      } catch (e) {
        falhas.push({ indice, erro: e })
      }
    }
  }
  const trabalhadores = Math.min(CONCORRENCIA_PEDACOS_VOZ, pedacos.length)
  await Promise.all(Array.from({ length: trabalhadores }, () => trabalhador()))
  if (!falhas.length) return pcms
  const outraFalha = falhas.find((f) => f.erro?.code !== "LIMITE")
  if (outraFalha) throw outraFalha.erro
  // Um trecho só já foi em série: repetir não muda nada.
  if (pedacos.length === 1) throw falhas[0].erro
  falhas.sort((a, b) => a.indice - b.indice)
  for (const { indice } of falhas) {
    pcms[indice] = await gerarPedacoPcm(pedacos[indice], opcoes)
  }
  return pcms
}

const cache = new Map() // chaveHash -> { wav, bytes, expira }
let cacheBytes = 0
const emAndamento = new Map() // chaveHash -> Promise (clique duplo não gera duas vezes)
const geracoesPorUsuario = new Map() // uid -> [timestamps]
const simultaneasPorUsuario = new Map()

function lerCache(chaveHash, agora) {
  const item = cache.get(chaveHash)
  if (!item) return null
  if (item.expira <= agora) {
    cache.delete(chaveHash)
    cacheBytes -= item.bytes
    return null
  }
  // Renova a posição (uso recente fica).
  cache.delete(chaveHash)
  cache.set(chaveHash, item)
  return item.wav
}

function guardarCache(chaveHash, wav, agora) {
  const anterior = cache.get(chaveHash)
  if (anterior) { cache.delete(chaveHash); cacheBytes -= anterior.bytes }
  cache.set(chaveHash, { wav, bytes: wav.length, expira: agora + CACHE_TTL_MS })
  cacheBytes += wav.length
  while (cache.size > CACHE_MAX_ITENS || cacheBytes > CACHE_MAX_BYTES) {
    const [maisAntiga, item] = cache.entries().next().value
    cache.delete(maisAntiga)
    cacheBytes -= item.bytes
  }
}

export async function gerarAudioVoz(textoBruto, {
  usuarioId = "anonimo",
  env = process.env,
  fetchImpl = globalThis.fetch,
  agora = Date.now(),
  timeoutMs = TIMEOUT_MS,
} = {}) {
  const textoLimpo = prepararTextoVoz(textoBruto)
  if (!textoLimpo) throw erroVoz("SEM_TEXTO", 400)
  if (textoLimpo.length > MAX_CARACTERES_VOZ) throw erroVoz("TEXTO_LONGO", 413)
  const chave = chaveGemini(env)
  if (!chave) throw erroVoz("SEM_CHAVE", 503)
  const { modelo, voz } = configVozGemini(env)

  const chaveHash = createHash("sha256")
    .update(`${usuarioId}\n${modelo}\n${voz}\n${ESTILO_TTS}\n${textoLimpo}`)
    .digest("hex")
  const guardado = lerCache(chaveHash, agora)
  if (guardado) return { wav: guardado, cache: true, modelo, voz }
  if (emAndamento.has(chaveHash)) {
    const wav = await emAndamento.get(chaveHash)
    return { wav, cache: true, modelo, voz }
  }

  const recentes = (geracoesPorUsuario.get(usuarioId) || []).filter((t) => agora - t < 60 * 60 * 1000)
  if (recentes.length >= LIMITE_GERACOES_HORA) throw erroVoz("LIMITE_USO", 429)
  if ((simultaneasPorUsuario.get(usuarioId) || 0) >= MAX_SIMULTANEAS_USUARIO) throw erroVoz("LIMITE_USO", 429)

  const tarefa = (async () => {
    recentes.push(agora)
    geracoesPorUsuario.set(usuarioId, recentes)
    simultaneasPorUsuario.set(usuarioId, (simultaneasPorUsuario.get(usuarioId) || 0) + 1)
    try {
      const pedacos = dividirTextoVoz(textoLimpo)
      const pcms = await gerarPedacosPcm(pedacos, { chave, modelo, voz, fetchImpl, timeoutMs })
      const wav = pcmParaWav(Buffer.concat(pcms))
      guardarCache(chaveHash, wav, agora)
      return wav
    } finally {
      simultaneasPorUsuario.set(usuarioId, Math.max(0, (simultaneasPorUsuario.get(usuarioId) || 1) - 1))
      emAndamento.delete(chaveHash)
    }
  })()
  emAndamento.set(chaveHash, tarefa)
  const wav = await tarefa
  return { wav, cache: false, modelo, voz }
}

// Só para teste: limpa cache/limites em memória.
export function limparEstadoVoz() {
  cache.clear()
  cacheBytes = 0
  emAndamento.clear()
  geracoesPorUsuario.clear()
  simultaneasPorUsuario.clear()
}
