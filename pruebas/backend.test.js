// Correr con:  node --test pruebas/*.test.js
const test = require("node:test");
const assert = require("node:assert");
const { crearBackend } = require("./google-falso.js");

const FOTO = { fileBase64: "aG9sYQ==", fileName: "a.jpg", mimeType: "image/jpeg" };

test("sin la clave correcta no se lee ni se escribe nada", () => {
  const b = crearBackend();
  for (const clave of [undefined, "", "otra"]) {
    const r = b.pedir("leer", { clave });
    assert.equal(r.codigo, "clave");
    assert.equal(r.posts, undefined);
  }
  assert.equal(JSON.parse(b.get()).ok, false);
});

test("si nadie configuró la clave, se niega a todos", () => {
  const b = crearBackend({ clave: null });
  assert.equal(b.pedir("leer", { clave: "" }).codigo, "sinConfigurar");
});

test("publicar, reaccionar y comentar", () => {
  const b = crearBackend();
  const id = b.pedir("publicar", { familiarId: "karen", descripcion: "hola" }).posts[0].id;

  let r = b.pedir("reaccionar", { familiarId: "mauri", postId: id, emoji: "❤️" });
  assert.equal(r.reacciones.length, 1);
  r = b.pedir("reaccionar", { familiarId: "mauri", postId: id, emoji: "😂" });
  assert.deepEqual(r.reacciones.map((x) => x.emoji), ["😂"]);
  r = b.pedir("reaccionar", { familiarId: "mauri", postId: id, emoji: "😂" });
  assert.equal(r.reacciones.length, 0);

  r = b.pedir("comentar", { familiarId: "paola", postId: id, texto: "=1+1" });
  assert.equal(r.comentarios[0].texto, "=1+1");
  assert.equal(b.pedir("comentar", { familiarId: "paola", postId: "nada", texto: "x" }).ok, false);
});

test("solo el autor borra, y se lleva foto, reacciones y comentarios", () => {
  const b = crearBackend();
  const id = b.pedir("publicar", { familiarId: "karen", ...FOTO }).posts[0].id;
  const otro = b.pedir("publicar", { familiarId: "karen", descripcion: "queda" }).posts[1].id;
  b.pedir("comentar", { familiarId: "mauri", postId: id, texto: "uno" });
  b.pedir("comentar", { familiarId: "mauri", postId: otro, texto: "dos" });
  b.pedir("reaccionar", { familiarId: "mauri", postId: id, emoji: "❤️" });

  assert.equal(b.pedir("borrarPublicacion", { familiarId: "mauri", postId: id }).ok, false);
  const r = b.pedir("borrarPublicacion", { familiarId: "karen", postId: id });
  assert.deepEqual(r.posts.map((p) => p.id), [otro]);
  assert.deepEqual(r.comentarios.map((c) => c.texto), ["dos"]);
  assert.equal(r.reacciones.length, 0);
  assert.equal(Object.keys(b.archivos).length, 0);
});

test("la ubicación se redondea y se puede dejar de compartir", () => {
  const b = crearBackend();
  const ubicacion = { ciudad: "París", pais: "Francia", lat: 48.856613, lon: 2.352222, zonaHoraria: "Europe/Paris" };
  let u = b.pedir("ubicacion", { familiarId: "paola", ubicacion }).ubicaciones[0];
  assert.equal(u.lat, 48.86);
  u = b.pedir("ocultarUbicacion", { familiarId: "paola", zonaHoraria: "Europe/Paris" }).ubicaciones[0];
  assert.deepEqual([u.ciudad, u.lat, u.zonaHoraria, u.compartir], ["", "", "Europe/Paris", "no"]);
  assert.ok(!JSON.stringify(b.hojas.Ubicaciones.getDataRange().getValues()).includes("París"));
});

test("una planilla de la versión anterior sigue sirviendo", () => {
  const b = crearBackend();
  const h = b.libro.insertSheet("Publicaciones");
  h.appendRow(["id", "familiarId", "tipo", "titulo", "descripcion", "ciudad", "pais", "driveUrl", "fileId", "fecha"]);
  h.appendRow(["viejo", "jairo", "nota", "", "de antes", "Gold Coast", "Australia", "", "", "2026-09-17T00:00:00.000Z"]);
  const r = b.pedir("publicar", { familiarId: "karen", descripcion: "nuevo", ubicacion: { ciudad: "X", zonaHoraria: "Australia/Brisbane" } });
  assert.equal(r.posts[0].descripcion, "de antes");
  assert.equal(r.posts[0].zonaHoraria, "");
  assert.equal(r.posts[1].zonaHoraria, "Australia/Brisbane");
});

test("no acepta archivos que no sean fotos o videos, ni acciones raras", () => {
  const b = crearBackend();
  assert.equal(b.pedir("publicar", { familiarId: "karen", ...FOTO, mimeType: "text/html" }).ok, false);
  assert.equal(b.pedir("constructor", { familiarId: "karen" }).ok, false);
});
