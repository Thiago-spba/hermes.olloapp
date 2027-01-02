import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INTERVALO_ATUALIZACAO_SW_MS,
  INTERVALO_RECARGA_NOVA_VERSAO_MS,
  assinaturaMensagens,
  deveProcurarAtualizacao,
  deveRecarregarNovaVersao,
  podeAplicarConversaAtualizada,
} from './reabertura.js'

const mensagens = [
  { role: 'user', content: 'oi', time: '10:00' },
  { role: 'assistant', content: 'olá', time: '10:01' },
]

test('atualização do app é procurada ao abrir e com trava curta', () => {
  const agora = 1_800_000_000_000
  assert.equal(deveProcurarAtualizacao(null, agora), true)
  assert.equal(deveProcurarAtualizacao(agora - 1000, agora), false)
  assert.equal(deveProcurarAtualizacao(agora - INTERVALO_ATUALIZACAO_SW_MS, agora), true)
  // Trava curta (minutos), nunca horas: publicação nova entra no mesmo dia.
  assert.ok(INTERVALO_ATUALIZACAO_SW_MS <= 5 * 60 * 1000)
})

test('recarga de versão nova acontece uma vez, sem loop', () => {
  const agora = 1_800_000_000_000
  assert.equal(deveRecarregarNovaVersao(null, agora), true)
  assert.equal(deveRecarregarNovaVersao(agora - 1000, agora), false)
  assert.equal(deveRecarregarNovaVersao(agora - INTERVALO_RECARGA_NOVA_VERSAO_MS, agora), true)
})

test('conversa fresca só entra se a tela retomada não foi mexida', () => {
  const retomada = { id: 'c1', assinatura: assinaturaMensagens(mensagens) }
  const novas = [...mensagens, { role: 'assistant', content: 'mais', time: '10:02' }]
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c1', messages: mensagens,
    messagesAtualizadas: novas,
  }), true)
  // pessoa já mandou outra mensagem: a cópia do servidor não sobrescreve
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c1',
    messages: [...mensagens, { role: 'user', content: 'nova', time: '10:03' }],
    messagesAtualizadas: novas,
  }), false)
  // outra conversa, envio em andamento ou anônimo: não aplica
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c2', messages: mensagens,
    messagesAtualizadas: novas,
  }), false)
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c1', messages: mensagens,
    isLoading: true, messagesAtualizadas: novas,
  }), false)
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c1', messages: mensagens,
    anonymous: true, messagesAtualizadas: novas,
  }), false)
  // sem mudança real: não re-renderiza à toa
  assert.equal(podeAplicarConversaAtualizada({
    conversaRetomada: retomada, conversationId: 'c1', messages: mensagens,
    messagesAtualizadas: mensagens,
  }), false)
})
