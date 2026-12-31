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

test("publicar con otros, y sacarse de una publicación", () => {
  const b = crearBackend();
  const p = b.pedir("publicar", { familiarId: "karen", descripcion: "x", con: "paola,karen,paola,<b>,mauri" }).posts[0];
  assert.equal(p.con, "paola,mauri");
  const r = b.pedir("quitarme", { familiarId: "paola", postId: p.id }).posts[0];
  assert.deepEqual(r, { ...p, con: "mauri" });
  // Etiquetado no es dueño: no la puede borrar.
  assert.equal(b.pedir("borrarPublicacion", { familiarId: "mauri", postId: p.id }).ok, false);
});

test("una planilla que pasó por las figuritas no mezcla columnas", () => {
  const b = crearBackend();
  const h = b.libro.insertSheet("Publicaciones");
  h.appendRow(["id", "familiarId", "tipo", "titulo", "descripcion", "ciudad", "pais", "driveUrl", "fileId", "fecha", "zonaHoraria", "recorte"]);
  h.appendRow(["viejo", "jairo", "foto", "", "", "", "", "", "", "2026-12-31T00:00:00.000Z", "", '{"m":"..."}']);
  const p = b.pedir("leer").posts[0];
  assert.deepEqual([p.con, "recorte" in p], ["", false]);
});

const APARATO = (n) => `https://fcm.googleapis.com/fcm/send/${n}`;
function conAparatos(...personas) {
  const b = crearBackend();
  personas.forEach((f) => assert.equal(b.pedir("suscribir", { familiarId: f, endpoint: APARATO(f) }).ok, true));
  const avisados = () => b.push.enviados.splice(0).map((p) => p.url.split("/").pop()).sort();
  return { b, avisados };
}

test("los avisos llegan a quien corresponde", () => {
  const { b, avisados } = conAparatos("karen", "paola", "mauri", "misa");
  const { id } = b.pedir("publicar", { familiarId: "karen", descripcion: "x", con: "paola" }).posts[0];
  assert.deepEqual(avisados(), ["paola"]);
  const reaccionar = () => b.pedir("reaccionar", { familiarId: "mauri", postId: id, emoji: "❤️" });
  reaccionar();
  assert.deepEqual(avisados(), ["karen", "paola"]);
  reaccionar(); // la saca: no hay nada que avisar
  assert.deepEqual(avisados(), []);
  b.pedir("comentar", { familiarId: "mauri", postId: id, texto: "a" });
  assert.deepEqual(avisados(), ["karen", "paola"]);
  b.pedir("comentar", { familiarId: "karen", postId: id, texto: "b" }); // mauri está en la charla
  assert.deepEqual(avisados(), ["mauri", "paola"]);
});

test("la firma de los avisos es válida para un verificador independiente", () => {
  const { b } = conAparatos("karen");
  const { id } = b.pedir("publicar", { familiarId: "karen", descripcion: "x" }).posts[0];
  for (let i = 0; i < 20; i++) b.pedir("comentar", { familiarId: "mauri", postId: id, texto: "a" });
  const { clavePush } = b.pedir("leer");
  const punto = Buffer.from(clavePush, "base64url");
  assert.equal(punto.length, 65);
  const key = require("node:crypto").createPublicKey({ format: "jwk", key: {
    kty: "EC", crv: "P-256", x: punto.subarray(1, 33).toString("base64url"), y: punto.subarray(33).toString("base64url")
  } });
  assert.equal(b.push.enviados.length, 20);
  b.push.enviados.forEach((p) => {
    const [, t, k] = p.headers.Authorization.match(/^vapid t=([\w.-]+), k=([\w-]+)$/);
    assert.equal(k, clavePush);
    const [cabeza, datos, firma] = t.split(".");
    assert.ok(require("node:crypto").verify("sha256", Buffer.from(`${cabeza}.${datos}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(firma, "base64url")));
    const j = JSON.parse(Buffer.from(datos, "base64url"));
    assert.equal(j.aud, "https://fcm.googleapis.com");
    assert.ok(j.exp > Date.now() / 1000 && j.exp < Date.now() / 1000 + 86400);
  });
});

test("suscripciones: privadas, solo servicios conocidos, y las muertas se van", () => {
  const { b } = conAparatos("karen");
  assert.ok(!JSON.stringify(b.pedir("leer")).includes("fcm.googleapis"));
  for (const endpoint of ["https://malo.com/x", "https://fcm.googleapis.com.malo.com/x", "http://fcm.googleapis.com/x", undefined]) {
    assert.equal(b.pedir("suscribir", { familiarId: "karen", endpoint }).ok, false);
  }
  const quedan = () => b.hojas.Suscripciones.getDataRange().getValues().length - 1;
  b.pedir("suscribir", { familiarId: "mauri", endpoint: APARATO("karen") }); // otra persona en el mismo aparato
  assert.equal(quedan(), 1);
  const { id } = b.pedir("publicar", { familiarId: "mauri", descripcion: "x" }).posts[0];
  // Aunque fallen los avisos, el comentario se guarda.
  b.push.codigo = "sin permiso";
  console.error = () => {};
  assert.equal(b.pedir("comentar", { familiarId: "karen", postId: id, texto: "a" }).comentarios.length, 1);
  assert.equal(quedan(), 1);
  b.push.codigo = 410;
  assert.equal(b.pedir("comentar", { familiarId: "karen", postId: id, texto: "b" }).comentarios.length, 2);
  assert.equal(quedan(), 0);
});

test("canciones: se buscan, se guardan y solo se aceptan las de Apple", () => {
  const b = crearBackend();
  const { canciones, posts } = b.pedir("buscarCancion", { familiarId: "karen", texto: "seminare" });
  assert.deepEqual([canciones.length, posts], [1, undefined]);
  const publicar = (cancion, descripcion = "") => b.pedir("publicar", { familiarId: "karen", descripcion, cancion });
  assert.deepEqual(JSON.parse(publicar(canciones[0]).posts.at(-1).cancion), canciones[0]); // alcanza con la canción sola
  for (const mala of [{ audio: "https://malo.com/a.mp3" }, { audio: "https://malo.com/.itunes.apple.com/a" }, { tapa: "javascript:alert(1)" }, { nombre: "" }]) {
    assert.equal(publicar({ ...canciones[0], ...mala }).ok, false);
    assert.equal(publicar({ ...canciones[0], ...mala }, "con texto").posts.at(-1).cancion, "");
  }
  assert.equal(JSON.parse(publicar({ ...canciones[0], link: "https://malo.com" }).posts.at(-1).cancion).link, "");
});

test("varias fotos: se guardan en orden y se borran todas", () => {
  const b = crearBackend();
  const p = b.pedir("publicar", { familiarId: "karen", ...FOTO, masFotos: [FOTO, FOTO] }).posts[0];
  const otras = JSON.parse(p.fotos);
  assert.deepEqual([p.fileId, ...otras.map((f) => f.fileId)], Object.keys(b.archivos));
  assert.equal(new Set(Object.keys(b.archivos)).size, 3);
  assert.equal(b.pedir("publicar", { familiarId: "karen", ...FOTO }).posts[1].fotos, "");
  b.pedir("borrarPublicacion", { familiarId: "karen", postId: p.id });
  assert.equal(Object.keys(b.archivos).length, 1);
});

test("varias fotos: si algo no sirve, no queda nada a medias", () => {
  const b = crearBackend();
  const mal = (datos) => assert.equal(b.pedir("publicar", { familiarId: "karen", ...FOTO, ...datos }).ok, false);
  mal({ masFotos: Array(10).fill(FOTO) });
  mal({ masFotos: [{ ...FOTO, mimeType: "video/mp4" }] });
  mal({ mimeType: "video/mp4", masFotos: [FOTO] });
  mal({ masFotos: [FOTO, { mimeType: "image/png" }] }); // la tercera llega rota
  assert.deepEqual([Object.keys(b.archivos).length, b.pedir("leer").posts.length], [0, 0]);
});

test("aviso de publicaciones nuevas: solo a quien lo pidió, una vez y nunca al autor", () => {
  const { b, avisados } = conAparatos("paola", "misa");
  for (const f of ["karen", "mauri"]) b.pedir("suscribir", { familiarId: f, endpoint: APARATO(f), todo: "si" });
  const { id } = b.pedir("publicar", { familiarId: "karen", descripcion: "x", con: "mauri,misa" }).posts[0];
  assert.deepEqual(avisados(), ["mauri", "misa"]);
  b.pedir("publicar", { familiarId: "paola", descripcion: "y" });
  assert.deepEqual(avisados(), ["karen", "mauri"]);
  b.pedir("comentar", { familiarId: "misa", postId: id, texto: "z" }); // "todo" es solo publicaciones
  assert.deepEqual(avisados(), ["karen", "mauri"]);
  b.pedir("suscribir", { familiarId: "mauri", endpoint: APARATO("mauri"), todo: "no" });
  b.pedir("publicar", { familiarId: "paola", descripcion: "y" });
  assert.deepEqual(avisados(), ["karen"]);
});

test("comentar con sticker, GIF o una imagen ya usada", () => {
  const b = crearBackend();
  const { id: postId } = b.pedir("publicar", { familiarId: "karen", descripcion: "x" }).posts[0];
  const comentar = (datos) => b.pedir("comentar", { familiarId: "mauri", postId, ...datos });
  const ultimo = (r) => r.comentarios.at(-1);
  assert.deepEqual(JSON.parse(ultimo(comentar({ sticker: "2764_fe0f" })).imagen), { sticker: "2764_fe0f" });
  assert.equal(ultimo(comentar({ texto: "solo texto" })).imagen, "");
  const GIF = { ...FOTO, mimeType: "image/gif" };
  const uno = ultimo(comentar({ ...GIF, texto: "mirá" }));
  assert.deepEqual([uno.texto, JSON.parse(uno.imagen).original], ["mirá", true]);
  assert.equal(b.pedir("traerImagen", { familiarId: "karen", comentarioId: uno.id }).imagen, "data:image/gif;base64,aG9sYQ==");
  const dos = ultimo(comentar({ reusar: uno.id }));
  assert.equal(dos.imagen, uno.imagen);
  for (const mal of [{ sticker: "../x" }, { sticker: '"><b>' }, { reusar: "nada" }, { ...FOTO, mimeType: "image/svg+xml" }, { ...FOTO, mimeType: "video/mp4" }]) {
    assert.equal(comentar(mal).ok, false);
  }
  assert.equal(b.pedir("traerImagen", { familiarId: "karen", comentarioId: "nada" }).ok, false);
  // El archivo se tira recién cuando no lo usa ningún comentario.
  const quedan = () => Object.keys(b.archivos).length;
  b.pedir("borrarComentario", { familiarId: "mauri", comentarioId: uno.id });
  assert.equal(quedan(), 1);
  b.pedir("borrarPublicacion", { familiarId: "karen", postId });
  assert.equal(quedan(), 0);
});

test("explicaciones: se guardan, y solo con enlaces de Wikipedia", () => {
  const b = crearBackend();
  const e = { titulo: "Smoothie", texto: "Bebida de frutas.", link: "https://es.wikipedia.org/wiki/Smoothie", imagen: "https://upload.wikimedia.org/a.jpg" };
  const publicar = (explicacion) => b.pedir("publicar", { familiarId: "karen", descripcion: "smutie 8", explicacion }).posts.at(-1).explicacion;
  assert.deepEqual(JSON.parse(publicar({ ...e, otra: "x" })), e);
  assert.equal(JSON.parse(publicar({ ...e, imagen: "https://malo.com/a.jpg" })).imagen, "");
  for (const mal of [{ link: "javascript:alert(1)" }, { link: "https://es.wikipedia.org.malo.com/x" }, { titulo: " " }]) assert.equal(publicar({ ...e, ...mal }), "");
  assert.equal(publicar(undefined), "");
});
