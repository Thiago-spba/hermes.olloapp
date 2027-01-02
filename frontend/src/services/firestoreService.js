import { db } from './firebase'
import {
  collection, addDoc, setDoc, getDocs,
  doc, query, orderBy, limit, serverTimestamp, deleteDoc,
  getDoc, getDocFromCache, getDocFromServer
} from 'firebase/firestore'

export const createConversation = async (userId) => {
  const ref = await addDoc(collection(db, 'conversations', userId, 'chats'), {
    title: 'Nova conversa',
    titleSource: 'auto',
    messages: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    finished: false,
  })
  return ref.id
}

export const saveMessages = async (userId, conversationId, messages) => {
  const ref = doc(db, 'conversations', userId, 'chats', conversationId)
  await setDoc(ref, {
    messages: messages.map(m => ({ role: m.role, content: m.content, time: m.time, ...(m.modelKey ? { modelKey: m.modelKey } : {}) })),
    updatedAt: serverTimestamp(),
  }, { merge: true })
}

export const finishConversation = async (userId, conversationId, title, titleSource) => {
  const ref = doc(db, 'conversations', userId, 'chats', conversationId)
  await setDoc(ref, { title, ...(titleSource ? { titleSource } : {}), finished: true, updatedAt: serverTimestamp() }, { merge: true })
}

// Atualiza so o titulo (resumo do assunto), sem encerrar a conversa.
export const updateConversationTitle = async (userId, conversationId, title, titleSource) => {
  const ref = doc(db, 'conversations', userId, 'chats', conversationId)
  await setDoc(ref, { title, ...(titleSource ? { titleSource } : {}), updatedAt: serverTimestamp() }, { merge: true })
}

export const deleteConversation = async (userId, conversationId) => {
  const ref = doc(db, 'conversations', userId, 'chats', conversationId)
  await deleteDoc(ref)
}

export const getConversations = async (userId) => {
  const q = query(
    collection(db, 'conversations', userId, 'chats'),
    orderBy('updatedAt', 'desc'),
    limit(50)
  )
  const snapshot = await getDocs(q)
  const conversations = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
  return conversations
}

// Uma conversa só, direto pelo documento. Antes isto baixava TODAS as
// conversas (com todas as mensagens) para achar uma — era a demora de
// segundos ao reabrir o Hermes.
export const getConversation = async (userId, conversationId) => {
  const snapshot = await getDoc(doc(db, 'conversations', userId, 'chats', conversationId))
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null
}

// Reabertura instantânea: devolve primeiro a cópia guardada no aparelho
// (cache persistente) e busca a cópia fresca do servidor por trás,
// entregando em onRefresh. Sem cópia no aparelho, busca direto (um
// documento só). Erro de rede na atualização mantém a cópia local.
export const getConversationCacheFirst = async (userId, conversationId, onRefresh) => {
  const ref = doc(db, 'conversations', userId, 'chats', conversationId)
  let local = null
  try {
    const snapshot = await getDocFromCache(ref)
    if (snapshot.exists()) local = { id: snapshot.id, ...snapshot.data() }
  } catch { /* ainda não há cópia neste aparelho */ }
  if (!local) return getConversation(userId, conversationId)
  if (typeof onRefresh === 'function') {
    getDocFromServer(ref)
      .then((snapshot) => {
        if (snapshot.exists()) onRefresh({ id: snapshot.id, ...snapshot.data() })
      })
      .catch(() => { /* sem rede: fica a cópia do aparelho */ })
  }
  return local
}

// ============ PROJETOS ============

export const saveProject = async (userId, project) => {
  if (project.id) {
    const ref = doc(db, 'projects', userId, 'items', project.id)
    await setDoc(ref, { ...project, updatedAt: serverTimestamp() }, { merge: true })
    return project.id
  } else {
    const ref = await addDoc(collection(db, 'projects', userId, 'items'), {
      ...project,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return ref.id
  }
}

export const getProjects = async (userId) => {
  const q = query(collection(db, 'projects', userId, 'items'), orderBy('createdAt', 'desc'))
  const snapshot = await getDocs(q)
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
}

export const deleteProject = async (userId, projectId) => {
  const ref = doc(db, 'projects', userId, 'items', projectId)
  await deleteDoc(ref)
}