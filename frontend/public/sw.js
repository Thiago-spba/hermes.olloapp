const CACHE_NAME = 'hermes-ai-v5-reabertura';
const ASSETS = ['/', '/index.html', '/favicon-96x96.png', '/apple-touch-icon.png',
  '/web-app-manifest-192x192.png', '/web-app-manifest-512x512.png', '/site.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  // Sem skipWaiting: a versão nova espera o app fechar de verdade.
  // Voltar para o Hermes nunca recarrega a tela no meio da conversa.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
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

  // Abrir o app: mostra a última tela guardada NA HORA e busca a versão
  // nova por trás para a próxima abertura. Antes era rede primeiro, e
  // voltar para o Hermes demorava segundos "atualizando".
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const guardado = (await cache.match('/index.html')) || (await cache.match('/'));
      const atualizar = fetch(request).then((r) => guardar('/index.html', r)).catch(() => guardado);
      if (guardado) { event.waitUntil(atualizar); return guardado; }
      return atualizar;
    })());
    return;
  }

  // Arquivos com nome versionado (hash) nunca mudam: guardado é definitivo,
  // sem gastar rede a cada abertura. Os demais (ícones/manifest) mostram o
  // guardado na hora e atualizam por trás.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const guardado = await cache.match(request);
    const versionado = /\/assets\/.+-[A-Za-z0-9_-]{6,}(-v\d+)?\.(js|css)$/.test(url.pathname);
    if (guardado && versionado) return guardado;
    const atualizar = fetch(request).then((r) => guardar(request, r)).catch(() => guardado);
    if (guardado) { event.waitUntil(atualizar); return guardado; }
    return atualizar;
  })());
});

// Notificação de compromisso (app aberto/em segundo plano): tocar abre o Hermes.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientes.length) return clientes[0].focus();
    return self.clients.openWindow('/');
  })());
});
