// Recorta a las personas de una foto para pegarlas como figuritas en el fondo.
// Un modelo chico de inteligencia artificial (MediaPipe, de Google) dice, punto
// por punto, si ahí hay alguien. Corre en este mismo aparato: la foto no se
// manda a ningún servicio para recortarla.
//
// El resultado NO es otra foto, sino un molde (unos pocos KB) y dónde va:
//   { m: molde en PNG, x, y, w, h: qué parte de la foto cubre (0 a 1), r: ancho/alto }
const Recorte = {
  // Son unos 4 MB: se bajan recién cuando hacen falta, y una sola vez.
  cargar() {
    Recorte.modelo ||= (async () => {
      const base = new URL("assets/vendor/recorte/", document.baseURI).href;
      const { ImageSegmenter } = await import(base + "vision_bundle.mjs");
      return ImageSegmenter.createFromOptions(
        { wasmLoaderPath: base + "vision_wasm_internal.js", wasmBinaryPath: base + "vision_wasm_internal.wasm" },
        {
          baseOptions: { modelAssetPath: base + "selfie_segmenter.tflite", delegate: "CPU" },
          runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false
        }
      );
    })().catch((err) => {
      Recorte.modelo = null; // que se pueda reintentar
      throw err;
    });
    return Recorte.modelo;
  },

  // Devuelve el molde como texto, o "no" si no hay a quién recortar.
  async hacer(archivo) {
    const imagen = await createImageBitmap(archivo);
    const modelo = await Recorte.cargar();
    // Se trabaja en chico: el modelo mira de a 256 puntos, más no agrega nada.
    const escala = 256 / Math.max(imagen.width, imagen.height);
    const ancho = Math.max(1, Math.round(imagen.width * escala));
    const alto = Math.max(1, Math.round(imagen.height * escala));
    const lienzo = new OffscreenCanvas(ancho, alto);
    lienzo.getContext("2d").drawImage(imagen, 0, 0, ancho, alto);

    const resultado = modelo.segment(lienzo);
    const seguridad = resultado.confidenceMasks[0].getAsFloat32Array().slice();
    resultado.close();

    const zona = Recorte.limpiar(seguridad, ancho, alto);
    if (!zona) return "no";
    return Recorte.molde(seguridad, zona, ancho, alto);
  },

  // Saca las manchitas sueltas y decide si lo que queda sirve.
  limpiar(seguridad, ancho, alto) {
    const grupo = new Int32Array(seguridad.length); // 0 = sin visitar
    const tamanos = [0];
    let dudosos = 0;
    seguridad.forEach((s, inicio) => {
      if (s > 0.2 && s < 0.8) dudosos++;
      if (s < 0.5 || grupo[inicio]) return;
      // Recorre todos los puntos pegados a este, como el balde de pintura.
      const id = tamanos.length;
      const pendientes = [inicio];
      let cuantos = 0;
      grupo[inicio] = id;
      while (pendientes.length) {
        const i = pendientes.pop();
        cuantos++;
        const x = i % ancho;
        [x > 0 && i - 1, x < ancho - 1 && i + 1, i - ancho, i + ancho].forEach((v) => {
          if (v !== false && v >= 0 && v < seguridad.length && !grupo[v] && seguridad[v] >= 0.5) {
            grupo[v] = id;
            pendientes.push(v);
          }
        });
      }
      tamanos.push(cuantos);
    });

    const mayor = Math.max(...tamanos);
    let [x0, y0, x1, y1, total] = [ancho, alto, -1, -1, 0];
    grupo.forEach((id, i) => {
      if (!id || tamanos[id] < mayor * 0.15) {
        seguridad[i] = Math.min(seguridad[i], id ? 0 : 0.49);
        return;
      }
      total++;
      const x = i % ancho, y = Math.floor(i / ancho);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    });
    // Muy poco (alguien lejísimos), casi todo, o demasiadas dudas (un paisaje).
    const parte = total / seguridad.length;
    if (parte < 0.04 || parte > 0.88 || dudosos > total * 0.35) return null;
    return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  },

  molde(seguridad, { x0, y0, x1, y1 }, ancho, alto) {
    const w = x1 - x0, h = y1 - y0;
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    const ctx = lienzo.getContext("2d");
    const datos = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Entre 0,5 y 0,7 el borde se difumina: así no quedan escalones.
        const s = (seguridad[(y + y0) * ancho + x + x0] - 0.5) / 0.2;
        datos.data[(y * w + x) * 4 + 3] = Math.round(Math.max(0, Math.min(1, s)) * 15) * 17;
      }
    }
    ctx.putImageData(datos, 0, 0);
    const parte = (n) => +n.toFixed(4);
    return JSON.stringify({
      m: lienzo.toDataURL("image/png"),
      x: parte(x0 / ancho), y: parte(y0 / alto), w: parte(w / ancho), h: parte(h / alto), r: parte(w / h)
    });
  },

  // La figurita: la foto de siempre, corrida y tapada con el molde.
  html(texto, foto) {
    let r;
    try { r = JSON.parse(texto); } catch { return ""; }
    const src = Util.url(foto);
    if (!r || !src || !/^data:image\/png;base64,[\w+/=]+$/.test(r.m) || ![r.x, r.y, r.w, r.h, r.r].every(Number.isFinite) || r.w <= 0 || r.h <= 0) return "";
    return `<div class="figurita"><div style="aspect-ratio: ${r.r}; -webkit-mask-image: url(${r.m}); mask-image: url(${r.m})">
      <img src="${src}" alt="" decoding="async" onerror="this.closest('.figurita').remove()"
        style="width: ${100 / r.w}%; height: ${100 / r.h}%; left: ${(-100 * r.x) / r.w}%; top: ${(-100 * r.y) / r.h}%"></div></div>`;
  },

  // Fotos subidas antes de que existiera esto: se van recortando de a una,
  // solo desde una computadora, para no gastarle datos ni batería a nadie.
  async ponerseAlDia() {
    if (Recorte.trabajando || !Datos.conRecortes || navigator.connection?.saveData || !matchMedia("(pointer: fine)").matches) return;
    Recorte.trabajando = true;
    try {
      for (let hechas = 0; hechas < 15; hechas++) {
        const post = Datos.posts.slice(0, 40).find((p) => p.tipo === "foto" && p.fileId && p.recorte === "");
        if (!post) break;
        const { foto } = await Api.pedir("traerFoto", { postId: post.id });
        const recorte = foto ? await Recorte.hacer(await (await fetch(foto)).blob()) : "no";
        await Datos.enviar("guardarRecorte", { postId: post.id, recorte });
      }
    } catch (err) {
      console.warn("No se pudieron recortar las fotos anteriores:", err);
    }
    // Aunque haya fallado, no insiste hasta la próxima visita.
  }
};
