import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alturaCaixa, alturaMaximaCaixa, caixaPrecisaRolagem } from "./caixaTexto.js";

test("teto da caixa acompanha a tela, entre 120 e 320px", () => {
  assert.equal(alturaMaximaCaixa(800), 320); // 40% de 800 = 320
  assert.equal(alturaMaximaCaixa(600), 240);
  assert.equal(alturaMaximaCaixa(200), 120); // tela baixa: piso
  assert.equal(alturaMaximaCaixa(2000), 320); // tela alta: teto
  assert.equal(alturaMaximaCaixa(0), 120);
  assert.equal(alturaMaximaCaixa(undefined), 120);
});

test("caixa cresce com o texto até o teto e depois rola por dentro", () => {
  assert.equal(alturaCaixa(26, 800), 26); // uma linha
  assert.equal(alturaCaixa(180, 800), 180); // transcrição média aparece inteira
  assert.equal(alturaCaixa(900, 800), 320); // texto enorme para no teto
  assert.equal(alturaCaixa(0, 800), null);
  assert.equal(caixaPrecisaRolagem(180, 800), false);
  assert.equal(caixaPrecisaRolagem(900, 800), true);
});

test("ChatInput recalcula a altura a cada mudança de texto e mantém botões embaixo", () => {
  const fonte = readFileSync(new URL("../components/ChatInput.jsx", import.meta.url), "utf8");
  // Efeito ligado ao texto: digitar, transcrever, restaurar rascunho e limpar
  // depois de enviar passam todos pelo mesmo recálculo.
  assert.match(fonte, /useEffect\(\(\) => \{\s*if \(textareaRef\.current\) adjustHeight\(textareaRef\.current\);/);
  assert.match(fonte, /\}, \[text, isLoading, adjustHeight\]\);/);
  // Botões alinhados à base da caixa expandida, sem subir junto com o texto.
  assert.match(fonte, /alignItems: "flex-end"/);
  // Teto visual igual ao calculado, com rolagem interna acima dele.
  assert.match(fonte, /maxHeight: "min\(40dvh, 320px\)"/);
});
