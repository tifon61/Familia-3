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
    "ciudad", "pais", "driveUrl", "fileId", "fecha", "zonaHoraria"
  ],
  Ubicaciones: [
    "familiarId", "ciudad", "pais", "lat", "lon", "zonaHoraria", "actualizadoEn", "compartir"
  ],
  Perfiles: ["familiarId", "nombre", "avatar", "bio", "actualizadoEn"],
  Estados: ["familiarId", "emoji", "texto", "actualizadoEn"],
  Reacciones: ["postId", "familiarId", "emoji", "fecha"],
  Comentarios: ["id", "postId", "familiarId", "texto", "fecha"]
};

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
  borrarComentario: accionBorrarComentario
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

    ACCIONES[body.accion](body);
    return responderJson(Object.assign({ ok: true }, leerTodo()));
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
    posts: obtenerFilas("Publicaciones"),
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
    comentarios: obtenerFilas("Comentarios")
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
      zonaHoraria: recortar(u.zonaHoraria, 60)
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
    sheet = ss.insertSheet(nombre);
    sheet.appendRow(encabezados);
    return sheet;
  }
  // Si el código sumó columnas, la fila de encabezados se pone al día sola.
  const rango = sheet.getRange(1, 1, 1, encabezados.length);
  const actuales = rango.getValues()[0];
  if (!encabezados.every(function (h, i) { return actuales[i] === h; })) rango.setValues([encabezados]);
  return sheet;
}

function responderJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
