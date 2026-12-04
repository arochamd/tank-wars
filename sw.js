/* =========================================================
   SERVICE WORKER — o "ajudante" que deixa o jogo funcionar sem internet.

   Na primeira vez que alguém abre o jogo, ele guarda uma cópia dos
   arquivos no celular. Depois, sempre que o jogo pede um arquivo:
     1. entrega a cópia guardada na hora (rápido, e funciona offline)
     2. e, se tiver internet, busca a versão nova pra próxima vez.

   Quando mudar algo grande no jogo, aumente o número da VERSAO
   pra jogar fora as cópias velhas.
   ========================================================= */
const VERSAO = 'tank-wars-v25';
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.json',
  './icone-192.png',
  './icone-512.png',
  './icone-mascara-512.png',
  './apple-touch-icon.png'
];

// instalando: guarda os arquivos principais
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)));
  self.skipWaiting();
});

// ativando: apaga as caixas de versões antigas
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(nomes => Promise.all(
      nomes.filter(n => n !== VERSAO).map(n => caches.delete(n))
    ))
  );
  self.clients.claim();
});

// cada pedido de arquivo passa por aqui
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;

  // O ranking online (Supabase) NUNCA passa pelo ajudante: sempre vai direto à internet.
  // Antes ele guardava cópia do ranking (mostrava lista velha) e, sem rede,
  // devolvia resposta vazia, o que dava o erro "respondWith received an error".
  if (e.request.url.includes('supabase.co')) return;

  // A página principal (e o próprio index.html) busca primeiro na internet,
  // assim a versão nova aparece logo. Sem internet, usa a cópia guardada.
  const ehPagina = e.request.mode === 'navigate' || /\/(index\.html)?$/.test(new URL(e.request.url).pathname);
  if (ehPagina) {
    e.respondWith(
      fetch(e.request)
        .then(resp => {
          if (resp && resp.ok) caches.open(VERSAO).then(c => c.put(e.request, resp.clone()));
          return resp;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then(g => g || caches.match('./index.html')))
    );
    return;
  }

  e.respondWith(
    caches.open(VERSAO).then(async caixa => {
      const guardado = await caixa.match(e.request, { ignoreSearch: true });
      const daInternet = fetch(e.request)
        .then(resp => {
          if (resp && (resp.ok || resp.type === 'opaque')) caixa.put(e.request, resp.clone());
          return resp;
        })
        .catch(() => guardado || Response.error());   // sem internet: usa o guardado; sem nada, falha limpo
      return guardado || daInternet;
    })
  );
});
