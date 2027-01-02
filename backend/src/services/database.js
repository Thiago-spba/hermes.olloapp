import Database from 'better-sqlite3'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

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
  console.log('✅ Banco de dados inicializado.')
}

// Perfil: como cada usuario quer ser atendido (um por usuario, uid do Firebase)
export const getPerfil = (userId) => {
  const row = db.prepare(`SELECT perfil FROM perfil_usuario WHERE user_id = ?`).get(userId)
  if (!row) return null
  try { return JSON.parse(row.perfil) } catch { return null }
}

export const savePerfil = (userId, perfil) => {
  return db.prepare(`
    INSERT INTO perfil_usuario (user_id, perfil, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET perfil = excluded.perfil, updated_at = CURRENT_TIMESTAMP
  `).run(userId, JSON.stringify(perfil))
}

export const deletePerfil = (userId) => {
  return db.prepare(`DELETE FROM perfil_usuario WHERE user_id = ?`).run(userId)
}

// Ajudante: a grade de aulas e UMA por usuario (user_id = uid do Firebase)
export const getGrade = (userId) => {
  const row = db.prepare(`SELECT grade, updated_at FROM ajudante_grade WHERE user_id = ?`).get(userId)
  return row || { grade: '', updated_at: null }
}

export const saveGrade = (userId, grade) => {
  return db.prepare(`
    INSERT INTO ajudante_grade (user_id, grade, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET grade = excluded.grade, updated_at = CURRENT_TIMESTAMP
  `).run(userId, grade)
}

export const saveMessage = (userId, role, content) => {
  const stmt = db.prepare(`INSERT INTO conversations (user_id, role, content) VALUES (?, ?, ?)`)
  return stmt.run(userId, role, content)
}

export const getHistory = (userId, limit = 20) => {
  const stmt = db.prepare(`
    SELECT role, content FROM conversations
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `)
  return stmt.all(userId, limit).reverse()
}

export const clearHistory = (userId) => {
  db.prepare(`DELETE FROM conversations WHERE user_id = ?`).run(userId)
}

export const savePdfContext = (userId, filename, content, chunks) => {
  db.prepare(`DELETE FROM pdf_context WHERE user_id = ?`).run(userId)
  const stmt = db.prepare(`INSERT INTO pdf_context (user_id, filename, content, chunks) VALUES (?, ?, ?, ?)`)
  return stmt.run(userId, filename || 'documento.pdf', content, JSON.stringify(chunks))
}

export const getPdfContext = (userId) => {
  const stmt = db.prepare(`
    SELECT filename, content, chunks FROM pdf_context
    WHERE user_id = ? ORDER BY created_at DESC LIMIT 1
  `)
  const row = stmt.get(userId)
  if (!row) return null
  return { filename: row.filename, content: row.content, chunks: JSON.parse(row.chunks) }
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
  return stmt.run(userId, key, value)
}

export const getMemory = (userId) => {
  const stmt = db.prepare(`SELECT key, value FROM user_memory WHERE user_id = ? ORDER BY updated_at DESC`)
  return stmt.all(userId)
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
  return stmt.run(userId, filename, filetype || 'pdf', content, JSON.stringify(chunks))
}

export const getKnowledgeList = (userId) => {
  const stmt = db.prepare(`
    SELECT id, filename, filetype, created_at FROM knowledge_base
    WHERE user_id = ?
    ORDER BY created_at DESC
  `)
  return stmt.all(userId)
}

export const getKnowledgeChunks = (userId) => {
  const stmt = db.prepare(`
    SELECT id, filename, chunks FROM knowledge_base
    WHERE user_id = ?
    ORDER BY created_at DESC
  `)
  const rows = stmt.all(userId)
  return rows.flatMap(row =>
    JSON.parse(row.chunks).map(chunk => ({
      filename: row.filename,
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
  `).all(userId)
}

// Atualiza um documento e invalida só o índice dele. O conteúdo novo continua
// inteiro em knowledge_base; os pedaços serão refeitos na próxima busca.
export const updateKnowledge = (userId, id, filename, content, chunks) => {
  const atualizar = db.transaction(() => {
    const resultado = db.prepare(`
      UPDATE knowledge_base SET content = ?, chunks = ?, filename = ?
      WHERE id = ? AND user_id = ?
    `).run(content, JSON.stringify(chunks), filename, id, userId)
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
        document.filename,
        index,
        chunk.text,
        chunk.embedding ? JSON.stringify(chunk.embedding) : null,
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
    try { embedding = row.embedding ? JSON.parse(row.embedding) : null } catch { embedding = null }
    return { ...row, embedding }
  })
}

export const saveKnowledgeChunkEmbedding = (id, embedding, provider, model) => {
  return db.prepare(`
    UPDATE knowledge_chunks
    SET embedding = ?, embedding_provider = ?, embedding_model = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(JSON.stringify(embedding), provider, model, id)
}

export default db

// Agenda: compromissos separados por usuario (uid do Firebase)
export const listCompromissos = (userId) =>
  db.prepare(`SELECT * FROM compromissos WHERE user_id = ? ORDER BY status = 'done', starts_at ASC`).all(userId)
export const getCompromisso = (userId, id) =>
  db.prepare(`SELECT * FROM compromissos WHERE user_id = ? AND id = ?`).get(userId, id)
export const createCompromisso = (userId, c) =>
  db.prepare(`INSERT INTO compromissos (user_id, title, starts_at, repeat) VALUES (?, ?, ?, ?)`).run(userId, c.title, c.starts_at, c.repeat)
export const updateCompromisso = (userId, id, campos) => {
  const permitidos = ['title','starts_at','repeat','status','snooze_until','ignored_on','last_done_at']
  const chaves = Object.keys(campos).filter(k => permitidos.includes(k))
  if (!chaves.length) return { changes: 0 }
  const sql = `UPDATE compromissos SET ${chaves.map(k => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND id = ?`
  return db.prepare(sql).run(...chaves.map(k => campos[k]), userId, id)
}
export const deleteCompromisso = (userId, id) =>
  db.prepare(`DELETE FROM compromissos WHERE user_id = ? AND id = ?`).run(userId, id)
