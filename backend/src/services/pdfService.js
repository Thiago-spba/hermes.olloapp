import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

/**
 * Escapa caracteres especiais de regex em uma string
 * @param {string} str - String a ser escapada
 * @returns {string} String com metacaracteres escapados
 */
const escapeRegex = (str) => {
  if (!str || typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

export const extractPdfText = async (base64Data) => {
  const buffer = Buffer.from(base64Data, "base64");
  try {
    await import("core-js/actual/iterator/index.js");
    await import("core-js/actual/promise/with-resolvers.js");
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    if (text && text.trim()) return text;
  } catch (e) {
    console.warn("unpdf falhou, usando pdf-parse:", e.message);
  }
  const data = await pdfParse(buffer);
  return data.text;
};

// Divide um trecho muito longo sem deixar pedaço maior que o limite. O corte
// procura espaço/pontuação perto do fim; se não houver, corta no limite mesmo.
const dividirTrechoLongo = (texto, limite, sobreposicao) => {
  const partes = [];
  let inicio = 0;
  while (inicio < texto.length) {
    let fim = Math.min(inicio + limite, texto.length);
    if (fim < texto.length) {
      const janela = texto.slice(inicio, fim);
      const ultimoEspaco = Math.max(janela.lastIndexOf(" "), janela.lastIndexOf("\n"));
      if (ultimoEspaco > limite * 0.6) fim = inicio + ultimoEspaco;
    }
    const parte = texto.slice(inicio, fim).trim();
    if (parte) partes.push(parte);
    if (fim >= texto.length) break;
    inicio = Math.max(fim - sobreposicao, inicio + 1);
    // Não começa a sobreposição no meio de uma palavra quando dá para evitar.
    const proximoEspaco = texto.indexOf(" ", inicio);
    if (proximoEspaco > inicio && proximoEspaco < fim) inicio = proximoEspaco + 1;
  }
  return partes;
};

// Pega o fim do pedaço anterior para repetir no próximo. Isso mantém o fio da
// ideia quando uma explicação atravessa a fronteira entre dois pedaços.
const montarSobreposicao = (texto, tamanho) => {
  if (!texto || tamanho <= 0) return "";
  if (texto.length <= tamanho) return texto;
  let inicio = texto.length - tamanho;
  const espaco = texto.indexOf(" ", inicio);
  if (espaco >= 0 && espaco < texto.length - 20) inicio = espaco + 1;
  return texto.slice(inicio).trim();
};

/**
 * Corte inteligente para a base de conhecimento: pedaços de aproximadamente
 * 1.000 caracteres, respeitando parágrafos/frases e com sobreposição pequena.
 * O conteúdo original continua guardado inteiro em knowledge_base.content.
 */
export const chunkText = (text, chunkSize = 1000, overlap = 150) => {
  const texto = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!texto) return [];
  const limite = Math.max(200, Number(chunkSize) || 1000);
  const sobreposicao = Math.min(Math.max(0, Number(overlap) || 0), Math.floor(limite / 3));

  // Primeiro separa por parágrafos; parágrafos grandes viram frases. Frases
  // ainda maiores que o limite são divididas com segurança.
  const unidades = [];
  for (const paragrafo of texto.split(/\n{2,}/)) {
    const p = paragrafo.trim();
    if (!p) continue;
    if (p.length <= limite) {
      unidades.push(p);
      continue;
    }
    const frases = p.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) || [p];
    for (const fraseBruta of frases) {
      const frase = fraseBruta.trim();
      if (!frase) continue;
      if (frase.length <= limite) unidades.push(frase);
      else unidades.push(...dividirTrechoLongo(frase, limite, sobreposicao));
    }
  }

  const chunks = [];
  let atual = "";
  const fechar = () => {
    const limpo = atual.trim();
    if (limpo) chunks.push(limpo);
    atual = montarSobreposicao(limpo, sobreposicao);
  };

  for (const unidade of unidades) {
    const separador = atual ? "\n\n" : "";
    if (atual && atual.length + separador.length + unidade.length > limite) fechar();
    // Se a sobreposição + unidade ainda passa do limite, a unidade vai sozinha;
    // ela já foi garantida como <= limite acima.
    if (atual && atual.length + 2 + unidade.length > limite) atual = "";
    atual = atual ? `${atual}\n\n${unidade}` : unidade;
  }
  if (atual.trim()) chunks.push(atual.trim());

  // Evita duplicar um pedaço que seja só a sobreposição do anterior.
  return chunks.filter((chunk, i) => i === 0 || chunk !== chunks[i - 1]);
};

// Busca antiga por palavras, mantida apenas como reserva se embeddings
// falharem. Retorna também a nota para quem chama poder filtrar fracos.
export const findRelevantChunksComNota = (chunks, query, maxChunks = 5) => {
  const queryWords = [...new Set(String(query || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 3))];
  if (!queryWords.length) return [];

  return chunks
    .map((chunk, index) => {
      const texto = typeof chunk === "string" ? chunk : chunk.text;
      const normalizado = String(texto || "")
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let ocorrencias = 0;
      let palavrasAchadas = 0;
      for (const word of queryWords) {
        const matches = (normalizado.match(new RegExp(`\\b${escapeRegex(word)}\\b`, "g")) || []).length;
        if (matches) palavrasAchadas++;
        ocorrencias += matches;
      }
      // Nota simples: cobertura das palavras da pergunta pesa mais que repetição.
      const score = palavrasAchadas / queryWords.length + Math.min(ocorrencias, 10) / 100;
      return { chunk, score, index };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxChunks);
};

export const findRelevantChunks = (chunks, query, maxChunks = 3) =>
  findRelevantChunksComNota(chunks, query, maxChunks).map(item => item.chunk);
