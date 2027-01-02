import { auth } from "./firebase"
import { onAuthStateChanged } from "firebase/auth"

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001"

const getToken = () => {
  return new Promise((resolve) => {
    if (auth.currentUser) {
      auth.currentUser.getIdToken(false).then(resolve).catch(() => resolve(null))
      return
    }
    const timeout = setTimeout(() => { unsub(); resolve(null) }, 8000)
    const unsub = onAuthStateChanged(auth, (user) => {
      clearTimeout(timeout)
      unsub()
      if (user) user.getIdToken(false).then(resolve).catch(() => resolve(null))
      else resolve(null)
    })
  })
}

const authHeaders = async (json = false) => {
  const token = await getToken()
  const headers = {}
  if (json) headers["Content-Type"] = "application/json"
  if (token) headers["Authorization"] = `Bearer ${token}`
  return headers
}

export const sendMessage = async (message, history = [], images = [], onToken = null, audio = null, audioMime = null, modelKey = "auto", studyMode = false, useRAG = false, projectContext = "", humanizeMode = "off", aulaMode = false, ajudanteMode = false, anonymous = false) => {
  const headers = await authHeaders(true)
  const response = await fetch(`${API_URL}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: message || "",
      history: history || [],
      ...(images && images.length && { images }),
      ...(audio && { audio }),
      ...(audioMime && { audioMime }),
      modelKey,
      studyMode: studyMode || false,
      useRAG: useRAG || false,
      humanize: humanizeMode !== "off",
      humanizeMode,
      aulaMode: aulaMode || false,
      ajudanteMode: ajudanteMode || false,
      anonymous: anonymous === true,
      ...(projectContext && { projectContext }),
    }),
  })

  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || `Erro ${response.status}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let fullResponse = ""
  // Buffer entre pedacos: um pedaco do streaming pode chegar cortado no meio de
  // uma linha "data: {...}". Antes, essa linha incompleta falhava no JSON.parse e
  // era descartada em silencio, e o resto dela chegava no pedaco seguinte sem o
  // prefixo "data: " e tambem era filtrado fora -- resultado: letras e palavras
  // desapareciam do texto (e com elas pares de **, linhas e tabelas quebravam).
  // Agora so processamos linhas completas e guardamos o resto para o proximo pedaco.
  let buffer = ""

  const handleLine = (line) => {
    if (!line.startsWith("data: ")) return
    let json
    try {
      json = JSON.parse(line.slice(6))
    } catch {
      return
    }
    if (json.error) throw new Error(json.error)
    if (json.token) {
      fullResponse += json.token
      if (onToken) onToken(json.token, false, null)
    }
    if (json.done && json.modelKey && onToken) {
      onToken("", true, json.modelKey)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) handleLine(line)
  }
  // ultimo pedaco: se o fluxo terminou sem o \n final, a linha ainda esta no buffer
  buffer += decoder.decode()
  if (buffer) {
    for (const line of buffer.split("\n")) handleLine(line)
    buffer = ""
  }

  return fullResponse
}

// Ajudante: grade de aulas do proprio usuario (o servidor usa o uid do login)
export const getGrade = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/chat/grade`, { headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

export const saveGrade = async (grade) => {
  const headers = await authHeaders(true)
  const response = await fetch(`${API_URL}/api/chat/grade`, { method: "PUT", headers, body: JSON.stringify({ grade }) })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

// Perfil: como o usuario quer ser atendido (questionario), sempre do proprio login
export const getPerfil = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/chat/perfil`, { headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

export const savePerfil = async (perfil) => {
  const headers = await authHeaders(true)
  const response = await fetch(`${API_URL}/api/chat/perfil`, { method: "PUT", headers, body: JSON.stringify({ perfil }) })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

export const deletePerfil = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/chat/perfil`, { method: "DELETE", headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

export const uploadPDF = async (file) => {
  const headers = await authHeaders(false)
  const formData = new FormData()
  formData.append("file", file)
  const response = await fetch(`${API_URL}/api/knowledge`, {
    method: "POST", headers, body: formData,
  })
  if (!response.ok) throw new Error((await response.json()).error || `Erro ${response.status}`)
  return response.json()
}

export const checkHealth = async () => {
  try {
    const response = await fetch(`${API_URL}/api/health`, {
      signal: AbortSignal.timeout(5000),
    })
    return response.ok
  } catch {
    return false
  }
}

export const MODELS = {
  "thiago-analiza":      { name: "🔎 Thiago Analiza",      provider: "cohere",    free: true },
  "thiago-jr":           { name: "⚙️ Thiago Jr",           provider: "groq",      free: true },
  "thiago-senior":       { name: "🧠 Thiago Sênior",       provider: "groq",      free: true },
  "thiago-doutor":       { name: "🎓 Thiago Doutor",       provider: "anthropic", free: false },
  "thiago-especialista": { name: "🔬 Thiago Especialista", provider: "anthropic", free: false },
  "thiago-supremo":      { name: "👑 Thiago Supremo",      provider: "anthropic", free: false },
  "thiago-quebra-galho": { name: "🛠️ Quebra-Galho",        provider: "livre",     free: true },
}

// --- BASE DE CONHECIMENTO ---
export const uploadKnowledge = async (files) => {
  const headers = await authHeaders(false)
  const results = { uploaded: [], errors: [] }
  for (const file of files) {
    try {
      const formData = new FormData()
      formData.append("file", file)
      const response = await fetch(`${API_URL}/api/knowledge`, { method: "POST", headers, body: formData })
      if (!response.ok) throw new Error("Erro ao fazer upload")
      results.uploaded.push(file.name)
    } catch { results.errors.push(file.name) }
  }
  return results
}

export const saveTextKnowledge = async (title, text) => {
  const headers = await authHeaders(true)
  const response = await fetch(`${API_URL}/api/knowledge/text`, {
    method: "POST", headers,
    body: JSON.stringify({ title, text })
  })
  if (!response.ok) throw new Error("Erro ao salvar texto")
  return response.json()
}

export const listKnowledge = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/knowledge`, { method: "GET", headers })
  if (!response.ok) throw new Error("Erro ao listar")
  const data = await response.json()
  return { files: Array.isArray(data) ? data.map(f => ({ ...f, filetype: f.filetype || (f.filename?.endsWith(".pdf") ? "pdf" : "txt") })) : [] }
}

export const deleteKnowledge = async (id) => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/knowledge/${id}`, { method: "DELETE", headers })
  if (!response.ok) throw new Error("Erro ao deletar")
  return response.json()
}

export const clearKnowledge = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/knowledge/clear`, { method: "DELETE", headers })
  if (!response.ok) throw new Error("Erro ao limpar")
  return response.json()
}

export const getKnowledgeContent = async (id) => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/knowledge/${id}/content`, { method: 'GET', headers })
  if (!response.ok) throw new Error('Erro ao buscar conteudo')
  return response.json()
}

export const updateKnowledge = async (id, title, content) => {
  const headers = await authHeaders(true)
  const response = await fetch(`${API_URL}/api/knowledge/${id}`, {
    method: 'PUT', headers,
    body: JSON.stringify({ title, content })
  })
  if (!response.ok) throw new Error('Erro ao atualizar')
  return response.json()
}

export const extractPdfText = async (file) => {
  const headers = await authHeaders(false)
  const formData = new FormData()
  formData.append("pdf", file)
  const response = await fetch(`${API_URL}/api/extract-pdf`, { method: "POST", headers, body: formData })
  if (!response.ok) throw new Error("Erro ao extrair PDF")
  const data = await response.json()
  return data.text || ""
}
// Titulo-resumo da conversa (assunto, nao as primeiras palavras).
// Qualquer falha devolve null e o titulo automatico local e mantido.
export const gerarTituloResumo = async (pergunta, resposta) => {
  try {
    const headers = await authHeaders(true)
    const response = await fetch(`${API_URL}/api/titulo`, {
      method: "POST",
      headers,
      body: JSON.stringify({ pergunta: pergunta || "", resposta: resposta || "" }),
    })
    if (!response.ok) return null
    const json = await response.json().catch(() => ({}))
    return typeof json.titulo === "string" && json.titulo.trim() ? json.titulo.trim() : null
  } catch {
    return null
  }
}

export const transcribeAudio = async (audio, audioMime = "audio/wav") => {
  const headers = await authHeaders(true)
  let response
  try {
    response = await fetch(`${API_URL}/api/transcribe`, {
      method: "POST",
      headers,
      body: JSON.stringify({ audio, audioMime }),
      signal: AbortSignal.timeout(75000),
    })
  } catch (err) {
    const erro = new Error("Falha de conexão ao transcrever.")
    erro.code = err?.name === "TimeoutError" ? "TEMPO_LIMITE" : "REDE"
    throw erro
  }
  if (!response.ok) {
    const corpo = await response.json().catch(() => ({}))
    const erro = new Error(corpo.error || `Erro ${response.status}`)
    erro.code = corpo.code || ""
    erro.status = response.status
    throw erro
  }
  const data = await response.json()
  return typeof data.text === "string" ? data.text.trim() : ""
}

// Ouvir: áudio gerado no servidor (Gemini TTS pt-BR), devolve o WAV.
// Erro vem com código claro para a tela avisar; sem voz do aparelho.
export const gerarAudioVoz = async (texto, signal) => {
  const headers = await authHeaders(true)
  let response
  try {
    response = await fetch(`${API_URL}/api/voz`, {
      method: "POST",
      headers,
      body: JSON.stringify({ texto: texto || "" }),
      signal: signal || AbortSignal.timeout(120000),
    })
  } catch (err) {
    if (err?.name === "AbortError") throw err
    const erro = new Error("Falha de conexão ao gerar a voz.")
    erro.code = err?.name === "TimeoutError" ? "TEMPO_LIMITE" : "REDE"
    throw erro
  }
  if (!response.ok) {
    const corpo = await response.json().catch(() => ({}))
    const erro = new Error(corpo.error || `Erro ${response.status}`)
    erro.code = corpo.code || ""
    erro.status = response.status
    throw erro
  }
  return response.blob()
}

export const getDiagnosticoQuebraGalho = async () => {
  const headers = await authHeaders(false)
  const response = await fetch(`${API_URL}/api/diagnostico/quebra-galho`, { headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}

// Agenda de compromissos do proprio usuario
const agendaReq = async (path, opts = {}) => {
  const headers = await authHeaders(Boolean(opts.body))
  const response = await fetch(`${API_URL}/api/agenda${path}`, { ...opts, headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}
export const listarAgenda = () => agendaReq("")
export const criarCompromisso = (c) => agendaReq("", { method: "POST", body: JSON.stringify(c) })
export const editarCompromisso = (id, c) => agendaReq(`/${id}`, { method: "PUT", body: JSON.stringify(c) })
export const acaoCompromisso = (id, acao) => agendaReq(`/${id}/acao`, { method: "POST", body: JSON.stringify({ acao }) })
export const excluirCompromisso = (id) => agendaReq(`/${id}`, { method: "DELETE" })

// Minha grade: foto/PDF/texto direto, devolve texto para conferir antes de salvar
export const lerGradeArquivo = async (file) => {
  const headers = await authHeaders(false)
  const formData = new FormData()
  formData.append("arquivo", file)
  const response = await fetch(`${API_URL}/api/chat/grade/arquivo`, { method: "POST", headers, body: formData })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}


// Push da agenda neste aparelho (app fechado/outra tela)
export const configPush = () => agendaReqPush("/config")
const agendaReqPush = async (path, opts = {}) => {
  const headers = await authHeaders(Boolean(opts.body))
  const response = await fetch(`${API_URL}/api/push${path}`, { ...opts, headers })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Erro ${response.status}`)
  return response.json()
}
export const salvarAssinaturaPush = (sub) => agendaReqPush("/assinatura", { method: "POST", body: JSON.stringify(sub) })
export const removerAssinaturaPush = (endpoint) => agendaReqPush("/assinatura", { method: "DELETE", body: JSON.stringify({ endpoint }) })
