// Stickers, GIF e imágenes para reaccionar y comentar. Se guardan como un
// comentario que en vez de texto (o además del texto) lleva una imagen.
const Pegatinas = {
  // Emojis animados "Noto" de Google (libres, CC BY 4.0). Acá va solo el código
  // de cada uno; la animación se baja cuando alguien lo usa.
  STICKERS: `1f602 1f923 1f60d 1f970 1f618 1f917 1f929 1f60e 1f973 1f62d 1f979 1f622 1f631 1f633 1f644 1f914
    1f634 1f92f 1f621 1f92e 1f97a 1f607 1f608 1f47b 1f4a9 1f921 1f44d 1f44e 1f44f 1f64f 1f4aa 1f64c 1f44b 1f918
    1f91e 2764_fe0f 1f494 1f496 1f525 1f389 1f38a 1f382 1f37b 1f942 1f37e 1f377 2615 26bd 1f3c6 1f680 1f308 1f415
    1f431 1f98b 1f40c 1f422 1f984 1f483 1f4af 2728 1f339 1f340 1f998 1f30a`.trim().split(/\s+/),

  emoji: (codigo) => String.fromCodePoint(...codigo.split("_").map((h) => parseInt(h, 16))),

  de(c) {
    try { return c.imagen ? JSON.parse(c.imagen) : null; } catch { return null; }
  },

  html(c, nombre) {
    const i = Pegatinas.de(c);
    if (!i) return "";
    if (i.sticker) {
      if (!/^[0-9a-f_]{4,30}$/.test(i.sticker)) return "";
      const emoji = Pegatinas.emoji(i.sticker);
      // Si no carga la animación, queda el emoji de siempre.
      return `<span class="pegatina sticker"><img src="https://fonts.gstatic.com/s/e/notoemoji/latest/${i.sticker}/512.webp" alt="${emoji}" loading="lazy" onerror="this.replaceWith(this.alt)"></span>`;
    }
    const src = Util.url(i.driveUrl);
    // Drive muestra los GIF quietos: el original se pide aparte (ver "animar").
    return src ? `<button class="pegatina" data-accion="ampliar" aria-label="Ampliar la imagen"><img src="${src}" alt="Imagen de ${Util.esc(nombre)}" loading="lazy"
      ${i.original ? `data-comentario="${Util.esc(c.id)}" data-archivo="${Util.esc(i.fileId)}"` : ""}></button>` : "";
  },

  // Para el globo del muro: el emoji, o la imagen en miniatura y quieta.
  chiquita(c) {
    const i = Pegatinas.de(c);
    if (!i) return "";
    if (i.sticker) return /^[0-9a-f_]{4,30}$/.test(i.sticker) ? ` <span class="emoji">${Pegatinas.emoji(i.sticker)}</span>` : "";
    const src = Util.url(String(i.driveUrl).replace(/sz=w\d+/, "sz=w200"));
    return src ? `<img class="mini" src="${src}" alt="" loading="lazy" onerror="this.remove()">` : "";
  },

  // ---------- Originales (GIF y stickers con transparencia) ----------

  listas: new Map(), // archivo → promesa con su dirección local
  turno: Promise.resolve(),
  vigia: new IntersectionObserver((vistas) => vistas.forEach((v) => {
    if (!v.isIntersecting) return;
    Pegatinas.vigia.unobserve(v.target);
    Pegatinas.traer(v.target);
  }), { rootMargin: "300px" }),

  // Solo se piden cuando están por aparecer en pantalla.
  animar() {
    document.querySelectorAll("img[data-archivo]:not([data-vigilada])").forEach((img) => {
      img.dataset.vigilada = "si";
      Pegatinas.vigia.observe(img);
    });
  },

  async traer(img) {
    const { archivo, comentario } = img.dataset;
    if (!Pegatinas.listas.has(archivo)) {
      // De a una: el script de Google atiende pocos pedidos a la vez.
      const pedido = Pegatinas.turno.then(() => Pegatinas.original(archivo, comentario));
      Pegatinas.turno = pedido.catch(() => {});
      Pegatinas.listas.set(archivo, pedido);
    }
    try {
      img.src = await Pegatinas.listas.get(archivo);
    } catch {
      Pegatinas.listas.delete(archivo); // queda la versión quieta; se reintenta otro día
    }
  },

  // Se baja una sola vez por aparato: después sale de la caché del navegador.
  async original(archivo, comentarioId) {
    const caja = await caches.open("familia-imagenes");
    let resp = await caja.match(`original/${archivo}`);
    if (!resp) {
      const { imagen } = await Api.pedir("traerImagen", { comentarioId });
      resp = await fetch(imagen);
      await caja.put(`original/${archivo}`, resp.clone()).catch(() => {}); // sin lugar: no importa
    }
    return URL.createObjectURL(await resp.blob());
  },

  // ---------- Elegir ----------

  // Los GIF y WebP van tal cual, porque achicarlos les saca el movimiento. Los
  // PNG se achican sin perder la transparencia. Las demás, como cualquier foto.
  async preparar(archivo) {
    if (!archivo.type.startsWith("image/")) throw new Error("Elegí una imagen o un GIF.");
    if (/^image\/(gif|webp)$/.test(archivo.type)) {
      if (archivo.size > 5 * 1024 * 1024) throw new Error("Ese GIF es muy pesado (máximo 5 MB). Probá con uno más corto.");
      return { fileBase64: await Api.archivoABase64(archivo), fileName: archivo.name, mimeType: archivo.type };
    }
    const l = await Api.prepararArchivo(archivo, archivo.type === "image/png" ? 512 : 1000, archivo.type === "image/png");
    return { fileBase64: l.base64, fileName: l.nombre, mimeType: l.tipo };
  },

  // Las que ya mandó alguien, sin repetir: son "los stickers de la familia".
  usadas() {
    const vistas = new Set();
    return [...Datos.comentarios].reverse().filter((c) => {
      const i = Pegatinas.de(c);
      if (!i?.fileId || vistas.has(i.fileId)) return false;
      return vistas.add(i.fileId);
    }).slice(0, 24);
  },

  montar() {
    document.body.insertAdjacentHTML("beforeend", `
      <dialog id="dialogo-pegatinas" aria-labelledby="t-pegatinas">
        <form>
          <h2 id="t-pegatinas">Sticker, GIF o imagen</h2>
          <p class="nota" id="con-texto"></p>
          <div id="pegatina-elegida" hidden></div>
          <div id="pegatinas">
            <div class="acciones">
              <label class="boton">Elegir GIF o imagen<input type="file" name="archivo" accept="image/*"></label>
              <button type="button" id="btn-foto-comentario">Sacar foto</button>
            </div>
            <section id="de-la-familia"><h3>De la familia</h3><div class="grilla-pegatinas"></div></section>
            <section><h3>Animados</h3><div class="grilla-pegatinas">${Pegatinas.STICKERS.map((s) =>
              `<button type="button" data-sticker="${s}">${Pegatinas.emoji(s)}</button>`).join("")}</div></section>
          </div>
          <div class="acciones">
            <button type="button" class="enlace" data-cerrar>Cancelar</button>
            <button type="submit" class="principal" hidden>Enviar</button>
          </div>
        </form>
      </dialog>`);
    const dialogo = document.getElementById("dialogo-pegatinas");
    const form = dialogo.querySelector("form");
    const enviarBoton = form.querySelector("[type=submit]");
    const elegida = document.getElementById("pegatina-elegida");
    let archivo = null;

    const mostrar = (nuevo) => {
      elegida.querySelectorAll("img").forEach((i) => URL.revokeObjectURL(i.src));
      archivo = nuevo;
      elegida.replaceChildren();
      if (nuevo) {
        const img = new Image();
        img.src = URL.createObjectURL(nuevo);
        img.alt = "Imagen elegida";
        elegida.append(img);
      }
      elegida.hidden = enviarBoton.hidden = !nuevo;
      document.getElementById("pegatinas").hidden = Boolean(nuevo);
    };

    const mandar = async (boton, espera, armar) => {
      const { postId, input } = Pegatinas.destino;
      const ok = await Util.conEspera(boton, espera, async () =>
        Datos.enviar("comentar", { postId, texto: input?.value.trim() || "", ...(await armar()) }));
      if (!ok) return;
      // El muro se redibujó: el campo de texto puede ser otro.
      const actual = [...document.querySelectorAll(".postal")].find((p) => p.dataset.id === postId)?.querySelector(".comentar input");
      if (input && actual) actual.value = "";
      dialogo.close();
    };

    // input: el campo del comentario, si lo que ya escribió va junto.
    Pegatinas.abrir = (postId, input = null) => {
      Pegatinas.destino = { postId, input };
      const texto = input?.value.trim();
      document.getElementById("con-texto").textContent = texto ? `Va junto con tu comentario: “${Novedades.cita(texto)}”` : "";
      const usadas = Pegatinas.usadas();
      document.getElementById("de-la-familia").hidden = !usadas.length;
      document.querySelector("#de-la-familia div").innerHTML = usadas.map((c) =>
        `<button type="button" data-reusar="${Util.esc(c.id)}" aria-label="Mandar esta imagen"><img src="${Util.url(Pegatinas.de(c).driveUrl.replace(/sz=w\d+/, "sz=w200"))}" alt="" loading="lazy"></button>`).join("");
      mostrar(null);
      dialogo.showModal();
    };

    dialogo.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sticker], [data-reusar]");
      if (b) mandar(b, "…", () => (b.dataset.sticker ? { sticker: b.dataset.sticker } : { reusar: b.dataset.reusar }));
    });
    form.archivo.onchange = () => {
      if (form.archivo.files[0]) mostrar(form.archivo.files[0]);
      form.archivo.value = "";
    };
    document.getElementById("btn-foto-comentario").onclick = () => Camara.sacar(mostrar);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (archivo) mandar(enviarBoton, "Enviando...", () => Pegatinas.preparar(archivo));
    };
  }
};
// Antes que marco.js, que es el que les pone a los diálogos cómo cerrarse.
Pegatinas.montar();
