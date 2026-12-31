// Lo que comparten todas las páginas: la entrada, el encabezado, el menú, el
// visor de fotos y los avisos. Está una sola vez acá en vez de copiado en cada
// HTML. Se carga antes que los demás archivos, porque ellos buscan estos elementos.
const Marco = {
  SECCIONES: [
    // En el celular, Muro y Ahora (el mapa y las horas) son dos vistas de la home.
    ["muro", "index.html", "Muro", '<path d="M4 11l8-7 8 7v9H4z"/>'],
    ["horas", "index.html#ver-horas", "Ahora", '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    ["resenas", "resenas.html", "Reseñas", '<path d="M12 4l2.5 5.2 5.5.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.5-.8z"/>'],
    ["viajes", "viajes.html", "Viajes", '<path d="M12 21c5-6 7-9 7-12a7 7 0 0 0-14 0c0 3 2 6 7 12z"/><circle cx="12" cy="9" r="2"/>']
  ],

  montar() {
    const actual = document.body.dataset.pagina;
    const icono = (dibujo) => `<svg viewBox="0 0 24 24" aria-hidden="true">${dibujo}</svg>`;
    const enlace = ([id, href, texto, dibujo]) =>
      `<a href="${href}" data-vista="${id}" ${id === actual ? 'aria-current="page"' : ""}>${icono(dibujo)}${texto}</a>`;
    const pestanas = Marco.SECCIONES.map(enlace);
    pestanas.splice(2, 0, `<a href="index.html#publicar" data-publicar aria-label="Publicar"><b>${icono('<path d="M12 5v14M5 12h14"/>')}</b></a>`);

    document.body.insertAdjacentHTML("afterbegin", `
      <div id="fondo" aria-hidden="true"></div>
      <section id="entrada">
        <form>
          <h1>Familia Sedienta</h1>
          <fieldset>
            <legend>¿Quién sos?</legend>
            <div class="quienes"></div>
          </fieldset>
          <label id="campo-clave" hidden>Clave de la familia
            <input type="password" name="clave" autocomplete="current-password">
          </label>
          <p class="error-form" role="alert"></p>
          <button class="principal">Entrar</button>
        </form>
      </section>`);

    document.getElementById("app").insertAdjacentHTML("afterbegin", `
      <header class="barra">
        <a class="marca" href="index.html">Familia Sedienta</a>
        <nav class="menu" aria-label="Secciones">
          ${Marco.SECCIONES.filter(([id]) => id !== "horas").map(enlace).join("")}
        </nav>
        <button id="btn-tema" class="redondo" aria-label="Cambiar entre modo claro y oscuro" title="Modo claro u oscuro">
          ${icono('<path class="luna" d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z"/><path class="sol" d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/>')}
        </button>
        <button id="btn-avisos" class="redondo" aria-label="Novedades">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20a2 2 0 0 0 4 0"/></svg><b></b>
        </button>
        <a id="mi-perfil" href="#"></a>
        <button class="enlace" id="btn-salir">Salir</button>
      </header>
      <p id="aviso-viejo" class="aviso">Falta actualizar el script de Google: hasta entonces, algunas funciones no están disponibles. Los pasos están en SETUP.md.</p>`);

    document.body.insertAdjacentHTML("beforeend", `
      <nav id="pestanas" aria-label="Secciones">${pestanas.join("")}</nav>
      <dialog id="dialogo-post" aria-label="Publicación">
        <div class="cierre"><button class="redondo" data-cerrar aria-label="Cerrar">×</button></div>
        <div id="post-abierto"></div>
      </dialog>
      <dialog id="visor" aria-label="Foto ampliada"><img src="data:," alt="">
        <div><button data-paso="-1">Anterior</button><button data-cerrar>Cerrar</button><button data-paso="1">Siguiente</button></div></dialog>
      <dialog id="dialogo-avisos" aria-labelledby="t-avisos">
        <h2 id="t-avisos">Novedades</h2>
        <ul id="lista-avisos"></ul>
        <p class="nota" id="nota-permiso" hidden></p>
        <label id="con-todo"><input type="checkbox"> Avisarme también cuando alguien publica</label>
        <div class="acciones"><button id="btn-permiso" hidden></button><button class="enlace" data-cerrar>Cerrar</button></div>
      </dialog>
      <div id="avisos" role="status" popover="manual"></div>`);

    document.getElementById("btn-tema").onclick = Tema.cambiar;
    document.getElementById("btn-salir").onclick = async () => {
      if (!confirm("¿Salir en este aparato?")) return;
      // Que no le sigan llegando mis avisos a quien use este aparato después.
      await Promise.race([Avisos.olvidar().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
      Sesion.salir();
    };

    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("click", (e) => {
        if (e.target === d || e.target.closest("[data-cerrar]")) d.close();
      });
    });

    // Cualquier foto con data-accion="ampliar", esté en la página que esté.
    document.addEventListener("click", (e) => {
      const boton = e.target.closest("[data-accion=ampliar]");
      if (!boton?.querySelector("img")) return;
      const grupo = boton.closest("[data-fotos]");
      Marco.fotos = grupo ? [...grupo.querySelectorAll("img")] : [boton.querySelector("img")];
      Marco.verFoto(Marco.fotos.indexOf(boton.querySelector("img")));
      document.getElementById("visor").showModal();
    });
    const visor = document.getElementById("visor");
    visor.addEventListener("click", (e) => {
      const paso = e.target.closest("[data-paso]");
      if (paso) Marco.verFoto(Marco.foto + +paso.dataset.paso);
    });
    visor.addEventListener("keydown", (e) => {
      const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (paso) Marco.verFoto(Marco.foto + paso);
    });
    let desde = null;
    visor.addEventListener("touchstart", (e) => { desde = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    visor.addEventListener("touchend", (e) => {
      const corrido = desde === null ? 0 : e.changedTouches[0].clientX - desde;
      if (Math.abs(corrido) > 50) Marco.verFoto(Marco.foto + (corrido < 0 ? 1 : -1));
    });
  },

  // Muestra una de las fotos del grupo en el visor.
  verFoto(n) {
    if (!Marco.fotos[n]) return;
    Marco.foto = n;
    const grande = document.querySelector("#visor img");
    grande.src = Marco.fotos[n].src.replace(/sz=w\d+/, "sz=w2000");
    grande.alt = Marco.fotos[n].alt;
    document.querySelectorAll("#visor [data-paso]").forEach((b) => {
      b.hidden = Marco.fotos.length < 2;
      b.disabled = !Marco.fotos[n + +b.dataset.paso];
    });
  },

  dibujar() {
    Fondo.dibujar();
    const yo = Datos.yo();
    document.body.classList.toggle("backend-viejo", Api.backendViejo);
    document.body.classList.toggle("sin-resenas", !Datos.conResenas);
    document.body.classList.toggle("sin-etiquetas", !Datos.clavePush);
    document.body.classList.toggle("sin-musica", !Datos.conMusica);
    document.body.classList.toggle("sin-varias", !Datos.conVariasFotos);
    document.body.classList.toggle("sin-pegatinas", !Datos.conPegatinas);
    document.body.classList.toggle("sin-explicaciones", !Datos.conExplicaciones);
    const perfil = document.getElementById("mi-perfil");
    perfil.innerHTML = `${Util.avatar(yo)}<span>${Util.esc(yo.nombre)}</span>`;
    perfil.href = `perfil.html?id=${encodeURIComponent(yo.id)}`;
    perfil.setAttribute("aria-label", `Mi perfil: ${yo.nombre}`);
    Avisos.dibujar();
  }
};
Marco.montar();
