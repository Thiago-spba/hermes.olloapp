// Quebra-Galho: reservas gratuitas em rodizio.
// Ordem base combinada: FreeLLMAPI Vision -> OpenRouter direto ->
// Cloudflare -> Google Flash-Lite. O ponto de partida gira a cada pergunta.
// O ponto de partida gira a cada pergunta para usar um pouco de cada cota.
// Nenhum caminho daqui chama modelo pago: OpenRouter so aceita
// "openrouter/free" ou modelo terminado em ":free".

const texto = (v) => typeof v === "string" ? v.trim() : "";

export const modeloOpenRouterGratuito = (modelo) => {
  const m = texto(modelo).toLowerCase();
  return m === "openrouter/free" || m.endsWith(":free");
};

export const provedoresQuebraGalho = (env = process.env) => {
  const provedores = [];

  const cloudflareAccount = texto(env.CLOUDFLARE_ACCOUNT_ID);
  const cloudflareToken = texto(env.CLOUDFLARE_API_TOKEN || env.CLOUDFLARE_AI_API_TOKEN);
  if (cloudflareAccount && cloudflareToken) {
    provedores.push({
      id: "cloudflare",
      nome: "Cloudflare Workers AI",
      tipo: "openai",
      url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cloudflareAccount)}/ai/v1/chat/completions`,
      apiKey: cloudflareToken,
      modelo: texto(env.CLOUDFLARE_AI_MODEL) || "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
      modeloVisao: texto(env.CLOUDFLARE_AI_VISION_MODEL) || "@cf/meta/llama-3.2-11b-vision-instruct",
    });
  }

  const googleKey = texto(env.GEMINI_API_KEY || env.GOOGLE_AI_API_KEY || env.GOOGLE_API_KEY);
  if (googleKey) {
    provedores.push({
      id: "google",
      nome: "Google Flash-Lite",
      tipo: "gemini",
      apiKey: googleKey,
      modelo: texto(env.GEMINI_MODEL || env.GOOGLE_AI_MODEL) || "gemini-3.5-flash-lite",
      modeloVisao: texto(env.GEMINI_VISION_MODEL || env.GEMINI_MODEL || env.GOOGLE_AI_MODEL) || "gemini-3.5-flash-lite",
    });
  }

  const openRouterKey = texto(env.OPENROUTER_API_KEY);
  const openRouterModelo = texto(env.OPENROUTER_FREE_MODEL) || "openrouter/free";
  const openRouterVisaoBruto = texto(env.OPENROUTER_FREE_VISION_MODEL);
  const openRouterModeloVisao = openRouterVisaoBruto
    ? (modeloOpenRouterGratuito(openRouterVisaoBruto) ? openRouterVisaoBruto : "")
    : (openRouterModelo === "openrouter/free" ? "openrouter/free" : "");
  if (openRouterKey && modeloOpenRouterGratuito(openRouterModelo)) {
    provedores.push({
      id: "openrouter",
      nome: "OpenRouter gratuito",
      tipo: "openai",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: openRouterKey,
      modelo: openRouterModelo,
      ...(openRouterModeloVisao ? { modeloVisao: openRouterModeloVisao } : {}),
    });
  }

  // FreeLLMAPI do servidor: primeira rota combinada. Com imagem, o painel
  // dele deve rotear somente para modelos com selo Vision e gratuitos.
  // FREELLM_VISION_MODEL=off desliga a visao dele sem desligar o texto.
  const freellmKey = texto(env.FREELLM_API_KEY);
  if (freellmKey) {
    const modeloFreellm = texto(env.FREELLM_MODEL) || "free";
    const visaoFreellm = texto(env.FREELLM_VISION_MODEL);
    provedores.push({
      id: "freellm",
      nome: "FreeLLMAPI",
      tipo: "openai",
      url: texto(env.FREELLM_URL) || "http://127.0.0.1:3101/v1/chat/completions",
      apiKey: freellmKey,
      modelo: modeloFreellm,
      ...(/^(off|none|nao|não)$/i.test(visaoFreellm)
        ? {}
        : { modeloVisao: visaoFreellm || modeloFreellm }),
    });
  }

  const prioridade = { freellm: 0, openrouter: 1, cloudflare: 2, google: 3 };
  return provedores.sort((a, b) => (prioridade[a.id] ?? 9) - (prioridade[b.id] ?? 9));
};

// Ultimos erros em memoria: somente provedor, codigo, rodada, imagem e hora.
// Nunca guarda mensagem do provedor, chave, foto ou texto da conversa.
const ultimosErrosQuebraGalho = [];
const registrarErroQuebraGalho = ({ provedor, codigo, rodada = null, imagem = false }) => {
  ultimosErrosQuebraGalho.unshift({
    provedor: String(provedor || "nenhum").replace(/[^\w-]/g, "").slice(0, 40),
    codigo: String(codigo || "erro_provedor").replace(/[^\w-]/g, "").slice(0, 60),
    rodada,
    imagem: Boolean(imagem),
    em: new Date().toISOString(),
  });
  ultimosErrosQuebraGalho.splice(20);
};
export const limparUltimosErrosQuebraGalho = () => { ultimosErrosQuebraGalho.length = 0; };

// Diagnostico seguro: somente nomes de variaveis e sim/nao. Nunca devolve
// valor de chave, URL com segredo, foto ou texto da conversa.
export const diagnosticoQuebraGalho = (env = process.env) => {
  const presente = (...nomes) => nomes.some((nome) => Boolean(texto(env[nome])));
  const provedores = provedoresQuebraGalho(env);
  const porId = Object.fromEntries(provedores.map((p) => [p.id, p]));
  const item = (id, variaveis) => ({
    configurado: Boolean(porId[id]),
    visaoConfigurada: Boolean(porId[id]?.modeloVisao),
    variaveis: Object.fromEntries(variaveis.map((nome) => [nome, presente(nome)])),
  });
  return {
    ordem: provedores.map((p) => p.id),
    rotasImagem: provedores.filter((p) => p.modeloVisao).map((p) => p.id),
    pagoAutomatico: false,
    ultimosErros: ultimosErrosQuebraGalho.map((e) => ({ ...e })),
    provedores: {
      freellm: item("freellm", ["FREELLM_API_KEY", "FREELLM_MODEL", "FREELLM_VISION_MODEL", "FREELLM_URL"]),
      openrouter: item("openrouter", ["OPENROUTER_API_KEY", "OPENROUTER_FREE_MODEL", "OPENROUTER_FREE_VISION_MODEL"]),
      cloudflare: item("cloudflare", ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_AI_VISION_MODEL"]),
      google: item("google", ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY", "GOOGLE_API_KEY", "GEMINI_VISION_MODEL"]),
    },
  };
};

const erroComCodigo = (mensagem, codigo) => {
  const erro = new Error(mensagem);
  erro.codigo = String(codigo || "erro_provedor");
  return erro;
};

let proximoInicio = 0;
export const girarProvedores = (provedores, inicio = null) => {
  if (!Array.isArray(provedores) || provedores.length < 2) return [...(provedores || [])];
  const i = inicio === null ? proximoInicio++ : inicio;
  const deslocamento = ((i % provedores.length) + provedores.length) % provedores.length;
  return [...provedores.slice(deslocamento), ...provedores.slice(0, deslocamento)];
};

const conteudoTexto = (content) => {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter(c => c?.type === "text").map(c => c.text || "").join(" ") || "[imagem]";
  return String(content || "");
};

export const mensagensTexto = (messages = []) =>
  (Array.isArray(messages) ? messages : []).map(m => ({
    role: m?.role === "assistant" || m?.role === "system" ? m.role : "user",
    content: conteudoTexto(m?.content),
  })).filter(m => m.content);

export const mensagensTemImagem = (messages = []) =>
  (Array.isArray(messages) ? messages : []).some(m =>
    Array.isArray(m?.content) && m.content.some(c => c?.type === "image_url" && c?.image_url?.url));

// Mantem blocos de imagem somente para reservas com visao. Historico antigo
// continua texto; a imagem atual nao e trocada por "[imagem]".
export const mensagensComImagem = (messages = []) =>
  (Array.isArray(messages) ? messages : []).map(m => {
    const role = m?.role === "assistant" || m?.role === "system" ? m.role : "user";
    if (!Array.isArray(m?.content)) return { role, content: conteudoTexto(m?.content) };
    const partes = [];
    for (const c of m.content) {
      if (c?.type === "text" && c.text) partes.push({ type: "text", text: String(c.text) });
      if (c?.type === "image_url" && c?.image_url?.url) {
        partes.push({ type: "image_url", image_url: { url: String(c.image_url.url) } });
      }
    }
    return { role, content: partes.length ? partes : conteudoTexto(m.content) };
  }).filter(m => Array.isArray(m.content) ? m.content.length : m.content);

// Segunda tentativa: sistema + ultimas trocas + pergunta atual, com teto
// de caracteres. Nao inventa resumo e nao manda a conversa inteira de novo.
export const reduzirMensagens = (messages = [], maxCaracteres = 12000) => {
  const comImagem = mensagensTemImagem(messages);
  const todas = comImagem ? mensagensComImagem(messages) : mensagensTexto(messages);
  if (!todas.length) return [];
  const sistema = todas.find(m => m.role === "system");
  const conversa = todas.filter(m => m !== sistema);
  const pergunta = conversa[conversa.length - 1];
  const anteriores = conversa.slice(0, -1).slice(-4);
  const escolhidas = [...(sistema ? [sistema] : []), ...anteriores, ...(pergunta ? [pergunta] : [])];

  let restante = Math.max(2000, maxCaracteres);
  return escolhidas.map((m, indice) => {
    const ehUltima = indice === escolhidas.length - 1;
    const limite = ehUltima ? Math.max(1000, restante) : Math.min(3000, Math.max(500, Math.floor(restante / 2)));
    if (Array.isArray(m.content)) {
      const content = m.content.map(c => c.type === "text" && c.text.length > limite
        ? { ...c, text: c.text.slice(-limite) }
        : c);
      restante -= content.filter(c => c.type === "text").reduce((n, c) => n + c.text.length, 0);
      return { ...m, content };
    }
    const content = m.content.length > limite ? m.content.slice(-limite) : m.content;
    restante -= content.length;
    return { ...m, content };
  }).filter(m => Array.isArray(m.content) ? m.content.length : m.content);
};

const lerSse = async (response, extrair) => {
  if (!response.body) throw new Error("resposta sem corpo");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let resto = "";
  let textoCompleto = "";
  let modeloReal = "";

  const processarLinha = (linha) => {
    const limpa = linha.trim();
    if (!limpa.startsWith("data:")) return;
    const dados = limpa.slice(5).trim();
    if (!dados || dados === "[DONE]") return;
    try {
      const obj = JSON.parse(dados);
      if (obj?.error) throw new Error(obj.error?.message || "erro do provedor");
      if (obj?.model) modeloReal = String(obj.model);
      textoCompleto += extrair(obj) || "";
    } catch (e) {
      if (e instanceof SyntaxError) return;
      throw e;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    resto += decoder.decode(value, { stream: true });
    const linhas = resto.split(/\r?\n/);
    resto = linhas.pop() || "";
    for (const linha of linhas) processarLinha(linha);
  }
  if (resto) processarLinha(resto);
  return { texto: textoCompleto, modeloReal };
};

const chamarOpenAiCompativel = async (provedor, messages, signal) => {
  const response = await fetch(provedor.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${provedor.apiKey}`,
      ...(provedor.id === "openrouter" ? {
        "HTTP-Referer": "https://hermes.olloapp.com.br",
        "X-Title": "Hermes Quebra-Galho",
      } : {}),
    },
    body: JSON.stringify({ model: provedor.modelo, messages, stream: true, temperature: 0.7 }),
    signal,
  });
  if (!response.ok) throw erroComCodigo(`${provedor.nome} erro ${response.status}`, `http_${response.status}`);
  const { texto: resposta, modeloReal } = await lerSse(response, (obj) =>
    obj.choices?.[0]?.delta?.content || obj.choices?.[0]?.message?.content || "");
  return { texto: resposta, modeloReal: modeloReal || provedor.modelo };
};

const chamarGemini = async (provedor, messages, signal) => {
  const sistema = messages.filter(m => m.role === "system").map(m => conteudoTexto(m.content)).join("\n\n");
  const contents = messages.filter(m => m.role !== "system").map(m => {
    const partes = Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }];
    return {
      role: m.role === "assistant" ? "model" : "user",
      parts: partes.flatMap(c => {
        if (c?.type === "image_url" && c?.image_url?.url) {
          const url = String(c.image_url.url);
          const match = url.match(/^data:([^;]+);base64,(.+)$/s);
          return match ? [{ inlineData: { mimeType: match[1], data: match[2] } }] : [];
        }
        return c?.text ? [{ text: String(c.text) }] : [];
      }),
    };
  }).filter(m => m.parts.length);
  const modelo = encodeURIComponent(provedor.modelo);
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": provedor.apiKey },
      body: JSON.stringify({
        ...(sistema ? { systemInstruction: { parts: [{ text: sistema }] } } : {}),
        contents,
        generationConfig: { temperature: 0.7 },
      }),
      signal,
    },
  );
  if (!response.ok) throw erroComCodigo(`${provedor.nome} erro ${response.status}`, `http_${response.status}`);
  const { texto: resposta } = await lerSse(response, (obj) =>
    (obj.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join(""));
  return { texto: resposta, modeloReal: provedor.modelo };
};

const chamarProvedor = async (provedor, messages, timeoutMs) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return provedor.tipo === "gemini"
      ? await chamarGemini(provedor, messages, ctrl.signal)
      : await chamarOpenAiCompativel(provedor, messages, ctrl.signal);
  } catch (e) {
    if (e?.name === "AbortError") throw erroComCodigo("tempo limite da reserva gratuita", "timeout");
    throw e;
  } finally {
    clearTimeout(timer);
  }
};

// Tenta cada reserva gratuita uma vez. Se todas falharem/recusarem/vierem
// vazias, tenta de novo com historico menor. O texto so e entregue ao
// chamador depois de completo, para nao duplicar resposta parcial.
export const responderQuebraGalho = async (messages, opcoes = {}) => {
  const env = opcoes.env || process.env;
  const temImagem = mensagensTemImagem(messages);
  const todos = opcoes.provedores || provedoresQuebraGalho(env);
  // Com imagem, so reservas declaradas com visao recebem a foto. Modelo
  // gratuito personalizado sem modeloVisao fica fora; nunca cai em pago.
  const aptos = temImagem
    ? todos.filter(p => p?.modeloVisao).map(p => ({ ...p, modelo: p.modeloVisao }))
    : todos;
  const provedores = girarProvedores(aptos, opcoes.inicio ?? null);
  if (!provedores.length) {
    const erro = erroComCodigo(
      temImagem
        ? "Quebra-Galho sem reserva gratuita de imagem configurada"
        : "Quebra-Galho sem reserva gratuita configurada",
      temImagem ? "sem_reserva_imagem" : "sem_reserva",
    );
    erro.tentativas = [];
    registrarErroQuebraGalho({ provedor: "nenhum", codigo: erro.codigo, imagem: temImagem });
    erro.diagnostico = diagnosticoQuebraGalho(env);
    throw erro;
  }

  const chamar = opcoes.chamarProvedor || chamarProvedor;
  const recusou = opcoes.recusou || (() => false);
  const timeoutMs = Number(env.QUEBRA_GALHO_TIMEOUT_MS) || 45000;
  const tentativas = [
    temImagem ? mensagensComImagem(messages) : mensagensTexto(messages),
    reduzirMensagens(messages),
  ];
  const erros = [];

  for (let rodada = 0; rodada < tentativas.length; rodada++) {
    const mensagensDaRodada = tentativas[rodada];
    if (!mensagensDaRodada.length) continue;
    // Na segunda rodada nao vale repetir exatamente o mesmo pacote.
    if (rodada === 1 && JSON.stringify(mensagensDaRodada) === JSON.stringify(tentativas[0])) continue;

    for (const provedor of provedores) {
      try {
        const resultado = await chamar(provedor, mensagensDaRodada, timeoutMs);
        const textoResposta = String(resultado?.texto || "").trim();
        if (!textoResposta || recusou(textoResposta)) {
          erros.push({ provedor: provedor.id, codigo: "vazio_ou_recusa", rodada });
          registrarErroQuebraGalho({ provedor: provedor.id, codigo: "vazio_ou_recusa", rodada, imagem: temImagem });
          continue;
        }
        return {
          texto: textoResposta,
          provedor: provedor.id,
          modelo: String(resultado?.modeloReal || provedor.modelo || provedor.id)
            .replace(/[^\w.:\/-]/g, "").slice(0, 80),
          rodada,
        };
      } catch (e) {
        // So provedor + codigo: mensagem do provedor pode conter detalhe
        // da conta/pedido e nao vai para tela nem para o diagnostico.
        erros.push({
          provedor: provedor.id,
          codigo: String(e?.codigo || (/\b(401|402|403|404|408|409|413|422|429|500|502|503|504)\b/.exec(String(e?.message || ""))?.[1]
            ? `http_${/\b(401|402|403|404|408|409|413|422|429|500|502|503|504)\b/.exec(String(e?.message || ""))[1]}`
            : "erro_provedor")),
          rodada,
        });
        const ultimo = erros[erros.length - 1];
        registrarErroQuebraGalho({ ...ultimo, imagem: temImagem });
      }
    }
  }

  const resumo = erros.map((e) => `${e.provedor}:${e.codigo}`).join("; ");
  const erro = erroComCodigo(`Quebra-Galho sem resposta gratuita (${resumo})`, "sem_resposta_gratuita");
  erro.tentativas = erros;
  erro.diagnostico = diagnosticoQuebraGalho(env);
  throw erro;
};
