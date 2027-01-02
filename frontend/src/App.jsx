import { useState, useEffect, useRef, useCallback } from "react";
import { auth } from "./services/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Header from "./components/Header";
import ChatMessage from "./components/ChatMessage";
import ChatInput from "./components/ChatInput";
import Login from "./components/Login";
import PinSetup from "./components/PinSetup";
import ConversationList from "./components/ConversationList";
import ModelSelector from "./components/ModelSelector";
import PrivacyCard from "./components/PrivacyCard";
import { modoHumanizarValido } from "./utils/humanizar";
import { CHAVES_PREFERENCIAS, lerBooleano, modosSemConflito, salvarBooleano } from "./utils/preferencias";
import { assinaturaMensagens, podeAplicarConversaAtualizada } from "./utils/reabertura";
import ProjectsModal from "./components/ProjectsModal";
import KnowledgePanel from "./components/KnowledgePanel";
import NotebookPanel from "./components/NotebookPanel";
import AjudanteGrade from "./components/AjudanteGrade";
import PerfilUsuario from "./components/PerfilUsuario";
import useChat from "./hooks/useChat";
import useConversation from "./hooks/useConversation";
import { checkHealth, getPerfil, listarAgenda, acaoCompromisso } from "./services/api";
import { sincronizarPushExistente } from "./utils/pushAgenda";
import Agenda, { AgendaPopup } from "./components/Agenda";

const WelcomeScreen = ({ isDark }) => {
  const [greeting, setGreeting] = useState("");
  const [typedText, setTypedText] = useState("");
  const [currentPhraseIndex, setCurrentPhraseIndex] = useState(0);
  const [fadePhrase, setFadePhrase] = useState(true);
  const rotatingPhrases = [
    { icon: "💻", text: "O código é poesia" },
    { icon: "📚", text: "Aprender é evoluir" },
    { icon: "🎙️", text: "Pergunte sem medo" },
    { icon: "📎", text: "Arraste arquivos aqui" },
    { icon: "🧠", text: "Modo Estudo transforma respostas" },
    { icon: "🔍", text: "Analiso imagens e documentos" },
    { icon: "⚡", text: "Respostas em tempo real" },
    { icon: "🎓", text: "Thiago Doutor disponível" },
  ];
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setGreeting("Bom dia");
    else if (hour >= 12 && hour < 18) setGreeting("Boa tarde");
    else if (hour >= 18 && hour < 24) setGreeting("Boa noite");
    else setGreeting("Boa madrugada");
  }, []);
  useEffect(() => {
    if (!greeting) return;
    const fullText = `${greeting}! Como posso ajudar você hoje?`;
    let i = 0;
    setTypedText("");
    const timer = setInterval(() => {
      if (i <= fullText.length) {
        setTypedText(fullText.slice(0, i));
        i++;
      } else clearInterval(timer);
    }, 60);
    return () => clearInterval(timer);
  }, [greeting]);
  useEffect(() => {
    const interval = setInterval(() => {
      setFadePhrase(false);
      setTimeout(() => {
        setCurrentPhraseIndex((prev) => (prev + 1) % rotatingPhrases.length);
        setFadePhrase(true);
      }, 300);
    }, 5000);
    return () => clearInterval(interval);
  }, []);
  const currentPhrase = `${rotatingPhrases[currentPhraseIndex].icon} "${rotatingPhrases[currentPhraseIndex].text}"`;
  return (
    <div style={styles.welcomeContainer}>
      <div style={styles.welcomeContent}>
        <div style={styles.codeAnimation}>
          <span
            style={{
              ...styles.codeChar,
              animation: "floatSoft 2.5s ease-in-out infinite",
              animationDelay: "0s",
            }}
          >
            &lt;
          </span>
          <span
            style={{
              ...styles.codeChar,
              animation: "floatSoft 2.5s ease-in-out infinite",
              animationDelay: "0.4s",
            }}
          >
            /
          </span>
          <span
            style={{
              ...styles.codeChar,
              animation: "floatSoft 2.5s ease-in-out infinite",
              animationDelay: "0.8s",
            }}
          >
            &gt;
          </span>
        </div>
        <div style={styles.greetingContainer}>
          <p
            style={{
              ...styles.greetingText,
              color: isDark ? "#e0e0e0" : "#1a1a1a",
            }}
          >
            {typedText}
            <span style={styles.cursor}>|</span>
          </p>
        </div>
        <div style={styles.rotatingContainer}>
          <div
            style={{
              ...styles.rotatingText,
              backgroundColor: isDark
                ? "rgba(0,229,255,0.08)"
                : "rgba(0,114,86,0.06)",
              color: isDark ? "#00e5aa" : "#007a55",
              opacity: fadePhrase ? 1 : 0,
              transform: fadePhrase ? "translateY(0)" : "translateY(5px)",
              transition: "opacity 0.3s ease, transform 0.3s ease",
            }}
          >
            {currentPhrase}
          </div>
        </div>
      </div>
    </div>
  );
};

const LoadingScreen = () => (
  <div style={styles.loadingContainer}>
    <div style={styles.loadingContent}>
      <div style={styles.codeAnimationLoading}>
        <span
          style={{
            ...styles.codeCharLoading,
            animation: "floatSoft 2.5s ease-in-out infinite",
            animationDelay: "0s",
          }}
        >
          &lt;
        </span>
        <span
          style={{
            ...styles.codeCharLoading,
            animation: "floatSoft 2.5s ease-in-out infinite",
            animationDelay: "0.4s",
          }}
        >
          /
        </span>
        <span
          style={{
            ...styles.codeCharLoading,
            animation: "floatSoft 2.5s ease-in-out infinite",
            animationDelay: "0.8s",
          }}
        >
          &gt;
        </span>
      </div>
      <div style={styles.loadingText}>Inicializando HERMES...</div>
    </div>
  </div>
);

const App = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showKnowledge, setShowKnowledge] = useState(false);
  const [showNotebook, setShowNotebook] = useState(false);
  const modosIniciais = modosSemConflito({
    estudo: lerBooleano(localStorage, CHAVES_PREFERENCIAS.estudo),
    aula: lerBooleano(localStorage, CHAVES_PREFERENCIAS.aula),
    ajudante: lerBooleano(localStorage, CHAVES_PREFERENCIAS.ajudante),
  });
  const [studyMode, setStudyMode] = useState(modosIniciais.estudo);
  const [aulaMode, setAulaMode] = useState(modosIniciais.aula);
  const [ajudanteMode, setAjudanteMode] = useState(modosIniciais.ajudante);
  useEffect(() => { salvarBooleano(localStorage, CHAVES_PREFERENCIAS.estudo, studyMode); }, [studyMode]);
  useEffect(() => { salvarBooleano(localStorage, CHAVES_PREFERENCIAS.aula, aulaMode); }, [aulaMode]);
  useEffect(() => { salvarBooleano(localStorage, CHAVES_PREFERENCIAS.ajudante, ajudanteMode); }, [ajudanteMode]);
  const [showGrade, setShowGrade] = useState(false);
  const [showAgenda, setShowAgenda] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [compromissoVencido, setCompromissoVencido] = useState(null);
  const [showPerfil, setShowPerfil] = useState(false);
  const fecharPerfil = () => {
    if (user) localStorage.setItem("hermes-perfil-visto-" + user.uid, "1");
    setShowPerfil(false);
  };
  const mainRef = useRef(null);
  const isUserScrolling = useRef(false);
  const scrollTimeout = useRef(null);
  const saveDebounceRef = useRef(null);
  const lastAssistantCountRef = useRef(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem("hermes-theme");
    return saved ? saved === "dark" : true;
  });

  const [docMode, setDocMode] = useState(() => {
    return localStorage.getItem("hermes-doc-mode") === "1";
  });
  useEffect(() => {
    localStorage.setItem("hermes-doc-mode", docMode ? "1" : "0");
  }, [docMode]);
  const toggleDocMode = () => setDocMode((prev) => !prev);

  const [humanizeMode, setHumanizeMode] = useState(() =>
    modoHumanizarValido(
      localStorage.getItem("hermes-humanize-mode"),
      localStorage.getItem("hermes-humanize")
    )
  );
  useEffect(() => {
    localStorage.setItem("hermes-humanize-mode", humanizeMode);
    localStorage.setItem("hermes-humanize", humanizeMode === "off" ? "0" : "1");
  }, [humanizeMode]);

  const [docTitle, setDocTitle] = useState(() => {
    return localStorage.getItem("hermes-doc-title") || "";
  });
  useEffect(() => {
    localStorage.setItem("hermes-doc-title", docTitle);
  }, [docTitle]);

  const {
    conversationId,
    conversations,
    loadingHistory,
    onMessagesUpdate,
    finishAndStartNew,
    resumeConversation,
    resumeSavedConversation,
    loadHistory,
    removeConversation,
    startNewConversation,
  } = useConversation(user?.uid);
  const userId = user?.uid;
  const {
    messages,
    isLoading,
    sendUserMessage,
    clearChat,
    loadMessages,
    selectedModel,
    changeModel,
    activeProject,
    setActiveProject,
  } = useChat(studyMode, humanizeMode, aulaMode, ajudanteMode, anonymous);
  const showWelcomeScreen =
    !isLoading && messages.filter((m) => m.role === "user").length === 0;
  // Reabertura: guarda como a conversa retomada estava para a cópia fresca
  // do servidor só entrar se a pessoa ainda não mexeu na tela.
  const conversaRetomadaRef = useRef(null);
  const messagesRef = useRef(messages);
  const isLoadingRef = useRef(isLoading);
  const anonymousRef = useRef(anonymous);
  const conversationIdRef = useRef(conversationId);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { isLoadingRef.current = isLoading; }, [isLoading]);
  useEffect(() => { anonymousRef.current = anonymous; }, [anonymous]);
  useEffect(() => { conversationIdRef.current = conversationId; }, [conversationId]);
  const aplicarConversaFresca = useCallback((id, mensagensFrescas) => {
    if (!podeAplicarConversaAtualizada({
      conversaRetomada: conversaRetomadaRef.current,
      conversationId: conversationIdRef.current,
      messages: messagesRef.current,
      isLoading: isLoadingRef.current,
      anonymous: anonymousRef.current,
      messagesAtualizadas: mensagensFrescas,
    })) return;
    conversaRetomadaRef.current = { id, assinatura: assinaturaMensagens(mensagensFrescas) };
    lastAssistantCountRef.current = mensagensFrescas.filter(
      (m) => m.role === "assistant",
    ).length;
    loadMessages(mensagensFrescas);
  }, [loadMessages]);

  const scrollToBottom = useCallback(() => {
    if (isUserScrolling.current) return;
    setTimeout(() => {
      const c = mainRef.current;
      if (c) c.scrollTo({ top: c.scrollHeight, behavior: "smooth" });
    }, 50);
  }, []);

  // Usado ao abrir/trocar de conversa: pula direto pro final (sem
  // animacao, sem checar se o usuario esta rolando manualmente),
  // dando tempo para a lista inteira de mensagens renderizar primeiro
  const scrollToBottomInstant = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const c = mainRef.current;
        if (c) c.scrollTo({ top: c.scrollHeight, behavior: "auto" });
      });
    });
  }, []);

  const handleUserScroll = useCallback(() => {
    isUserScrolling.current = true;
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      isUserScrolling.current = false;
    }, 3000);
    const c = mainRef.current;
    if (c) {
      try { localStorage.setItem(CHAVES_PREFERENCIAS.rolagem, String(Math.round(c.scrollTop))); } catch {}
      setShowScrollTop(c.scrollTop > 260);
      const distanceFromBottom = c.scrollHeight - c.scrollTop - c.clientHeight;
      setShowScrollDown(distanceFromBottom > 260);
    }
  }, []);

  const scrollToTop = useCallback(() => {
    const c = mainRef.current;
    if (c) c.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const scrollToBottomManual = useCallback(() => {
    const c = mainRef.current;
    if (c) c.scrollTo({ top: c.scrollHeight, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last && last.role === "user") scrollToBottom();
  }, [messages.length, scrollToBottom]);

  useEffect(() => {
    if (isLoading) scrollToBottom();
  }, [isLoading, scrollToBottom]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        const p = localStorage.getItem("hermes-pin-setup-" + firebaseUser.uid);
        const temSenha = firebaseUser.providerData.some((i) => i.providerId === "password");
        if (!p && !temSenha) setShowPinSetup(true);
      }
    });
    return () => unsubscribe();
  }, []);

  // Primeiro acesso: abre o "Meu perfil" uma vez (depois da tela do PIN) se a pessoa ainda nao tem perfil
  useEffect(() => {
    if (!user || showPinSetup) return;
    if (localStorage.getItem("hermes-perfil-visto-" + user.uid)) return;
    let vivo = true;
    getPerfil()
      .then((r) => {
        if (!vivo) return;
        if (r.perfil && Object.keys(r.perfil).length) localStorage.setItem("hermes-perfil-visto-" + user.uid, "1");
        else setShowPerfil(true);
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [user, showPinSetup]);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const conv = await resumeSavedConversation((fresca) =>
        aplicarConversaFresca(fresca.id, fresca.messages));
      if (conv?.messages?.length > 0) {
        conversaRetomadaRef.current = {
          id: conv.id,
          assinatura: assinaturaMensagens(conv.messages),
        };
        lastAssistantCountRef.current = conv.messages.filter(
          (m) => m.role === "assistant",
        ).length;
        loadMessages(conv.messages);
        const rolagemSalva = Number(localStorage.getItem(CHAVES_PREFERENCIAS.rolagem));
        if (Number.isFinite(rolagemSalva) && rolagemSalva > 0) {
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (mainRef.current) mainRef.current.scrollTop = rolagemSalva;
          }));
        } else scrollToBottomInstant();
      }
    };
    load();
  }, [user, resumeSavedConversation, loadMessages, scrollToBottomInstant, aplicarConversaFresca]);

  useEffect(() => {
    if (!userId || isLoading || anonymous) return;
    const assistantMsgs = messages.filter(
      (m) => m.role === "assistant" && m.content,
    );
    if (assistantMsgs.length === 0) return;
    if (assistantMsgs.length <= lastAssistantCountRef.current) return;
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(async () => {
      const current = messages.filter(
        (m) => m.role === "assistant" && m.content,
      ).length;
      if (current <= lastAssistantCountRef.current) return;
      lastAssistantCountRef.current = current;
      await onMessagesUpdate(messages);
    }, 1500);
  }, [isLoading, messages, userId, onMessagesUpdate, anonymous]);


  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.remove("light");
      root.style.colorScheme = "dark";
    } else {
      root.classList.add("light");
      root.style.colorScheme = "light";
    }
    localStorage.setItem("hermes-theme", isDark ? "dark" : "light");
  }, [isDark]);

  useEffect(() => {
    const verify = async () => {
      setIsConnected(await checkHealth());
    };
    verify();
    const interval = setInterval(verify, 30000);
    return () => clearInterval(interval);
  }, []);

  const verificarAgenda = useCallback(async () => {
    if (!user) return;
    try {
      const r = await listarAgenda();
      const vencido = (r.vencidos || [])[0] || null;
      setCompromissoVencido((atual) => atual?.id === vencido?.id ? atual : vencido);
    } catch {}
  }, [user]);
  useEffect(() => {
    if (!user) return undefined;
    sincronizarPushExistente();
    verificarAgenda();
    const t = setInterval(verificarAgenda, 60000);
    const voltar = () => { if (document.visibilityState === "visible") verificarAgenda(); };
    document.addEventListener("visibilitychange", voltar);
    const aoTocarPush = (e) => { if (e.data?.tipo === "hermes-agenda") verificarAgenda(); };
    navigator.serviceWorker?.addEventListener?.("message", aoTocarPush);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voltar); navigator.serviceWorker?.removeEventListener?.("message", aoTocarPush); };
  }, [user, verificarAgenda]);
  const responderCompromisso = async (item, acao) => {
    setCompromissoVencido(null);
    try { await acaoCompromisso(item.id, acao); } catch {}
    verificarAgenda();
  };

  const toggleTheme = () => setIsDark((prev) => !prev);
  const handleLogout = async () => {
    await signOut(auth);
    setAnonymous(false);
    clearChat();
    localStorage.removeItem("hermes-conv-id");
  };
  const handleHistoryClick = async () => {
    await loadHistory();
    setShowHistory(true);
  };

  const alternarAnonima = (ligar) => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    setAnonymous(ligar);
    lastAssistantCountRef.current = 0;
    clearChat();
    setShowHistory(false);
  };
  const handleSelectConversation = async (conv) => {
    setAnonymous(false);
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    const msgs = await resumeConversation(conv.id, (frescas) =>
      aplicarConversaFresca(conv.id, frescas));
    if (msgs && msgs.length > 0) {
      conversaRetomadaRef.current = {
        id: conv.id,
        assinatura: assinaturaMensagens(msgs),
      };
      lastAssistantCountRef.current = msgs.filter(
        (m) => m.role === "assistant",
      ).length;
      loadMessages(msgs);
      scrollToBottomInstant();
    }
    setShowHistory(false);
  };

  const handleNewConversation = async () => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    lastAssistantCountRef.current = 0;
    if (anonymous) { clearChat(); setShowHistory(false); return; }
    await finishAndStartNew(messages);
    clearChat();
    setShowHistory(false);
  };

  const handleSelectProject = (project) => {
    setActiveProject(project);
    setShowProjects(false);
  };

  // Card de privacidade: aparece so na troca de IA, sem salvar preferencia.
  const [trocaPendente, setTrocaPendente] = useState(null);
  const pedirTrocaIA = (key, depois = null) => {
    if (!key || key === selectedModel) { depois?.(); return; }
    setTrocaPendente({ key, depois });
  };
  const confirmarTrocaIA = () => {
    if (!trocaPendente) return;
    const { key, depois } = trocaPendente;
    setTrocaPendente(null);
    changeModel(key);
    depois?.();
  };

  // IA gratuita falhou: o usuario escolhe outra IA e a ultima pergunta e enviada de novo
  const [reenviar, setReenviar] = useState(null);
  const handleEscolherIA = (key) => {
    const ultima = [...messages].reverse().find((m) => m.role === "user");
    const arquivos = ultima?.files?.length ? ultima.files : (ultima?.file ? [ultima.file] : []);
    if (!ultima || (!ultima.content && !arquivos.length)) return;
    // Reenvia texto E imagem: sem isso, a nova IA responderia sem ver a foto.
    pedirTrocaIA(key, () => setReenviar({ key, text: ultima.content || "", files: arquivos }));
  };
  useEffect(() => {
    if (reenviar && selectedModel === reenviar.key) {
      sendUserMessage(reenviar.text, reenviar.files || []);
      setReenviar(null);
    }
  }, [reenviar, selectedModel, sendUserMessage]);

  const handleSendMessage = (text, file, audio, useRAG) => {
    sendUserMessage(text, file, audio, useRAG);
  };

  if (authLoading) return <LoadingScreen />;
  if (!user)
    return (
      <Login onLogin={setUser} isDark={isDark} onToggleTheme={toggleTheme} />
    );

  return (
    <div
      style={{
        ...styles.app,
        backgroundColor: docMode ? "#ffffff" : isDark ? "#071a14" : "#f5faf8",
        maxWidth: docMode ? "100%" : styles.app.maxWidth,
      }}
    >
      {showPinSetup && (
        <PinSetup
          user={user}
          isDark={isDark}
          onComplete={() => setShowPinSetup(false)}
        />
      )}
      {showHistory && (
        <ConversationList
          conversations={conversations}
          loadingHistory={loadingHistory}
          onSelect={handleSelectConversation}
          onClose={() => setShowHistory(false)}
          onNew={handleNewConversation}
          onDelete={removeConversation}
          userId={user?.uid}
          isDark={isDark}
        />
      )}
      {showProjects && (
        <ProjectsModal
          isDark={isDark}
          onClose={() => setShowProjects(false)}
          onSelectProject={handleSelectProject}
          userId={user?.uid}
        />
      )}
      {showKnowledge && (
        <KnowledgePanel
          isDark={isDark}
          onClose={() => setShowKnowledge(false)}
        />
      )}
      {showGrade && <AjudanteGrade isDark={isDark} onClose={() => setShowGrade(false)} />}
      {showAgenda && <Agenda onClose={() => setShowAgenda(false)} onMudou={verificarAgenda} />}
      <AgendaPopup item={compromissoVencido} onAcao={responderCompromisso} />
      {showPerfil && <PerfilUsuario isDark={isDark} onClose={fecharPerfil} onToggleTheme={toggleTheme} />}
      {showNotebook && (
        <NotebookPanel
          isDark={isDark}
          onClose={() => setShowNotebook(false)}
          userId={user?.uid}
        />
      )}
      <style>{`
        @media print {
          .hermes-print-hide { display: none !important; }
          .hermes-print-area { height: auto !important; overflow: visible !important; }
          body, html { background: #fff !important; }
        }
      `}</style>
      {trocaPendente && (
        <PrivacyCard
          modelKey={trocaPendente.key}
          humanizeMode={anonymous ? "off" : humanizeMode}
          isDark={isDark}
          onConfirm={confirmarTrocaIA}
          onCancel={() => setTrocaPendente(null)}
        />
      )}
      <div className="hermes-print-hide">
        <Header
          isConnected={isConnected}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          user={user}
          onLogout={handleLogout}
          onHistoryClick={handleHistoryClick}
          onProjectsClick={() => setShowProjects(true)}
          onKnowledgeClick={() => setShowKnowledge(true)}
          onNotebookClick={() => setShowNotebook(true)}
          studyMode={studyMode}
          onToggleStudyMode={setStudyMode}
          aulaMode={aulaMode}
          onToggleAulaMode={(v) => { setAulaMode(v); if (v) setAjudanteMode(false); }}
          ajudanteMode={ajudanteMode}
          onToggleAjudanteMode={(v) => { setAjudanteMode(v); if (v) setAulaMode(false); }}
          onGradeClick={() => setShowGrade(true)}
          onPerfilClick={() => setShowPerfil(true)}
          onAgendaClick={() => setShowAgenda(true)}
          anonymous={anonymous}
          onToggleAnonymous={alternarAnonima}
          docMode={docMode}
          onToggleDocMode={toggleDocMode}
          humanizeMode={humanizeMode}
          onChangeHumanizeMode={setHumanizeMode}
        />
      </div>
      {anonymous && (
        <div className="hermes-print-hide" style={{ ...styles.studyBanner, backgroundColor: isDark ? "#171238" : "#ece9ff", borderColor: "#7c6cff", color: isDark ? "#c7cdf5" : "#443a75" }}>
          <span>🕶️</span><span style={{ fontWeight: 700 }}>Conversa anônima</span>
          <span style={{ opacity: .85 }}>Não salva no histórico, sem memória, Base, projeto, grade ou Humanizar. Ao sair, some.</span>
          <button onClick={() => alternarAnonima(false)} style={styles.studyBannerClose}>Encerrar</button>
        </div>
      )}
      {activeProject && !anonymous && (
        <div
          className="hermes-print-hide"
          style={{
            ...styles.studyBanner,
            backgroundColor: isDark ? "#0d2e1f" : "#e0f5ef",
            borderColor: isDark ? "#143d2e" : "#b0ddd4",
            color: isDark ? "#00e5ff" : "#0099bb",
          }}
        >
          <span>📁</span>
          <span style={{ fontWeight: "600" }}>Projeto ativo: {activeProject.name}</span>
          <button
            onClick={() => setActiveProject(null)}
            style={styles.studyBannerClose}
          >
            ✕
          </button>
        </div>
      )}
      {studyMode && (
        <div
          className="hermes-print-hide"
          style={{
            ...styles.studyBanner,
            backgroundColor: isDark ? "#0d2e1f" : "#e0f5ef",
            borderColor: isDark ? "#143d2e" : "#b0ddd4",
            color: isDark ? "#00e5aa" : "#007a55",
          }}
        >
          <span>💡</span>
          <span style={{ fontWeight: "600" }}>Modo Estudo ativo</span>
          <span style={{ opacity: 0.7 }}>— Conceito → Exemplo → Exercício</span>
          <button
            onClick={() => setStudyMode(false)}
            style={styles.studyBannerClose}
          >
            ✕
          </button>
        </div>
      )}
      <main
        className="hermes-print-area"
        ref={mainRef}
        style={
          docMode
            ? {
                ...styles.main,
                backgroundColor: "#ffffff",
                width: "100%",
                maxWidth: "100%",
                margin: 0,
                padding: "clamp(16px, 4vw, 48px) clamp(16px, 6vw, 64px)",
                boxShadow: "none",
                borderRadius: 0,
                boxSizing: "border-box",
                flex: 1,
              }
            : styles.main
        }
        onScroll={handleUserScroll}
      >
        {docMode && !showWelcomeScreen && (
          <div
            style={{
              textAlign: "center",
              marginBottom: "24px",
              paddingBottom: "14px",
              borderBottom: "1px solid #cccccc",
            }}
          >
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Título do documento"
              style={{
                width: "100%",
                textAlign: "center",
                fontSize: "clamp(18px, 5vw, 24px)",
                fontWeight: "800",
                letterSpacing: "1px",
                color: "#071a14",
                border: "none",
                outline: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            />
          </div>
        )}
        {showWelcomeScreen ? (
          <WelcomeScreen isDark={isDark} />
        ) : (
          <>
            {messages.map((message, idx) => (
              <div key={message.id}>
                <ChatMessage message={message} isDark={isDark} docMode={docMode} ajudanteMode={anonymous ? false : ajudanteMode} podeEscolher={idx === messages.length - 1 && !isLoading} onEscolherIA={handleEscolherIA} />
              </div>
            ))}
            {isLoading && (
              <div style={styles.typing}>
                <div
                  style={{
                    ...styles.typingBubble,
                    backgroundColor: isDark ? "#0a2218" : "#e0f5ef",
                    borderColor: isDark ? "#143d2e" : "#b0ddd4",
                  }}
                >
                  <span
                    style={{ ...styles.typingDot, animationDelay: "0ms" }}
                  />
                  <span
                    style={{ ...styles.typingDot, animationDelay: "200ms" }}
                  />
                  <span
                    style={{ ...styles.typingDot, animationDelay: "400ms" }}
                  />
                </div>
              </div>
            )}
            {messages.filter((m) => m.role === "user").length > 0 && (
              <button
                onClick={handleNewConversation}
                style={{
                  ...styles.clearButton,
                  borderColor: isDark ? "#143d2e" : "#b0ddd4",
                  color: isDark ? "#3d6b5e" : "#7aada0",
                }}
              >
                ✨ Nova conversa
              </button>
            )}
          </>
        )}
      </main>
      {showScrollTop && (
        <button
          className="hermes-print-hide"
          onClick={scrollToTop}
          aria-label="Voltar ao inicio da conversa"
          title="Voltar ao inicio da conversa"
          style={{
            position: "fixed",
            right: "10px",
            bottom: "130px",
            zIndex: 90,
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            border: `1px solid ${isDark ? "#143d2e" : "#b0ddd4"}`,
            backgroundColor: isDark ? "rgba(13,46,31,0.85)" : "rgba(224,245,239,0.9)",
            color: isDark ? "#00e5ff" : "#0099bb",
            fontSize: "16px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.75,
            boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.75")}
        >
          ▲
        </button>
      )}
      {showScrollDown && (
        <button
          className="hermes-print-hide"
          onClick={scrollToBottomManual}
          aria-label="Ir para o final da conversa"
          title="Ir para o final da conversa"
          style={{
            position: "fixed",
            right: "10px",
            top: "64px",
            zIndex: 90,
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            border: `1px solid ${isDark ? "#143d2e" : "#b0ddd4"}`,
            backgroundColor: isDark ? "rgba(13,46,31,0.85)" : "rgba(224,245,239,0.9)",
            color: isDark ? "#00e5ff" : "#0099bb",
            fontSize: "16px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.75,
            boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.75")}
        >
          ▼
        </button>
      )}
      {docMode && !showWelcomeScreen && (
        <button
          className="hermes-print-hide"
          onClick={() => window.print()}
          aria-label="Salvar conversa como PDF"
          title="Salvar conversa como PDF"
          style={{
            position: "fixed",
            left: "10px",
            bottom: "130px",
            zIndex: 90,
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            border: "1px solid #b0ddd4",
            backgroundColor: "rgba(224,245,239,0.9)",
            color: "#0099bb",
            fontSize: "16px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.75,
            boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            transition: "opacity 0.2s ease",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.75")}
        >
          🖨️
        </button>
      )}
      <div className="hermes-print-hide">
        {!docMode && (
          <ModelSelector
            selectedModel={selectedModel}
            onModelChange={(key) => pedirTrocaIA(key)}
            isDark={isDark}
          />
        )}
        <ChatInput
          key={anonymous ? "anonima" : "normal"}
          anonymous={anonymous}
          onSend={handleSendMessage}
          isLoading={isLoading}
          isDark={isDark}
          selectedModel={selectedModel}
        />
      </div>
    </div>
  );
};

const styles = {
  app: {
    display: "flex",
    flexDirection: "column",
    height: "100dvh",
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    position: "relative",
    transition: "background-color 0.3s ease",
    boxShadow: "0 0 20px rgba(0,0,0,0.05)",
  },
  main: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    padding: "16px",
    paddingBottom: "8px",
    WebkitOverflowScrolling: "touch",
  },
  welcomeContainer: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "calc(100vh - 200px)",
    padding: "20px",
  },
  welcomeContent: {
    textAlign: "center",
    maxWidth: "600px",
    width: "100%",
    margin: "0 auto",
    padding: "20px",
  },
  codeAnimation: {
    display: "flex",
    justifyContent: "center",
    gap: "clamp(8px, 4vw, 16px)",
    marginBottom: "clamp(32px, 8vw, 48px)",
    fontSize: "clamp(48px, 10vw, 80px)",
    fontWeight: "bold",
  },
  codeChar: { display: "inline-block", color: "#00e5ff" },
  greetingContainer: { marginBottom: "clamp(24px, 6vw, 40px)" },
  greetingText: {
    fontSize: "clamp(18px, 5vw, 28px)",
    fontWeight: "500",
    fontFamily: "monospace",
    wordBreak: "break-word",
  },
  cursor: {
    animation: "blink 1s step-end infinite",
    marginLeft: "2px",
    fontWeight: "300",
  },
  rotatingContainer: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    marginTop: "clamp(16px, 4vw, 24px)",
  },
  rotatingText: {
    display: "inline-block",
    padding: "clamp(10px, 3vw, 16px) clamp(16px, 5vw, 24px)",
    borderRadius: "40px",
    fontSize: "clamp(13px, 3.5vw, 16px)",
    fontWeight: "500",
    maxWidth: "90%",
    wordBreak: "break-word",
  },
  loadingContainer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: "100dvh",
    backgroundColor: "#071a14",
  },
  loadingContent: { textAlign: "center" },
  codeAnimationLoading: {
    display: "flex",
    justifyContent: "center",
    gap: "8px",
    marginBottom: "20px",
    fontSize: "clamp(36px, 8vw, 56px)",
    fontWeight: "bold",
  },
  codeCharLoading: { display: "inline-block", color: "#00e5ff" },
  loadingText: {
    color: "#00e5ff",
    fontSize: "clamp(14px, 4vw, 18px)",
    marginTop: "20px",
  },
  typing: {
    padding: "0 12px 8px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
  typingBubble: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    border: "1px solid",
    borderRadius: "12px 12px 12px 2px",
    padding: "10px 14px",
    transition: "background-color 0.3s ease",
  },
  typingDot: {
    display: "inline-block",
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    backgroundColor: "#00e5ff",
    animation: "pulse 1.2s infinite",
  },
  clearButton: {
    display: "block",
    margin: "8px auto 16px",
    padding: "6px 16px",
    backgroundColor: "transparent",
    border: "1px solid",
    borderRadius: "20px",
    fontSize: "12px",
    cursor: "pointer",
    transition: "border-color 0.2s ease",
  },
  studyBanner: {
    borderBottom: "1px solid",
    padding: "6px 16px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    flexWrap: "wrap",
  },
  studyBannerClose: {
    marginLeft: "auto",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: "14px",
  },
};

const styleSheet = document.createElement("style");
styleSheet.textContent = `
  @keyframes floatSoft { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-8px); } }
  @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
  @keyframes pulse { 0%, 60%, 100% { opacity: 0.3; transform: scale(0.8); } 30% { opacity: 1; transform: scale(1.2); } }
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: rgba(0,0,0,0.05); border-radius: 10px; }
  ::-webkit-scrollbar-thumb { background: rgba(0,229,255,0.3); border-radius: 10px; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(0,229,255,0.5); }
`;
document.head.appendChild(styleSheet);

export default App;
