/* Service worker do site (escopo /), servido em /sw.js no endereço da empresa (push.js). Serve só para o aviso no
   celular do acompanhamento do pedido (Web Push): mostra o aviso e, no toque, abre o acompanhamento.
   Não tem "fetch": não intercepta nada, o site funciona exatamente como sem ele. */
'use strict';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// a mensagem vem cifrada do servidor (push.js): { t: título, b: texto, u: link do acompanhamento, tag, st, em }
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (er) { d = { t: e.data ? e.data.text() : '' }; }
  const url = new URL(d.u || '/', self.location.origin).href;
  e.waitUntil(self.registration.showNotification(d.t || 'Seu pedido mudou de etapa', {
    body: d.b || '',
    tag: d.tag || 'pp-pedido', // o aviso novo do mesmo pedido toma o lugar do anterior...
    renotify: true,            // ...e toca de novo
    lang: 'pt-BR',
    timestamp: d.em || Date.now(),
    vibrate: [120, 60, 120],
    data: { url }
  }));
});

// toque no aviso: a aba do site que já estiver aberta vai para o acompanhamento; sem nenhuma, abre uma nova
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || new URL('/', self.location.origin).href;
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const site = janelas.find((c) => { try { const u = new URL(c.url); return u.origin === self.location.origin && (u.pathname === '/' || u.pathname === '/index.html'); } catch (er) { return false; } });
    if (site) {
      try { await site.focus(); } catch (er) { /* o sistema não deixou focar */ }
      site.postMessage({ pp: 'acompanhar', url });
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
