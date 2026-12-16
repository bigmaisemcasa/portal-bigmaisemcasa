// Service worker exclusivo da consulta. Nenhum pedido ou resultado e armazenado em cache.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 e.respondWith(fetch(e.request,{cache:'no-store'}).catch(err=>{
  if(e.request.mode!=='navigate')throw err;
  return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Consulta Bigmais</title><h1>Sem conexão</h1><p>Conecte-se à internet para consultar pedidos.</p><a href="./index.html">Tentar novamente</a></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 }));
});