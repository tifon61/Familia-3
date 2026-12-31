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

test("si nadie configuró una clave, se entra sin clave", () => {
  const b = crearBackend({ clave: null });
  assert.equal(b.pedir("leer", { clave: "" }).ok, true);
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

test("reseñas: crear, corregir sin perder la foto y borrar", () => {
  const b = crearBackend();
  const resena = { tipo: "libro", titulo: "1984", puntaje: 5 };
  for (const mala of [{ puntaje: 6 }, { puntaje: 0 }, { tipo: "auto" }, { titulo: " " }]) {
    assert.equal(b.pedir("resenar", { familiarId: "karen", resena: { ...resena, ...mala } }).ok, false);
  }
  const { id, fileId, titulo } = b.pedir("resenar", { familiarId: "karen", resena, ...FOTO }).resenas[0];
  assert.strictEqual(titulo, "1984");
  const cambio = { ...resena, puntaje: 3 };
  assert.equal(b.pedir("resenar", { familiarId: "mauri", id, resena: cambio }).ok, false);
  const r = b.pedir("resenar", { familiarId: "karen", id, resena: cambio });
  assert.deepEqual(r.resenas.map((x) => [x.id, x.puntaje, x.fileId]), [[id, 3, fileId]]);
  assert.equal(b.pedir("borrarResena", { familiarId: "karen", id }).resenas.length, 0);
  assert.equal(Object.keys(b.archivos).length, 0);
});

const ciudad = (ciudad, pais = "X") => ({ ubicacion: { ciudad, pais, lat: 1, lon: 1, zonaHoraria: "UTC" }, familiarId: "karen" });
// Simula que la última parada empezó hace mucho.
const envejecer = (b) => {
  const h = b.hojas.Estadias.getDataRange().getValues();
  h.forEach((f, i) => i && b.hojas.Estadias.getRange(i + 1, 7, 1, 1).setValues([[`2026-01-0${i}T00:00:00.000Z`]]));
};

test("la bitácora se anota sola, sin repetir ni contar correcciones", () => {
  const b = crearBackend();
  b.pedir("ubicacion", ciudad("Roma"));
  assert.equal(b.pedir("ubicacion", ciudad("Roma")).estadias.length, 1);
  assert.deepEqual(b.pedir("ubicacion", ciudad("Milán")).estadias.map((e) => e.ciudad), ["Milán"]);
  envejecer(b);
  assert.deepEqual(b.pedir("ubicacion", ciudad("París")).estadias.map((e) => e.ciudad), ["Milán", "París"]);
});

test("dejar de compartir también saca la parada actual de la bitácora", () => {
  const b = crearBackend();
  b.pedir("ubicacion", ciudad("Milán"));
  envejecer(b);
  b.pedir("ubicacion", ciudad("París"));
  const r = b.pedir("ocultarUbicacion", { familiarId: "karen", zonaHoraria: "UTC" });
  assert.deepEqual(r.estadias.map((e) => e.ciudad), ["Milán"]);
});

test("quien ya tenía ubicación arranca la bitácora desde ahí", () => {
  const b = crearBackend();
  const h = b.libro.insertSheet("Ubicaciones");
  h.appendRow(["familiarId", "ciudad", "pais", "lat", "lon", "zonaHoraria", "actualizadoEn"]);
  h.appendRow(["karen", "Gold Coast", "Australia", -28.01, 153.4, "Australia/Brisbane", "2026-09-17T00:00:00.000Z"]);
  assert.deepEqual(b.pedir("ubicacion", ciudad("Sídney")).estadias.map((e) => e.ciudad), ["Gold Coast", "Sídney"]);
});

test("viajes a mano: valida fechas y solo los borra su dueño", () => {
  const b = crearBackend();
  const estadia = { ciudad: "Lima", desde: "2019-05-01", hasta: "2019-05-10" };
  assert.equal(b.pedir("agregarEstadia", { familiarId: "karen", estadia: { ...estadia, hasta: "2019-04-01" } }).ok, false);
  const [{ id, desde }] = b.pedir("agregarEstadia", { familiarId: "karen", estadia }).estadias;
  assert.equal(desde, "2019-05-01");
  assert.equal(b.pedir("borrarEstadias", { familiarId: "mauri", ids: [id] }).ok, false);
  assert.equal(b.pedir("borrarEstadias", { familiarId: "karen", ids: [id] }).estadias.length, 0);
});

test("si otra persona crea la hoja un instante antes, no falla", () => {
  const b = crearBackend();
  const { getSheetByName, insertSheet } = b.libro;
  const yaBuscadas = new Set();
  // La primera búsqueda no la encuentra; al crearla, resulta que ya existe.
  b.libro.getSheetByName = (n) => (yaBuscadas.has(n) ? getSheetByName(n) : (yaBuscadas.add(n), null));
  b.libro.insertSheet = (n) => {
    insertSheet(n);
    throw new Error(`Ya existe una hoja con el nombre "${n}"`);
  };
  assert.equal(b.pedir("leer").ok, true);
  assert.equal(b.pedir("publicar", { familiarId: "karen", descripcion: "hola" }).posts[0].descripcion, "hola");
});

test("figuritas: se guardan una vez, se validan y respetan el \"no\"", () => {
  const b = crearBackend();
  const molde = JSON.stringify({ m: "data:image/png;base64,AAAA", x: 0, y: 0.1, w: 0.5, h: 0.9, r: 0.6 });
  const foto = (recorte) => b.pedir("publicar", { familiarId: "karen", ...FOTO, recorte }).posts.at(-1);
  assert.equal(foto(molde).recorte, molde);
  assert.equal(foto("no").recorte, "no");
  assert.equal(foto('{"m":"javascript:alert(1)","x":0,"y":0,"w":1,"h":1,"r":1}').recorte, "");
  const { id } = foto(undefined);
  assert.equal(b.pedir("traerFoto", { familiarId: "mauri", postId: id }).foto, "data:image/jpeg;base64,aG9sYQ==");
  const guardar = (recorte) => b.pedir("guardarRecorte", { familiarId: "mauri", postId: id, recorte });
  assert.equal(guardar("cualquier cosa").ok, false);
  const p = guardar(molde).posts.at(-1);
  assert.deepEqual([p.recorte, p.familiarId, p.fileId !== ""], [molde, "karen", true]);
  assert.equal(guardar("no").posts.at(-1).recorte, molde);
});
