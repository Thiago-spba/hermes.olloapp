import { useState, useRef, useCallback } from 'react'
import {
  createConversation,
  saveMessages,
  finishConversation,
  getConversations,
  getConversation,
  getConversationCacheFirst,
  updateConversationTitle,
} from '../services/firestoreService'
import { gerarTituloResumo } from '../services/api'
import { listaSegura, mensagensSeguras } from '../utils/dadosAntigos'
import {
  precisaTituloResumo,
  primeiraTroca,
  tituloLocalParaSalvar,
  tituloPodeSerCorrigido,
} from '../utils/tituloConversa'

const INACTIVITY_LIMIT = 60 * 60 * 1000
const TITULO_RETRY_MS = 30 * 1000
const MAX_REPAROS_HISTORICO = 5

const useConversation = (userId) => {
  const [conversationId, setConversationId] = useState(null)
  const [conversations, setConversations] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const inactivityTimer = useRef(null)
  const currentMessages = useRef([])
  const conversationIdRef = useRef(null)
  const creatingRef = useRef(false)
  const tituloEmAndamentoRef = useRef(new Set())
  const tituloUltimaTentativaRef = useRef(new Map())

  const refletirTitulo = useCallback((id, title, titleSource) => {
    setConversations(prev => listaSegura(prev).map(c =>
      c?.id === id ? { ...c, title, titleSource } : c))
  }, [])

  // Titulo-resumo do assunto. Nao e "uma tentativa e nunca mais": se o Jr
  // falhar/limitar, o titulo local fica como automatico e a proxima
  // mensagem ou abertura do historico tenta de novo (com pausa de 30s).
  // Manual/resumo/aula nunca sao sobrescritos; Quebra-Galho nao passa por
  // outra IA nem para titulo, fica com o titulo local.
  const tentarTituloResumo = useCallback(async (convOuId, messages, { forcar = false } = {}) => {
    if (!userId) return false
    const id = typeof convOuId === 'string' ? convOuId : convOuId?.id
    if (!id || tituloEmAndamentoRef.current.has(id)) return false
    const agora = Date.now()
    if (!forcar && agora - (tituloUltimaTentativaRef.current.get(id) || 0) < TITULO_RETRY_MS) return false
    tituloEmAndamentoRef.current.add(id)
    tituloUltimaTentativaRef.current.set(id, agora)
    try {
      const convSalva = typeof convOuId === 'object' && convOuId?.messages
        ? convOuId
        : await getConversation(userId, id)
      if (!convSalva) return false
      const conv = { ...convSalva, messages: mensagensSeguras(messages || convSalva.messages) }
      if (!precisaTituloResumo(conv)) return false
      const troca = primeiraTroca(conv.messages)
      const titulo = await gerarTituloResumo(troca.pergunta, troca.resposta)
      if (!titulo) return false
      // Confere de novo antes de gravar: edicao manual durante a chamada vence.
      const atual = await getConversation(userId, id)
      if (!atual || !tituloPodeSerCorrigido({ ...atual, messages: conv.messages })) return false
      await updateConversationTitle(userId, id, titulo, 'resumo')
      refletirTitulo(id, titulo, 'resumo')
      return true
    } catch {
      return false
    } finally {
      tituloEmAndamentoRef.current.delete(id)
    }
  }, [userId, refletirTitulo])

  // Grava logo um titulo local legivel (historico nunca fica "Nova conversa"
  // depois da primeira troca), sem fechar a porta para o resumo corrigir.
  const garantirTituloLocal = useCallback(async (id, messages) => {
    if (!userId || !id) return null
    try {
      const conv = await getConversation(userId, id)
      if (!conv) return null
      const atual = { ...conv, messages: mensagensSeguras(messages || conv.messages) }
      if (!tituloPodeSerCorrigido(atual)) return atual
      const local = tituloLocalParaSalvar(atual.messages)
      if (local.title && (conv.title !== local.title || conv.titleSource !== local.titleSource)) {
        await updateConversationTitle(userId, id, local.title, local.titleSource)
        refletirTitulo(id, local.title, local.titleSource)
        return { ...atual, ...local }
      }
      return atual
    } catch {
      return null
    }
  }, [userId, refletirTitulo])

  const loadHistory = useCallback(async () => {
    if (!userId) return
    setLoadingHistory(true)
    try {
      const list = listaSegura(await getConversations(userId))
      setConversations(list)
      // Repara titulos antigos presos no automatico local, poucos por vez
      // para nao gastar a cota gratuita do Jr de uma vez. Abrir o historico
      // de novo continua os proximos; titulo manual/resumo nao entra aqui.
      const candidatos = list
        .map(c => ({ ...c, messages: mensagensSeguras(c?.messages) }))
        .filter(precisaTituloResumo)
        .slice(0, MAX_REPAROS_HISTORICO)
      void (async () => {
        for (const conv of candidatos) await tentarTituloResumo(conv, conv.messages)
      })()
    } finally {
      setLoadingHistory(false)
    }
  }, [userId, tentarTituloResumo])

  const removeConversation = useCallback((id) => {
    setConversations(prev => listaSegura(prev).filter(c => c?.id !== id))
  }, [])

  const startNewConversation = useCallback(async () => {
    if (!userId) return null
    if (creatingRef.current) return conversationIdRef.current
    creatingRef.current = true
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    try {
      const id = await createConversation(userId)
      setConversationId(id)
      conversationIdRef.current = id
      currentMessages.current = []
      localStorage.setItem('hermes-conv-id', id)
      return id
    } finally {
      creatingRef.current = false
    }
  }, [userId])

  const resumeSavedConversation = useCallback(async (onRefresh) => {
    if (!userId) return null
    const savedId = localStorage.getItem('hermes-conv-id')
    if (!savedId) return null
    try {
      // Cópia do aparelho primeiro (instantânea); a fresca do servidor
      // chega depois em onRefresh, sem segurar a abertura.
      const conv = await getConversationCacheFirst(userId, savedId, (fresca) => {
        const mensagens = mensagensSeguras(fresca?.messages)
        if (mensagens.length > 0 && conversationIdRef.current === savedId) {
          currentMessages.current = mensagens
          onRefresh?.({ ...fresca, messages: mensagens })
        }
      })
      const mensagens = mensagensSeguras(conv?.messages)
      if (conv && mensagens.length > 0) {
        setConversationId(savedId)
        conversationIdRef.current = savedId
        currentMessages.current = mensagens
        void tentarTituloResumo({ ...conv, messages: mensagens }, mensagens)
        return { ...conv, messages: mensagens }
      }
      // Conversa confirmada vazia/inexistente: aí sim limpa o atalho.
      localStorage.removeItem('hermes-conv-id')
    } catch (error) {
      // Falha passageira (rede/servidor) não apaga o atalho: na próxima
      // abertura a mesma conversa continua sendo retomada.
      console.error('Erro ao retomar conversa:', error)
    }
    return null
  }, [userId, tentarTituloResumo])

  const tituloParaEncerrar = useCallback(async (id, messages) => {
    try {
      const conv = await getConversation(userId, id)
      if (conv && !tituloPodeSerCorrigido({ ...conv, messages })) {
        return { title: conv.title, titleSource: conv.titleSource }
      }
      if (conv?.titleSource === 'auto' && conv.title) {
        return { title: conv.title, titleSource: 'auto' }
      }
    } catch { /* segue com o automatico local */ }
    return tituloLocalParaSalvar(messages)
  }, [userId])

  const onMessagesUpdate = useCallback(async (messages) => {
    if (!userId) return
    let id = conversationIdRef.current
    if (!id) {
      if (creatingRef.current) return
      id = await startNewConversation()
      if (!id) return
    }
    currentMessages.current = messages
    await saveMessages(userId, id, messages)
    const conv = await garantirTituloLocal(id, messages)
    if (conv) void tentarTituloResumo(conv, messages)
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    inactivityTimer.current = setTimeout(async () => {
      const { title, titleSource } = await tituloParaEncerrar(id, currentMessages.current)
      await finishConversation(userId, id, title, titleSource)
      await startNewConversation()
      await loadHistory()
    }, INACTIVITY_LIMIT)
  }, [userId, startNewConversation, loadHistory, garantirTituloLocal, tentarTituloResumo, tituloParaEncerrar])

  const finishAndStartNew = useCallback(async (messages) => {
    if (!userId) return
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    const id = conversationIdRef.current
    if (id && messages && messages.some(m => m.role === 'user')) {
      const { title, titleSource } = await tituloParaEncerrar(id, messages)
      await finishConversation(userId, id, title, titleSource)
    }
    localStorage.removeItem('hermes-conv-id')
    conversationIdRef.current = null
    setConversationId(null)
    await startNewConversation()
    await loadHistory()
  }, [userId, startNewConversation, loadHistory, tituloParaEncerrar])

  const resumeConversation = useCallback(async (id, onRefresh) => {
    if (!userId || !id) return null
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    try {
      const conv = await getConversationCacheFirst(userId, id, (fresca) => {
        const mensagens = mensagensSeguras(fresca?.messages)
        if (mensagens.length > 0 && conversationIdRef.current === id) {
          currentMessages.current = mensagens
          onRefresh?.(mensagens)
        }
      })
      const mensagens = mensagensSeguras(conv?.messages)
      if (conv && mensagens.length > 0) {
        setConversationId(id)
        conversationIdRef.current = id
        currentMessages.current = mensagens
        localStorage.setItem('hermes-conv-id', id)
        void tentarTituloResumo({ ...conv, messages: mensagens }, mensagens)
        return mensagens
      }
    } catch (error) {
      console.error('Erro ao resgatar conversa:', error)
    }
    return null
  }, [userId, tentarTituloResumo])

  const initConversation = useCallback(async () => {
    if (!userId) return
    await startNewConversation()
  }, [userId, startNewConversation])

  return {
    conversationId,
    conversations,
    loadingHistory,
    onMessagesUpdate,
    finishAndStartNew,
    resumeConversation,
    resumeSavedConversation,
    loadHistory,
    startNewConversation,
    removeConversation,
    initConversation,
  }
}

export default useConversation
