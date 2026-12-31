// Backend de "Familia Alrededor del Mundo".
// Se pega en script.google.com, vinculado a una Google Sheet (ver SETUP.md).
//
// Cada hoja de la planilla funciona como una tabla de una base de datos (se
// crean solas la primera vez):
// - "Ubicaciones":   dónde está cada familiar (solo si quiso compartirlo).
// - "Perfiles":      nombre, foto y bio que cada uno editó sobre sí mismo.
// - "Estados":       qué anda haciendo cada uno ahora ("☕ desayunando").
// - "Publicaciones": el muro (fotos, videos y notas).
// - "Reacciones":    una por persona y publicación.
// - "Comentarios":   los que quieras por publicación.
// - "Resenas":       puntajes de lugares, películas, series, libros y comidas.
// - "Estadias":      por dónde pasó cada uno (la bitácora de viajes).
//
// Todo entra por doPost como JSON: { accion, clave, familiarId, ... }.
//
// La clave es OPCIONAL. Sin clave, cualquiera que tenga la URL puede leer y
// escribir. Para activarla: Configuración del proyecto → Propiedades de la
// secuencia de comandos → CLAVE_FAMILIA (nunca en este archivo: el repositorio
// es público). El sitio la empieza a pedir solo.

const FOLDER_ID = "1ZSB2d5IFvndyLStUaROiuVnqd9A9WL0h";

// Las columnas nuevas van siempre AL FINAL: así las filas viejas siguen
// coincidiendo con sus encabezados.
const HOJAS = {
  Publicaciones: [
    "id", "familiarId", "tipo", "titulo", "descripcion",
    "ciudad", "pais", "driveUrl", "fileId", "fecha", "zonaHoraria", "recorte"
  ],
  Ubicaciones: [
    "familiarId", "ciudad", "pais", "lat", "lon", "zonaHoraria", "actualizadoEn", "compartir"
  ],
  Perfiles: ["familiarId", "nombre", "avatar", "bio", "actualizadoEn"],
  Estados: ["familiarId", "emoji", "texto", "actualizadoEn"],
  Reacciones: ["postId", "familiarId", "emoji", "fecha"],
  Comentarios: ["id", "postId", "familiarId", "texto", "fecha"],
  Resenas: [
    "id", "familiarId", "tipo", "titulo", "detalle", "puntaje", "texto",
    "ciudad", "pais", "lat", "lon", "fechaVisita", "driveUrl", "fileId", "fecha"
  ],
  // origen: "auto" (cambió su ubicación) o "manual" (la cargó en la bitácora).
  Estadias: ["id", "familiarId", "ciudad", "pais", "lat", "lon", "desde", "hasta", "nota", "origen"]
};

const TIPOS_RESENA = ["lugar", "pelicula", "serie", "libro", "comida"];
const EMOJIS_REACCION = ["❤️", "😂", "😮", "👏", "🥹"];

// Qué función atiende cada acción. "leer" no hace nada: la respuesta de
// cualquier acción ya incluye todos los datos actualizados.
const ACCIONES = {
  leer: function () {},
  publicar: accionPublicar,
  borrarPublicacion: accionBorrarPublicacion,
  ubicacion: accionUbicacion,
  ocultarUbicacion: accionOcultarUbicacion,
  perfil: accionPerfil,
  estado: accionEstado,
  reaccionar: accionReaccionar,
  comentar: accionComentar,
  borrarComentario: accionBorrarComentario,
  resenar: accionResenar,
  borrarResena: accionBorrarResena,
  agregarEstadia: accionAgregarEstadia,
  borrarEstadias: accionBorrarEstadias,
  traerFoto: accionTraerFoto,
  guardarRecorte: accionGuardarRecorte
};

// Abrir la URL en el navegador no muestra nada: el sitio siempre usa doPost.
function doGet() {
  return responderJson({ ok: false, codigo: "", error: "El backend está funcionando. Los datos se ven desde el sitio." });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    verificarClave(body.clave);

    if (!Object.prototype.hasOwnProperty.call(ACCIONES, body.accion)) {
      throw new Error("Acción desconocida: " + body.accion);
    }
    if (body.accion !== "leer" && !/^[a-z0-9_-]{1,40}$/i.test(body.familiarId || "")) {
      throw new Error("Falta decir quién sos");
    }

    // Casi todas responden con los datos al día; "traerFoto" tiene su respuesta.
    const propia = ACCIONES[body.accion](body);
    return responderJson(Object.assign({ ok: true }, propia || leerTodo()));
  } catch (err) {
    return responderJson({ ok: false, codigo: err.codigo || "", error: err.message });
  }
}

function verificarClave(clave) {
  const correcta = PropertiesService.getScriptProperties().getProperty("CLAVE_FAMILIA");
  if (!correcta) return; // nadie configuró una clave: entrada libre
  if (String(clave || "").trim() !== correcta.trim()) throw errorConCodigo("clave", clave ? "La clave no es correcta." : "Escribí la clave de la familia.");
}

function errorConCodigo(codigo, mensaje) {
  const err = new Error(mensaje);
  err.codigo = codigo;
  return err;
}

function leerTodo() {
  return {
    posts: conRecortesRecientes(obtenerFilas("Publicaciones")),
    recortes: true, // le avisa al sitio que este script ya sabe guardarlos
    // Quien dejó de compartir solo expone su zona horaria (para el reloj).
    ubicaciones: obtenerFilas("Ubicaciones").map(function (u) {
      const oculta = u.compartir === "no";
      return {
        familiarId: u.familiarId,
        ciudad: oculta ? "" : u.ciudad,
        pais: oculta ? "" : u.pais,
        lat: oculta ? "" : redondear(u.lat),
        lon: oculta ? "" : redondear(u.lon),
        zonaHoraria: u.zonaHoraria,
        actualizadoEn: u.actualizadoEn,
        compartir: oculta ? "no" : "si"
      };
    }),
    perfiles: obtenerFilas("Perfiles"),
    estados: obtenerFilas("Estados"),
    reacciones: obtenerFilas("Reacciones"),
    comentarios: obtenerFilas("Comentarios"),
    resenas: obtenerFilas("Resenas"),
    estadias: obtenerFilas("Estadias")
  };
}

// ---------- Acciones ----------

function accionPublicar(b) {
  const texto = recortar(b.descripcion, 3000);
  if (!texto && !b.fileBase64) throw new Error("La publicación está vacía");

  let subida = { driveUrl: "", fileId: "" };
  let tipo = "nota";
  if (b.fileBase64) {
    // Subir el archivo tarda: se hace antes de pedir el turno (conTurno).
    subida = subirArchivo(b.fileBase64, b.fileName, b.mimeType);
    tipo = b.mimeType.indexOf("video/") === 0 ? "video" : "foto";
  }

  const u = b.ubicacion || {};
  conTurno(function () {
    agregarFila("Publicaciones", {
      id: Utilities.getUuid(),
      familiarId: b.familiarId,
      tipo: tipo,
      titulo: "",
      descripcion: texto,
      ciudad: recortar(u.ciudad, 80),
      pais: recortar(u.pais, 80),
      driveUrl: subida.driveUrl,
      fileId: subida.fileId,
      fecha: new Date().toISOString(),
      zonaHoraria: recortar(u.zonaHoraria, 60),
      recorte: tipo === "foto" ? validarRecorte(b.recorte) : ""
    });
  });
}

function accionBorrarPublicacion(b) {
  conTurno(function () {
    const post = buscarPropia("Publicaciones", b.postId, b.familiarId);
    borrarFilas("Publicaciones", function (f) { return f.id === b.postId; });
    borrarFilas("Reacciones", function (f) { return f.postId === b.postId; });
    borrarFilas("Comentarios", function (f) { return f.postId === b.postId; });
    // Va a la papelera de Drive: durante 30 días se puede recuperar.
    if (post.fileId) DriveApp.getFileById(post.fileId).setTrashed(true);
  });
}

function accionUbicacion(b) {
  const u = b.ubicacion || {};
  if (!u.ciudad) throw new Error("Falta la ciudad");
  conTurno(function () {
    anotarEnBitacora(b.familiarId, u);
    guardarPorFamiliar("Ubicaciones", b.familiarId, {
      ciudad: recortar(u.ciudad, 80),
      pais: recortar(u.pais, 80),
      lat: redondear(u.lat),
      lon: redondear(u.lon),
      zonaHoraria: recortar(u.zonaHoraria, 60),
      compartir: "si"
    });
  });
}

function accionOcultarUbicacion(b) {
  conTurno(function () {
    // Se borra de verdad de la planilla, no solo de la pantalla.
    guardarPorFamiliar("Ubicaciones", b.familiarId, {
      zonaHoraria: recortar(b.zonaHoraria, 60),
      compartir: "no"
    });
    // La última parada automática es donde está ahora: si quedara en la
    // bitácora, seguiría revelando lo que acaba de pedir que no se vea.
    const ultima = ultimaParadaAutomatica(b.familiarId);
    if (ultima) borrarFilas("Estadias", function (f) { return f.id === ultima.id; });
  });
}

function accionPerfil(b) {
  const p = b.perfil || {};
  let avatar = /^https:\/\//.test(p.avatar || "") ? p.avatar : "";
  if (p.avatarBase64) avatar = subirArchivo(p.avatarBase64, p.avatarFileName, p.avatarMimeType).driveUrl;
  conTurno(function () {
    guardarPorFamiliar("Perfiles", b.familiarId, {
      nombre: recortar(p.nombre, 60),
      avatar: avatar,
      bio: recortar(p.bio, 500)
    });
  });
}

function accionEstado(b) {
  conTurno(function () {
    guardarPorFamiliar("Estados", b.familiarId, {
      emoji: recortar(b.emoji, 16),
      texto: recortar(b.texto, 80)
    });
  });
}

// Una reacción por persona y publicación: tocar la misma la saca, tocar otra
// la reemplaza.
function accionReaccionar(b) {
  if (EMOJIS_REACCION.indexOf(b.emoji) === -1) throw new Error("Reacción desconocida");
  conTurno(function () {
    exigirPublicacion(b.postId);
    const esMia = function (f) { return f.postId === b.postId && f.familiarId === b.familiarId; };
    const anterior = obtenerFilas("Reacciones").filter(esMia)[0];
    borrarFilas("Reacciones", esMia);
    if (!anterior || anterior.emoji !== b.emoji) {
      agregarFila("Reacciones", {
        postId: b.postId, familiarId: b.familiarId, emoji: b.emoji, fecha: new Date().toISOString()
      });
    }
  });
}

function accionComentar(b) {
  const texto = recortar(b.texto, 1000);
  if (!texto) throw new Error("El comentario está vacío");
  conTurno(function () {
    exigirPublicacion(b.postId);
    agregarFila("Comentarios", {
      id: Utilities.getUuid(), postId: b.postId, familiarId: b.familiarId,
      texto: texto, fecha: new Date().toISOString()
    });
  });
}

function accionBorrarComentario(b) {
  conTurno(function () {
    buscarPropia("Comentarios", b.comentarioId, b.familiarId);
    borrarFilas("Comentarios", function (f) { return f.id === b.comentarioId; });
  });
}

// Sin "id" crea una reseña; con "id" corrige una propia.
function accionResenar(b) {
  const r = b.resena || {};
  const titulo = recortar(r.titulo, 120);
  const puntaje = Number(r.puntaje);
  if (TIPOS_RESENA.indexOf(r.tipo) === -1) throw new Error("Elegí qué estás reseñando");
  if (!titulo) throw new Error("Falta el nombre");
  if ([1, 2, 3, 4, 5].indexOf(puntaje) === -1) throw new Error("Falta el puntaje, de 1 a 5");
  if (b.id) buscarPropia("Resenas", b.id, b.familiarId); // antes de subir nada

  const foto = b.fileBase64 ? subirArchivo(b.fileBase64, b.fileName, b.mimeType) : null;
  conTurno(function () {
    const anterior = b.id ? buscarPropia("Resenas", b.id, b.familiarId) : {};
    const datos = {
      id: b.id || Utilities.getUuid(),
      familiarId: b.familiarId,
      tipo: r.tipo,
      titulo: titulo,
      detalle: recortar(r.detalle, 120),
      puntaje: puntaje,
      texto: recortar(r.texto, 3000),
      ciudad: recortar(r.ciudad, 80),
      pais: recortar(r.pais, 80),
      lat: redondear(r.lat),
      lon: redondear(r.lon),
      fechaVisita: soloFecha(r.fechaVisita),
      driveUrl: foto ? foto.driveUrl : anterior.driveUrl,
      fileId: foto ? foto.fileId : anterior.fileId,
      fecha: anterior.fecha || new Date().toISOString()
    };
    if (b.id) actualizarFila("Resenas", b.id, datos);
    else agregarFila("Resenas", datos);
    if (foto && anterior.fileId) DriveApp.getFileById(anterior.fileId).setTrashed(true);
  });
}

function accionBorrarResena(b) {
  conTurno(function () {
    const resena = buscarPropia("Resenas", b.id, b.familiarId);
    borrarFilas("Resenas", function (f) { return f.id === b.id; });
    if (resena.fileId) DriveApp.getFileById(resena.fileId).setTrashed(true);
  });
}

function accionAgregarEstadia(b) {
  const e = b.estadia || {};
  const desde = soloFecha(e.desde);
  const hasta = soloFecha(e.hasta);
  if (!e.ciudad) throw new Error("Falta la ciudad");
  if (!desde) throw new Error("Falta la fecha");
  if (hasta && hasta < desde) throw new Error("La vuelta no puede ser antes de la ida");
  conTurno(function () {
    agregarFila("Estadias", {
      id: Utilities.getUuid(), familiarId: b.familiarId,
      ciudad: recortar(e.ciudad, 80), pais: recortar(e.pais, 80),
      lat: redondear(e.lat), lon: redondear(e.lon),
      desde: desde, hasta: hasta, nota: recortar(e.nota, 1000), origen: "manual"
    });
  });
}

function accionBorrarEstadias(b) {
  const ids = Array.isArray(b.ids) ? b.ids : [];
  conTurno(function () {
    ids.forEach(function (id) { buscarPropia("Estadias", id, b.familiarId); });
    borrarFilas("Estadias", function (f) { return ids.indexOf(f.id) !== -1; });
  });
}

// ---------- Figuritas del fondo ----------

// Cada molde pesa unos KB y el fondo usa solo las fotos nuevas: de las demás no
// se manda, para que la app no se ponga lenta con los años.
function conRecortesRecientes(posts) {
  const desde = posts.length - 60; // la planilla está en orden de llegada
  posts.forEach(function (p, i) { if (i < desde) p.recorte = "no"; });
  return posts;
}

// El navegador no puede leer los puntos de una imagen de Drive (se lo impide
// una regla de seguridad, CORS), así que para recortarla se la pasa el script.
function accionTraerFoto(b) {
  const post = obtenerFilas("Publicaciones").filter(function (f) { return f.id === b.postId; })[0];
  if (!post || post.tipo !== "foto" || !post.fileId) throw new Error("Esa foto ya no existe");
  const archivo = DriveApp.getFileById(post.fileId);
  const blob = archivo.getSize() < 8 * 1024 * 1024 ? archivo.getBlob() : archivo.getThumbnail();
  return { foto: blob ? "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes()) : "" };
}

function accionGuardarRecorte(b) {
  const recorte = validarRecorte(b.recorte);
  if (!recorte) throw new Error("El recorte no es válido");
  conTurno(function () {
    const post = obtenerFilas("Publicaciones").filter(function (f) { return f.id === b.postId; })[0];
    // Si ya tenía (otra persona llegó antes, o el autor dijo que no), se respeta.
    if (!post || post.tipo !== "foto" || post.recorte) return;
    post.recorte = recorte;
    actualizarFila("Publicaciones", post.id, post);
  });
}

// "" = todavía no se intentó; "no" = sin figurita; si no, el molde en JSON.
function validarRecorte(texto) {
  if (texto === "no") return "no";
  if (typeof texto !== "string" || texto.length > 45000) return ""; // límite de una celda: 50.000
  try {
    const r = JSON.parse(texto);
    const numeros = [r.x, r.y, r.w, r.h, r.r].every(function (n) { return typeof n === "number" && n >= 0; });
    if (!numeros || !/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(r.m)) return "";
    return JSON.stringify({ m: r.m, x: r.x, y: r.y, w: r.w, h: r.h, r: r.r });
  } catch (err) {
    return "";
  }
}

// ---------- Bitácora automática ----------

function ultimaParadaAutomatica(familiarId) {
  return obtenerFilas("Estadias")
    .filter(function (f) { return f.familiarId === familiarId && f.origen === "auto"; })
    .sort(function (a, b) { return a.desde < b.desde ? 1 : -1; })[0];
}

// Se llama ANTES de guardar la ubicación nueva, para conocer la anterior.
function anotarEnBitacora(familiarId, u) {
  const ahora = new Date();
  const parada = function (lugar, desde) {
    return {
      id: Utilities.getUuid(), familiarId: familiarId,
      ciudad: recortar(lugar.ciudad, 80), pais: recortar(lugar.pais, 80),
      lat: redondear(lugar.lat), lon: redondear(lugar.lon),
      desde: desde, origen: "auto"
    };
  };

  let ultima = ultimaParadaAutomatica(familiarId);
  if (!ultima) {
    // Primera vez: el viaje empieza en donde estaba antes de moverse.
    const previa = obtenerFilas("Ubicaciones").filter(function (f) { return f.familiarId === familiarId; })[0];
    if (previa && previa.ciudad && previa.compartir !== "no") {
      ultima = parada(previa, previa.actualizadoEn);
      agregarFila("Estadias", ultima);
    }
  }
  if (ultima && ultima.ciudad === recortar(u.ciudad, 80) && ultima.pais === recortar(u.pais, 80)) return;

  // Cambiar dos veces en pocas horas suele ser una corrección, no otro viaje.
  const horas = ultima ? (ahora - new Date(ultima.desde)) / 3600000 : Infinity;
  if (horas < 6) {
    const corregida = parada(u, ultima.desde);
    corregida.id = ultima.id;
    actualizarFila("Estadias", ultima.id, corregida);
  } else {
    agregarFila("Estadias", parada(u, ahora.toISOString()));
  }
}

// ---------- Reglas compartidas ----------

function exigirPublicacion(postId) {
  const existe = obtenerFilas("Publicaciones").some(function (f) { return f.id === postId; });
  if (!existe) throw new Error("Esa publicación ya no existe");
}

function buscarPropia(hoja, id, familiarId) {
  const fila = obtenerFilas(hoja).filter(function (f) { return f.id === id; })[0];
  if (!fila) throw new Error("Eso ya no existe");
  if (fila.familiarId !== familiarId) throw new Error("Solo puede borrarlo quien lo escribió");
  return fila;
}

// Si dos personas escriben a la vez, una espera a que termine la otra. Sin
// esto, al borrar por número de fila se podría borrar la fila equivocada.
function conTurno(tarea) {
  const turno = LockService.getScriptLock();
  turno.waitLock(20000);
  try {
    tarea();
    SpreadsheetApp.flush(); // que quede escrito antes de ceder el turno
  } finally {
    turno.releaseLock();
  }
}

function recortar(valor, maximo) {
  return String(valor === undefined || valor === null ? "" : valor).trim().slice(0, maximo);
}

function soloFecha(valor) {
  return /^\d{4}-\d{2}-\d{2}$/.test(valor || "") ? valor : "";
}

// Dos decimales son ~1 km: alcanza para el mapa y no revela la dirección.
function redondear(coordenada) {
  if (coordenada === "" || coordenada === null || coordenada === undefined) return "";
  const n = Number(coordenada);
  return isFinite(n) ? Math.round(n * 100) / 100 : "";
}

// ---------- Drive ----------

function subirArchivo(fileBase64, fileName, mimeType) {
  if (!/^(image|video)\//.test(mimeType || "")) throw new Error("Solo se pueden subir fotos o videos");
  const carpeta = DriveApp.getFolderById(FOLDER_ID);
  const blob = Utilities.newBlob(Utilities.base64Decode(fileBase64), mimeType, fileName || "archivo");
  const archivo = carpeta.createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fileId = archivo.getId();
  // El link clásico "uc?export=view" ya no es confiable para incrustar
  // imágenes (Drive lo bloquea seguido). El endpoint de miniaturas anda mejor.
  return { fileId: fileId, driveUrl: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1000" };
}

// ---------- La planilla como base de datos ----------

function obtenerFilas(nombre) {
  const filas = obtenerHoja(nombre).getDataRange().getValues();
  const encabezados = filas.shift();
  return filas
    .filter(function (fila) { return fila.some(function (valor) { return valor !== ""; }); })
    .map(function (fila) {
      const obj = {};
      encabezados.forEach(function (h, i) { obj[h] = fila[i]; });
      return obj;
    });
}

function armarFila(nombre, datos) {
  return HOJAS[nombre].map(function (columna) {
    const valor = datos[columna];
    if (valor === undefined || valor === null || valor === "") return "";
    // El apóstrofo le dice a Sheets "esto es texto". Sin él, un comentario
    // como "=1+1" se ejecutaría como fórmula y "3/4" se volvería una fecha.
    return typeof valor === "string" ? "'" + valor : valor;
  });
}

function agregarFila(nombre, datos) {
  obtenerHoja(nombre).appendRow(armarFila(nombre, datos));
}

// Para las hojas con una sola fila por persona: la actualiza o la crea.
function guardarPorFamiliar(nombre, familiarId, datos) {
  const sheet = obtenerHoja(nombre);
  const fila = armarFila(nombre, Object.assign({}, datos, {
    familiarId: familiarId, actualizadoEn: new Date().toISOString()
  }));
  const filas = sheet.getDataRange().getValues();
  for (let i = 1; i < filas.length; i++) {
    if (filas[i][0] === familiarId) {
      sheet.getRange(i + 1, 1, 1, fila.length).setValues([fila]);
      return;
    }
  }
  sheet.appendRow(fila);
}

function actualizarFila(nombre, id, datos) {
  const sheet = obtenerHoja(nombre);
  const fila = armarFila(nombre, datos);
  const filas = sheet.getDataRange().getValues();
  for (let i = 1; i < filas.length; i++) {
    if (filas[i][0] === id) sheet.getRange(i + 1, 1, 1, fila.length).setValues([fila]);
  }
}

function borrarFilas(nombre, condicion) {
  const sheet = obtenerHoja(nombre);
  const filas = sheet.getDataRange().getValues();
  const encabezados = filas[0];
  // De abajo hacia arriba: borrar una fila corre las que están debajo.
  for (let i = filas.length - 1; i >= 1; i--) {
    const obj = {};
    encabezados.forEach(function (h, j) { obj[h] = filas[i][j]; });
    if (condicion(obj)) sheet.deleteRow(i + 1);
  }
}

function obtenerHoja(nombre) {
  const encabezados = HOJAS[nombre];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(nombre);
  if (!sheet) {
    try {
      sheet = ss.insertSheet(nombre);
    } catch (err) {
      // Dos personas entraron a la vez y la otra la creó un instante antes.
      SpreadsheetApp.flush();
      sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
      if (!sheet) throw err;
    }
  }
  // Si la hoja es nueva o el código sumó columnas, la fila de encabezados se pone al día sola.
  const rango = sheet.getRange(1, 1, 1, encabezados.length);
  const actuales = rango.getValues()[0];
  if (!encabezados.every(function (h, i) { return actuales[i] === h; })) rango.setValues([encabezados]);
  return sheet;
}

function responderJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
