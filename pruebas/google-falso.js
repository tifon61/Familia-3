// Imita en memoria los servicios de Google que usa Code.gs, para poder correr
// el backend REAL (el mismo archivo) en tu computadora, sin tocar la planilla.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

function crearHoja() {
  const filas = [];
  // Como Sheets: el apóstrofo inicial marca texto y no se guarda; sin él, algo
  // que empieza con "=" sería una fórmula.
  const celda = (v) => {
    if (typeof v !== "string") return v;
    if (v[0] === "'") return v.slice(1);
    return v[0] === "=" ? "#FÓRMULA" : v;
  };
  const ancho = () => Math.max(0, ...filas.map((f) => f.length));
  return {
    appendRow: (fila) => filas.push(fila.map(celda)),
    deleteRow: (n) => filas.splice(n - 1, 1),
    getDataRange: () => ({
      getValues: () => filas.map((f) => Array.from({ length: ancho() }, (_, i) => f[i] ?? ""))
    }),
    getRange: (fila, col, _alto, cols) => ({
      getValues: () => [Array.from({ length: cols }, (_, i) => (filas[fila - 1] || [])[col - 1 + i] ?? "")],
      setValues: ([valores]) => (filas[fila - 1] ||= []) && valores.forEach((v, i) => (filas[fila - 1][col - 1 + i] = celda(v)))
    })
  };
}

function crearBackend({ clave = "prueba" } = {}) {
  const hojas = {};
  const archivos = {};
  const propiedades = clave ? { CLAVE_FAMILIA: clave } : {};
  const push = { enviados: [], codigo: 201 }; // los avisos que "salieron"
  // Como Google: los bytes van de -128 a 127, y uno fuera de rango es un error.
  const conSigno = (buf) => [...new Int8Array(buf)];
  const sinSigno = (bytes) => {
    if (bytes.some((n) => n < -128 || n > 127)) throw new Error("Byte fuera de rango");
    return Buffer.from(bytes);
  };
  const libro = {
    getSheetByName: (n) => hojas[n] || null,
    insertSheet: (n) => (hojas[n] = crearHoja())
  };
  const contexto = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, flush() {} },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => propiedades[k] ?? null,
      setProperty: (k, v) => (propiedades[k] = v)
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    console,
    UrlFetchApp: {
      // Una respuesta como las del buscador de Apple.
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({ results: [
          { trackName: "Seminare", artistName: "Serú Girán", previewUrl: "https://audio-ssl.itunes.apple.com/a.m4a", artworkUrl100: "https://is1-ssl.mzstatic.com/image/a/100x100bb.jpg", trackViewUrl: "https://music.apple.com/ar/album/1" },
          { trackName: "Sin fragmento", artistName: "Nadie" }
        ] })
      }),
      fetchAll: (pedidos) => pedidos.map((p) => {
        push.enviados.push(p);
        if (push.codigo === "sin permiso") throw new Error("No tenés permiso para llamar a UrlFetchApp");
        return { getResponseCode: () => push.codigo };
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (a, t) => conSigno(crypto.createHash(a).update(t).digest()),
      computeHmacSha256Signature: (t, k) => conSigno(crypto.createHmac("sha256", k).update(t).digest()),
      base64Encode: (bytes) => sinSigno(bytes).toString("base64"),
      base64EncodeWebSafe: (bytes) => sinSigno(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
      getUuid: () => crypto.randomUUID(),
      base64Decode: (t) => {
        if (typeof t !== "string") throw new Error("Parámetros incorrectos"); // como Google
        return Buffer.from(t, "base64");
      },
      newBlob: (bytes, tipo, nombre) => ({ bytes, tipo, nombre, getBytes: () => conSigno(Buffer.from(bytes)) })
    },
    DriveApp: {
      Access: {}, Permission: {},
      getFolderById: () => ({
        createFile(blob) {
          const id = crypto.randomUUID();
          archivos[id] = blob;
          return { getId: () => id, setSharing() {} };
        }
      }),
      getFileById: (id) => ({
        setTrashed: () => delete archivos[id],
        getBlob: () => ({ getBytes: () => conSigno(archivos[id].bytes), getContentType: () => archivos[id].tipo })
      })
    },
    ContentService: {
      MimeType: {},
      createTextOutput: (texto) => ({ texto, setMimeType() { return this; } })
    }
  });
  const codigo = fs.readFileSync(path.join(__dirname, "../google-apps-script/Code.gs"), "utf8");
  vm.runInContext(codigo, contexto);

  return {
    hojas, archivos, libro, push,
    post: (texto) => contexto.doPost({ postData: { contents: texto } }).texto,
    get: () => contexto.doGet().texto,
    pedir(accion, datos = {}) {
      return JSON.parse(this.post(JSON.stringify({ clave, accion, ...datos })));
    }
  };
}

module.exports = { crearBackend };
