import {
  getKnowledgeDocuments,
  getKnowledgeChunkRows,
  replaceKnowledgeChunks,
  saveKnowledgeChunkEmbedding,
} from "./database.js"
import { chunkText, findRelevantChunksComNota } from "./pdfService.js"

// Base de conhecimento profissional (RAG semântico).
//
// Desenho aprovado pelo Thiago em 2026-12-28:
// - documentos cortados em pedaços de ~1.000 caracteres, com sobreposição;
// - busca por significado (embeddings), não só por palavra igual;
// - só os melhores pedaços entram, com nota mínima de semelhança;
// - a fonte (nome do documento) vai junto para o modelo citar;
// - documentos antigos são recortados/indexados sozinhos na primeira busca,
//   sem apagar o conteúdo original guardado em knowledge_base.content;
// - se embeddings falharem, cai para a busca por palavras com poucos pedaços,
//   nunca quebra a conversa e nunca anexa contexto gigante.
//
// Provedor: o desenho aprovado era Google Gemini, mas hoje o servidor não tem
// chave Google/Gemini configurada. Como a chave da Cohere já existe no
// servidor, ela é o provedor principal por enquanto. Para trocar depois,
// basta configurar GEMINI_API_KEY (ou GOOGLE_API_KEY) e, se quiser forçar,
// EMBEDDING_PROVIDER=gemini. Nenhuma chave nova é inventada aqui.

const TAMANHO_PEDACO = 1000
const SOBREPOSICAO = 150
const MAX_PEDACOS_CONTEXTO = 5
const CANDIDATOS = 10
const LOTE_EMBEDDINGS = 96
const MAX_EMBEDDINGS_POR_BUSCA = 1024

const numeroEnv = (nome, padrao) => {
  const valor = Number(process.env[nome])
  return Number.isFinite(valor) ? valor : padrao
}

// Lê a configuração na hora do uso (não na importação), para a troca por
// variável de ambiente valer sem mudar código.
export const configuracaoEmbeddings = () => {
  const preferido = String(process.env.EMBEDDING_PROVIDER || "").trim().toLowerCase()
  const chaveCohere = process.env.COHERE_API_KEY?.trim()
  const chaveGemini = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim()

  const cohere = chaveCohere ? {
    provider: "cohere",
    apiKey: chaveCohere,
    model: process.env.COHERE_EMBEDDING_MODEL?.trim() || process.env.EMBEDDING_MODEL?.trim() || "embed-multilingual-v3.0",
    notaMinima: numeroEnv("EMBEDDING_MIN_SCORE", 0.25),
  } : null
  const gemini = chaveGemini ? {
    provider: "gemini",
    apiKey: chaveGemini,
    model: process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
    notaMinima: numeroEnv("EMBEDDING_MIN_SCORE", 0.45),
  } : null

  if (preferido === "gemini") return gemini || cohere
  if (preferido === "cohere") return cohere || gemini
  // Sem preferência explícita: Cohere primeiro porque a chave já está no
  // servidor; Gemini entra automaticamente se um dia for a única chave.
  return cohere || gemini
}

const vetorValido = (vetor) =>
  Array.isArray(vetor) && vetor.length > 0 && vetor.every(n => Number.isFinite(n))

const chamarJson = async (url, opcoes, timeoutMs) => {
  const resposta = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(timeoutMs) })
  if (!resposta.ok) {
    // Não inclui corpo da resposta no erro para não vazar detalhe de conta/chave.
    throw new Error(`Embeddings HTTP ${resposta.status}`)
  }
  return resposta.json()
}

// Gera embeddings de uma lista de textos. tipo: "documento" ou "pergunta".
export const gerarEmbeddings = async (textos, tipo = "documento", config = configuracaoEmbeddings()) => {
  if (!config) throw new Error("Nenhum provedor de embeddings configurado")
  const lista = textos.map(t => String(t || "").slice(0, 8000))
  if (!lista.length) return []

  if (config.provider === "cohere") {
    const dados = await chamarJson("https://api.cohere.com/v2/embed", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        texts: lista,
        input_type: tipo === "pergunta" ? "search_query" : "search_document",
        embedding_types: ["float"],
        truncate: "END",
      }),
    }, 30000)
    const vetores = dados?.embeddings?.float
    if (!Array.isArray(vetores) || vetores.length !== lista.length || !vetores.every(vetorValido)) {
      throw new Error("Resposta de embeddings da Cohere inválida")
    }
    return vetores
  }

  if (config.provider === "gemini") {
    const modelo = config.model.replace(/^models\//, "")
    const dados = await chamarJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:batchEmbedContents`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Chave no cabeçalho, nunca na URL (URL aparece em log com facilidade).
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify({
          requests: lista.map(text => ({
            model: `models/${modelo}`,
            content: { parts: [{ text }] },
            taskType: tipo === "pergunta" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
            outputDimensionality: 768,
          })),
        }),
      },
      30000,
    )
    const vetores = dados?.embeddings?.map(item => item?.values)
    if (!Array.isArray(vetores) || vetores.length !== lista.length || !vetores.every(vetorValido)) {
      throw new Error("Resposta de embeddings do Gemini inválida")
    }
    return vetores
  }

  throw new Error(`Provedor de embeddings desconhecido: ${config.provider}`)
}

export const similaridadeCosseno = (a, b) => {
  if (!vetorValido(a) || !vetorValido(b) || a.length !== b.length) return -1
  let produto = 0
  let normaA = 0
  let normaB = 0
  for (let i = 0; i < a.length; i++) {
    produto += a[i] * b[i]
    normaA += a[i] * a[i]
    normaB += b[i] * b[i]
  }
  if (!normaA || !normaB) return -1
  return produto / (Math.sqrt(normaA) * Math.sqrt(normaB))
}

// Migrações simultâneas do mesmo usuário compartilham a mesma promessa, para
// duas perguntas ao mesmo tempo não indexarem tudo em dobro.
const migracoesEmAndamento = new Map()

const indiceConfere = (linhas, documento, textosEsperados) =>
  linhas.length === textosEsperados.length &&
  linhas.every((linha, i) =>
    linha.chunk_index === i &&
    linha.filename === documento.filename &&
    linha.text === textosEsperados[i])

// Garante pedaços pequenos de todos os documentos e, se houver provedor,
// embeddings deles. Não apaga documento nenhum: só reconstrói o índice.
export const garantirIndiceBase = async (userId, config = configuracaoEmbeddings()) => {
  const documentos = getKnowledgeDocuments(userId)
  if (!documentos.length) return { documentos: 0, pedacos: 0, indexados: 0, provedor: config?.provider || null }

  let linhas = getKnowledgeChunkRows(userId)
  const porDocumento = new Map()
  for (const linha of linhas) {
    if (!porDocumento.has(linha.knowledge_id)) porDocumento.set(linha.knowledge_id, [])
    porDocumento.get(linha.knowledge_id).push(linha)
  }

  for (const documento of documentos) {
    const textos = chunkText(documento.content, TAMANHO_PEDACO, SOBREPOSICAO)
    const existentes = porDocumento.get(documento.id) || []
    if (!indiceConfere(existentes, documento, textos)) {
      replaceKnowledgeChunks(userId, documento, textos.map(text => ({ text })))
    }
  }

  linhas = getKnowledgeChunkRows(userId)
  let indexados = 0

  if (config) {
    const pendentes = linhas.filter(linha =>
      !vetorValido(linha.embedding) ||
      linha.embedding_provider !== config.provider ||
      linha.embedding_model !== config.model)
    const loteTotal = pendentes.slice(0, MAX_EMBEDDINGS_POR_BUSCA)

    for (let i = 0; i < loteTotal.length; i += LOTE_EMBEDDINGS) {
      const lote = loteTotal.slice(i, i + LOTE_EMBEDDINGS)
      const vetores = await gerarEmbeddings(lote.map(linha => linha.text), "documento", config)
      lote.forEach((linha, j) => {
        saveKnowledgeChunkEmbedding(linha.id, vetores[j], config.provider, config.model)
        linha.embedding = vetores[j]
        linha.embedding_provider = config.provider
        linha.embedding_model = config.model
        indexados++
      })
    }
  }

  return {
    documentos: documentos.length,
    pedacos: linhas.length,
    indexados,
    provedor: config?.provider || null,
    linhas,
  }
}

const garantirIndiceUmaVez = (userId, config) => {
  const chave = `${userId}:${config?.provider || "sem-provedor"}:${config?.model || ""}`
  if (!migracoesEmAndamento.has(chave)) {
    const promessa = garantirIndiceBase(userId, config)
      .finally(() => migracoesEmAndamento.delete(chave))
    migracoesEmAndamento.set(chave, promessa)
  }
  return migracoesEmAndamento.get(chave)
}

const limparNomeFonte = (nome) =>
  String(nome || "documento").replace(/[<>\r\n]+/g, " ").trim().slice(0, 160) || "documento"

// Monta o contexto que vai junto da pergunta, com fonte em cada pedaço e
// instrução explícita para o modelo citar a fonte quando usar a base.
export const montarContextoBase = (resultados) => {
  if (!resultados.length) return ""
  const trechos = resultados.map((resultado, i) =>
    `[Trecho ${i + 1} — Fonte: ${limparNomeFonte(resultado.filename)}]\n${resultado.text}`)
  return `<base_de_conhecimento>
Use os trechos abaixo somente se eles ajudarem a responder. Se usar algum trecho, termine a resposta com uma linha "Fonte: nome do documento" citando o(s) documento(s) usado(s), exatamente como aparece(m) em cada trecho. Se os trechos não responderem à pergunta, diga que não encontrou isso na base em vez de inventar.

${trechos.join("\n\n---\n\n")}
</base_de_conhecimento>`
}

/**
 * Busca na base do usuário. Retorna { contexto, resultados, modo }.
 * modo: "semantico" | "palavras" (reserva) | "vazio".
 * Nunca lança por falha de embeddings: degrada para palavras.
 */
export const buscarNaBase = async (userId, pergunta) => {
  const consulta = String(pergunta || "").trim() || "resuma"
  const config = configuracaoEmbeddings()

  let linhas = []
  try {
    const indice = await garantirIndiceUmaVez(userId, config)
    linhas = indice.linhas || getKnowledgeChunkRows(userId)
  } catch (erro) {
    // Migração/embeddings falharam (rede, limite, chave): tenta usar o que já
    // estiver indexado; se nem isso houver, a busca por palavras usa os
    // documentos recortados na hora, sem contexto gigante.
    console.warn("[Base] Índice semântico indisponível, usando reserva:", erro.message)
    try { linhas = getKnowledgeChunkRows(userId) } catch { linhas = [] }
    if (!linhas.length) {
      linhas = getKnowledgeDocuments(userId).flatMap(documento =>
        chunkText(documento.content, TAMANHO_PEDACO, SOBREPOSICAO).map((text, chunk_index) => ({
          knowledge_id: documento.id,
          filename: documento.filename,
          chunk_index,
          text,
          embedding: null,
        })))
    }
  }

  if (!linhas.length) return { contexto: "", resultados: [], modo: "vazio" }

  const indexadas = config
    ? linhas.filter(linha =>
        vetorValido(linha.embedding) &&
        linha.embedding_provider === config.provider &&
        linha.embedding_model === config.model)
    : []

  if (config && indexadas.length) {
    try {
      const [vetorPergunta] = await gerarEmbeddings([consulta], "pergunta", config)
      const candidatos = indexadas
        .map(linha => ({ ...linha, score: similaridadeCosseno(vetorPergunta, linha.embedding) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, CANDIDATOS)
      const resultados = candidatos
        .filter(item => item.score >= config.notaMinima)
        .slice(0, MAX_PEDACOS_CONTEXTO)
      return {
        contexto: montarContextoBase(resultados),
        resultados,
        modo: "semantico",
        provedor: config.provider,
      }
    } catch (erro) {
      console.warn("[Base] Busca semântica falhou, usando palavras:", erro.message)
    }
  }

  // Reserva segura: poucos pedaços pequenos, só com palavra da pergunta.
  const resultados = findRelevantChunksComNota(linhas, consulta, MAX_PEDACOS_CONTEXTO)
    .filter(item => item.score >= 0.2)
    .map(item => ({ ...item.chunk, score: item.score }))
  return {
    contexto: montarContextoBase(resultados),
    resultados,
    modo: resultados.length ? "palavras" : "vazio",
    provedor: config?.provider || null,
  }
}
