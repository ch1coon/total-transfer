// Service worker do Total Transfer: permite instalar como app.
// Os dados vêm sempre do servidor (nada de /api ou /uploads é guardado em cache).
// Sem internet, mostra uma tela de aviso em vez da página de erro do navegador.
const CACHE = 'tt-v2';
const OFFLINE = '/offline.html';
const SHELL = [OFFLINE, '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    if (e.request.mode === 'navigate') {
        e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
        return;
    }
    // Arquivos da tela "sem conexão" (ícone): rede primeiro, cache se o servidor não responder.
    const url = new URL(e.request.url);
    if (url.origin === location.origin && SHELL.includes(url.pathname)) {
        e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    }
});
