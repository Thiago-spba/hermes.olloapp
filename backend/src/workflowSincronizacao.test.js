import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Guarda contra a falha de 2027-01-02: o workflow publicado chamava
// ~/hermes/atualizar-openrouter.sh (inexistente) em vez dos scripts reais
// backend/scripts/atualizar-*-env.sh, e nem copiava backend/scripts.
// O workflow tem que ser identico ao modelo revisado em docs/workflows-pacote.
test('workflow publicar-servidor sincroniza OpenRouter e Gemini com os scripts reais', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/publicar-servidor.yml', import.meta.url), 'utf8');
  const modelo = readFileSync(new URL('../../docs/workflows-pacote/publicar-servidor-gemini.yml.txt', import.meta.url), 'utf8');
  assert.equal(workflow, modelo);
  assert.match(workflow, /backend\/src backend\/scripts/);
  assert.match(workflow, /scripts\/atualizar-openrouter-env\.sh/);
  assert.match(workflow, /scripts\/atualizar-gemini-env\.sh/);
  assert.doesNotMatch(workflow, /~\/hermes\/atualizar-(openrouter|gemini)\.sh/);
});
