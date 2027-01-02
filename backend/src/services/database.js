import Database from 'better-sqlite3'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'
import { criptografarTexto, descriptografarTexto, valorParaGravar, estadoCriptografia } from './criptografia.js'

dotenv.config()

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, '../../hermes.sqlite')
const db = new Database(DB_PATH)

db.pragma('journal_mode = WAL')
db.pragma('synchronous = NORMAL')

export const initDatabase = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_active DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS pdf_context (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      filename TEXT,
      content TEXT NOT NULL,
      chunks TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_memory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, key)
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_base (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      filetype TEXT NOT NULL DEFAULT 'pdf',
      content TEXT NOT NULL,
      chunks TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  // Índice da base de conhecimento: pedaços pequenos + embedding de cada um.
  // A tabela knowledge_base continua guardando o documento inteiro; esta é só
  // o índice de busca e pode ser reconstruída a partir do conteúdo original.
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      knowledge_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      text TEXT NOT NULL,
      embedding TEXT,
      embedding_provider TEXT,
      embedding_model TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(knowledge_id, chunk_index)
    )
  `)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_user ON knowledge_chunks(user_id)`)
  db.exec(`
    CREATE TABLE IF NOT EXISTS ajudante_grade (
      user_id TEXT PRIMARY KEY,
      grade TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS perfil_usuario (
      user_id TEXT PRIMARY KEY,
      perfil TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS compromissos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      repeat TEXT NOT NULL DEFAULT 'none',
      status TEXT NOT NULL DEFAULT 'pending',
      snooze_until TEXT,
      ignored_on TEXT,
      last_done_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_compromissos_user ON compromissos(user_id, starts_at)`)
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id)`)
  db.exec(`
    CREATE TABLE IF NOT EXISTS agenda_push_log (
      compromisso_id INTEGER NOT NULL,
      occurrence_key TEXT NOT NULL,
      sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (compromisso_id, occurrence_key)
    )
  `)
  migrarCriptografia()
  console.log('✅ Banco de dados inicializado.')
}

// Etapa 3: campos sensiveis guardados cifrados quando a chave do dono
// esta no servidor. Contexto amarra usuario+campo (trocar de linha nao abre).
const ctx = (userId, campo) => `${userId}:${campo}`
const gravar = (userId, campo, valor) => valorParaGravar(valor, ctx(userId, campo))
const abrir = (userId, campo, valor) => descriptografarTexto(valor, ctx(userId, campo))
export const estadoSegurancaDados = () => estadoCriptografia()

// Migracao sem perda: numa transacao, cada campo antigo em texto vira
// cifrado; com chave antiga configurada, regrava com a atual. Se algo
// falhar (ex.: chave errada), a transacao volta e nada fica pela metade.
const CAMPOS_CIFRADOS = [
  ['conversations', 'content'],
  ['pdf_context', 'filename'], ['pdf_context', 'content'], ['pdf_context', 'chunks'],
  ['user_memory', 'value'],
  ['knowledge_base', 'filename'], ['knowledge_base', 'content'], ['knowledge_base', 'chunks'],
  ['knowledge_chunks', 'filename'], ['knowledge_chunks', 'text'], ['knowledge_chunks', 'embedding'],
  ['ajudante_grade', 'grade'],
  ['perfil_usuario', 'perfil'],
  ['compromissos', 'title'],
]
const migrarCriptografia = () => {
  if (!estadoCriptografia().configurada) return { migrados: 0 }
  let migrados = 0
  const migrar = db.transaction(() => {
    for (const [tabela, campo] of CAMPOS_CIFRADOS) {
      const linhas = db.prepare(`SELECT rowid AS _rowid, user_id, ${campo} AS valor FROM ${tabela} WHERE ${campo} IS NOT NULL`).all()
      const atualizar = db.prepare(`UPDATE ${tabela} SET ${campo} = ? WHERE rowid = ?`)
      for (const linha of linhas) {
        const novo = gravar(linha.user_id, `${tabela}.${campo}`, linha.valor)
        if (novo !== linha.valor) { atualizar.run(novo, linha._rowid); migrados++ }
      }
    }
  })
  migrar()
  if (migrados) console.log(`🔐 Criptografia do guardado: ${migrados} campo(s) migrado(s).`)
  return { migrados }
}

// Perfil: como cada usuario quer ser atendido (um por usuario, uid do Firebase)
export const getPerfil = (userId) => {
  const row = db.prepare(`SELECT perfil FROM perfil_usuario WHERE user_id = ?`).get(userId)
  if (!row) return null
  try { return JSON.parse(abrir(userId, 'perfil_usuario.perfil', row.perfil)) } catch { return null }
}

export const savePerfil = (userId, perfil) => {
  return db.prepare(`
    INSERT INTO perfil_usuario (user_id, perfil, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET perfil = excluded.perfil, updated_at = CURRENT_TIMESTAMP
  `).run(userId, gravar(userId, 'perfil_usuario.perfil', JSON.stringify(perfil)))
}

export const deletePerfil = (userId) => {
  return db.prepare(`DELETE FROM perfil_usuario WHERE user_id = ?`).run(userId)
}

// Ajudante: a grade de aulas e UMA por usuario (user_id = uid do Firebase)
export const getGrade = (userId) => {
  const row = db.prepare(`SELECT grade, updated_at FROM ajudante_grade WHERE user_id = ?`).get(userId)
  return row ? { grade: abrir(userId, 'ajudante_grade.grade', row.grade), updated_at: row.updated_at } : { grade: '', updated_at: null }
}

export const saveGrade = (userId, grade) => {
  return db.prepare(`
    INSERT INTO ajudante_grade (user_id, grade, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET grade = excluded.grade, updated_at = CURRENT_TIMESTAMP
  `).run(userId, gravar(userId, 'ajudante_grade.grade', grade))
}

export const saveMessage = (userId, role, content) => {
  const stmt = db.prepare(`INSERT INTO conversations (user_id, role, content) VALUES (?, ?, ?)`)
  return stmt.run(userId, role, gravar(userId, 'conversations.content', content))
}

export const getHistory = (userId, limit = 20) => {
  const stmt = db.prepare(`
    SELECT role, content FROM conversations
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `)
  return stmt.all(userId, limit).reverse().map(m => ({ ...m, content: abrir(userId, 'conversations.content', m.content) }))
}

export const clearHistory = (userId) => {
  db.prepare(`DELETE FROM conversations WHERE user_id = ?`).run(userId)
}

export const savePdfContext = (userId, filename, content, chunks) => {
  db.prepare(`DELETE FROM pdf_context WHERE user_id = ?`).run(userId)
  const stmt = db.prepare(`INSERT INTO pdf_context (user_id, filename, content, chunks) VALUES (?, ?, ?, ?)`)
  return stmt.run(userId, gravar(userId, 'pdf_context.filename', filename || 'documento.pdf'), gravar(userId, 'pdf_context.content', content), gravar(userId, 'pdf_context.chunks', JSON.stringify(chunks)))
}

export const getPdfContext = (userId) => {
  const stmt = db.prepare(`
    SELECT filename, content, chunks FROM pdf_context
    WHERE user_id = ? ORDER BY created_at DESC LIMIT 1
  `)
  const row = stmt.get(userId)
  if (!row) return null
  return { filename: abrir(userId, 'pdf_context.filename', row.filename), content: abrir(userId, 'pdf_context.content', row.content), chunks: JSON.parse(abrir(userId, 'pdf_context.chunks', row.chunks)) }
}

export const clearPdfContext = (userId) => {
  db.prepare(`DELETE FROM pdf_context WHERE user_id = ?`).run(userId)
}

// ============================================
// Memoria persistente entre conversas
// ============================================

export const saveMemory = (userId, key, value) => {
  const stmt = db.prepare(`
    INSERT INTO user_memory (user_id, key, value, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `)
  return stmt.run(userId, key, gravar(userId, 'user_memory.value', value))
}

export const getMemory = (userId) => {
  const stmt = db.prepare(`SELECT key, value FROM user_memory WHERE user_id = ? ORDER BY updated_at DESC`)
  return stmt.all(userId).map(m => ({ ...m, value: abrir(userId, 'user_memory.value', m.value) }))
}

export const deleteMemory = (userId, key) => {
  db.prepare(`DELETE FROM user_memory WHERE user_id = ? AND key = ?`).run(userId, key)
}

export const clearMemory = (userId) => {
  db.prepare(`DELETE FROM user_memory WHERE user_id = ?`).run(userId)
}

export const getMemoryAsText = (userId) => {
  const memories = getMemory(userId)
  if (!memories.length) return null
  return memories.map(m => `${m.key}: ${m.value}`).join('\n')
}

export const getUserStats = (userId) => {
  const stmt = db.prepare(`
    SELECT COUNT(*) as total_messages, MIN(created_at) as first_message, MAX(created_at) as last_message
    FROM conversations WHERE user_id = ?
  `)
  return stmt.get(userId)
}

// ============================================
// Base de conhecimento (múltiplos arquivos)
// ============================================

export const saveKnowledge = (userId, filename, filetype, content, chunks) => {
  const stmt = db.prepare(`
    INSERT INTO knowledge_base (user_id, filename, filetype, content, chunks)
    VALUES (?, ?, ?, ?, ?)
  `)
  return stmt.run(userId, gravar(userId, 'knowledge_base.filename', filename), filetype || 'pdf', gravar(userId, 'knowledge_base.content', content), gravar(userId, 'knowledge_base.chunks', JSON.stringify(chunks)))
}

export const getKnowledgeList = (userId) => {
  const stmt = db.prepare(`
    SELECT id, filename, filetype, created_at FROM knowledge_base
    WHERE user_id = ?
    ORDER BY created_at DESC
  `)
  return stmt.all(userId).map(r => ({ ...r, filename: abrir(userId, 'knowledge_base.filename', r.filename) }))
}

export const getKnowledgeChunks = (userId) => {
  const stmt = db.prepare(`
    SELECT id, filename, chunks FROM knowledge_base
    WHERE user_id = ?
    ORDER BY created_at DESC
  `)
  const rows = stmt.all(userId)
  return rows.flatMap(row =>
    JSON.parse(abrir(userId, 'knowledge_base.chunks', row.chunks)).map(chunk => ({
      filename: abrir(userId, 'knowledge_base.filename', row.filename),
      text: chunk
    }))
  )
}

export const deleteKnowledge = (userId, id) => {
  const apagar = db.transaction(() => {
    db.prepare(`DELETE FROM knowledge_chunks WHERE knowledge_id = ? AND user_id = ?`).run(id, userId)
    db.prepare(`DELETE FROM knowledge_base WHERE id = ? AND user_id = ?`).run(id, userId)
  })
  apagar()
}

export const clearKnowledge = (userId) => {
  const apagar = db.transaction(() => {
    db.prepare(`DELETE FROM knowledge_chunks WHERE user_id = ?`).run(userId)
    db.prepare(`DELETE FROM knowledge_base WHERE user_id = ?`).run(userId)
  })
  apagar()
}

// Documentos completos do usuário, usados na migração preguiçosa do índice.
export const getKnowledgeDocuments = (userId) => {
  return db.prepare(`
    SELECT id, filename, filetype, content, chunks, created_at
    FROM knowledge_base
    WHERE user_id = ?
    ORDER BY created_at ASC, id ASC
  `).all(userId).map(r => ({
    ...r,
    filename: abrir(userId, 'knowledge_base.filename', r.filename),
    content: abrir(userId, 'knowledge_base.content', r.content),
    chunks: abrir(userId, 'knowledge_base.chunks', r.chunks),
  }))
}

// Atualiza um documento e invalida só o índice dele. O conteúdo novo continua
// inteiro em knowledge_base; os pedaços serão refeitos na próxima busca.
export const updateKnowledge = (userId, id, filename, content, chunks) => {
  const atualizar = db.transaction(() => {
    const resultado = db.prepare(`
      UPDATE knowledge_base SET content = ?, chunks = ?, filename = ?
      WHERE id = ? AND user_id = ?
    `).run(gravar(userId, 'knowledge_base.content', content), gravar(userId, 'knowledge_base.chunks', JSON.stringify(chunks)), gravar(userId, 'knowledge_base.filename', filename), id, userId)
    if (resultado.changes) {
      db.prepare(`DELETE FROM knowledge_chunks WHERE knowledge_id = ? AND user_id = ?`).run(id, userId)
    }
    return resultado
  })
  return atualizar()
}

// Troca os pedaços indexados de um documento sem tocar no documento original.
export const replaceKnowledgeChunks = (userId, document, chunks) => {
  const substituir = db.transaction(() => {
    db.prepare(`DELETE FROM knowledge_chunks WHERE knowledge_id = ? AND user_id = ?`).run(document.id, userId)
    const inserir = db.prepare(`
      INSERT INTO knowledge_chunks
        (knowledge_id, user_id, filename, chunk_index, text, embedding, embedding_provider, embedding_model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    chunks.forEach((chunk, index) => {
      inserir.run(
        document.id,
        userId,
        gravar(userId, 'knowledge_chunks.filename', document.filename),
        index,
        gravar(userId, 'knowledge_chunks.text', chunk.text),
        chunk.embedding ? gravar(userId, 'knowledge_chunks.embedding', JSON.stringify(chunk.embedding)) : null,
        chunk.embeddingProvider || null,
        chunk.embeddingModel || null,
      )
    })
  })
  substituir()
}

export const getKnowledgeChunkRows = (userId) => {
  return db.prepare(`
    SELECT id, knowledge_id, filename, chunk_index, text, embedding,
           embedding_provider, embedding_model
    FROM knowledge_chunks
    WHERE user_id = ?
    ORDER BY knowledge_id ASC, chunk_index ASC
  `).all(userId).map(row => {
    let embedding = null
    try { embedding = row.embedding ? JSON.parse(abrir(userId, 'knowledge_chunks.embedding', row.embedding)) : null } catch { embedding = null }
    return {
      ...row,
      filename: abrir(userId, 'knowledge_chunks.filename', row.filename),
      text: abrir(userId, 'knowledge_chunks.text', row.text),
      embedding,
    }
  })
}

export const saveKnowledgeChunkEmbedding = (id, embedding, provider, model) => {
  const dono = db.prepare(`SELECT user_id FROM knowledge_chunks WHERE id = ?`).get(id)
  const valor = dono ? gravar(dono.user_id, 'knowledge_chunks.embedding', JSON.stringify(embedding)) : JSON.stringify(embedding)
  return db.prepare(`
    UPDATE knowledge_chunks
    SET embedding = ?, embedding_provider = ?, embedding_model = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(valor, provider, model, id)
}

export default db

// Agenda: compromissos separados por usuario (uid do Firebase)
const abrirCompromisso = (userId, row) => row ? { ...row, title: abrir(userId, 'compromissos.title', row.title) } : row
export const listCompromissos = (userId) =>
  db.prepare(`SELECT * FROM compromissos WHERE user_id = ? ORDER BY status = 'done', starts_at ASC`).all(userId).map(r => abrirCompromisso(userId, r))
export const getCompromisso = (userId, id) =>
  abrirCompromisso(userId, db.prepare(`SELECT * FROM compromissos WHERE user_id = ? AND id = ?`).get(userId, id))
export const createCompromisso = (userId, c) =>
  db.prepare(`INSERT INTO compromissos (user_id, title, starts_at, repeat) VALUES (?, ?, ?, ?)`).run(userId, gravar(userId, 'compromissos.title', c.title), c.starts_at, c.repeat)
export const updateCompromisso = (userId, id, campos) => {
  const permitidos = ['title','starts_at','repeat','status','snooze_until','ignored_on','last_done_at']
  const chaves = Object.keys(campos).filter(k => permitidos.includes(k))
  if (!chaves.length) return { changes: 0 }
  const sql = `UPDATE compromissos SET ${chaves.map(k => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND id = ?`
  return db.prepare(sql).run(...chaves.map(k => k === 'title' ? gravar(userId, 'compromissos.title', campos[k]) : campos[k]), userId, id)
}
export const deleteCompromisso = (userId, id) =>
  db.prepare(`DELETE FROM compromissos WHERE user_id = ? AND id = ?`).run(userId, id)

// Conteudo de um documento da Base, ja aberto (a rota nao le o banco cru).
export const getKnowledgeContent = (userId, id) => {
  const row = db.prepare('SELECT id, filename, content FROM knowledge_base WHERE id = ? AND user_id = ?').get(id, userId)
  if (!row) return null
  return {
    id: row.id,
    filename: abrir(userId, 'knowledge_base.filename', row.filename),
    content: abrir(userId, 'knowledge_base.content', row.content),
  }
}


// Push da agenda: assinatura por usuario+aparelho. Endpoint e unico; se o
// mesmo aparelho trocar de conta, a assinatura passa para a conta atual.
export const savePushSubscription = (userId, sub, userAgent = '') =>
  db.prepare(`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, p256dh=excluded.p256dh,
      auth=excluded.auth, user_agent=excluded.user_agent, updated_at=CURRENT_TIMESTAMP
  `).run(userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, String(userAgent || '').slice(0, 300))
export const deletePushSubscription = (userId, endpoint) =>
  db.prepare(`DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?`).run(userId, endpoint)
export const listPushSubscriptions = (userId) =>
  db.prepare(`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?`).all(userId)
export const deletePushEndpoint = (endpoint) =>
  db.prepare(`DELETE FROM push_subscriptions WHERE endpoint = ?`).run(endpoint)
export const listCompromissosPendentes = () =>
  db.prepare(`SELECT * FROM compromissos WHERE status != 'done' ORDER BY starts_at ASC`).all()
    .map(row => abrirCompromisso(row.user_id, row))
// Reserva o envio antes de disparar: duas verificacoes/reinicios nao duplicam.
export const reservarPushAgenda = (id, chave) =>
  db.prepare(`INSERT OR IGNORE INTO agenda_push_log (compromisso_id, occurrence_key) VALUES (?, ?)`).run(id, chave).changes > 0
export const liberarPushAgenda = (id, chave) =>
  db.prepare(`DELETE FROM agenda_push_log WHERE compromisso_id = ? AND occurrence_key = ?`).run(id, chave)
export const limparPushAgenda = (id) =>
  db.prepare(`DELETE FROM agenda_push_log WHERE compromisso_id = ?`).run(id)
