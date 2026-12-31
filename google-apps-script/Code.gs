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
// - "Suscripciones": en qué aparatos pidió avisos cada uno.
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
    "ciudad", "pais", "driveUrl", "fileId", "fecha", "zonaHoraria",
    "recorte", // ya no se usa, pero la columna puede existir: no reutilizar
    "con",     // con quiénes se publicó: "karen,paola"
    "cancion", // JSON: { nombre, artista, tapa, audio, link }
    "fotos",   // JSON: de la segunda foto en adelante, [{ driveUrl, fileId }]
    "explicacion" // JSON: { titulo, texto, link, imagen }, de Wikipedia
  ],
  Ubicaciones: [
    "familiarId", "ciudad", "pais", "lat", "lon", "zonaHoraria", "actualizadoEn", "compartir"
  ],
  Perfiles: ["familiarId", "nombre", "avatar", "bio", "actualizadoEn"],
  Estados: ["familiarId", "emoji", "texto", "actualizadoEn"],
  Reacciones: ["postId", "familiarId", "emoji", "fecha"],
  // imagen: JSON, { sticker: "1f602" } o { driveUrl, fileId, original }.
  Comentarios: ["id", "postId", "familiarId", "texto", "fecha", "imagen"],
  Resenas: [
    "id", "familiarId", "tipo", "titulo", "detalle", "puntaje", "texto",
    "ciudad", "pais", "lat", "lon", "fechaVisita", "driveUrl", "fileId", "fecha"
  ],
  // origen: "auto" (cambió su ubicación) o "manual" (la cargó en la bitácora).
  Estadias: ["id", "familiarId", "ciudad", "pais", "lat", "lon", "desde", "hasta", "nota", "origen"],
  // todo: "si" para enterarse también de cada publicación nueva.
  Suscripciones: ["endpoint", "familiarId", "fecha", "todo"]
};

const TIPOS_RESENA = ["lugar", "pelicula", "serie", "libro", "comida"];
const SITIO = "https://tifon61.github.io/Familia-3/";
const MAXIMO_FOTOS = 10;
const EMOJIS_REACCION = ["❤️", "😂", "😮", "👏", "🥹"];

// Qué función atiende cada acción. "leer" no hace nada: la respuesta de
// cualquier acción ya incluye todos los datos actualizados.
const ACCIONES = {
  leer: function () {},
  publicar: accionPublicar,
  borrarPublicacion: accionBorrarPublicacion,
  quitarme: accionQuitarme,
  buscarCancion: accionBuscarCancion,
  suscribir: accionSuscribir,
  desuscribir: accionDesuscribir,
  ubicacion: accionUbicacion,
  ocultarUbicacion: accionOcultarUbicacion,
  perfil: accionPerfil,
  estado: accionEstado,
  reaccionar: accionReaccionar,
  comentar: accionComentar,
  traerImagen: accionTraerImagen,
  borrarComentario: accionBorrarComentario,
  resenar: accionResenar,
  borrarResena: accionBorrarResena,
  agregarEstadia: accionAgregarEstadia,
  borrarEstadias: accionBorrarEstadias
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

    // Casi todas responden con los datos al día; algunas, con lo que se les pidió.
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
    posts: obtenerFilas("Publicaciones").map(function (p) {
      delete p.recorte;
      return p;
    }),
    clavePush: clavePublicaPush(),
    variasFotos: true,
    pegatinas: true,
    explicaciones: true,
    musica: true, // le avisa al sitio que este script ya guarda canciones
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
  const cancion = validarCancion(b.cancion);
  const explicacion = validarExplicacion(b.explicacion);
  if (!texto && !b.fileBase64 && !cancion && !explicacion) throw new Error("La publicación está vacía");

  const extras = Array.isArray(b.masFotos) ? b.masFotos : [];
  if (extras.length >= MAXIMO_FOTOS) throw new Error("Entran hasta " + MAXIMO_FOTOS + " fotos por publicación");
  const soloFotos = [b].concat(extras).every(function (f) { return /^image\//.test(f.mimeType || ""); });
  if (extras.length && !soloFotos) throw new Error("Varias fotos, o un video solo");

  let subida = { driveUrl: "", fileId: "" };
  let otras = [];
  let tipo = "nota";
  if (b.fileBase64) {
    // Subir el archivo tarda: se hace antes de pedir el turno (conTurno).
    const subidas = subirVarios([b].concat(extras));
    subida = subidas[0];
    otras = subidas.slice(1);
    tipo = b.mimeType.indexOf("video/") === 0 ? "video" : "foto";
  }

  const u = b.ubicacion || {};
  const con = listaDePersonas(b.con).filter(function (id) { return id !== b.familiarId; });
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
      con: con.join(","),
      cancion: cancion,
      fotos: otras.length ? JSON.stringify(otras) : "",
      explicacion: explicacion
    });
  });
  avisarA(con, b.familiarId, true);
}

// Solo enlaces e imágenes de Wikipedia, por lo mismo que en las canciones.
function validarExplicacion(e) {
  if (!e || typeof e !== "object" || !recortar(e.titulo, 200) || !recortar(e.texto, 700)) return "";
  if (!/^https:\/\/es\.wikipedia\.org\/[^\s"<>]+$/.test(e.link || "")) return "";
  return JSON.stringify({
    titulo: recortar(e.titulo, 200),
    texto: recortar(e.texto, 700),
    link: recortar(e.link, 500),
    imagen: /^https:\/\/upload\.wikimedia\.org\/[^\s"<>]+$/.test(e.imagen || "") ? recortar(e.imagen, 500) : ""
  });
}

// Solo direcciones de Apple: lo que se guarda acá lo abren todos los demás.
function validarCancion(c) {
  if (!c || typeof c !== "object") return "";
  const valida = c.nombre &&
    /^https:\/\/[a-z0-9.-]+\.(itunes\.apple|mzstatic)\.com\/[^\s"<>]+$/.test(c.audio || "") &&
    /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\/[^\s"<>]+$/.test(c.tapa || "");
  if (!valida) return "";
  return JSON.stringify({
    nombre: recortar(c.nombre, 150),
    artista: recortar(c.artista, 150),
    tapa: recortar(c.tapa, 500),
    audio: recortar(c.audio, 500),
    link: /^https:\/\/(music|itunes)\.apple\.com\/[^\s"<>]+$/.test(c.link || "") ? recortar(c.link, 500) : ""
  });
}

// Plan B del buscador, para los navegadores que no pueden preguntarle a Apple.
function accionBuscarCancion(b) {
  const texto = recortar(b.texto, 100);
  if (!texto) return { canciones: [] };
  const resp = UrlFetchApp.fetch(
    "https://itunes.apple.com/search?media=music&entity=song&limit=15&country=AR&term=" + encodeURIComponent(texto),
    { muteHttpExceptions: true }
  );
  if (resp.getResponseCode() !== 200) throw new Error("El buscador de canciones no responde. Probá en un minuto.");
  return {
    canciones: JSON.parse(resp.getContentText()).results
      .filter(function (t) { return t.previewUrl; })
      .map(function (t) {
        return { nombre: t.trackName, artista: t.artistName, tapa: t.artworkUrl100, audio: t.previewUrl, link: t.trackViewUrl };
      })
  };
}

// A quien etiquetaron puede no gustarle: se saca sin borrar la publicación.
function accionQuitarme(b) {
  conTurno(function () {
    const post = buscarPublicacion(b.postId);
    post.con = listaDePersonas(post.con).filter(function (id) { return id !== b.familiarId; }).join(",");
    actualizarFila("Publicaciones", post.id, post);
  });
}

function accionBorrarPublicacion(b) {
  conTurno(function () {
    const post = buscarPropia("Publicaciones", b.postId, b.familiarId);
    borrarFilas("Publicaciones", function (f) { return f.id === b.postId; });
    borrarFilas("Reacciones", function (f) { return f.postId === b.postId; });
    const suyos = obtenerFilas("Comentarios").filter(function (f) { return f.postId === b.postId; });
    borrarFilas("Comentarios", function (f) { return f.postId === b.postId; });
    tirarImagenesSinUso(suyos);
    // Va a la papelera de Drive: durante 30 días se puede recuperar.
    const otras = post.fotos ? JSON.parse(post.fotos) : [];
    [post].concat(otras).forEach(function (f) {
      if (f.fileId) DriveApp.getFileById(f.fileId).setTrashed(true);
    });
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
  let interesados = [];
  conTurno(function () {
    const post = buscarPublicacion(b.postId);
    const esMia = function (f) { return f.postId === b.postId && f.familiarId === b.familiarId; };
    const anterior = obtenerFilas("Reacciones").filter(esMia)[0];
    borrarFilas("Reacciones", esMia);
    if (!anterior || anterior.emoji !== b.emoji) {
      agregarFila("Reacciones", {
        postId: b.postId, familiarId: b.familiarId, emoji: b.emoji, fecha: new Date().toISOString()
      });
      interesados = autores(post);
    }
  });
  avisarA(interesados, b.familiarId);
}

function accionComentar(b) {
  const texto = recortar(b.texto, 1000);
  const imagen = imagenDeComentario(b);
  if (!texto && !imagen) throw new Error("El comentario está vacío");
  let interesados = [];
  conTurno(function () {
    const post = buscarPublicacion(b.postId);
    // También a quienes ya comentaron ahí: es una conversación.
    interesados = autores(post).concat(obtenerFilas("Comentarios")
      .filter(function (c) { return c.postId === post.id; })
      .map(function (c) { return c.familiarId; }));
    agregarFila("Comentarios", {
      id: Utilities.getUuid(), postId: b.postId, familiarId: b.familiarId,
      texto: texto, fecha: new Date().toISOString(), imagen: imagen
    });
  });
  avisarA(interesados, b.familiarId);
}

// Un sticker, una imagen nueva o una que ya mandó alguien. Devuelve el JSON.
function imagenDeComentario(b) {
  if (b.sticker) {
    if (!/^[0-9a-f]{4,5}(_[0-9a-f]{4,5}){0,4}$/.test(b.sticker)) throw new Error("Ese sticker no existe");
    return JSON.stringify({ sticker: b.sticker });
  }
  if (b.reusar) {
    const otro = obtenerFilas("Comentarios").filter(function (c) { return c.id === b.reusar; })[0];
    if (!otro || !otro.imagen) throw new Error("Esa imagen ya no existe");
    return otro.imagen;
  }
  if (!b.fileBase64) return "";
  if (!/^image\/(png|jpeg|gif|webp)$/.test(b.mimeType || "")) throw new Error("Solo se pueden mandar imágenes o GIF");
  const subida = subirArchivo(b.fileBase64, b.fileName, b.mimeType);
  // La miniatura de Drive no se mueve ni es transparente: de esas se usa el original.
  subida.original = b.mimeType !== "image/jpeg";
  return JSON.stringify(subida);
}

// El navegador no puede leer el archivo original de Drive, así que se lo pasa el
// script. Se pide por comentario, no por archivo: así nadie puede usar esto para
// sacar otras cosas del Drive.
function accionTraerImagen(b) {
  const c = obtenerFilas("Comentarios").filter(function (f) { return f.id === b.comentarioId; })[0];
  const imagen = c && c.imagen ? JSON.parse(c.imagen) : {};
  if (!imagen.fileId) throw new Error("Esa imagen ya no existe");
  const blob = DriveApp.getFileById(imagen.fileId).getBlob();
  return { imagen: "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes()) };
}

// La misma imagen puede estar en varios comentarios: se tira cuando no queda ninguno.
function tirarImagenesSinUso(borrados) {
  const archivoDe = function (c) { return c.imagen ? JSON.parse(c.imagen).fileId : ""; };
  const enUso = obtenerFilas("Comentarios").map(archivoDe);
  borrados.map(archivoDe).filter(function (id, i, todos) {
    return id && enUso.indexOf(id) === -1 && todos.indexOf(id) === i;
  }).forEach(function (id) { DriveApp.getFileById(id).setTrashed(true); });
}

function accionBorrarComentario(b) {
  conTurno(function () {
    const propio = buscarPropia("Comentarios", b.comentarioId, b.familiarId);
    borrarFilas("Comentarios", function (f) { return f.id === b.comentarioId; });
    tirarImagenesSinUso([propio]);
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

function buscarPublicacion(postId) {
  const post = obtenerFilas("Publicaciones").filter(function (f) { return f.id === postId; })[0];
  if (!post) throw new Error("Esa publicación ya no existe");
  return post;
}

// "karen,paola" → ["karen", "paola"], sin repetidos ni cosas raras.
function listaDePersonas(texto) {
  return String(texto || "").split(",").filter(function (id, i, todos) {
    return /^[a-z0-9_-]{1,40}$/i.test(id) && todos.indexOf(id) === i;
  }).slice(0, 20);
}

function autores(post) {
  return [post.familiarId].concat(listaDePersonas(post.con));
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

// ---------- Avisos en el teléfono (Web Push) ----------
//
// Cada navegador que acepta avisos da una dirección ("endpoint") de Google,
// Apple, Mozilla o Microsoft. Mandarle un POST hace sonar ESE aparato, aunque la
// app esté cerrada. El aviso va vacío: es solo un "despertate", y el aparato
// viene a buscar acá qué pasó. Así esas empresas no ven nada de la familia.

const SERVICIOS_PUSH = /^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\/[^\s]+$/;

function accionSuscribir(b) {
  // Sin esta lista, cualquiera podría hacer que el script llame a cualquier web.
  if (!SERVICIOS_PUSH.test(b.endpoint || "") || b.endpoint.length > 1000) throw new Error("Este navegador no permite avisos");
  conTurno(function () {
    // Un aparato avisa a una sola persona: la última que entró.
    borrarFilas("Suscripciones", function (f) { return f.endpoint === b.endpoint; });
    agregarFila("Suscripciones", { endpoint: b.endpoint, familiarId: b.familiarId, fecha: new Date().toISOString(), todo: b.todo === "si" ? "si" : "no" });
  });
}

function accionDesuscribir(b) {
  conTurno(function () {
    borrarFilas("Suscripciones", function (f) { return f.endpoint === b.endpoint && f.familiarId === b.familiarId; });
  });
}

// Avisa a esas personas y, si es una publicación nueva, a quien pidió enterarse
// de todas. Si un aviso falla no se cancela nada: lo que se hizo ya quedó guardado.
function avisarA(personas, menos, esNueva) {
  try {
    const destinos = obtenerFilas("Suscripciones").filter(function (s) {
      const leInteresa = personas.indexOf(s.familiarId) !== -1 || (esNueva && s.todo === "si");
      return leInteresa && s.familiarId !== menos && SERVICIOS_PUSH.test(s.endpoint);
    });
    if (!destinos.length) return;
    const firmas = {};
    const respuestas = UrlFetchApp.fetchAll(destinos.map(function (s) {
      const origen = s.endpoint.match(/^https:\/\/[^\/]+/)[0];
      firmas[origen] = firmas[origen] || firmarPush(origen);
      return {
        url: s.endpoint, method: "post", payload: "", muteHttpExceptions: true,
        headers: { TTL: "86400", Urgency: "high", Authorization: firmas[origen] }
      };
    }));
    // 404 y 410 quieren decir "ese aparato ya no quiere avisos".
    const muertas = destinos.filter(function (s, i) {
      return [404, 410].indexOf(respuestas[i].getResponseCode()) !== -1;
    }).map(function (s) { return s.endpoint; });
    if (muertas.length) {
      conTurno(function () {
        borrarFilas("Suscripciones", function (f) { return muertas.indexOf(f.endpoint) !== -1; });
      });
    }
  } catch (err) {
    console.error("No se pudieron mandar los avisos: " + err.message);
  }
}

// Ejecutala UNA vez desde el editor: hace que Google pida el permiso nuevo
// (conectarse con otros servicios), que hace falta para mandar los avisos.
function autorizarAvisos() {
  UrlFetchApp.fetch(SITIO);
  clavePublicaPush();
  console.log("Listo: los avisos están autorizados.");
}

// El par de claves se crea solo la primera vez y la privada no sale de acá.
function clavePublicaPush() {
  const props = PropertiesService.getScriptProperties();
  let publica = props.getProperty("PUSH_PUBLICA");
  if (publica) return publica;
  conTurno(function () {
    publica = props.getProperty("PUSH_PUBLICA"); // ¿la creó otro mientras esperaba?
    if (publica) return;
    const azar = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
    const d = Curva.reducir(Curva.deBytes(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, azar)));
    const punto = Curva.porG(d);
    publica = base64Url([4].concat(Curva.aBytes(punto.x), Curva.aBytes(punto.y)));
    props.setProperty("PUSH_PRIVADA", d.toString(16));
    props.setProperty("PUSH_PUBLICA", publica);
  });
  return publica;
}

// Firma "soy el servidor de esta familia" (estándar VAPID: un JWT con ES256).
function firmarPush(origen) {
  const parte = function (obj) { return base64Url(Utilities.newBlob(JSON.stringify(obj)).getBytes()); };
  const mensaje = parte({ typ: "JWT", alg: "ES256" }) + "." +
    parte({ aud: origen, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITIO });
  const d = Curva.numero(PropertiesService.getScriptProperties().getProperty("PUSH_PRIVADA"));
  return "vapid t=" + mensaje + "." + base64Url(Curva.firmar(d, mensaje)) + ", k=" + clavePublicaPush();
}

function base64Url(bytes) {
  // Los bytes de Google van de -128 a 127, no de 0 a 255.
  return Utilities.base64EncodeWebSafe(bytes.map(function (n) { return n > 127 ? n - 256 : n; })).replace(/=+$/, "");
}

// Firma digital con la curva elíptica P-256. Apps Script no la trae, así que
// está hecha a mano. La idea: multiplicar un punto (G) por un número secreto es
// fácil, pero deducir el número mirando el resultado es imposible en la práctica.
const Curva = {
  numero: function (hex) { return BigInt("0x" + hex); },

  c: function () {
    if (!Curva.datos) {
      Curva.datos = {
        p: Curva.numero("ffffffff00000001000000000000000000000000ffffffffffffffffffffffff"),
        n: Curva.numero("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"),
        g: {
          x: Curva.numero("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"),
          y: Curva.numero("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"),
          z: BigInt(1)
        }
      };
    }
    return Curva.datos;
  },

  mod: function (a, m) { const r = a % m; return r < BigInt(0) ? r + m : r; },

  inverso: function (a, m) { // algoritmo de Euclides extendido
    let r0 = m, r1 = Curva.mod(a, m), t0 = BigInt(0), t1 = BigInt(1);
    while (r1 !== BigInt(0)) {
      const q = r0 / r1;
      [r0, r1] = [r1, r0 - q * r1];
      [t0, t1] = [t1, t0 - q * t1];
    }
    return Curva.mod(t0, m);
  },

  doble: function (a) {
    const p = Curva.c().p, m = function (v) { return Curva.mod(v, p); };
    const delta = m(a.z * a.z), gamma = m(a.y * a.y), beta = m(a.x * gamma);
    const alfa = m(BigInt(3) * (a.x - delta) * (a.x + delta));
    const x = m(alfa * alfa - BigInt(8) * beta);
    return {
      x: x,
      y: m(alfa * (BigInt(4) * beta - x) - BigInt(8) * gamma * gamma),
      z: m(BigInt(2) * a.y * a.z)
    };
  },

  suma: function (a, b) {
    if (!a) return b;
    const p = Curva.c().p, m = function (v) { return Curva.mod(v, p); };
    const aa = m(a.z * a.z), bb = m(b.z * b.z);
    const u = m(a.x * bb), s = m(a.y * bb * b.z);
    const h = m(b.x * aa - u), r = m(b.y * aa * a.z - s);
    if (h === BigInt(0)) return r === BigInt(0) ? Curva.doble(a) : null;
    const hh = m(h * h), hhh = m(h * hh), v = m(u * hh);
    const x = m(r * r - hhh - BigInt(2) * v);
    return { x: x, y: m(r * (v - x) - s * hhh), z: m(h * a.z * b.z) };
  },

  porG: function (k) {
    const c = Curva.c();
    let total = null;
    k.toString(2).split("").forEach(function (bit) {
      if (total) total = Curva.doble(total);
      if (bit === "1") total = Curva.suma(total, c.g);
    });
    const zi = Curva.inverso(total.z, c.p), zi2 = Curva.mod(zi * zi, c.p);
    return { x: Curva.mod(total.x * zi2, c.p), y: Curva.mod(total.y * zi2 * zi, c.p) };
  },

  // Entre 1 y n-1, que es lo que vale como número secreto.
  reducir: function (v) { return Curva.mod(v, Curva.c().n - BigInt(1)) + BigInt(1); },

  deBytes: function (bytes) {
    return Curva.numero(bytes.map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join(""));
  },

  aBytes: function (v) {
    return ("0".repeat(64) + v.toString(16)).slice(-64).match(/../g).map(function (h) { return parseInt(h, 16); });
  },

  firmar: function (d, mensaje) {
    const n = Curva.c().n;
    const resumen = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, mensaje);
    // k tiene que ser secreto y distinto cada vez: si se repite, se deduce la clave.
    const k = Curva.reducir(Curva.deBytes(Utilities.computeHmacSha256Signature(mensaje + Utilities.getUuid(), d.toString(16))));
    const r = Curva.mod(Curva.porG(k).x, n);
    const s = Curva.mod(Curva.inverso(k, n) * (Curva.deBytes(resumen) + r * d), n);
    return Curva.aBytes(r).concat(Curva.aBytes(s));
  }
};

// ---------- Drive ----------

// Si una falla se tiran las que ya subieron: no quedan fotos sueltas en Drive.
function subirVarios(archivos) {
  const subidas = [];
  try {
    archivos.forEach(function (a) { subidas.push(subirArchivo(a.fileBase64, a.fileName, a.mimeType)); });
  } catch (err) {
    subidas.forEach(function (s) { DriveApp.getFileById(s.fileId).setTrashed(true); });
    throw err;
  }
  return subidas;
}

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
