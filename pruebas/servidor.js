// La app completa en tu computadora, con datos inventados y sin tocar la
// planilla real:   node pruebas/servidor.js   → http://localhost:8000
// Para probar con clave:   CLAVE=prueba node pruebas/servidor.js
// Al cortar el servidor (Ctrl+C) se borra todo.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { crearBackend } = require("./google-falso.js");

const RAIZ = path.join(__dirname, "..");
const PUERTO = process.env.PUERTO || 8000;
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png"
};

const b = crearBackend({ clave: process.env.CLAVE || null });
const GC = { ciudad: "Gold Coast", pais: "Australia", lat: -28.02, lon: 153.4, zonaHoraria: "Australia/Brisbane" };
const PARIS = { ciudad: "París", pais: "Francia", lat: 48.86, lon: 2.35, zonaHoraria: "Europe/Paris" };
b.pedir("publicar", { familiarId: "karen", descripcion: "Primer día de playa del verano. El agua, un caldo.", ubicacion: GC });
const posts = b.pedir("publicar", { familiarId: "paola", descripcion: "Encontré dulce de leche en el súper de la esquina. No es el nuestro, pero hoy hay panqueques igual.", ubicacion: PARIS }).posts;
b.pedir("reaccionar", { familiarId: "misa", postId: posts[1].id, emoji: "❤️" });
b.pedir("reaccionar", { familiarId: "karen", postId: posts[1].id, emoji: "😂" });
b.pedir("comentar", { familiarId: "misa", postId: posts[1].id, texto: "Te mando uno de acá cuando viaje alguien" });
b.pedir("estado", { familiarId: "camila", emoji: "🏖️", texto: "De paseo" });
b.pedir("estado", { familiarId: "paola", emoji: "💬", texto: "Libre para charlar" });

http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const enviar = (codigo, tipo, cuerpo) => res.writeHead(codigo, { "Content-Type": tipo }).end(cuerpo);

  if (ruta === "/api") {
    const partes = [];
    req.on("data", (p) => partes.push(p)).on("end", () => {
      const cuerpo = Buffer.concat(partes).toString();
      const resp = req.method === "POST" ? b.post(cuerpo) : b.get();
      // Las fotos "de Drive" salen de la memoria de este servidor.
      enviar(200, "application/json", resp.replace(/https:\/\/drive\.google\.com\/thumbnail\?id=([\w-]+)&sz=w\d+/g, `http://${req.headers.host}/foto/$1`));
    });
    return;
  }
  if (ruta.startsWith("/foto/")) {
    const foto = b.archivos[ruta.slice(6)];
    return foto ? enviar(200, foto.tipo, foto.bytes) : enviar(404, "text/plain", "No está");
  }
  if (ruta === "/assets/js/config.js") return enviar(200, TIPOS[".js"], 'window.APP_CONFIG = { APPS_SCRIPT_URL: "/api" };');

  const archivo = path.join(RAIZ, ruta === "/" ? "index.html" : ruta);
  const tipo = TIPOS[path.extname(archivo)];
  if (!archivo.startsWith(RAIZ + path.sep) || !tipo) return enviar(404, "text/plain", "No está");
  fs.readFile(archivo, (err, datos) => (err ? enviar(404, "text/plain", "No está") : enviar(200, tipo, datos)));
}).listen(PUERTO, "127.0.0.1", () => console.log(`Abrí http://localhost:${PUERTO}`));
