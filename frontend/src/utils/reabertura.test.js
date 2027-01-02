import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INTERVALO_ATUALIZACAO_SW_MS,
  assinaturaMensagens,
  deveProcurarAtualizacao,
  podeAplicarConversaAtualizada,
} from './reabertura.js'

const mensagens = [
  { role: 'user', content: 'oi', time: '10:00' },
  { role: 'assistant', content: 'olá', time: '10:01' },
]

test('atualização do app não é procurada a cada volta para a tela', () => {
  const agora = 1_800_000_000_000
  assert.equal(deveProcurarAtualizacao(null, agora), true)
  assert.equal(deveProcurarAtualizacao(agora - 1000, agora), false)
  assert.equal(deveProcurarAtualizacao(agora - INTERVALO_ATUALIZACAO_SW_MS, agora), true)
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
