import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import dotenv from 'dotenv'
import fs from 'fs'
import { createRequire } from 'module'
// Importação alterada para a nova sintaxe do Firebase com ES Modules
import { initializeApp, cert } from 'firebase-admin/app' 
import corsMiddleware from './middleware/cors.js'
import verifySupremoRoutes from './routes/verifySupremo.js'
import chatRoutes from './routes/chat.js'
import agendaRoutes from './routes/agenda.js'
import pushRoutes from './routes/push.js'
import { iniciarPushAgenda, pushConfigurado } from './services/pushAgenda.js'
import { garantirVapid } from './services/vapid.js'
import transcribeRoutes from './routes/transcribe.js'
import vozRoutes from './routes/voz.js'
import { diagnosticoVozGemini } from './services/geminiTts.js'
import { initDatabase, getKnowledgeContent, estadoSegurancaDados, saveKnowledge, getKnowledgeList, updateKnowledge, deleteKnowledge as dbDeleteKnowledge, clearKnowledge as dbClearKnowledge } from './services/database.js'
import { checkOllamaHealth, gerarTituloResumo } from './services/ollama.js'
import { checkWhisperHealth } from './services/whisper.js'
import { diagnosticoQuebraGalho } from './services/quebraGalho.js'
import { extractPdfText, chunkText } from './services/pdfService.js'
import auth from './middleware/auth.js'
import multer from 'multer'

dotenv.config()

// Inicialização alterada consumindo as funções extraídas diretamente
const serviceAccount = JSON.parse(fs.readFileSync(new URL('../firebase-adminsdk.json', import.meta.url)))
initializeApp({ credential: cert(serviceAccount) })

const app = express()
// Atras do Nginx: sem isso, express-rate-limit enxerga todo mundo como
// o IP do proxy (127.0.0.1) em vez do IP real de cada visitante
app.set('trust proxy', 1)
app.use(helmet(), corsMiddleware)

// 200mb valia pra toda a API — vetor de DoS (qualquer rota aceitava payload gigante).
// Rotas que de fato recebem audio/imagem/texto longo (base64) ganham limite maior;
// o resto (login, verify-supremo, etc.) fica com um limite pequeno por padrao.
// /api/chat aceita ate 5 imagens de 10mb cada (ver sanitize.js) + texto,
// entao precisa de bem mais margem que o resto da API
app.use('/api/chat', express.json({ limit: '60mb' }), express.urlencoded({ extended: true, limit: '60mb' }))
app.use('/api/transcribe', express.json({ limit: '10mb' }), express.urlencoded({ extended: true, limit: '10mb' }))
app.use('/api/knowledge', express.json({ limit: '25mb' }), express.urlencoded({ extended: true, limit: '25mb' }))
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true, limit: '2mb' }))

app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }))
app.use('/api/chat', rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }))
app.use('/api/transcribe', rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }))
app.use('/api/voz', rateLimit({ windowMs: 15 * 60 * 1000, max: 40 }))
// Rota de senha supremo: limite bem mais apertado para dificultar forca bruta
app.use('/api/auth/verify-supremo', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde antes de tentar novamente.' },
}))
app.use('/api/auth', verifySupremoRoutes)
app.use('/api/chat', chatRoutes)
app.use('/api/agenda', agendaRoutes)
app.use('/api/push', pushRoutes)
app.use('/api/transcribe', transcribeRoutes)
app.use('/api/voz', vozRoutes)

// Titulo da conversa como resumo do assunto (uma chamada curta ao Jr,
// gratuito, por conversa nova). Falha de qualquer tipo devolve titulo null
// e o site mantem o titulo automatico local -- nunca quebra a conversa.
app.post('/api/titulo', auth, async (req, res) => {
  try {
    const pergunta = typeof req.body?.pergunta === 'string' ? req.body.pergunta : ''
    const resposta = typeof req.body?.resposta === 'string' ? req.body.resposta : ''
    if (!pergunta.trim()) return res.json({ titulo: null })
    res.json({ titulo: await gerarTituloResumo(pergunta, resposta) })
  } catch {
    res.json({ titulo: null })
  }
})

app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

// Diagnostico seguro do Quebra-Galho (logado): so nomes de variaveis e
// sim/nao de configuracao. Nunca devolve valor de chave.
app.get('/api/diagnostico/quebra-galho', auth, (req, res) => {
  res.json({ ...diagnosticoQuebraGalho(), segurancaDados: estadoSegurancaDados(), vozGemini: diagnosticoVozGemini(), pushAgenda: { configurado: pushConfigurado(), variaveis: { HERMES_VAPID_PUBLIC_KEY: Boolean(process.env.HERMES_VAPID_PUBLIC_KEY), HERMES_VAPID_PRIVATE_KEY: Boolean(process.env.HERMES_VAPID_PRIVATE_KEY), HERMES_VAPID_SUBJECT: Boolean(process.env.HERMES_VAPID_SUBJECT) } } })
})

app.get('/api/knowledge/:id/content', auth, (req, res) => {
  try {
    const row = getKnowledgeContent(req.user.id, req.params.id)
    if (!row) return res.status(404).json({ error: 'Nao encontrado' })
    res.json(row)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

app.put('/api/knowledge/:id', auth, (req, res) => {
  try {
    const { content, title } = req.body
    if (!content) return res.status(400).json({ error: 'Conteudo obrigatorio' })
    // Pedaços pequenos no formato novo; o índice semântico é refeito na
    // próxima busca, sem apagar o conteúdo completo do documento.
    const chunks = chunkText(content)
    updateKnowledge(req.user.id, req.params.id, title || 'texto', content, chunks)
    res.json({ message: 'Atualizado' })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

app.get('/api/knowledge', auth, (req, res) => {
  try { res.json(getKnowledgeList(req.user.id)) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

app.post('/api/knowledge/text', auth, (req, res) => {
  try {
    const { title, text } = req.body
    if (!title || !text) return res.status(400).json({ error: 'Titulo e texto obrigatorios' })
    const chunks = chunkText(text)
    saveKnowledge(req.user.id, title, 'txt', text, chunks)
    res.json({ message: 'Sucesso' })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

app.delete('/api/knowledge/clear', auth, (req, res) => {
  try { dbClearKnowledge(req.user.id); res.json({ success: true }) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

app.delete('/api/knowledge/:id', auth, (req, res) => {
  try { dbDeleteKnowledge(req.user.id, req.params.id); res.json({ success: true }) }
  catch (err) { res.status(500).json({ error: err.message }) }
})

app.post('/api/upload/pdf', auth, multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } }).single('pdf'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Arquivo nao enviado' })
    const fullText = req.file.originalname.endsWith('.pdf') ? await extractPdfText(req.file.buffer.toString('base64')) : req.file.buffer.toString('utf8')
    const chunks = chunkText(fullText)
    saveKnowledge(req.user.id, Buffer.from(req.file.originalname, 'latin1').toString('utf8'), req.file.originalname.endsWith('.pdf') ? 'pdf' : 'txt', fullText, chunks)
    res.json({ message: 'Sucesso' })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

app.post("/api/extract-pdf", auth, multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } }).single("pdf"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Arquivo nao enviado" })
    const text = await extractPdfText(req.file.buffer.toString("base64"))
    // 50k chars (~12k tokens) -- da margem para o corte de 30k que Meus Projetos
    // ja aplicava no frontend, mas que nunca chegava a valer por causa desse limite
    res.json({ text: text.substring(0, 50000) })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export const startServer = async () => { try { garantirVapid(); } catch { console.warn('Push da agenda: nao foi possivel garantir VAPID no .env'); } initDatabase(); iniciarPushAgenda(); app.listen(process.env.PORT || 3001); }