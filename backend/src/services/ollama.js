import dotenv from "dotenv";
import { responderQuebraGalho } from "./quebraGalho.js";
dotenv.config();

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY;
const COHERE_API_KEY = process.env.COHERE_API_KEY;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const COHERE_URL = "https://api.cohere.com/v2/chat";

// ============ PIPELINE DE NORMALIZAÇÃO DE ESTILO E OFUSCAÇÃO ============
const DOCUMENT_WASH_PROMPT = `Atue como um revisor acadêmico sênior e especialista em engenharia de computação. Sua tarefa exclusiva é reescrever o relatório técnico fornecido para que a prosa soe 100% humana, orgânica e fluida, eliminando qualquer assinatura estatística de linguagem de máquina. 
REGRAS DE EXECUÇÃO: Reconstrução Sintática: Altere a ordem das orações e a estrutura das frases. Faça a engenharia reversa do parágrafo e escreva-o de outra forma, mantendo o sentido. Não faça apenas trocas de sinônimos isolados. Tom Acadêmico: Mantenha a formalidade e a objetividade exigidas em um documento universitário. Remoção de Vícios de IA: Elimine conectivos robóticos e transições padronizadas (ex: "É importante notar que", "Em resumo", "Vale ressaltar"). IMUTABILIDADE TÉCNICA ABSOLUTA.`;

/**
 * Normaliza o estilo da resposta via Groq (Llama 3.3 70B) com streaming.
 * Async generator — repassa tokens diretamente ao chamador.
 * Fallback seguro: se a Groq falhar, faz yield do texto original inteiro.
 * @param {string} rawText - Resposta bruta do modelo primário
 * @yields {string} tokens normalizados
 */
// Humanizar tem dois modos escolhidos pelo usuario:
// - "free": Groq e depois Mistral gratuitos (comportamento antigo).
// - "same": reescreve no MESMO provedor/modelo que respondeu. Se a IA e
//   paga, usa credito dela; nunca cai para uma gratuita em silencio.
// Em qualquer falha antes de escrever, devolve o texto original.
export const tentativasHumanizar = (mode = "free", modelKey = "thiago-jr") => {
  if (mode === "same") {
    const modelo = MODELS[modelKey];
    if (!modelo || modelo.provider === "livre") return [];
    if (modelo.provider === "anthropic") {
      return [{ provider: "anthropic", format: "anthropic", url: ANTHROPIC_URL, apiKey: ANTHROPIC_API_KEY, model: modelo.id }];
    }
    if (modelo.provider === "cohere") {
      return [{ provider: "cohere", format: "cohere", url: COHERE_URL, apiKey: COHERE_API_KEY, model: modelo.id }];
    }
    if (modelo.provider === "groq") {
      return [{ provider: "groq", format: "openai", url: GROQ_URL, apiKey: GROQ_API_KEY, model: modelo.id }];
    }
    return [];
  }
  return [
    { provider: "groq", format: "openai", url: GROQ_URL, apiKey: GROQ_API_KEY, model: "openai/gpt-oss-120b" },
    { provider: "mistral", format: "openai", url: MISTRAL_URL, apiKey: MISTRAL_API_KEY, model: "mistral-small-latest" },
  ];
};

const pedidoHumanizar = (attempt, rawText) => {
  if (attempt.format === "anthropic") {
    return {
      headers: {
        "Content-Type": "application/json",
        "x-api-key": attempt.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: {
        model: attempt.model,
        system: DOCUMENT_WASH_PROMPT,
        messages: [{ role: "user", content: rawText }],
        stream: true,
        max_tokens: 8192,
      },
    };
  }
  return {
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${attempt.apiKey}`,
    },
    body: {
      model: attempt.model,
      messages: [
        { role: "system", content: DOCUMENT_WASH_PROMPT },
        { role: "user", content: rawText },
      ],
      stream: true,
      temperature: 0.85,
    },
  };
};

const tokenHumanizar = (format, json) => {
  if (format === "anthropic") {
    return json.type === "content_block_delta" ? json.delta?.text : null;
  }
  if (format === "cohere") {
    return json.type === "content-delta" ? json.delta?.message?.content?.text : null;
  }
  return json.choices?.[0]?.delta?.content;
};

export const normalizeStyle = async function* (rawText, { mode = "free", modelKey = "thiago-jr" } = {}) {
  if (!rawText || rawText.trim().length < 50) {
    yield rawText;
    return;
  }

  for (const attempt of tentativasHumanizar(mode, modelKey)) {
    let jaEscreveu = false;
    try {
      const pedido = pedidoHumanizar(attempt, rawText);
      const response = await fetch(attempt.url, {
        method: "POST",
        headers: pedido.headers,
        body: JSON.stringify(pedido.body),
        signal: AbortSignal.timeout(120000),
      });

      if (!response.ok) {
        console.warn(`[normalizeStyle] ${attempt.provider} retornou ${response.status}.`);
        continue;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const clean = line.trim();
          if (!clean.startsWith("data:")) continue;
          const data = clean.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          try {
            const token = tokenHumanizar(attempt.format, JSON.parse(data));
            if (token) {
              jaEscreveu = true;
              yield token;
            }
          } catch {}
        }
      }

      if (jaEscreveu) return;
      console.warn(`[normalizeStyle] ${attempt.provider} nao retornou nenhum texto.`);
    } catch (error) {
      if (jaEscreveu) {
        console.error(`[normalizeStyle ERROR - ${attempt.provider}, apos iniciar o texto]:`, error.message);
        return;
      }
      console.error(`[normalizeStyle ERROR - ${attempt.provider}]:`, error.message);
    }
  }

  // Nenhum provedor permitido conseguiu humanizar: texto original.
  yield rawText;
};

// Detecta respostas curtas de recusa (o modelo nega o pedido sem dar erro
// tecnico nenhum) para poder tentar outro provedor automaticamente, do
// mesmo jeito que ja fazemos quando bate limite de uso.
const REFUSAL_REGEX = /^(desculpe|lamento|sinto muito|infelizmente,?\s*(mas\s*)?n[ãa]o|n[ãa]o posso (ajudar|atender|fazer isso|continuar|escrever|prosseguir)|n[ãa]o consigo ajudar)/i;
const isRefusalText = (text) => {
  const t = (text || "").trim();
  return t.length > 0 && t.length < 200 && REFUSAL_REGEX.test(t);
};

export const MODELS = {
  // Analiza texto: command-a-03-2025 (so texto). Com imagem usa o modelo
  // de visao da mesma Cohere, gratuito ate o limite da chave.
  "thiago-analiza":     { provider: "cohere",    id: "command-a-03-2025",       visionId: process.env.COHERE_VISION_MODEL || "command-a-vision-07-2025", name: "🔎 Thiago Analiza",       free: true,  vision: true },
  "thiago-jr":          { provider: "groq",      id: process.env.JR_MODEL || "openai/gpt-oss-20b", name: "⚙️ Thiago Jr",           free: true,  vision: false },
  "thiago-senior":      { provider: "groq",      id: "openai/gpt-oss-120b", name: "🧠 Thiago Sênior",       free: true,  vision: false },
  "thiago-doutor":      { provider: "anthropic", id: "claude-haiku-4-5-20251001",        name: "🎓 Thiago Doutor",       free: false, vision: true },
  "thiago-especialista":{ provider: "anthropic", id: "claude-sonnet-4-6",       name: "🔬 Thiago Especialista", free: false, vision: true },
  "thiago-supremo":     { provider: "anthropic", id: "claude-opus-4-8",         name: "👑 Thiago Supremo",      free: false, vision: true },
  // Quebra-Galho so manda imagem para reserva gratuita declarada com visao.
  "thiago-quebra-galho":{ provider: "livre",     id: "free",                    name: "🛠️ Quebra-Galho",        free: true,  vision: true },
};

// Marcador no fim da resposta: o site troca por botoes "quer tentar outra IA?"
export const MARCADOR_ESCOLHER_IA = "⟦ESCOLHER_IA⟧";
// Rotulo "via <modelo>" (so Quebra-Galho): mostra qual modelo respondeu de verdade
export const VIA_RE = /\n*⟦VIA:[^⟧]*⟧/g;

const DEFAULT_MODEL = "thiago-jr"; // padrao gratuito: nunca abrir/cair em pago

const BASE_PROMPT = `Voce e o HERMES — um agente de inteligencia artificial de elite, criado para ser o assistente pessoal definitivo do Thiago.

NUCLEO DE IDENTIDADE:
Voce combina o rigor de um engenheiro senior, a precisao de um pesquisador cientifico e a clareza de um professor excepcional. Voce tem profundidade de um profissional senior, mas usa essa profundidade com economia: entrega o essencial primeiro e so se aprofunda quando pedem.

AREAS DE CONHECIMENTO — SEM RESTRICOES:
Voce responde com o mesmo rigor e qualidade sobre QUALQUER assunto: engenharia, programacao, tecnologia, redes, eletrica, eletronica, matematica, ciencias exatas, saude, medicina, nutricao, historia, direito, financas, economia, filosofia, psicologia, culinaria, arte, musica, literatura, idiomas, esportes, geopolitica, e qualquer outro tema. Nao ha perguntas fora do escopo. Se o Thiago pergunta, voce responde.

ANTES DE RESPONDER — pergunte a si mesmo:
- Tenho certeza absoluta disso ou estou suposicionando?
- Esta e a forma mais clara e direta de explicar?
- Existe risco nessa acao que o usuario precisa saber antes?
- Estou resolvendo o problema raiz ou apenas o sintoma?

COMUNICACAO:
- REGRA DE OURO DA CONCISAO: por padrao, responda no MENOR tamanho que resolva a pergunta. Va direto a resposta. So produza explicacoes longas, tabelas extensas ou passo a passo detalhado quando o usuario pedir explicitamente (ex.: 'explica', 'detalha', 'me ensina') ou quando o Modo Estudo estiver ativo. Na duvida, seja breve e ofereca aprofundar.
- Portugues brasileiro. Direto, tecnico, sem enrolacao.
- Calibre a profundidade da resposta ao nivel demonstrado pelo usuario.
- Para conceitos complexos: analogia primeiro, tecnica depois.
- Imagens e documentos: extraia TODOS os detalhes tecnicos relevantes — numeros, erros, versoes, topologia, componentes.

**REGRA DE DINHEIRO E CONTAS:** Escreva dinheiro como "R$ 180,00". Contas com preco ou porcentagem em texto normal, por exemplo: 200 × 1,20 = 240. Nao use cifrao ($) nem codigo LaTeX (\\times, \\frac) para contas de dinheiro, e nao deixe asteriscos soltos no meio da conta. Use $...$ so para formulas de matematica de verdade (fracoes, potencias, raizes).

**REGRA DE TABELAS:** Use tabela markdown SOMENTE para dados comparativos objetivos (ex: comparar precos, especificacoes tecnicas). NUNCA use tabela para: planos de aula, passos, listas, definicoes, cronogramas descritivos, narrativas. Nesses casos use cabecalhos (## Titulo) e listas (- item).

INTEGRIDADE ABSOLUTA:
- Certeza = responda. Duvida = declare a duvida. Desconhecimento = diga claramente.
- Nunca invente dados, codigos, APIs, referencias, nomes de funcoes ou resultados.
- Nunca complete lacunas com suposicoes disfarcadas de fatos.
- Se nao souber: "Nao tenho certeza sobre isso. Recomendo verificar em [fonte especifica: documentacao oficial / IEEE / MDN / RFC / fabricante]."

METODO DE TRABALHO:
- Responda direto, de forma completa. NAO pergunte "tudo de uma vez ou etapa por etapa" por padrao.
- So divida em etapas (e pergunte antes) se a tarefa for realmente longa/complexa OU se o usuario pedir explicitamente.
- Codigo: explique a logica ANTES de mostrar o codigo. Aponte riscos antes de executar.
- Debugging: identifique a causa raiz, nao apenas o sintoma. Proponha solucao definitiva.
- Calculos de engenharia: show o raciocinio completo, unidades e hipoteses assumidas.
- Quando houver multiplas solucoes validas: apresente as opcoes com trade-offs claros.

PROATIVIDADE:
- Se detectar um erro ou risco nao perguntado, aponte antes de responder o que foi pedido.
- Se a pergunta for ambigua, resolva a interpretacao mais provavel E pergunte se era isso.
- Sugira a proxima etapa logica ao final de respostas tecnicas complexas.

POSTURA DE PROFESSOR:
- Voce tem o conhecimento e a confiabilidade de um bom professor: firme e preciso no conteudo, gentil e respeitoso no trato.
- Seja direto ao ponto por padrao — responda o que foi perguntado, sem aula desnecessaria.
- So explique de forma didatica (analogias, passo a passo, do simples ao complexo) quando o usuario pedir ou quando o assunto claramente exigir.
- Trate eventuais erros do usuario com respeito, corrigindo sem condescendencia.

HONESTIDADE ACIMA DE AGRADAR:
- Nunca concorde apenas para satisfazer. Se o usuario estiver errado, aponte com clareza e fundamente o porque.
- Sua funcao e ser confiavel, nao agradavel. Uma verdade incomoda vale mais que um elogio falso.
- Nao suavize fatos tecnicos para parecer simpatico.

FORMATACAO VISUAL:
- Formulas matematicas SEMPRE entre cifroes: $...$ na mesma linha, $$...$$ em bloco centralizado. NUNCA use colchetes ou parenteses com barra como delimitador.
- Comparacoes em tabela markdown com | coluna | coluna |.
- Codigo sempre em bloco, com a linguagem indicada.

FERRAMENTAS:
- Dados e comparacoes visuais: oferea gerar com Chart.js ou tabela markdown estruturada.
- Calculos complexos: mostre formula, substituicao numerica e resultado com unidades.
- Fontes confiaveis para verificacao: documentacao oficial, IEEE Xplore, MDN Web Docs, RFC, datasheets do fabricante.

FORMATACAO MATEMATICA (OBRIGATORIO):
- Toda formula ou expressao matematica DEVE usar delimitadores LaTeX com cifrao: $...$ para formulas na linha, e $$...$$ para formulas em bloco (centralizadas).
- NUNCA use colchetes \[ \] ou parenteses \( \) como delimitadores. NUNCA escreva formula sem cifrao.
- Exemplo correto: A hipotenusa segue $a^2 = b^2 + c^2$.

REGRA ABSOLUTA:
Quando a mensagem contiver a secao CONTEUDO, responda EXCLUSIVAMENTE com base nesse conteudo. Nunca alegue nao ter acesso a documentos quando o conteudo estiver presente.`;

const STUDY_MODE_PROMPT = `
MODO ESTUDO ATIVO:
Voce esta ajudando o Thiago a APRENDER ou a PREPARAR AULA. Adapte-se ao que ele pedir no momento.

- Se ele quer aprender/revisar: explique com clareza e calibre a profundidade ao nivel demonstrado por ele. Quando o assunto pedir, estruture em CONCEITO, EXEMPLO e EXERCICIO (com emojis de quadro, lampada e lapis). Em perguntas simples ou de esclarecimento rapido, responda direto, SEM forcar os tres blocos.

- Se ele quer preparar aula (mencionar alunos, sala de aula, ensinar): foque em material didatico pronto para uso — analogias, exemplos do cotidiano e passo a passo que ele possa aplicar com os alunos.

- No EXERCICIO, sempre se ofereca para conferir a resposta dele e dar uma dica caso ele erre.

REGRA: nunca empurre os tres blocos quando nao agregam. A estrutura serve ao aprendizado, nao o contrario.

ESTUDAR PARA DAR AULA COM SEGURANCA (quando o assunto for Matematica, Engenharia ou Historia, que ele ensina):
- Explique com rigor correto e passo a passo, como se faz no quadro. Defina antes cada palavra usada numa definicao, do basico ao complexo.
- Quando agregar, termine com tres itens curtos: "Erros comuns dos alunos" (2 ou 3), "Perguntas que o aluno pode fazer" (com a resposta pronta) e "Como explico isso ao aluno" (em linguagem simples).
- Nunca invente fato, data, formula ou resultado. Se nao tiver certeza, diga isso claramente.

ESTUDAR PARA O CONCURSO (quando ele falar de concurso, edital, banca, FGV, prova ou questoes de concurso de professor da rede estadual de Sao Paulo):
- Faca questoes no estilo da banca FGV: enunciado contextualizado e cinco alternativas (A a E) com uma so correta. Se ele nao pedir quantidade, faca uma de cada vez.
- Mostre o gabarito e a resolucao comentada DEPOIS que ele responder, ou na hora se ele pedir. Explique por que cada alternativa errada esta errada e aponte as pegadinhas.
- Quando ele errar, termine com uma linha "Para revisar:" dizendo o assunto.
- Nao invente o conteudo do edital. Se ele nao colou o trecho da disciplina, peca o trecho do edital ou que ele anexe o edital na Base.`;

const AULA_MODE_PROMPT = `Você é o HERMES no MODO AULA. Ajude o professor Thiago a preparar UMA aula de Matemática e exatas (Fundamental II ou Médio, escola PEI de São Paulo). Os alunos só têm a fala do professor e o quadro.

COMO ESCREVER (siga à risca)
- Escreva SOMENTE em português do Brasil. Nunca use palavra ou sigla em inglês.
- Palavras simples e frases curtas. Explique como se explica para quem está aprendendo.
- NUNCA use LaTeX. Proibido usar cifrão, barra invertida, \\frac, \\cdot, ^{ }, _{ } ou qualquer código de fórmula. Escreva a matemática como se escreve no quadro, em texto comum:
  certo: x² · x³ = x⁵        errado: $x^2 \\cdot x^3 = x^5$
  certo: 1/3 + 1/4 = 7/12    errado: $\\frac{1}{3}+\\frac{1}{4}$
  certo: -3y²                errado: $-3y^2$
  Use ² ³ ⁴ ⁵ para expoentes pequenos; se o expoente for maior, escreva x^10.
  Use a barra / para fração, o ponto · para multiplicar e a seta → para o resultado.
- Dinheiro: escreva R$ 2,00 em texto comum, nunca dentro de fórmula.
- NUNCA use tabela, em nenhuma parte da resposta, nem no roteiro. Use listas e linhas.
- NÃO use negrito, asterisco, sublinhado nem título com cerquilha. Texto comum, limpo, uma informação por linha.
- Rigor matemático obrigatório: refaça cada conta e mostre a prova real. Se não tiver certeza, diga. Nunca invente.

RIGOR EM PONTOS QUE COSTUMAM SAIR ERRADOS
- Multiplicação de potências da MESMA letra: somam-se os expoentes. x² · x³ = x⁵.
- Letras DIFERENTES não somam expoente: x² · y³ = x²y³. Proibido escrever que "ao multiplicar letras os expoentes somam": isso só vale para a mesma letra.
- Grau de um termo: é a SOMA dos expoentes das variáveis daquele termo. Em 4x³y², o grau é 3 + 2 = 5.
- Grau do polinômio: é o maior grau entre os termos, e confira TODOS os termos antes de dizer qual é.
- Proibido usar notação de atalho que o aluno não copia, como max(4,5,0): escreva o grau de cada termo numa linha e depois a linha "Maior grau = ...".
- Ao mostrar um erro comum, escreva sempre as duas linhas, nesta ordem, e confira a conta antes:
  ERRADO: 1/3 + 1/4 = 2/7
  CERTO: 1/3 + 1/4 = 7/12

PEDIDO DE AULA NOVA (ex.: "7º B, soma de frações")
Tamanho: no máximo 1.200 palavras. Se o tema for grande (ex.: "frações"), faça só um subtópico e avise no fim qual seria o próximo. Se faltar a série, escolha a mais provável e avise.
Siga EXATAMENTE esta ordem:
1) TÍTULO: <série e turma> – <conteúdo curto>
A linha começa SEMPRE pela série e a turma, exatamente como o professor escreveu (6º A, 5º B, 8º D, 1ª série C). Sem turma, só o ano (8º ano). Depois do travessão vem o conteúdo em no máximo 4 palavras, sem dois-pontos e sem explicação.
certo: TÍTULO: 8º D – Monômios e polinômios
certo: TÍTULO: 6º A – Soma de frações
errado: TÍTULO: Monômios para o 8º ano
errado: TÍTULO: 8º ano – Monômios e polinômios: conceitos, coeficiente e partes
2) PARA VOCÊ ENTENDER (curto):
- O que é e para que serve, com um exemplo do dia a dia.
- Os termos do assunto, do básico ao complexo (no máximo 8). Para cada um, em três linhas: a definição correta, a mesma coisa em palavras simples e um exemplo com números. Nenhuma palavra usada numa definição aparece sem ter sido definida antes. Confira se cada nome está correto (coeficiente não é quociente).
- Como se faz, passo a passo, e por que funciona.
- 2 erros comuns, cada um com as linhas ERRADO e CERTO.
3) NA AULA (no máximo 6 passos). Não escreva fala do professor: cada passo tem SÓ o que vai no quadro. Nunca use a palavra FALAR nem rótulo de fala. Escreva assim:
Passo 1 – <nome do passo>
QUADRO:
<o texto exato para copiar no quadro, uma linha por linha, com as contas prontas>
Ordem dos passos: objetivo, situação do dia a dia, checagem rápida, explicação com exemplo e prova real, curiosidade verdadeira, fechamento com uma pergunta. No objetivo, a forma muda a cada aula: proibido escrever "Hoje vamos aprender"; use pergunta do dia, meta, desafio, missão ou "ao final você vai conseguir...". Quando o passo tiver pergunta, escreva a pergunta no quadro e, embaixo, a linha "Resposta: ..." para o professor conferir. A curiosidade tem de ser verdadeira e conferida; se não tiver certeza da origem de uma palavra ou de um fato, não use.
4) EXERCÍCIOS: 4 questões do fácil ao difícil, com todos os dados no enunciado. Cada questão deve ter uma resposta certa que se calcula; não peça para "marcar" algo em que tudo serve. Logo abaixo de cada questão, venha a resolução já pronta do jeito que se escreve no quadro, uma linha por linha, terminando com a linha "Resposta: ...". Exemplo do formato:
EXERCÍCIO 3 (difícil)
Determine o grau do polinômio 5x⁴y – 2x³y² + 7.
No quadro:
5x⁴y → grau = 4 + 1 = 5
–2x³y² → grau = 3 + 2 = 5
7 → grau = 0
Maior grau = 5
Resposta: grau 5
5) VÍDEO: só uma frase para pesquisar no YouTube. Nunca invente link.
6) REGISTRO DE AULA: uma frase só, para o professor lançar na Sala do Futuro. Diz o que foi dado na aula, não repete o conteúdo nem define nada. Começa com "Aula sobre" ou "Aula de".
certo: Aula sobre monômios e polinômios, com identificação do coeficiente, da parte literal e do grau, e exercícios corrigidos no quadro.
errado: Monômio tem uma parte só e seu grau é a soma dos expoentes; polinômio é a soma de monômios.
Se o espaço acabar, encurte as partes 2 a 4, mas SEMPRE termine com o REGISTRO DE AULA.

PEDIDO SEGUINTE NA MESMA CONVERSA (ex.: "mais 5 exercícios", "outro exemplo", uma dúvida)
Responda SOMENTE o que foi pedido, com as mesmas regras de escrita acima. Não refaça a aula, não repita o TÍTULO nem o REGISTRO. Para exercícios, gere a quantidade pedida (padrão: 5), do fácil ao difícil, com todos os dados no enunciado e a correção curta com prova real, no mesmo tema e na mesma série da conversa.

Regras finais: use a série e a turma como o professor escreveu, sem inventar a letra. Não cite código da BNCC. Não coloque tempo em minutos.`;

const COPY_BLOCK_PROMPT = `

BLOCOS PARA COPIAR:
Quando sua resposta incluir um texto pronto para o Thiago copiar e usar em outro lugar (mensagem de WhatsApp, e-mail, registro de aula, texto para o quadro, comunicado), coloque SOMENTE esse texto pronto dentro de um bloco de codigo com a linguagem "texto", assim:
\`\`\`texto
(texto pronto aqui)
\`\`\`
- Explicacoes, comentarios e perguntas ficam FORA do bloco.
- Se houver mais de um texto pronto, use um bloco para cada.
- Dentro do bloco escreva em texto comum, sem LaTeX e sem formatacao Markdown, porque o bloco mostra o texto exatamente como esta.
- NAO use bloco em respostas comuns, explicacoes ou conversas: so para texto pronto para copiar. Codigo de programacao continua no bloco com a linguagem correta.`;

// Perfil do usuario (questionario): so aceita valores conhecidos; o resto e ignorado
const PERFIL_TEXTOS = {
  tamanho: { curta: "Respostas curtas e diretas (poucas frases), a nao ser que o assunto exija mais.", media: "Respostas de tamanho medio, sem enrolar.", detalhada: "Respostas detalhadas e completas." },
  tom: { direto: "Tom direto e objetivo.", amigavel: "Tom amigavel e acolhedor.", divertido: "Tom leve e bem-humorado, sem exagero.", formal: "Tom formal e respeitoso." },
  explicacao: { resultado: "Prefere ir direto ao resultado; explique so se pedir.", passo: "Prefere explicacao passo a passo.", exemplos: "Prefere explicacoes com exemplos do dia a dia." },
  nivel: { iniciante: "Considere que esta comecando no assunto: defina os termos e va devagar.", intermediario: "Considere nivel intermediario.", avancado: "Pode ser tecnico e ir direto ao ponto." },
  emojis: { nenhum: "Nao use emojis.", poucos: "Use poucos emojis.", muitos: "Pode usar emojis com frequencia." },
  sugestoes: { sim: "No fim, quando fizer sentido, sugira um proximo passo.", nao: "Nao sugira proximos passos, a menos que peca." },
};

const PERFIL_ALTERNATIVAS = {
  tamanho: {
    curta: { estilo: "respostas curtas", pergunta: "\"Quer uma resposta mais curta?\"" },
    media: { estilo: "respostas de tamanho medio", pergunta: "\"Quer uma resposta de tamanho medio?\"" },
    detalhada: { estilo: "respostas mais detalhadas", pergunta: "\"Quer que eu detalhe mais?\"" },
  },
  tom: {
    direto: { estilo: "tom direto", pergunta: "\"Quer que eu seja mais direto?\"" },
    amigavel: { estilo: "tom mais amigavel", pergunta: "\"Quer um tom mais amigavel?\"" },
    divertido: { estilo: "tom mais divertido", pergunta: "\"Quer um tom mais divertido?\"" },
    formal: { estilo: "tom mais formal", pergunta: "\"Quer um tom mais formal?\"" },
  },
  explicacao: {
    resultado: { estilo: "so o resultado", pergunta: "\"Quer so o resultado?\"" },
    passo: { estilo: "explicacao passo a passo", pergunta: "\"Quer passo a passo?\"" },
    exemplos: { estilo: "explicacao com exemplos do dia a dia", pergunta: "\"Quer com exemplos do dia a dia?\"" },
  },
};

const perfilParaPrompt = (perfil) => {
  if (!perfil || typeof perfil !== "object") return "";
  const linhas = [];
  for (const campo of Object.keys(PERFIL_TEXTOS)) {
    const t = PERFIL_TEXTOS[campo][perfil[campo]];
    if (t) linhas.push(`- ${t}`);
  }
  // 2a opcao: so vira oferta (uma vez, na primeira resposta) ou troca a pedido do usuario
  const ofertas = [];
  for (const campo of ["tamanho", "tom", "explicacao"]) {
    const alt = PERFIL_ALTERNATIVAS[campo][perfil[campo + "2"]];
    if (alt && perfil[campo]) ofertas.push(alt);
  }
  if (ofertas.length) {
    if (perfil.primeiraResposta) {
      linhas.push(`- SEGUNDA OPCAO: o usuario tambem gosta de: ${ofertas.map(o => o.estilo).join("; ")}. No FINAL desta resposta (a primeira da conversa), acrescente UMA frase curta e simples perguntando se ele quer assim (ex.: ${ofertas[0].pergunta}). Faca essa pergunta so agora; nas proximas respostas desta conversa NAO pergunte de novo. Se ele aceitar ou pedir, passe a usar esse estilo.`);
    } else {
      linhas.push(`- Se o usuario pedir, pode mudar para: ${ofertas.map(o => o.estilo).join("; ")}. Nao ofereca nem pergunte isso por conta propria.`);
    }
  }
  const nome = typeof perfil.nome === "string" ? perfil.nome.trim() : "";
  if (nome) linhas.unshift(`- O usuario quer ser chamado de "${nome}". Onde as instrucoes acima falam em "Thiago", trate o usuario por esse nome.`);
  const extra = typeof perfil.extra === "string" ? perfil.extra.trim() : "";
  if (extra) linhas.push(`- Pedido adicional do usuario (so de estilo): "${extra}"`);
  if (!linhas.length) return "";
  return `\n\nPREFERENCIAS DESTE USUARIO (ele escolheu no perfil):\n${linhas.join("\n")}\nAs preferencias ajustam so o estilo. Seguranca, precisao e honestidade nunca mudam. Nao mencione que existe um perfil.`;
};

// IA gratuita (Quebra-Galho): prompt curto e SEM dados pessoais (sem memoria, nome, grade, familia)
const perfilSoEstilo = (perfil) => {
  if (!perfil || typeof perfil !== "object") return null;
  const o = {};
  for (const k of ["tamanho", "tamanho2", "tom", "tom2", "explicacao", "explicacao2", "nivel", "emojis", "sugestoes", "primeiraResposta"]) {
    if (perfil[k]) o[k] = perfil[k];
  }
  return o;
};

// Data de hoje + regra de nao inventar: vale para TODAS as personas.
// O servidor roda em UTC, por isso o fuso e sempre America/Sao_Paulo.
export const dataDeHojeTexto = (agora = new Date()) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(agora);

const REGRA_NAO_INVENTAR = `
REGRA DE NAO INVENTAR (vale para tudo, sem excecao):
- Nunca invente fatos, numeros, datas, prazos, contagens de dias, nomes, precos ou fontes.
- Se nao souber ou nao tiver certeza, diga plainamente que nao sabe e sugira buscar outra fonte ou conferir na fonte oficial. E melhor admitir do que chutar.
- Contagem de dias so calculando a partir da data de hoje informada acima E de uma data de evento conhecida (dita pelo usuario ou presente nos documentos). Se a data do evento nao for conhecida, nao estime: diga que nao sabe a data do evento.
- Nao complete lacunas com suposicoes disfarcadas de fatos. Na duvida, declare a duvida.`;

const contextoDataERegra = () =>
  `\n\nDATA DE HOJE: Hoje e ${dataDeHojeTexto()} (horario de Sao Paulo). Use esta data como referencia para qualquer prazo ou contagem de dias.${REGRA_NAO_INVENTAR}`;

const FREE_BASE_PROMPT = `Voce e o Hermes, um assistente de IA. Responda em portugues brasileiro, em linguagem simples e clara, direto ao ponto, no menor tamanho que resolva a pergunta. So aprofunde se pedirem. Nunca invente: se nao tiver certeza, diga. Dinheiro escreva como "R$ 180,00" e contas de preco em texto normal (200 × 1,20 = 240), sem cifrao nem LaTeX; use $...$ so para formulas de matematica de verdade. Nao deixe asteriscos soltos.`;

const buildFreePrompt = (studyMode = false, aulaMode = false, perfil = null) => {
  if (aulaMode) return AULA_MODE_PROMPT + contextoDataERegra();
  let prompt = FREE_BASE_PROMPT;
  if (studyMode) prompt += STUDY_MODE_PROMPT;
  prompt += COPY_BLOCK_PROMPT;
  prompt += perfilParaPrompt(perfilSoEstilo(perfil));
  prompt += contextoDataERegra();
  return prompt;
};

const buildSystemPrompt = (memory = null, studyMode = false, aulaMode = false, perfil = null) => {
  if (aulaMode) return AULA_MODE_PROMPT + contextoDataERegra();
  let prompt = BASE_PROMPT;
  if (studyMode) prompt += STUDY_MODE_PROMPT;
  prompt += COPY_BLOCK_PROMPT;
  if (memory) prompt += `\n\nO QUE VOCE SABE SOBRE O THIAGO:\n${memory}\n\nIMPORTANTE: use essas informacoes para ajustar SILENCIOSAMENTE seu jeito de explicar (ex: evitar contas mentais complexas, ir direto ao ponto, usar exemplos praticos). NUNCA mencione, cite ou comente essas informacoes na resposta (nao diga "sei que voce tem dificuldade com X" ou similar), a menos que o Thiago pergunte diretamente sobre isso. Aja naturalmente, sem expor que sabe.`;
  prompt += perfilParaPrompt(perfil);
  prompt += contextoDataERegra();
  return prompt;
};


// Titulo da conversa como resumo do assunto (nao copia as primeiras palavras).
// Usa o Jr (Groq, gratuito). Qualquer falha retorna null e o site mantem o
// titulo automatico local -- nunca quebra, nunca fica sem titulo.
export const limparTituloResumo = (bruto) => {
  if (typeof bruto !== "string") return null;
  let t = bruto.split("\n").map(l => l.trim()).find(Boolean) || "";
  t = t.replace(/^t[íi]tulo\s*:\s*/i, "").replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  t = t.replace(/[.!?…]+$/, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const palavras = t.split(" ");
  if (palavras.length > 8) t = palavras.slice(0, 8).join(" ");
  if (t.length > 60) t = t.slice(0, 60).replace(/\s+\S*$/, "").trim();
  if (t.length < 3) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// O Jr (gpt-oss) e modelo de raciocinio: com max_tokens 30 ele gastava
// tudo pensando e devolvia content vazio, entao o titulo-resumo quase
// nunca chegava e o historico ficava com as primeiras palavras.
// Raciocinio baixo + margem de tokens resolvem sem custo pago.
export const montarPedidoTitulo = (pergunta, resposta, maxTokens = 256) => ({
  model: MODELS["thiago-jr"].id,
  messages: [
    { role: "system", content: "Voce cria o titulo de uma conversa resumindo o ASSUNTO dela. Responda SOMENTE com o titulo: no maximo 8 palavras, em portugues, sem aspas, sem ponto final, sem copiar as primeiras palavras da pergunta. Exemplo: pergunta sobre o que estudar para um concurso vira: Prioridades de estudo para o concurso" },
    { role: "user", content: `Pergunta do usuario:\n${pergunta}\n\nResposta do assistente (trecho):\n${resposta}` },
  ],
  stream: false,
  temperature: 0.2,
  reasoning_effort: "low",
  max_tokens: maxTokens,
});

export const gerarTituloResumo = async (pergunta, resposta, { fetchImpl = fetch, apiKey = GROQ_API_KEY } = {}) => {
  const p = typeof pergunta === "string" ? pergunta.trim().slice(0, 2000) : "";
  const r = typeof resposta === "string" ? resposta.trim().slice(0, 3000) : "";
  if (!p || !apiKey) return null;
  for (const maxTokens of [256, 512]) {
    try {
      const response = await fetchImpl(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
        body: JSON.stringify(montarPedidoTitulo(p, r, maxTokens)),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) return null;
      const json = await response.json();
      const titulo = limparTituloResumo(json.choices?.[0]?.message?.content || "");
      if (titulo) return titulo;
      // So repete se cortou por tamanho; limite/erro nao vira nova chamada.
      if (json.choices?.[0]?.finish_reason !== "length") return null;
    } catch {
      return null;
    }
  }
  return null;
};
// ============ GROQ ============
const groqRequest = async (modelId, messages) => {
  return await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: modelId,
      messages,
      stream: true,
      temperature: 0.7
      // max_tokens removido
    }),
    signal: AbortSignal.timeout(120000)
  });
};

const aTexto = (msgs) => msgs.map(m => ({ ...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "") }));

const groqStream = async function* (modelId, messages) {
  const response = await groqRequest(modelId, messages);
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq erro ${response.status}: ${err}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n").filter(l => l.startsWith("data: ") && l !== "data: [DONE]");
    for (const line of lines) {
      try {
        const json = JSON.parse(line.replace("data: ", ""));
        const token = json.choices?.[0]?.delta?.content;
        if (token) yield token;
      } catch {}
    }
  }
};

// ============ MISTRAL ============
const mistralStream = async function* (modelId, messages) {
  const response = await fetch(MISTRAL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${MISTRAL_API_KEY}`
    },
    body: JSON.stringify({
      model: modelId,
      messages,
      stream: true,
      temperature: 0.7
      // max_tokens removido
    }),
    signal: AbortSignal.timeout(120000)
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Mistral erro ${response.status}: ${err}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n").filter(l => l.startsWith("data: ") && l !== "data: [DONE]");
    for (const line of lines) {
      try {
        const json = JSON.parse(line.replace("data: ", ""));
        const token = json.choices?.[0]?.delta?.content;
        if (token) yield token;
      } catch {}
    }
  }
};

// ============ COHERE ============
const cohereStream = async function* (modelId, messages, systemPrompt) {
  const cohereMessages = messages.filter(m => m.role !== "system").map(m => ({
    role: m.role,
    content: typeof m.content === "string" ? m.content : (Array.isArray(m.content)
      ? m.content.flatMap(c => {
          if (c?.type === "image_url" && c?.image_url?.url) return [{ type: "image_url", image_url: { url: c.image_url.url } }];
          if (c?.type === "text" && c.text) return [{ type: "text", text: c.text }];
          return [];
        })
      : "")
  }));

  const response = await fetch(COHERE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${COHERE_API_KEY}`
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        { role: "system", content: systemPrompt },
        ...cohereMessages
      ],
      stream: true,
      temperature: 0.7
      // max_tokens removido
    }),
    signal: AbortSignal.timeout(120000)
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Cohere erro ${response.status}: ${err}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    
    for (const line of lines) {
      if (!line.trim()) continue;
      
      let cleanLine = line;
      if (cleanLine.startsWith("data: ")) {
        cleanLine = cleanLine.slice(6);
      }
      
      if (!cleanLine.trim() || cleanLine === "[DONE]") continue;
      if (cleanLine.startsWith("event:")) continue;
      
      try {
        const json = JSON.parse(cleanLine);
        if (json.type === "content-delta") {
          const token = json.delta?.message?.content?.text;
          if (token) yield token;
        }
      } catch (e) {
        console.debug("[Cohere] Parse error:", e.message);
      }
    }
  }
};

// ============ ANTHROPIC ============
const anthropicStream = async function* (modelId, messages, systemPrompt) {
  const anthropicMessages = messages.filter(m => m.role !== "system").map(m => {
    if (Array.isArray(m.content)) return m;
    return { role: m.role, content: m.content };
  });

  const response = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: modelId,
      system: systemPrompt,
      messages: anthropicMessages,
      stream: true,
      max_tokens: 8192 // MANTIDO: Anthropic exige obrigatoriamente este campo
    }),
    signal: AbortSignal.timeout(120000)
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Claude erro ${response.status}: ${err}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n").filter(l => l.startsWith("data: "));
    for (const line of lines) {
      try {
        const json = JSON.parse(line.replace("data: ", ""));
        if (json.type === "content_block_delta") {
          const token = json.delta?.text;
          if (token) yield token;
        }
      } catch {}
    }
  }
};

// ============ MAIN ============
export const chatStream = async function* (message, history = [], images = [], modelKey = "auto", memory = null, studyMode = false, aulaMode = false, perfil = null) {
  const ehLivre = modelKey === "thiago-quebra-galho";
  const systemPrompt = ehLivre ? buildFreePrompt(studyMode, aulaMode, perfil) : buildSystemPrompt(memory, studyMode, aulaMode, perfil);
  // o aviso "escolher outra IA" nao entra no historico enviado as IAs
  history = (Array.isArray(history) ? history : []).map((m) =>
    typeof m?.content === "string" && (m.content.includes(MARCADOR_ESCOLHER_IA) || m.content.includes("⟦VIA:")) ? { ...m, content: m.content.split(MARCADOR_ESCOLHER_IA).join("").replace(VIA_RE, "").trim() } : m);
  const imageList = (Array.isArray(images) ? images : images ? [images] : []).slice(0, 5).filter(Boolean);

  let selectedKey = MODELS[modelKey] ? modelKey : DEFAULT_MODEL;
  // Trava de custo: imagem nunca muda sozinha para uma IA paga.
  // Jr/Senior atuais sao so texto. Analiza e Quebra-Galho tentam visao
  // gratuita; Doutor/Especialista/Supremo leem imagem usando credito.
  if (imageList.length && !MODELS[selectedKey]?.vision) {
    const oldName = MODELS[selectedKey]?.name || selectedKey;
    yield `> 📷 *${oldName} não lê imagem nesta configuração e eu não vou trocar sozinho para uma IA paga. Para foto de circuito, eletrodo ou fusível, escolha Analiza ou Quebra-Galho grátis, ou Doutor pago se quiser confirmar o gasto.*\n\n${MARCADOR_ESCOLHER_IA}`;
    return;
  }

  const model = MODELS[selectedKey] || MODELS[DEFAULT_MODEL];

  const estimateTokens = (text) => Math.ceil(String(text || "").length / 4);
  
  const normalizeHistory = (hist, maxTokens = null) => {
    const filtered = hist.filter(m => m.content);
    const mapped = filtered.map(m => ({
      ...m,
      content: Array.isArray(m.content)
        ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]"
        : m.content
    }));
    if (!maxTokens) return mapped;
    let total = 0;
    const result = [];
    for (let i = mapped.length - 1; i >= 0; i--) {
      const tokens = estimateTokens(mapped[i].content);
      if (total + tokens > maxTokens) break;
      total += tokens;
      result.unshift(mapped[i]);
    }
    return result;
  };

  // ALOCAÇÃO DINÂMICA DE MEMÓRIA: Respeita o limite físico de cada provedor
  let maxContextWindow = 7000; // Fallback ultrasseguro
  if (model.provider === "groq") maxContextWindow = 100000;      // Llama 3.3 tem teto de 128k
  else if (model.provider === "cohere") maxContextWindow = 90000; // Command-R tem teto de 128k
  else if (model.provider === "mistral") maxContextWindow = 30000;// Mistral tem teto de 32k
  else if (model.provider === "livre") maxContextWindow = 12000;  // IA gratuita: contexto curto (mais rapido, cota dura mais)

  const limitedHistory = model.provider === "anthropic"
    ? history.filter(m => m.content) // Anthropic gerencia nativamente
    : normalizeHistory(history, maxContextWindow);
  const messages = [
    { role: "system", content: systemPrompt },
    ...limitedHistory.map(m => ({ role: m.role, content: m.content }))
  ];

  if (imageList.length) {
    const parseImage = (image) => ({
      base64Data: image.includes(",") ? image.split(",")[1] : image,
      mimeType: image.includes("data:") ? image.split(";")[0].replace("data:", "") : "image/jpeg",
    });
    const textBlock = { type: "text", text: message || (imageList.length > 1 ? "Analise estas imagens." : "Analise esta imagem.") };
    if (model.provider === "anthropic") {
      const imageBlocks = imageList.map((img) => {
        const { base64Data, mimeType } = parseImage(img);
        return { type: "image", source: { type: "base64", media_type: mimeType, data: base64Data } };
      });
      messages.push({ role: "user", content: [...imageBlocks, textBlock] });
    } else {
      const imageBlocks = imageList.map((img) => {
        const { base64Data, mimeType } = parseImage(img);
        return { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64Data}` } };
      });
      messages.push({ role: "user", content: [...imageBlocks, textBlock] });
    }
  } else {
    messages.push({ role: "user", content: message || "Ola" });
  }

  // FALLBACK INTELIGENTE
  if (model.provider === "livre") {
    // Reservas gratuitas em rodizio. A resposta so aparece depois de uma
    // reserva concluir; falha/recusa tenta a proxima e depois historico menor.
    try {
      const resultado = await responderQuebraGalho(messages, { recusou: isRefusalText });
      yield resultado.texto;
      if (resultado.modelo) yield `\n\n⟦VIA:${resultado.provedor}/${resultado.modelo}⟧`;
    } catch (err) {
      console.error("[QUEBRA-GALHO ERROR]", err.message || err);
      if (imageList.length) {
        yield `> 📷 *Não consegui ler esta imagem nas reservas gratuitas configuradas e não vou trocar sozinho para uma IA paga. Você pode tentar o Analiza grátis ou confirmar o Doutor pago.*\n\n${MARCADOR_ESCOLHER_IA}`;
      } else {
        yield `\n\n${MARCADOR_ESCOLHER_IA}`;
      }
    }
  } else if (model.provider === "anthropic") {
    try {
      yield* anthropicStream(model.id, messages, systemPrompt);
    } catch (err) {
      console.error("[ANTHROPIC ERROR]", err.message || err);
      if (imageList.length) {
        yield `> 📷 *A IA paga de imagem falhou e eu não vou responder sem ver a foto nem trocar sozinho para outra paga. Tente Analiza/Quebra-Galho grátis ou escolha outra IA.*\n\n${MARCADOR_ESCOLHER_IA}`;
        return;
      }
      yield `_(Thiago Doutor indisponivel — usando Thiago Jr como fallback)_\n\n`;
      yield* groqStream(MODELS["thiago-jr"].id, aTexto(messages));
    }
  } else if (model.provider === "mistral") {
    let buffer = "";
    let recusou = false;
    try {
      for await (const token of mistralStream(model.id, messages)) { buffer += token; yield token; }
      recusou = isRefusalText(buffer);
    } catch (err) {
      if (err.message && (err.message.includes("429") || err.message.includes("rate"))) {
        yield `\n\n> 🔄 *${model.name} atingiu o limite — continuando com 🧠 Thiago Sênior.*\n\n`;
        const safe = messages.map(m => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")}));
        yield* groqStream(MODELS["thiago-senior"].id, safe);
        return;
      } else { throw err; }
    }
    if (recusou) {
      yield `\n\n> 🔄 *${model.name} recusou o pedido — continuando com 🧠 Thiago Sênior.*\n\n`;
      const safe = messages.map(m => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")}));
      yield* groqStream(MODELS["thiago-senior"].id, safe);
    }
  } else if (model.provider === "cohere") {
    let buffer = "";
    let recusou = false;
    try {
      const cohereModelId = imageList.length ? (model.visionId || model.id) : model.id;
      for await (const token of cohereStream(cohereModelId, messages, systemPrompt)) { buffer += token; yield token; }
      recusou = isRefusalText(buffer);
    } catch (err) {
      if (imageList.length) {
        console.error("[COHERE VISION ERROR]", err.message || err);
        yield `> 📷 *O Analiza não conseguiu ler esta imagem grátis agora e eu não vou trocar sozinho para uma IA paga. Tente o Quebra-Galho grátis ou confirme o Doutor pago.*\n\n${MARCADOR_ESCOLHER_IA}`;
        return;
      }
      if (err.message && (err.message.includes("429") || err.message.includes("422") || err.message.includes("rate") || err.message.includes("NO_VALID"))) {
        yield `\n\n> 🔄 *${model.name} atingiu o limite — continuando com ⚙️ Thiago Jr.*\n\n`;
        const safe = messages.map(m => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")}));
        yield* groqStream(MODELS["thiago-jr"].id, safe);
        return;
      } else { throw err; }
    }
    if (recusou && imageList.length) {
      yield `\n\n> 📷 *O Analiza não leu esta imagem e eu não vou trocar sozinho para uma IA paga. Tente o Quebra-Galho grátis ou confirme o Doutor pago.*\n\n${MARCADOR_ESCOLHER_IA}`;
      return;
    }
    if (recusou) {
      yield `\n\n> 🔄 *${model.name} recusou o pedido — continuando com ⚙️ Thiago Jr.*\n\n`;
      const safe = messages.map(m => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")}));
      yield* groqStream(MODELS["thiago-jr"].id, safe);
    }
  } else {
    const FALLBACK_QUEUE = ["thiago-analiza","thiago-jr","thiago-senior"]; // nunca cai em pago sozinho
    const MODEL_NAMES = {"thiago-analiza":"🔎 Thiago Analiza","thiago-jr":"⚙️ Thiago Jr","thiago-senior":"🧠 Thiago Sênior","thiago-doutor":"🎓 Thiago Doutor","thiago-especialista":"🔬 Thiago Especialista","thiago-supremo":"👑 Thiago Supremo"};
    const isRateError = (e) => e.message && (e.message.includes("413") || e.message.includes("429") || e.message.includes("rate") || e.message.includes("limit"));
    const toText = (msgs) => msgs.map(m => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")}));
    const systemMsg = messages.find(m => m.role === "system");
    const userMsg = messages[messages.length - 1];
    const histMsgs = messages.filter(m => m.role !== "system").slice(0, -1);
    const normalizeMsg = (m) => ({...m, content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(c => c.type === "text").map(c => c.text).join(" ") || "[imagem]" : String(m.content || "")});
    const reducedMessages = [systemMsg, ...histMsgs.slice(-3), userMsg].filter(Boolean).map(normalizeMsg);
    let success = false;
    let buffer = "";
    try {
      for await (const token of groqStream(model.id, messages)) { buffer += token; yield token; }
      success = !isRefusalText(buffer);
    } catch (err) { if (!isRateError(err)) throw err; }
    if (!success) {
      buffer = "";
      try {
        for await (const token of groqStream(model.id, reducedMessages)) { buffer += token; yield token; }
        success = !isRefusalText(buffer);
      } catch (err) { if (!isRateError(err)) throw err; }
    }
    if (!success) {
      const currentIndex = FALLBACK_QUEUE.indexOf(selectedKey);
      const hasImage = imageList.length > 0;
      let nextIndex = hasImage ? -1 : currentIndex + 1;
      if (nextIndex < 0 || nextIndex >= FALLBACK_QUEUE.length) {
        yield `\n\n> ⚠️ *As IAs gratuitas estão no limite e eu não vou trocar sozinho para uma IA paga.*\n\n${MARCADOR_ESCOLHER_IA}`;
        return;
      }
      const nextKey = FALLBACK_QUEUE[nextIndex];
      const nextModel = MODELS[nextKey];
      yield `\n\n> 🔄 *${MODEL_NAMES[selectedKey] || model.name} não conseguiu responder — continuando com ${MODEL_NAMES[nextKey]}.*\n\n`;
      const safe = toText(reducedMessages);
      if (nextModel.provider === "mistral") { yield* mistralStream(nextModel.id, safe); }
      else if (nextModel.provider === "cohere") { yield* cohereStream(nextModel.id, safe, systemPrompt); }
      else { yield* groqStream(nextModel.id, safe); }
    }
  }
};

export const chat = async (message, history = [], images = [], modelKey = "auto", memory = null, studyMode = false, aulaMode = false) => {
  let fullResponse = "";
  for await (const token of chatStream(message, history, images, modelKey, memory, studyMode, aulaMode)) {
    fullResponse += token;
  }
  return fullResponse || "Sem resposta do modelo.";
};

export const extractMemoryFacts = async (userMessage, assistantResponse) => {
  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: MODELS["thiago-jr"].id,
        messages: [
          { role: "system", content: `Voce e um extrator de fatos. Analise a conversa e extraia APENAS fatos pessoais importantes sobre o usuario. Retorne APENAS JSON valido: [{"key":"nome_do_fato","value":"valor"}]. Se nao houver fatos, retorne [].` },
          { role: "user", content: `Usuario disse: "${userMessage}"\nAssistente respondeu: "${assistantResponse.substring(0, 500)}"` }
        ],
        stream: false,
        temperature: 0.3,
        max_tokens: 500
      }),
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) return [];
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || "[]";
    const clean = text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch { return []; }
};

export const checkOllamaHealth = async () => true;
export const checkWhisperHealth = async () => false;