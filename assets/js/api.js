// Todo lo que habla con el exterior: el backend de Google, el GPS, el buscador
// de ciudades y el clima.
const Api = {
  // Se vuelve true si el script de Google todavía es el de la versión anterior
  // (sin clave, reacciones ni comentarios). El sitio funciona igual, con menos.
  backendViejo: false,

  async pedir(accion, datos = {}) {
    const { clave, familiarId } = Sesion.actual || {};
    const cuerpo = { accion, clave, ...datos };
    // Casi siempre es quien usa la app, salvo al ubicar a otra persona.
    if (accion !== "leer") cuerpo.familiarId = datos.familiarId || familiarId;

    let resp;
    try {
      resp = await fetch(APP_CONFIG.APPS_SCRIPT_URL, {
        method: "POST",
        // text/plain evita la consulta previa de CORS, que Apps Script no responde.
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(cuerpo)
      }).then((r) => r.json());
    } catch {
      throw new Error("No hay conexión con el muro. Probá de nuevo en un rato.");
    }

    if (!resp.ok) {
      if (accion === "leer" && resp.error === "Falta familiarId") return Api.leerViejo();
      const err = new Error(resp.error || "Algo salió mal");
      err.codigo = resp.codigo;
      throw err;
    }
    // El script nuevo devuelve siempre todo actualizado; el viejo, no.
    if (resp.canciones || resp.imagen) return resp; // las únicas que no traen todo
    if (!resp.posts) return Api.leerViejo();
    Api.backendViejo = false;
    return resp;
  },

  async leerViejo() {
    Api.backendViejo = true;
    const resp = await fetch(APP_CONFIG.APPS_SCRIPT_URL);
    return resp.json();
  },

  // Para los servicios gratuitos: si en 5 segundos no contestan, se sigue sin
  // ellos en vez de dejar a la persona esperando.
  traer(url) {
    return fetch(url, { signal: AbortSignal.timeout(5000) });
  },

  archivoABase64(archivo) {
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result.split(",")[1]);
      lector.onerror = () => reject(new Error("No se pudo leer el archivo"));
      lector.readAsDataURL(archivo);
    });
  },

  // Una foto de celular pesa 4-8 MB; a 1600 px pesa ~300 KB y se ve igual en
  // pantalla. De paso, al redibujarla se pierden los datos ocultos (EXIF), que
  // suelen incluir el GPS exacto de donde se sacó.
  async prepararArchivo(archivo, lado = 1600, transparente = false) {
    if (archivo.type.startsWith("video/")) {
      if (archivo.size > 35 * 1024 * 1024) throw new Error("El video es muy pesado (máximo 35 MB). Probá con uno más corto.");
      return { base64: await Api.archivoABase64(archivo), nombre: archivo.name, tipo: archivo.type };
    }
    let imagen;
    try {
      imagen = await createImageBitmap(archivo);
    } catch {
      throw new Error("Este navegador no puede leer esa foto. Probá con una en JPG o PNG.");
    }
    const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!transparente) {
      ctx.fillStyle = "#fff"; // JPG no tiene transparencia
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    }
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise((r) => lienzo.toBlob(r, transparente ? "image/png" : "image/jpeg", 0.85));
    return {
      base64: await Api.archivoABase64(blob),
      nombre: archivo.name.replace(/\.\w+$/, "") + (transparente ? ".png" : ".jpg"),
      tipo: transparente ? "image/png" : "image/jpeg"
    };
  },

  posicionGps() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("Este navegador no puede detectar la ubicación."));
      navigator.geolocation.getCurrentPosition(
        // Dos decimales (~1 km): la ciudad sí, la dirección de tu casa no.
        (p) => resolve({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }),
        () => reject(new Error("No se pudo detectar la ubicación. Escribí la ciudad a mano.")),
        { timeout: 10000, maximumAge: 600000 }
      );
    });
  },

  // Coordenadas → ciudad, con Nominatim (OpenStreetMap). null si falla.
  async ciudadDe({ lat, lon }) {
    try {
      const r = await Api.traer(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat}&lon=${lon}&accept-language=es`);
      const d = (await r.json()).address || {};
      return { ciudad: d.city || d.town || d.village || d.municipality || d.county || "", pais: d.country || "" };
    } catch {
      return null;
    }
  },

  // Ciudad escrita a mano → coordenadas. null si no la encuentra.
  async coordenadasDe(ciudad, pais) {
    try {
      const q = encodeURIComponent([ciudad, pais].filter(Boolean).join(", "));
      const [r] = await (await Api.traer(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${q}`)).json();
      return r ? { lat: +(+r.lat).toFixed(2), lon: +(+r.lon).toFixed(2) } : null;
    } catch {
      return null;
    }
  },

  // Coordenadas → zona horaria ("Europe/Rome"). null si falla.
  async zonaDe({ lat, lon }) {
    try {
      const r = await Api.traer(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&timezone=auto`);
      return (await r.json()).timezone || null;
    } catch {
      return null;
    }
  },

  // Clima actual de varios lugares en un solo pedido (Open-Meteo, sin clave).
  async clima(lugares) {
    if (!lugares.length) return [];
    try {
      const lista = (campo) => lugares.map((l) => l[campo]).join(",");
      const r = await Api.traer(`https://api.open-meteo.com/v1/forecast?latitude=${lista("lat")}&longitude=${lista("lon")}&current=temperature_2m,weather_code`);
      const d = await r.json();
      return (Array.isArray(d) ? d : [d]).map((x) => ({
        grados: Math.round(x.current.temperature_2m),
        texto: Api.nombreClima(x.current.weather_code)
      }));
    } catch {
      return []; // el clima es un extra: si falla, no se muestra
    }
  },

  // Códigos internacionales (WMO) de tiempo atmosférico.
  nombreClima(c) {
    if (c === 0) return "despejado";
    if (c <= 2) return "algo nublado";
    if (c === 3) return "nublado";
    if (c <= 48) return "niebla";
    if (c <= 57) return "llovizna";
    if (c <= 67 || (c >= 80 && c <= 82)) return "lluvia";
    if (c <= 77 || c === 85 || c === 86) return "nieve";
    return "tormenta";
  }
};
