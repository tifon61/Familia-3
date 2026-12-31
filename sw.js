// "Service worker": un archivo que el navegador puede despertar aunque la app
// esté cerrada. Llega un aviso vacío, va a buscar qué pasó y lo muestra.
importScripts("assets/js/novedades.js?v=14");

const SITIO = self.registration.scope;
const caja = () => caches.open("familia-avisos");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => e.waitUntil(avisar()));

async function avisar() {
  // Si la app está abierta, que se ponga al día ya.
  (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).forEach((v) => v.postMessage({ actualizar: true }));

  let nuevas = [];
  let nombres = {};
  try {
    const yo = await (await (await caja()).match("quien-soy")).json();
    nombres = yo.nombres;
    const datos = await fetch(yo.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "leer", clave: yo.clave, familiarId: yo.familiarId }),
      signal: AbortSignal.timeout(20000)
    }).then((r) => r.json());
    const lista = Novedades.armar(datos, yo.familiarId, (id) => nombres[id] || id, yo.desde);
    const previo = await (await caja()).match("avisado");
    const avisado = previo ? await previo.text() : "";
    nuevas = lista.filter((n) => n.fecha > avisado).slice(0, avisado ? 3 : 1);
    // Dos avisos casi juntos: el primero ya mostró todo. Se repite el último, que
    // por tener la misma etiqueta no suena de nuevo (siempre hay que mostrar algo).
    if (!nuevas.length) nuevas = lista.slice(0, 1);
    if (lista.length) await (await caja()).put("avisado", new Response(lista[0].fecha));
  } catch (err) {
    console.warn("No se pudo buscar la novedad:", err);
  }

  const opciones = { icon: "assets/img/icono-192.png", badge: "assets/img/icono-192.png", lang: "es" };
  if (!nuevas.length) return self.registration.showNotification("Familia Sedienta", { ...opciones, body: "Hay novedades en la familia.", tag: "general" });
  for (const n of nuevas.reverse()) {
    await self.registration.showNotification(nombres[n.familiarId] || n.familiarId, {
      ...opciones, body: n.texto.charAt(0).toUpperCase() + n.texto.slice(1), tag: n.id, data: { postId: n.postId }
    });
  }
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(abrir(e.notification.data?.postId));
});

async function abrir(postId) {
  const abiertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const app = abiertas.find((v) => v.url.startsWith(SITIO) && !v.url.includes("/casa/"));
  if (!app) return self.clients.openWindow(postId ? `index.html?post=${encodeURIComponent(postId)}` : "index.html");
  await app.focus();
  if (postId) app.postMessage({ ir: postId });
}
