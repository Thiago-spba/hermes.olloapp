import test from "node:test";
import assert from "node:assert/strict";
import {
  girarProvedores,
  mensagensComImagem,
  mensagensTemImagem,
  modeloOpenRouterGratuito,
  diagnosticoQuebraGalho,
  limparUltimosErrosQuebraGalho,
  provedoresQuebraGalho,
  reduzirMensagens,
  responderQuebraGalho,
} from "./quebraGalho.js";

test("ordem base e FreeLLMAPI, OpenRouter, Cloudflare e Google", () => {
  const provedores = provedoresQuebraGalho({
    CLOUDFLARE_ACCOUNT_ID: "conta",
    CLOUDFLARE_API_TOKEN: "token",
    GEMINI_API_KEY: "google",
    OPENROUTER_API_KEY: "openrouter",
    FREELLM_API_KEY: "freellm",
  });
  assert.deepEqual(provedores.map(p => p.id), ["freellm", "openrouter", "cloudflare", "google"]);
});

test("sem chaves novas nao inventa credencial e mantem reserva antiga", () => {
  assert.deepEqual(provedoresQuebraGalho({ FREELLM_API_KEY: "x" }).map(p => p.id), ["freellm"]);
  assert.deepEqual(provedoresQuebraGalho({}), []);
});

test("OpenRouter pago e recusado pela trava gratuita", () => {
  assert.equal(modeloOpenRouterGratuito("openrouter/free"), true);
  assert.equal(modeloOpenRouterGratuito("google/gemma:free"), true);
  assert.equal(modeloOpenRouterGratuito("anthropic/claude-sonnet"), false);
  const provedores = provedoresQuebraGalho({
    OPENROUTER_API_KEY: "x",
    OPENROUTER_FREE_MODEL: "anthropic/claude-sonnet",
  });
  assert.deepEqual(provedores, []);
});

test("rodizio muda o provedor inicial", () => {
  const lista = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(girarProvedores(lista, 0).map(p => p.id), ["a", "b", "c"]);
  assert.deepEqual(girarProvedores(lista, 1).map(p => p.id), ["b", "c", "a"]);
  assert.deepEqual(girarProvedores(lista, 2).map(p => p.id), ["c", "a", "b"]);
});

test("historico menor mantem sistema, ultimas trocas e pergunta", () => {
  const mensagens = [
    { role: "system", content: "sistema" },
    ...Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `msg ${i} ${"x".repeat(100)}` })),
    { role: "user", content: "pergunta atual" },
  ];
  const reduzidas = reduzirMensagens(mensagens, 2000);
  assert.equal(reduzidas[0].content, "sistema");
  assert.equal(reduzidas.at(-1).content, "pergunta atual");
  assert.ok(reduzidas.length <= 6);
});

test("falha de um provedor tenta o proximo sem entregar parcial", async () => {
  const chamadas = [];
  const resultado = await responderQuebraGalho(
    [{ role: "user", content: "oi" }],
    {
      provedores: [
        { id: "cloudflare", modelo: "cf" },
        { id: "google", modelo: "gemini" },
        { id: "openrouter", modelo: "openrouter/free" },
      ],
      inicio: 0,
      chamarProvedor: async (provedor) => {
        chamadas.push(provedor.id);
        if (provedor.id === "cloudflare") throw new Error("429");
        return { texto: "resposta boa", modeloReal: provedor.modelo };
      },
    },
  );
  assert.deepEqual(chamadas, ["cloudflare", "google"]);
  assert.equal(resultado.texto, "resposta boa");
  assert.equal(resultado.provedor, "google");
});

test("se todos falham, segunda rodada usa historico menor", async () => {
  const tamanhos = [];
  const mensagens = [
    { role: "system", content: "sistema" },
    ...Array.from({ length: 12 }, (_, i) => ({ role: "user", content: `antiga ${i} ${"x".repeat(500)}` })),
    { role: "user", content: "pergunta atual" },
  ];
  const resultado = await responderQuebraGalho(mensagens, {
    provedores: [{ id: "openrouter", modelo: "openrouter/free" }],
    inicio: 0,
    chamarProvedor: async (_provedor, msgs) => {
      tamanhos.push(msgs.length);
      if (tamanhos.length === 1) throw new Error("503");
      return { texto: "ok", modeloReal: "openrouter/free" };
    },
  });
  assert.equal(resultado.rodada, 1);
  assert.ok(tamanhos[1] < tamanhos[0]);
});

test("imagem so vai para reserva gratuita com visao declarada", async () => {
  const provedores = provedoresQuebraGalho({
    CLOUDFLARE_ACCOUNT_ID: "conta",
    CLOUDFLARE_API_TOKEN: "x",
    GEMINI_API_KEY: "x",
    OPENROUTER_API_KEY: "x",
    FREELLM_API_KEY: "x",
  });
  assert.ok(provedores.find(p => p.id === "cloudflare").modeloVisao.includes("vision"));
  assert.ok(provedores.find(p => p.id === "google").modeloVisao.includes("flash-lite"));
  assert.equal(provedores.find(p => p.id === "openrouter").modeloVisao, "openrouter/free");
  assert.equal(provedores.find(p => p.id === "freellm").modeloVisao, "free");

  const chamadas = [];
  const mensagens = [{
    role: "user",
    content: [
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,abc" } },
      { type: "text", text: "que fusivel e este?" },
    ],
  }];
  assert.equal(mensagensTemImagem(mensagens), true);
  assert.equal(mensagensComImagem(mensagens)[0].content[0].type, "image_url");
  const resultado = await responderQuebraGalho(mensagens, {
    provedores,
    inicio: 0,
    chamarProvedor: async (provedor, msgs) => {
      chamadas.push([provedor.id, provedor.modelo, msgs[0].content[0].type]);
      return { texto: "fusivel de vidro", modeloReal: provedor.modelo };
    },
  });
  assert.deepEqual(chamadas, [["freellm", "free", "image_url"]]);
  assert.equal(resultado.texto, "fusivel de vidro");
});

test("modelo OpenRouter free personalizado sem visao nao recebe imagem", async () => {
  const provedores = provedoresQuebraGalho({
    OPENROUTER_API_KEY: "x",
    OPENROUTER_FREE_MODEL: "google/gemma:free",
  });
  assert.equal(provedores[0].modeloVisao, undefined);
  await assert.rejects(
    responderQuebraGalho(
      [{ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,abc" } }] }],
      { provedores, inicio: 0, chamarProvedor: async () => ({ texto: "nao deveria" }) },
    ),
    /sem reserva gratuita de imagem/,
  );
});

test("diagnostico mostra so nomes e sim/nao, sem valores", () => {
  const d = diagnosticoQuebraGalho({ FREELLM_API_KEY: "segredo-nao-mostrar" });
  assert.deepEqual(d.ordem, ["freellm"]);
  assert.deepEqual(d.rotasImagem, ["freellm"]);
  assert.equal(d.pagoAutomatico, false);
  assert.equal(d.provedores.freellm.variaveis.FREELLM_API_KEY, true);
  assert.equal(d.provedores.openrouter.variaveis.OPENROUTER_API_KEY, false);
  assert.equal(JSON.stringify(d).includes("segredo-nao-mostrar"), false);
});

test("falha guarda provedor e codigo, sem mensagem do provedor", async () => {
  const erro = Object.assign(new Error("detalhe interno da conta"), { codigo: "http_429" });
  await assert.rejects(
    responderQuebraGalho([{ role: "user", content: "oi" }], {
      provedores: [{ id: "openrouter", modelo: "openrouter/free" }],
      inicio: 0,
      chamarProvedor: async () => { throw erro; },
    }),
    (e) => {
      assert.equal(e.codigo, "sem_resposta_gratuita");
      assert.deepEqual(e.tentativas, [{ provedor: "openrouter", codigo: "http_429", rodada: 0 }]);
      assert.equal(e.message.includes("detalhe interno"), false);
      return true;
    },
  );
});

test("diagnostico guarda ultimos codigos sem mensagem nem segredo", async () => {
  limparUltimosErrosQuebraGalho();
  const erro = Object.assign(new Error("segredo-nao-mostrar"), { codigo: "http_503" });
  await assert.rejects(responderQuebraGalho(
    [{ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,abc" } }] }],
    { provedores: [{ id: "freellm", modelo: "free", modeloVisao: "free" }], inicio: 0, chamarProvedor: async () => { throw erro; } },
  ));
  const d = diagnosticoQuebraGalho({ FREELLM_API_KEY: "segredo-nao-mostrar" });
  assert.equal(d.ultimosErros[0].provedor, "freellm");
  assert.equal(d.ultimosErros[0].codigo, "http_503");
  assert.equal(d.ultimosErros[0].imagem, true);
  assert.equal(JSON.stringify(d).includes("segredo-nao-mostrar"), false);
  assert.equal(JSON.stringify(d).includes("base64"), false);
});
