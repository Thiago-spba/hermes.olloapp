import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Guarda contra as falhas de 2027-01-02:
// 1) o workflow publicado chamava ~/hermes/atualizar-openrouter.sh
//    (inexistente) em vez dos scripts reais backend/scripts/atualizar-*-env.sh,
//    e nem copiava backend/scripts;
// 2) o workflow copiava backend/teste-fumaca.js (inexistente; o teste real
//    e backend/scripts/smoke-test.mjs, ja copiado via backend/scripts) e a
//    publicacao do servidor falhava no scp antes de sincronizar as chaves.
// O workflow tem que ser identico ao modelo revisado em docs/workflows-pacote,
// e todo caminho local citado nele tem que existir no repositorio.
test('workflow publicar-servidor sincroniza OpenRouter e Gemini com os scripts reais', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/publicar-servidor.yml', import.meta.url), 'utf8');
  const modelo = readFileSync(new URL('../../docs/workflows-pacote/publicar-servidor-gemini.yml.txt', import.meta.url), 'utf8');
  assert.equal(workflow, modelo);
  assert.match(workflow, /backend\/src backend\/scripts/);
  assert.match(workflow, /scripts\/atualizar-openrouter-env\.sh/);
  assert.match(workflow, /scripts\/atualizar-gemini-env\.sh/);
  assert.match(workflow, /scripts\/smoke-test\.mjs/);
  assert.doesNotMatch(workflow, /~\/hermes\/atualizar-(openrouter|gemini)\.sh/);
  assert.doesNotMatch(workflow, /teste-fumaca/);
  assert.doesNotMatch(modelo, /teste-fumaca/);

  const caminhosLocais = [...new Set(workflow.match(/backend\/[\w./-]+/g) || [])];
  assert.ok(caminhosLocais.length > 0, 'workflow sem caminhos locais backend/');
  for (const caminho of caminhosLocais) {
    assert.ok(
      existsSync(new URL(`../../${caminho}`, import.meta.url)),
      `workflow cita caminho local inexistente: ${caminho}`,
    );
  }
});
