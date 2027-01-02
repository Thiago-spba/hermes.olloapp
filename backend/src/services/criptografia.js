import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

// Criptografia do que fica guardado no SQLite do servidor.
// AES-256-GCM, IV aleatorio por campo e contexto autenticado (usuario+campo).
// A chave e do dono do Hermes e fica somente no .env do servidor
// (HERMES_DATA_ENCRYPTION_KEY, 32 bytes em base64 ou 64 hex). Ela nunca
// vai para o navegador, GitHub ou chat.
//
// Honesto: isto protege o arquivo/banco parado e copias dele. Nao e
// criptografia de ponta a ponta: enquanto o servidor esta ligado ele
// precisa abrir o texto para montar o contexto e chamar a IA escolhida,
// e o provedor da IA recebe o texto da pergunta.
const PREFIXO = 'enc:v1:'

const lerChave = (valor) => {
  const texto = typeof valor === 'string' ? valor.trim() : ''
  if (!texto) return null
  if (/^[0-9a-fA-F]{64}$/.test(texto)) return Buffer.from(texto, 'hex')
  try {
    const bytes = Buffer.from(texto, 'base64')
    // Buffer.from aceita lixo silenciosamente; exige volta exata.
    if (bytes.length === 32 && bytes.toString('base64').replace(/=+$/, '') === texto.replace(/=+$/, '')) return bytes
  } catch { /* invalida abaixo */ }
  return 'invalida'
}

export const estadoCriptografia = (env = process.env) => {
  const atual = lerChave(env.HERMES_DATA_ENCRYPTION_KEY)
  const antiga = lerChave(env.HERMES_DATA_ENCRYPTION_KEY_OLD)
  return {
    configurada: Buffer.isBuffer(atual),
    invalida: atual === 'invalida' || antiga === 'invalida',
    rotacao: Buffer.isBuffer(atual) && Buffer.isBuffer(antiga),
    variaveis: {
      HERMES_DATA_ENCRYPTION_KEY: Boolean(String(env.HERMES_DATA_ENCRYPTION_KEY || '').trim()),
      HERMES_DATA_ENCRYPTION_KEY_OLD: Boolean(String(env.HERMES_DATA_ENCRYPTION_KEY_OLD || '').trim()),
    },
    pontaAPonta: false,
  }
}

const chaves = (env) => {
  const atual = lerChave(env.HERMES_DATA_ENCRYPTION_KEY)
  const antiga = lerChave(env.HERMES_DATA_ENCRYPTION_KEY_OLD)
  if (atual === 'invalida' || antiga === 'invalida') {
    throw new Error('Chave de criptografia do Hermes invalida: use 32 bytes em base64 ou 64 caracteres hex.')
  }
  return { atual: Buffer.isBuffer(atual) ? atual : null, antiga: Buffer.isBuffer(antiga) ? antiga : null }
}

export const estaCriptografado = (valor) => typeof valor === 'string' && valor.startsWith(PREFIXO)

export const criptografarTexto = (valor, contexto = '', env = process.env) => {
  if (valor === null || valor === undefined) return valor
  const texto = String(valor)
  if (estaCriptografado(texto)) return texto
  const { atual } = chaves(env)
  if (!atual) return texto // legado/sem chave: nao inventa protecao
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', atual, iv)
  cipher.setAAD(Buffer.from(String(contexto || 'hermes')))
  const cifrado = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return PREFIXO + [iv, tag, cifrado].map((b) => b.toString('base64url')).join('.')
}

export const descriptografarTexto = (valor, contexto = '', env = process.env) => {
  if (!estaCriptografado(valor)) return valor
  const partes = valor.slice(PREFIXO.length).split('.')
  if (partes.length !== 3) throw new Error('Dado criptografado do Hermes em formato invalido.')
  const [iv, tag, cifrado] = partes.map((p) => Buffer.from(p, 'base64url'))
  const { atual, antiga } = chaves(env)
  const candidatas = [atual, antiga].filter(Boolean)
  if (!candidatas.length) throw new Error('Dados criptografados sem a chave do Hermes no servidor.')
  let ultimoErro
  for (const chave of candidatas) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', chave, iv)
      decipher.setAAD(Buffer.from(String(contexto || 'hermes')))
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(cifrado), decipher.final()]).toString('utf8')
    } catch (e) { ultimoErro = e }
  }
  throw new Error('Nao consegui abrir um dado criptografado do Hermes (chave trocada ou dado alterado).', { cause: ultimoErro })
}

// Para migracao/rotacao: devolve o valor como deve ficar gravado agora.
// Sem chave atual, nao mexe. Com chave antiga, regrava com a atual.
export const valorParaGravar = (valor, contexto = '', env = process.env) => {
  if (valor === null || valor === undefined) return valor
  const { atual } = chaves(env)
  if (!atual) return valor
  const aberto = descriptografarTexto(valor, contexto, env)
  return criptografarTexto(aberto, contexto, env)
}
