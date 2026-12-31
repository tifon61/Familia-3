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
  const libro = {
    getSheetByName: (n) => hojas[n] || null,
    insertSheet: (n) => (hojas[n] = crearHoja())
  };
  const contexto = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => clave }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64Encode: (b) => Buffer.from(b).toString("base64"),
      base64Decode: (t) => Buffer.from(t, "base64"),
      newBlob: (bytes, tipo, nombre) => ({ bytes, tipo, nombre })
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
        getSize: () => archivos[id].bytes.length,
        getBlob: () => ({ getBytes: () => archivos[id].bytes, getContentType: () => archivos[id].tipo })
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
    hojas, archivos, libro,
    post: (texto) => contexto.doPost({ postData: { contents: texto } }).texto,
    get: () => contexto.doGet().texto,
    pedir(accion, datos = {}) {
      return JSON.parse(this.post(JSON.stringify({ clave, accion, ...datos })));
    }
  };
}

module.exports = { crearBackend };
