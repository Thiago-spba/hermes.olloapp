import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'crypto'
import {
  criptografarTexto, descriptografarTexto, estaCriptografado,
  estadoCriptografia, valorParaGravar,
} from './criptografia.js'

const chave = () => randomBytes(32).toString('base64')

test('sem chave mantem legado e nao promete protecao', () => {
  assert.equal(criptografarTexto('segredo', 'u:campo', {}), 'segredo')
  assert.equal(descriptografarTexto('segredo', 'u:campo', {}), 'segredo')
  assert.equal(estadoCriptografia({}).configurada, false)
  assert.equal(estadoCriptografia({}).pontaAPonta, false)
})

test('com chave cifra, abre e nao vaza o texto', () => {
  const env = { HERMES_DATA_ENCRYPTION_KEY: chave() }
  const cifrado = criptografarTexto('igreja sábado 19h', 'uid1:agenda.title', env)
  assert.ok(estaCriptografado(cifrado))
  assert.ok(!cifrado.includes('igreja'))
  assert.equal(descriptografarTexto(cifrado, 'uid1:agenda.title', env), 'igreja sábado 19h')
  // Contexto diferente (outro usuario/campo) nao abre.
  assert.throws(() => descriptografarTexto(cifrado, 'uid2:agenda.title', env))
})

test('chave hex de 64 caracteres tambem vale; invalida falha claro', () => {
  const env = { HERMES_DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex') }
  assert.equal(descriptografarTexto(criptografarTexto('ok', 'x', env), 'x', env), 'ok')
  assert.equal(estadoCriptografia({ HERMES_DATA_ENCRYPTION_KEY: 'curta' }).invalida, true)
  assert.throws(() => criptografarTexto('ok', 'x', { HERMES_DATA_ENCRYPTION_KEY: 'curta' }), /invalida/)
})

test('migracao: texto antigo vira cifrado sem perder conteudo', () => {
  const env = { HERMES_DATA_ENCRYPTION_KEY: chave() }
  const gravado = valorParaGravar('memoria antiga', 'uid:memory.value', env)
  assert.ok(estaCriptografado(gravado))
  assert.equal(descriptografarTexto(gravado, 'uid:memory.value', env), 'memoria antiga')
})

test('rotacao: abre com chave antiga e regrava com a atual', () => {
  const antiga = chave(); const atual = chave()
  const cifradoAntigo = criptografarTexto('dado', 'uid:grade', { HERMES_DATA_ENCRYPTION_KEY: antiga })
  const env = { HERMES_DATA_ENCRYPTION_KEY: atual, HERMES_DATA_ENCRYPTION_KEY_OLD: antiga }
  assert.equal(descriptografarTexto(cifradoAntigo, 'uid:grade', env), 'dado')
  const regravado = valorParaGravar(cifradoAntigo, 'uid:grade', env)
  assert.equal(descriptografarTexto(regravado, 'uid:grade', env), 'dado')
  assert.throws(() => descriptografarTexto(regravado, 'uid:grade', { HERMES_DATA_ENCRYPTION_KEY: antiga }))
  assert.equal(estadoCriptografia(env).rotacao, true)
})

test('estado nunca devolve valor de chave', () => {
  const segredo = chave()
  const estado = estadoCriptografia({ HERMES_DATA_ENCRYPTION_KEY: segredo })
  assert.ok(!JSON.stringify(estado).includes(segredo))
  assert.equal(estado.variaveis.HERMES_DATA_ENCRYPTION_KEY, true)
})
