const CACHE_NAME = 'hermes-ai-v4-etapa2';
const ASSETS = ['/', '/index.html', '/favicon-96x96.png', '/apple-touch-icon.png',
  '/web-app-manifest-192x192.png', '/web-app-manifest-512x512.png', '/site.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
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

  // Abrir o app: rede primeiro para não ficar preso em versão velha;
  // sem rede, abre a última tela guardada.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((r) => guardar('/index.html', r))
      .catch(async () => (await caches.match('/index.html')) || caches.match('/')));
    return;
  }

  // Arquivos do app (JS/CSS/ícones com nome versionado): mostra o guardado
  // na hora e atualiza por trás para a próxima abertura.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const guardado = await cache.match(request);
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
