// Hermes PWA — atualização forçada sem apagar login nem dados.
// Só o Cache Storage (arquivos do app) é trocado. localStorage,
// IndexedDB (login Firebase, conversas guardadas) e as assinaturas
// push nunca são apagados aqui.

const CACHE_NAME = 'hermes-ai-v7-atualiza';
const ASSETS = ['/', '/index.html', '/favicon-96x96.png', '/apple-touch-icon.png',
  '/web-app-manifest-192x192.png', '/web-app-manifest-512x512.png', '/site.webmanifest'];

// Verdadeiro quando esta versão substitui uma anterior já instalada.
// Na primeira instalação não há o que forçar: a página acabou de abrir
// com os arquivos novos.
let tinhaVersaoAnterior = false;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const chaves = await caches.keys();
    tinhaVersaoAnterior = chaves.some((k) => k !== CACHE_NAME);
    const cache = await caches.open(CACHE_NAME);
    // cache:'reload' ignora o cache HTTP do navegador: o HTML guardado
    // é sempre o da publicação atual, nunca o de uma versão antiga.
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    // Ativa já, sem esperar o app fechar de verdade. Esperar era o que
    // deixava o menu antigo preso por dias no aparelho.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
    if (tinhaVersaoAnterior) {
      // A tela aberta ainda roda o JavaScript antigo em memória (ex.:
      // menu com os títulos "••• Mais"). Recarrega uma única vez para
      // entrar a versão nova; login, conversa, rascunho e preferências
      // estão guardados fora do Cache Storage e voltam como estavam.
      const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      await Promise.all(clientes.map((cliente) => cliente.navigate(cliente.url).catch(() => {})));
    }
  })());
});

// A página pode pedir a ativação imediata de uma versão esperando.
self.addEventListener('message', (event) => {
  if (event.data?.tipo === 'hermes-skip-waiting') self.skipWaiting();
});

const guardar = async (request, response) => {
  if (response?.status === 200 && response.type === 'basic') {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
};

const avisarNovaVersao = async () => {
  const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  clientes.forEach((cliente) => cliente.postMessage({ tipo: 'hermes-nova-versao' }));
};

// Busca o HTML da publicação atual sem cache HTTP, guarda e, se ele
// mudou (nova publicação, mesmo com sw.js igual), avisa a tela para
// recarregar uma vez. Sem isso, publicação só de JavaScript nunca
// entrava: o sw.js igual não gera atualização e o HTML guardado
// antigo era mostrado para sempre.
const atualizarIndice = async () => {
  const cache = await caches.open(CACHE_NAME);
  const guardado = (await cache.match('/index.html')) || (await cache.match('/'));
  const resposta = await fetch('/index.html', { cache: 'no-store' });
  if (resposta?.status === 200 && resposta.type === 'basic') {
    const [textoNovo, textoGuardado] = await Promise.all([
      resposta.clone().text().catch(() => ''),
      guardado ? guardado.clone().text().catch(() => '') : Promise.resolve(''),
    ]);
    await guardar('/index.html', resposta.clone());
    if (guardado && textoNovo && textoNovo !== textoGuardado) await avisarNovaVersao();
  }
  return resposta;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API, Firebase e Google sempre da rede
  if (url.pathname.startsWith('/api/')) return;

  // Abrir o app: mostra a última tela guardada NA HORA (reabertura
  // rápida) e busca a versão nova por trás. Se o HTML mudou, a tela
  // é avisada e recarrega uma vez já com o menu novo.
  // waitUntil é chamado já, de forma síncrona: chamá-lo depois de um
  // await pode deixar o navegador matar a busca por trás no meio.
  if (request.mode === 'navigate') {
    const atualizar = atualizarIndice().catch(() => null);
    event.waitUntil(atualizar);
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const guardado = (await cache.match('/index.html')) || (await cache.match('/'));
      if (guardado) return guardado;
      const fresco = await atualizar;
      if (fresco) return fresco;
      return fetch(request);
    })());
    return;
  }

  // Arquivos com nome versionado (hash) nunca mudam: guardado é definitivo,
  // sem gastar rede a cada abertura. Os demais (ícones/manifest) mostram o
  // guardado na hora e atualizam por trás.
  const versionado = /\/assets\/.+-[A-Za-z0-9_-]{6,}(-v\d+)?\.(js|css)$/.test(url.pathname);
  if (versionado) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const guardado = await cache.match(request);
      if (guardado) return guardado;
      return guardar(request, await fetch(request));
    })());
    return;
  }
  const atualizar = fetch(request, { cache: 'no-store' })
    .then((r) => guardar(request, r)).catch(() => null);
  event.waitUntil(atualizar);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const guardado = await cache.match(request);
    if (guardado) return guardado;
    const fresco = await atualizar;
    if (fresco) return fresco;
    return fetch(request);
  })());
});

// Push da agenda com app fechado/outra tela. Payload generico (sem titulo
// do compromisso); tocar abre/foca o Hermes e o pop-up Feito/Adiar/Ignorar.
self.addEventListener('push', (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch {}
  const titulo = dados.title || 'Hermes · compromisso';
  event.waitUntil(self.registration.showNotification(titulo, {
    body: dados.body || 'Você tem um compromisso agora. Toque para abrir.',
    icon: '/web-app-manifest-192x192.png',
    badge: '/favicon-96x96.png',
    tag: dados.tag || 'hermes-agenda',
    renotify: false,
    data: { url: dados.url || '/' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = event.notification.data?.url || '/';
  event.waitUntil((async () => {
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientes.length) {
      clientes[0].postMessage({ tipo: 'hermes-agenda', url: destino });
      return clientes[0].focus();
    }
    return self.clients.openWindow(destino);
  })());
});
