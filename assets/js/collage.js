// En el celular el fondo casi no se ve, así que las publicaciones del día
// arman un collage arriba de todo. Se toca una y baja hasta ella.
const Collage = {
  JUNTAS: 6,

  dibujar() {
    const caja = document.getElementById("hoy");
    const sirven = Datos.posts.filter((p) => p.driveUrl || p.descripcion || Musica.de(p) || Explicar.de(p));
    // "Hoy" no empieza a la misma hora en Argentina que en Australia: se toman
    // las últimas 24 horas. Si no hubo nada, lo último que haya.
    const deHoy = sirven.filter((p) => Date.now() - new Date(p.fecha) < 24 * 3600 * 1000);
    const posts = deHoy.length ? deHoy : sirven.slice(0, 4);
    caja.hidden = !posts.length;

    const visibles = Collage.todas ? posts : posts.slice(0, Collage.JUNTAS);
    // Cada una va a la columna que venga más corta.
    const columnas = visibles.length === 1 ? [[]] : [[], []];
    const altos = columnas.map(() => 0);
    visibles.forEach((p, i) => {
      const c = altos.indexOf(Math.min(...altos));
      columnas[c].push(Collage.pieza(p, i));
      altos[c] += p.driveUrl ? 1.2 : 0.7;
    });
    const html = `
      <div class="titulo-pagina">
        <h2>${deHoy.length ? "Hoy en la familia" : "Lo último de la familia"}</h2>
        <button class="principal" data-publicar>Publicar</button>
      </div>
      <div class="piezas">${columnas.map((c) => `<div>${c.join("")}</div>`).join("")}</div>
      ${posts.length > visibles.length ? `<button data-todas>Ver las ${posts.length} de hoy</button>` : ""}`;
    if (html !== Collage.previo) caja.innerHTML = Collage.previo = html;
  },

  pieza(p, i) {
    const autor = Datos.persona(p.familiarId);
    const nombres = Muro.nombres(p);
    const giro = [-1.6, 1.2, 1.5, -1.1][i % 4];
    const cancion = Musica.de(p);
    // Una canción sola se muestra con la tapa del disco.
    const src = p.driveUrl ? Util.url(p.driveUrl.replace(/sz=w\d+/, "sz=w600"))
      : cancion && !p.descripcion ? Musica.tapa(cancion, 600) : "";
    const mas = Util.fotos(p).length - 1;
    const pie = `<span class="pie">${Util.avatar(autor, "chico")}<span>${Util.esc(nombres)}${cancion ? ` <span aria-label="con música">♪</span>` : ""}</span></span>`;
    return src
      ? `<button class="pieza" data-post="${Util.esc(p.id)}" style="rotate: ${giro}deg" aria-label="Ver la publicación de ${Util.esc(nombres)}">
          <img src="${src}" alt="" loading="lazy" onerror="this.closest('.pieza').remove()">${p.tipo === "video" ? `<i>▶</i>` : ""}${mas > 0 ? `<b aria-label="y ${mas} más">+${mas}</b>` : ""}${pie}</button>`
      : `<button class="pieza nota-dia cielo ${Sol.cielo(autor)}" data-post="${Util.esc(p.id)}" style="rotate: ${giro}deg">
          <span class="dicho">${Util.esc(p.descripcion || Explicar.de(p)?.titulo)}</span>${pie}</button>`;
  },

  escuchar() {
    document.getElementById("hoy").onclick = (e) => {
      const pieza = e.target.closest("[data-post]");
      if (pieza) return Avisos.ir(pieza.dataset.post);
      if (e.target.closest("[data-publicar]")) {
        // El formulario quedó más abajo del collage: este botón lleva directo.
        const formulario = document.getElementById("form-publicar");
        formulario.scrollIntoView({ block: "center" });
        return formulario.descripcion.focus({ preventScroll: true });
      }
      if (!e.target.closest("[data-todas]")) return;
      Collage.todas = true;
      Collage.dibujar();
    };
  }
};
