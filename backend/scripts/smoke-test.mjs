// Teste rapido antes de reiniciar o Hermes: se algo falhar, o deploy NAO reinicia.
// Uso (no servidor): node --import dotenv/config scripts/smoke-test.mjs
import fs from "fs";
import { fileURLToPath } from "url";
import path from "path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let falhas = 0;
const ok = (n) => console.log("  ok    " + n);
const ruim = (n, e) => { falhas++; console.log("  FALHA " + n + " -> " + String(e?.message || e).slice(0, 200)); };
const teste = async (nome, fn) => { try { await fn(); ok(nome); } catch (e) { ruim(nome, e); } };
const exige = (c, m) => { if (!c) throw new Error(m); };

// 1) Todas as bibliotecas carregam e tem as funcoes que usamos
await teste("express / cors / helmet", async () => {
  exige(typeof (await import("express")).default === "function", "express");
  exige(typeof (await import("cors")).default === "function", "cors");
  exige(typeof (await import("helmet")).default === "function", "helmet");
});
await teste("express-rate-limit / express-validator", async () => {
  exige(typeof (await import("express-rate-limit")).rateLimit === "function" || typeof (await import("express-rate-limit")).default === "function", "rate-limit");
  exige(typeof (await import("express-validator")).body === "function", "validator");
});
await teste("multer", async () => exige(typeof (await import("multer")).default === "function", "multer"));
await teste("bcryptjs (hash e conferencia)", async () => {
  const b = (await import("bcryptjs")).default;
  exige(b.compareSync("x", b.hashSync("x", 4)), "bcrypt");
});
await teste("jsonwebtoken (assinar e ler)", async () => {
  const j = (await import("jsonwebtoken")).default;
  exige(j.verify(j.sign({ a: 1 }, "k"), "k").a === 1, "jwt");
});
await teste("banco SQLite (better-sqlite3)", async () => {
  const D = (await import("better-sqlite3")).default;
  const db = new D(":memory:"); db.exec("create table t(a)"); db.prepare("insert into t values (1)").run();
  exige(db.prepare("select count(*) c from t").get().c === 1, "sqlite");
});

// 2) Login (Firebase): a funcao que o site usa existe e recusa token falso do jeito certo
await teste("login Firebase (getAuth + middleware)", async () => {
  const { initializeApp, getApps } = await import("firebase-admin/app");
  if (!getApps().length) initializeApp({ projectId: "teste-local" });
  const auth = (await import("../src/middleware/auth.js")).default;
  const res = { status(c) { this.c = c; return this; }, json(j) { this.j = j; } };
  const log = console.warn; let msg = ""; console.warn = (...a) => { msg += a.join(" "); };
  await auth({ headers: { authorization: "Bearer a.b.c" } }, res, () => {});
  console.warn = log;
  exige(res.c === 401, "deveria dar 401 para token falso");
  exige(!/not a function|undefined/i.test(msg), "login quebrado: " + msg);
});

// 3) PDF: gera um PDF, le o texto e acha o trecho
await teste("PDF (leitura e busca de trecho)", async () => {
  const { extractPdfText, chunkText, findRelevantChunks } = await import("../src/services/pdfService.js");
  const s = "BT /F1 14 Tf 50 750 Td (codigo secreto BANANA42) Tj ET";
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${s.length} >>\nstream\n${s}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let o = "%PDF-1.4\n"; const off = [];
  objs.forEach((x, i) => { off.push(o.length); o += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const xr = o.length; o += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  off.forEach((n) => (o += String(n).padStart(10, "0") + " 00000 n \n"));
  o += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`;
  const t = await extractPdfText(Buffer.from(o, "latin1").toString("base64"));
  exige(t.includes("BANANA42"), "texto do PDF nao veio");
  exige(findRelevantChunks(chunkText(t), "qual o codigo secreto").join("").includes("BANANA42"), "busca de trecho");
  const longo = Array.from({ length: 20 }, (_, i) => `Paragrafo ${i}. ` + "Texto de estudo para conferir o corte inteligente. ".repeat(5)).join("\n\n");
  const pedacos = chunkText(longo);
  exige(pedacos.length > 3 && Math.max(...pedacos.map(p => p.length)) <= 1000, "corte inteligente da base");
});

// 4) Codigo do Hermes carrega sem erro (so confere os modulos de servicos e rotas)
for (const f of ["src/services/ollama.js", "src/services/quebraGalho.js", "src/services/whisper.js", "src/services/database.js", "src/services/baseConhecimento.js", "src/routes/chat.js", "src/routes/auth.js", "src/routes/verifySupremo.js", "src/middleware/sanitize.js", "src/middleware/cors.js"]) {
  if (fs.existsSync(path.join(raiz, f))) await teste("carrega " + f, async () => { await import("../" + f); });
}

// 4b) Data de hoje (fuso de Sao Paulo) e limpeza do titulo-resumo
await teste("data de hoje e titulo-resumo", async () => {
  const { dataDeHojeTexto, limparTituloResumo, gerarTituloResumo } = await import("../src/services/ollama.js");
  // 2026-12-28T02:00Z ainda e 27/12 23h em Sao Paulo (UTC-3): tem de virar dia 27
  exige(dataDeHojeTexto(new Date("2026-12-28T02:00:00Z")).includes("27 de dezembro de 2026"), "fuso America/Sao_Paulo");
  exige(dataDeHojeTexto(new Date("2026-12-28T15:00:00Z")).includes("28 de dezembro de 2026"), "data do dia");
  exige(limparTituloResumo('"Prioridades de estudo para o concurso."') === "Prioridades de estudo para o concurso", "limpeza de aspas/ponto");
  exige(limparTituloResumo("Titulo: Soma de fracoes no setimo ano da escola municipal") === "Soma de fracoes no setimo ano da escola", "limite de 8 palavras");
  exige(limparTituloResumo("") === null && limparTituloResumo(null) === null, "vazio vira null");
  exige(typeof gerarTituloResumo === "function", "gerador de titulo existe");
});

await teste("Quebra-Galho so aceita OpenRouter gratuito", async () => {
  const { modeloOpenRouterGratuito, provedoresQuebraGalho } = await import("../src/services/quebraGalho.js");
  exige(modeloOpenRouterGratuito("openrouter/free"), "router free");
  exige(!modeloOpenRouterGratuito("anthropic/claude-sonnet"), "modelo pago recusado");
  exige(provedoresQuebraGalho({}).length === 0, "sem chave nao inventa provedor");
});

// 5) Chaves essenciais existem (so confere se estao preenchidas, nunca mostra o valor)
for (const k of ["GROQ_API_KEY", "FREELLM_API_KEY"]) {
  if (process.env[k] === undefined) continue;
  await teste("chave " + k + " preenchida", async () => exige(process.env[k].trim().length > 15, "vazia ou curta"));
}

console.log(falhas ? `\nRESULTADO: ${falhas} FALHA(S) - NAO reinicie.` : "\nRESULTADO: TUDO OK");
process.exit(falhas ? 1 : 0);
