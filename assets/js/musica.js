// Canciones en las publicaciones. Vienen del catálogo de Apple Music, que da
// gratis y sin cuenta un fragmento de 30 segundos de cada tema. En la planilla se
// guardan solo el nombre y las direcciones: el sonido lo manda Apple.
const Musica = {
  audio: new Audio(), // uno solo para toda la página: nunca suenan dos a la vez

  de(p) {
    try { return p.cancion ? JSON.parse(p.cancion) : null; } catch { return null; }
  },

  tapa: (c, lado) => Util.url(String(c.tapa).replace(/\/\d+x\d+bb/, `/${lado}x${lado}bb`)),

  // La tirita con la tapa, el botón de play y el nombre.
  html(c, extra = "") {
    return `<div class="cancion">
      <button type="button" data-tocar="${Util.esc(c.audio)}" aria-label="Escuchar ${Util.esc(c.nombre)}">
        <img src="${Musica.tapa(c, 200)}" alt="" loading="lazy" onerror="this.remove()"><i aria-hidden="true"></i></button>
      <span><strong>${Util.esc(c.nombre)}</strong>${Util.esc(c.artista)}
        ${extra || (Util.url(c.link) ? `<a href="${Util.url(c.link)}" target="_blank" rel="noopener">Entera en Apple Music</a>` : "")}</span>
    </div>`;
  },

  // Desde qué segundo suena. Se guarda al final de la dirección ("...m4a#t=12"),
  // que es la forma estándar de decirle a un navegador dónde empezar.
  desde: (direccion) => +(/#t=(\d+)$/.exec(direccion)?.[1] || 0),
  desdeEl: (direccion, segundo) => direccion.replace(/#.*$/, "") + (segundo ? `#t=${segundo}` : ""),

  suena: (direccion) => !Musica.audio.paused && Musica.audio.dataset.cual === direccion,

  async tocar(direccion) {
    const a = Musica.audio;
    if (a.dataset.cual === direccion && !a.paused) return a.pause();
    if (a.dataset.cual !== direccion) {
      a.dataset.cual = direccion;
      a.src = direccion;
    }
    try {
      await a.play();
    } catch (err) {
      // "AbortError" es que tocó otra antes de que ésta arrancara: no es un error.
      if (err.name !== "AbortError") Util.avisar("No se pudo reproducir esa canción.", true);
    }
  },

  // Marca cuál está sonando. Se llama también al redibujar el muro.
  pintar() {
    const a = Musica.audio;
    document.querySelectorAll("[data-tocar]").forEach((b) =>
      b.classList.toggle("sonando", !a.paused && b.dataset.tocar === a.dataset.cual));
  },

  // Directo a Apple; si el navegador no puede (en algunos iPhone pasa), se lo
  // pide al script de Google.
  async buscar(texto) {
    try {
      const r = await Api.traer(`https://itunes.apple.com/search?media=music&entity=song&limit=15&country=AR&term=${encodeURIComponent(texto)}`);
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).results
        .filter((t) => t.previewUrl)
        .map((t) => ({ nombre: t.trackName, artista: t.artistName, tapa: t.artworkUrl100, audio: t.previewUrl, link: t.trackViewUrl }));
    } catch {
      return (await Api.pedir("buscarCancion", { texto })).canciones;
    }
  },

  // El diálogo para elegir. Llama a alElegir con la canción.
  configurar(alElegir) {
    const dialogo = document.getElementById("dialogo-musica");
    const form = dialogo.querySelector("form");
    const lista = document.getElementById("canciones");
    let ultima = ""; // para ignorar respuestas de búsquedas viejas
    let encontradas = [];

    const buscar = async () => {
      const texto = form.busqueda.value.trim();
      if (texto.length < 2 || texto === ultima) return;
      ultima = texto;
      lista.innerHTML = `<p class="nota">Buscando...</p>`;
      try {
        const r = await Musica.buscar(texto);
        if (ultima !== texto) return;
        encontradas = r;
        lista.innerHTML = r.map((c, i) => Musica.html(c, `<button type="button" class="enlace" data-elegir="${i}">Elegir</button>`)).join("") ||
          `<p class="nota">No encontramos esa canción. Probá con el nombre y el artista.</p>`;
        Musica.pintar();
      } catch {
        if (ultima !== texto) return;
        ultima = ""; // que se pueda reintentar
        lista.innerHTML = `<p class="nota">No se pudo buscar. Probá de nuevo en un minuto.</p>`;
      }
    };
    // Busca solo cuando deja de escribir: Apple admite pocas búsquedas por minuto.
    let espera;
    form.busqueda.oninput = () => {
      clearTimeout(espera);
      espera = setTimeout(buscar, 700);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      clearTimeout(espera);
      buscar();
    };
    lista.onclick = (e) => {
      const boton = e.target.closest("[data-elegir]");
      if (!boton) return;
      alElegir(encontradas[boton.dataset.elegir]);
      dialogo.close();
    };
    dialogo.addEventListener("close", () => Musica.audio.pause());
    document.getElementById("btn-musica").onclick = () => dialogo.showModal();
  }
};

// Por si el navegador no hace caso a la dirección. Y al terminar se olvida cuál
// era, para que la próxima vez arranque de nuevo en el segundo elegido.
Musica.audio.addEventListener("loadedmetadata", () => {
  const segundo = Musica.desde(Musica.audio.dataset.cual);
  if (Musica.audio.currentTime < segundo) Musica.audio.currentTime = segundo;
});
Musica.audio.addEventListener("ended", () => { Musica.audio.dataset.cual = ""; });
["play", "pause", "ended"].forEach((e) => Musica.audio.addEventListener(e, Musica.pintar));
document.addEventListener("click", (e) => {
  const boton = e.target.closest("[data-tocar]");
  if (boton) Musica.tocar(boton.dataset.tocar);
});
