// "¿Qué es?": busca una palabra o un concepto en Wikipedia sin salir de la app.
// Sirve para entender lo que publicó otro, y para publicar algo ya explicado.
const Explicar = {
  de(p) {
    try { return p.explicacion ? JSON.parse(p.explicacion) : null; } catch { return null; }
  },

  html(e, extra = "") {
    const link = Util.url(e.link);
    const imagen = e.imagen && Util.url(e.imagen);
    return `<div class="explicacion">
      ${imagen ? `<img src="${imagen}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <div><strong>${Util.esc(e.titulo)}</strong><p>${Util.esc(e.texto)}</p>
        ${link ? `<a href="${link}" target="_blank" rel="noopener">Más en Wikipedia</a>` : ""}${extra}</div></div>`;
  },

  // "smutie 8!!" → "smutie". Si es un texto largo no se adivina qué palabra es.
  sugerir(texto) {
    const limpio = String(texto).replace(/[^\p{L}\s'-]/gu, " ").replace(/\s+/g, " ").trim();
    return limpio.split(" ").length <= 4 ? limpio : "";
  },

  async preguntar(parametros) {
    const r = await Api.traer("https://es.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", format: "json", formatversion: 2, origin: "*", ...parametros }));
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).query || {};
  },

  async articulos(texto) {
    const { pages = [] } = await Explicar.preguntar({
      generator: "search", gsrsearch: texto, gsrlimit: 6,
      prop: "extracts|pageimages|info|pageprops", ppprop: "disambiguation",
      exintro: 1, explaintext: 1, exsentences: 2, exlimit: "max",
      piprop: "thumbnail", pithumbsize: 200, pilimit: "max", inprop: "url"
    });
    return pages
      // Las páginas de "puede referirse a..." no explican nada.
      .filter((p) => p.extract && !p.pageprops)
      .sort((a, b) => a.index - b.index)
      .map((p) => ({ titulo: p.title, texto: p.extract.trim(), link: p.fullurl, imagen: p.thumbnail?.source || "" }));
  },

  // Si no encuentra nada, prueba con la corrección que propone Wikipedia.
  async buscar(texto) {
    const directos = await Explicar.articulos(texto);
    if (directos.length) return { lista: directos, corregido: "" };
    const { searchinfo } = await Explicar.preguntar({ list: "search", srsearch: texto, srinfo: "suggestion", srlimit: 1 });
    const corregido = searchinfo?.suggestion || "";
    return { lista: corregido ? await Explicar.articulos(corregido) : [], corregido };
  },

  montar() {
    document.body.insertAdjacentHTML("beforeend", `
      <dialog id="dialogo-explicar" aria-labelledby="t-explicar">
        <form>
          <h2 id="t-explicar">¿Qué es?</h2>
          <div class="buscador">
            <input type="search" name="concepto" maxlength="100" placeholder="Una palabra o un concepto" aria-label="Qué querés buscar" autocomplete="off">
            <button type="submit">Buscar</button>
          </div>
          <div id="explicaciones" aria-live="polite"></div>
          <div class="acciones"><button type="button" class="enlace" data-cerrar>Cerrar</button></div>
        </form>
      </dialog>`);
    const dialogo = document.getElementById("dialogo-explicar");
    const form = dialogo.querySelector("form");
    const cont = document.getElementById("explicaciones");
    let lista = [];
    let accion = null; // { texto, hacer }: qué se puede hacer con un resultado
    let pedido = 0;    // para ignorar respuestas de búsquedas viejas

    const buscar = async () => {
      const texto = form.concepto.value.trim();
      const este = ++pedido;
      lista = [];
      if (!texto) return cont.replaceChildren();
      cont.innerHTML = `<p class="nota">Buscando...</p>`;
      // Google entiende mejor lo que está escrito como suena.
      const google = (t) => `<p class="nota">${t} <a href="https://www.google.com/search?hl=es&q=${encodeURIComponent(`qué es ${texto}`)}" target="_blank" rel="noopener">Buscarlo en Google</a></p>`;
      try {
        const r = await Explicar.buscar(texto);
        if (este !== pedido) return;
        lista = r.lista;
        cont.innerHTML = (r.corregido && lista.length ? `<p class="nota">Resultados para “${Util.esc(r.corregido)}”.</p>` : "") +
          lista.map((e, i) => Explicar.html(e, accion ? `<button type="button" class="enlace" data-usar="${i}">${accion.texto}</button>` : "")).join("") +
          google(lista.length ? "¿No es ninguno?" : "No encontramos eso en Wikipedia. Fijate cómo se escribe, o probá afuera:");
      } catch {
        if (este === pedido) cont.innerHTML = google("Wikipedia no responde.");
      }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      buscar();
    };
    cont.onclick = async (e) => {
      const boton = e.target.closest("[data-usar]");
      if (!boton) return;
      if (await accion.hacer(lista[boton.dataset.usar], boton)) dialogo.close();
    };

    Explicar.abrir = (texto, nueva = null) => {
      accion = nueva;
      form.concepto.value = Explicar.sugerir(texto);
      dialogo.showModal();
      buscar();
    };
  }
};
// Antes que marco.js, que es el que les pone a los diálogos cómo cerrarse.
Explicar.montar();
