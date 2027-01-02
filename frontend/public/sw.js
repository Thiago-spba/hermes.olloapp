// Hermes PWA — versão nova entra na abertura, nunca no meio do uso.
// Sair para outro app e voltar mantém a mesma página: nada aqui
// recarrega, navega ou troca a tela aberta. Só o Cache Storage
// (arquivos do app) é trocado; localStorage, IndexedDB (login
// Firebase, conversas guardadas) e as assinaturas push nunca são
// apagados aqui.

const CACHE_NAME = 'hermes-ai-v9-so-orbita';
const ASSETS = ['/', '/index.html', '/hermes-orbita.svg',
  '/favicon-96x96.png?v=orbita', '/apple-touch-icon.png?v=orbita',
  '/web-app-manifest-192x192.png?v=orbita', '/web-app-manifest-512x512.png?v=orbita',
  '/site.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // cache:'reload' ignora o cache HTTP do navegador: o HTML guardado
    // é sempre o da publicação atual, nunca o de uma versão antiga.
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    // Não ativa no meio do uso: a versão nova espera o app fechar e
    // entra na abertura seguinte, sem recarregar a página aberta.
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Compatibilidade: versões antigas da página pediam ativação imediata.
// Ativar aqui não recarrega ninguém — a tela aberta continua a mesma.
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API, Firebase e Google sempre da rede
  if (url.pathname.startsWith('/api/')) return;

  // Abrir o app (navegação nova): busca o HTML atual na rede, com
  // teto curto de espera — a animação de abertura cobre esse tempo.
  // Se a rede demorar ou falhar, mostra o guardado na hora. Voltar
  // de outro app não é navegação: a página aberta nem passa por aqui.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const guardado = (await cache.match('/index.html')) || (await cache.match('/'));
      const fresco = fetch('/index.html', { cache: 'no-store' })
        .then((r) => (r?.status === 200 && r.type === 'basic' ? guardar('/index.html', r) : null))
        .catch(() => null);
      event.waitUntil(fresco);
      const resposta = await Promise.race([
        fresco,
        new Promise((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      return resposta || guardado || fetch(request);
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
