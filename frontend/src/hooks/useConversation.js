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
import gerarTitulo from '../utils/titulo'
import { listaSegura, mensagensSeguras } from '../utils/dadosAntigos'

const INACTIVITY_LIMIT = 60 * 60 * 1000

const generateTitle = (messages) => gerarTitulo(messages)

const useConversation = (userId) => {
  const [conversationId, setConversationId] = useState(null)
  const [conversations, setConversations] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const inactivityTimer = useRef(null)
  const currentMessages = useRef([])
  const conversationIdRef = useRef(null)
  // Evita criar conversa duplicada em chamadas simultâneas
  const creatingRef = useRef(false)
  // Conversas em que o titulo-resumo ja foi tentado (uma vez por conversa)
  const tituloTentadoRef = useRef(new Set())

  const loadHistory = useCallback(async () => {
    if (!userId) return
    setLoadingHistory(true)
    try {
      const list = await getConversations(userId)
      setConversations(listaSegura(list))
    } finally {
      setLoadingHistory(false)
    }
  }, [userId])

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
  }, [userId])


  // Titulo-resumo do assunto: uma unica vez, logo apos a primeira troca.
  // So troca se o titulo ainda for o automatico ("Nova conversa"); titulo
  // editado na mao nunca e sobrescrito. Falha mantem o titulo local.
  const tentarTituloResumo = useCallback(async (id, messages) => {
    if (!userId || !id || tituloTentadoRef.current.has(id)) return
    const usuarios = messages.filter(m => m.role === 'user' && m.content)
    const respostas = messages.filter(m => m.role === 'assistant' && m.content &&
      !/^Não há problema sem solução/.test(String(m.content).trim()))
    if (usuarios.length !== 1 || respostas.length < 1) return
    // Quebra-Galho nao passa por outra IA nem para titulo-resumo.
    if (respostas[0].modelKey === 'thiago-quebra-galho' || String(respostas[0].content).includes('⟦VIA:')) return
    // Modo Aula ja traz "TITULO: ..." na resposta; nao gasta chamada
    if (/^\s*T[ÍI]TULO:/i.test(String(respostas[0].content))) return
    tituloTentadoRef.current.add(id)
    try {
      const conv = await getConversation(userId, id)
      if (conv?.title && conv.title !== 'Nova conversa') return
      const titulo = await gerarTituloResumo(String(usuarios[0].content), String(respostas[0].content))
      if (!titulo) return
      // Confere de novo antes de gravar: se o usuario editou na mao
      // enquanto a chamada rodava, o titulo dele vence.
      const atual = await getConversation(userId, id)
      if (atual?.title && atual.title !== 'Nova conversa') return
      await updateConversationTitle(userId, id, titulo)
    } catch { /* mantem o titulo automatico local */ }
  }, [userId])

  // Ao encerrar, preserva titulo-resumo ou editado na mao; so usa o
  // automatico local se a conversa ainda estiver como "Nova conversa".
  const tituloParaEncerrar = useCallback(async (id, messages) => {
    try {
      const conv = await getConversation(userId, id)
      if (conv?.title && conv.title !== 'Nova conversa') return conv.title
    } catch { /* segue com o automatico */ }
    return generateTitle(messages)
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
    tentarTituloResumo(id, messages)
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    inactivityTimer.current = setTimeout(async () => {
      const title = await tituloParaEncerrar(id, currentMessages.current)
      await finishConversation(userId, id, title)
      await startNewConversation()
      await loadHistory()
    }, INACTIVITY_LIMIT)
  }, [userId, startNewConversation, loadHistory, tentarTituloResumo, tituloParaEncerrar])

  const finishAndStartNew = useCallback(async (messages) => {
    if (!userId) return
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    const id = conversationIdRef.current
    if (id && messages && messages.some(m => m.role === 'user')) {
      const title = await tituloParaEncerrar(id, messages)
      await finishConversation(userId, id, title)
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
        return mensagens
      }
    } catch (error) {
      console.error('Erro ao resgatar conversa:', error)
    }
    return null
  }, [userId])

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