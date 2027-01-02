import { Router } from "express"
import auth from "../middleware/auth.js"
import { validateChat } from "../middleware/sanitize.js"
import { chatStream, extractMemoryFacts, normalizeStyle, MARCADOR_ESCOLHER_IA, VIA_RE } from "../services/ollama.js"
import { transcribeAudio } from "../services/whisper.js"
import { saveMessage, getMemoryAsText, saveMemory, getMemory, getHistory, clearHistory, getGrade, saveGrade, getPerfil, savePerfil, deletePerfil } from "../services/database.js"
import { buscarNaBase } from "../services/baseConhecimento.js"
import multer from "multer"
import { extractPdfText } from "../services/pdfService.js"

const router = Router()

// Ajudante: monta o contexto (data de hoje + grade DO USUARIO logado) que vai junto da pergunta
const montarContextoAjudante = (userId) => {
  const agora = new Date()
  const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long" }).format(agora)
  const data = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(agora)
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(agora)
  const { grade } = getGrade(userId)
  const gradeTxt = grade && grade.trim()
    ? grade.trim()
    : "(nenhuma grade cadastrada ainda)"
  return `<ajudante>
Voce e o AJUDANTE, assistente pessoal da vida escolar do usuario. Hoje e ${dia}, ${data}, ${hora} (horario de Sao Paulo).
GRADE SEMANAL CADASTRADA DESTE USUARIO:
${gradeTxt}

REGRAS DO AJUDANTE:
- Para "o que tenho hoje/amanha/na quarta" responda SO com o que esta na grade, para o dia certo, em lista curta por horario. Nao invente aulas, salas ou horarios.
- Se nao houver grade cadastrada, diga em uma frase que ainda nao tem grade e que o usuario pode anexar uma foto, PDF ou texto da grade aqui, ou abrir Menu > Ajudante > Minha grade.
- Se o usuario anexar a grade (foto, PDF ou texto) ou pedir para organiza-la: transcreva em uma tabela limpa por dia da semana e horario, sem inventar nada, e termine dizendo que ele pode tocar em "Salvar como minha grade" abaixo da resposta.
- Ao ler foto ou print: se algum horario, turma ou materia estiver ilegivel ou duvidoso, escreva [?] no lugar e liste no fim, em uma linha, o que precisa ser conferido. Nunca chute. Confira se cada dia tem os horarios na ordem certa.
- Se o usuario trouxer uma alteracao (ex.: troca de aula, falta de professor, recado da coordenacao), diga claramente como fica o dia afetado, sem alterar a grade salva, a menos que ele peca para atualizar.
- Responda curto e em linguagem simples.
</ajudante>`
}

router.post("/", auth, validateChat, async (req, res) => {
  try {
    const { message, images, audio, audioMime, modelKey, history: frontendHistory, studyMode, useRAG, projectContext, humanize, humanizeMode, aulaMode, ajudanteMode, anonymous } = req.body
    const anonimo = anonymous === true
    const userId = req.user.id
    let finalMessage = message || ""
    let messageForHistory = message || ""

    if (!anonimo && finalMessage.startsWith("/lembrar ")) {
      const fact = finalMessage.slice(9).trim()
      const [key, ...rest] = fact.split(":")
      if (key && rest.length) {
        saveMemory(userId, key.trim(), rest.join(":").trim())
        res.setHeader("Content-Type", "text/event-stream")
        res.setHeader("Cache-Control", "no-cache")
        res.flushHeaders()
        res.write(`data: ${JSON.stringify({ token: "Memoria salva!" })}

`)
        res.write(`data: ${JSON.stringify({ done: true })}

`)
        res.end()
        return
      }
    }

    if (audio) {
      try {
        const transcribed = await transcribeAudio(audio, audioMime || "audio/webm")
        if (transcribed) {
          finalMessage = `${finalMessage} ${transcribed}`.trim()
          messageForHistory = finalMessage
        } else if (!finalMessage) {
          finalMessage = "[Nao consegui transcrever o audio enviado. Avise isso de forma curta e peca para gravar de novo ou escrever a pergunta.]"
          messageForHistory = "[Audio enviado - transcricao falhou]"
        }
      } catch (whisperError) {
        console.error("Whisper ERRO:", whisperError.message)
        if (!finalMessage) {
          finalMessage = "[Nao consegui transcrever o audio enviado. Avise isso de forma curta e peca para gravar de novo ou escrever a pergunta.]"
          messageForHistory = "[Audio enviado - transcricao falhou]"
        }
      }
    }

    const imageList = Array.isArray(images) ? images.slice(0, 5) : []
    const ehQuebraGalho = modelKey === "thiago-quebra-galho"
    // Privacidade do Quebra-Galho: ele recebe so a conversa digitada.
    // Base, projeto e grade do ajudante nao acompanham a pergunta.
    const usarBase = Boolean(useRAG) && !ehQuebraGalho && !anonimo
    const contextoProjeto = ehQuebraGalho || anonimo ? "" : projectContext
    const usarAjudante = Boolean(ajudanteMode) && !ehQuebraGalho && !anonimo
    // Compatibilidade: clientes antigos mandam so humanize=true (= gratuito).
    const modoHumanizar = ["free", "same"].includes(humanizeMode)
      ? humanizeMode
      : (humanize ? "free" : "off")
    const usarHumanizar = modoHumanizar !== "off" && !ehQuebraGalho && !anonimo

    // Base de conhecimento SÓ quando o botão estiver ligado (useRAG).
    // Antes ela entrava em toda pergunta com 8 pedaços grandes, mesmo
    // desligada, e fazia o modelo gratuito recusar pelo tamanho.
    if (!imageList.length && usarBase) {
      const query = finalMessage || "resuma"
      const { contexto } = await buscarNaBase(userId, query)
      if (contexto) finalMessage = `${query}\n\n${contexto}`
    }

    if (contextoProjeto && contextoProjeto.trim()) {
      finalMessage = `${finalMessage}\n\n<projeto_ativo>${contextoProjeto}</projeto_ativo>`
    }

    if (usarAjudante && !aulaMode) {
      finalMessage = `${finalMessage}\n\n${montarContextoAjudante(userId)}`
    }

    const memory = ehQuebraGalho || anonimo ? null : getMemoryAsText(userId)
    const perfil = anonimo ? null : getPerfil(userId)

    if (!anonimo && finalMessage) saveMessage(userId, "user", messageForHistory || "[Audio enviado]")

    const sessionHistory = Array.isArray(frontendHistory)
      ? frontendHistory
          .filter(m => m && m.content && (m.role === "user" || m.role === "assistant"))
          .map(m => ({
            role: m.role,
            content: typeof m.content === "string" ? m.content :
              Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" :
              String(m.content || "")
          }))
      : []

    res.setHeader("Content-Type", "text/event-stream")
    res.setHeader("Cache-Control", "no-cache")
    res.setHeader("Connection", "keep-alive")
    res.flushHeaders()

    // ── FASE 1: acumula resposta bruta do modelo primário (sem enviar ao frontend) ──
    let fullResponse = ""
    // Marca (so em memoria, nunca salva) se esta e a primeira resposta da conversa
    const perfilDaVez = perfil ? { ...perfil, primeiraResposta: sessionHistory.length === 0 } : perfil

    if (usarHumanizar && !aulaMode) {
      // FASE 1: acumula resposta bruta do modelo primario (sem enviar ao frontend)
      for await (const token of chatStream(finalMessage, sessionHistory, imageList, modelKey || "auto", memory, studyMode || false, aulaMode || false, perfilDaVez)) {
        fullResponse += token
      }

      // O aviso "escolher outra IA" nao passa pelo humanizador: tira antes e poe de volta no fim
      const temAviso = fullResponse.includes(MARCADOR_ESCOLHER_IA)
      if (temAviso) fullResponse = fullResponse.split(MARCADOR_ESCOLHER_IA).join("").trimEnd()
      // o rotulo "via modelo" tambem nao passa pelo humanizador
      const via = (fullResponse.match(VIA_RE) || []).join("")
      if (via) fullResponse = fullResponse.replace(VIA_RE, "").trimEnd()

      // FASE 2: humaniza no modo escolhido (gratis ou mesma IA) com streaming e repassa tokens ao frontend
      let normalizedResponse = ""
      for await (const token of normalizeStyle(fullResponse, { mode: modoHumanizar, modelKey: modelKey || "thiago-jr" })) {
        normalizedResponse += token
        res.write(`data: ${JSON.stringify({ token })}

`)
      }
      fullResponse = normalizedResponse || fullResponse
      if (via) {
        fullResponse += via
        res.write(`data: ${JSON.stringify({ token: via })}\n\n`)
      }
      if (temAviso) {
        const aviso = `\n\n${MARCADOR_ESCOLHER_IA}`
        fullResponse += aviso
        res.write(`data: ${JSON.stringify({ token: aviso })}\n\n`)
      }
    } else {
      // Humanizacao desligada (padrao): streaming direto da resposta do modelo primario
      for await (const token of chatStream(finalMessage, sessionHistory, imageList, modelKey || "auto", memory, studyMode || false, aulaMode || false, perfilDaVez)) {
        fullResponse += token
        res.write(`data: ${JSON.stringify({ token })}

`)
      }
    }

    const responseToSave = fullResponse
    if (!anonimo) saveMessage(userId, "assistant", responseToSave)
    res.write(`data: ${JSON.stringify({ done: true, modelKey: modelKey || "auto" })}

`)
    res.end()

    // Extracao de memoria roda em background, exceto no Quebra-Galho:
    // conversa gratuita nao vira memoria salva nem passa por outra IA.
    if (!anonimo && !ehQuebraGalho && message && responseToSave && !imageList.length) {
      extractMemoryFacts(message, responseToSave.replace(VIA_RE, "")).then(facts => {
        for (const fact of facts) {
          if (fact.key && fact.value) {
            saveMemory(userId, fact.key, fact.value)
            console.log(`[Memoria] ${fact.key}: ${fact.value}`)
          }
        }
      }).catch(() => {})
    }

  } catch (error) {
    console.error("Erro no chat:", error.message)
    if (!res.headersSent) {
      res.status(500).json({ error: error.message })
    } else {
      res.write(`data: ${JSON.stringify({ error: error.message })}

`)
      res.end()
    }
  }
})

// Ajudante: ler e salvar a grade do proprio usuario (sempre pelo uid do token, nunca por parametro)
router.get("/grade", auth, (req, res) => {
  try {
    res.json(getGrade(req.user.id))
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar a grade." })
  }
})

router.put("/grade", auth, (req, res) => {
  try {
    const grade = typeof req.body?.grade === "string" ? req.body.grade.trim() : null
    if (grade === null) return res.status(400).json({ error: "Grade invalida." })
    if (grade.length > 8000) return res.status(400).json({ error: "Grade muito grande (maximo 8000 caracteres)." })
    saveGrade(req.user.id, grade)
    res.json({ ok: true })
  } catch (error) {
    res.status(500).json({ error: "Erro ao salvar a grade." })
  }
})


// Minha grade direto: foto/PDF/texto viram texto para o usuario conferir
// antes de salvar. Foto usa Analiza (gratis, le imagem), sem memoria/base.
router.post("/grade/arquivo", auth, multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } }).single("arquivo"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Arquivo não enviado." })
    const tipo = req.file.mimetype || ""
    const nome = (req.file.originalname || "").toLowerCase()
    let texto = ""
    if (tipo === "application/pdf" || nome.endsWith(".pdf")) {
      texto = await extractPdfText(req.file.buffer.toString("base64"))
    } else if (tipo.startsWith("text/") || nome.endsWith(".txt")) {
      texto = req.file.buffer.toString("utf8")
    } else if (tipo.startsWith("image/")) {
      const prompt = "Transcreva esta grade de aulas em texto limpo, por dia da semana e horario (dia, horario, turma, materia). Nao invente nada: se algo estiver ilegivel, escreva [?] no lugar. Responda so a grade transcrita."
      for await (const token of chatStream(prompt, [], [`data:${tipo};base64,${req.file.buffer.toString("base64")}`], "thiago-analiza", null, false, false, null)) texto += token
      texto = texto.replace(VIA_RE, "").split(MARCADOR_ESCOLHER_IA).join("").trim()
    } else {
      return res.status(400).json({ error: "Formato não aceito. Use foto, PDF ou texto." })
    }
    texto = String(texto || "").trim().slice(0, 8000)
    if (!texto) return res.status(422).json({ error: "Não consegui ler a grade nesse arquivo. Tente uma foto mais nítida." })
    res.json({ ok: true, grade: texto })
  } catch (error) {
    console.error("Erro grade arquivo:", error.message)
    res.status(500).json({ error: "Não consegui ler esse arquivo. Tente de novo." })
  }
})

// Perfil: o proprio usuario escolhe como quer ser atendido (so valores permitidos sao salvos)
const OPCOES_PERFIL = {
  tamanho: ["curta", "media", "detalhada"],
  tom: ["direto", "amigavel", "divertido", "formal"],
  explicacao: ["resultado", "passo", "exemplos"],
  nivel: ["iniciante", "intermediario", "avancado"],
  emojis: ["nenhum", "poucos", "muitos"],
  sugestoes: ["sim", "nao"],
}
const limparTexto = (v, max) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f<>"]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : ""

router.get("/perfil", auth, (req, res) => {
  try {
    res.json({ perfil: getPerfil(req.user.id) })
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar o perfil." })
  }
})

router.put("/perfil", auth, (req, res) => {
  try {
    const entrada = req.body?.perfil
    if (!entrada || typeof entrada !== "object") return res.status(400).json({ error: "Perfil invalido." })
    const perfil = {}
    for (const campo of Object.keys(OPCOES_PERFIL)) {
      if (OPCOES_PERFIL[campo].includes(entrada[campo])) perfil[campo] = entrada[campo]
    }
    // 2a opcao (so tamanho, tom e explicacao): precisa de uma 1a opcao e ser diferente dela
    for (const campo of ["tamanho", "tom", "explicacao"]) {
      const v2 = entrada[campo + "2"]
      if (perfil[campo] && OPCOES_PERFIL[campo].includes(v2) && v2 !== perfil[campo]) perfil[campo + "2"] = v2
    }
    const nome = limparTexto(entrada.nome, 40)
    const extra = limparTexto(entrada.extra, 500)
    if (nome) perfil.nome = nome
    if (extra) perfil.extra = extra
    savePerfil(req.user.id, perfil)
    res.json({ ok: true, perfil })
  } catch (error) {
    res.status(500).json({ error: "Erro ao salvar o perfil." })
  }
})

router.delete("/perfil", auth, (req, res) => {
  try {
    deletePerfil(req.user.id)
    res.json({ ok: true })
  } catch (error) {
    res.status(500).json({ error: "Erro ao apagar o perfil." })
  }
})

router.post("/memory", auth, async (req, res) => {
  try {
    const { key, value } = req.body
    if (!key || !value) return res.status(400).json({ error: "key e value obrigatorios." })
    saveMemory(req.user.id, key, value)
    res.json({ message: "Memoria salva com sucesso." })
  } catch (error) {
    res.status(500).json({ error: "Erro ao salvar memoria." })
  }
})

router.get("/memory", auth, (req, res) => {
  try {
    const memories = getMemory(req.user.id)
    res.json({ memories })
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar memorias." })
  }
})

router.get("/history", auth, (req, res) => {
  try {
    const history = getHistory(req.user.id, 50)
    res.json({ history })
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar historico." })
  }
})

router.delete("/history", auth, (req, res) => {
  try {
    clearHistory(req.user.id)
    res.json({ message: "Historico limpo com sucesso." })
  } catch (error) {
    res.status(500).json({ error: "Erro ao limpar historico." })
  }
})

export default router