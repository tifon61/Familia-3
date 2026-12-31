// Las publicaciones: se usan en la home (todas) y en el perfil (de una persona).
const Muro = {
  EMOJIS: ["❤️", "😂", "😮", "👏", "🥹"],

  // Un sticker con la punta despegada y un "+".
  ICONO: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5l8-8h-5a3 3 0 0 0-3 3v5M9 7v5M6.5 9.5h5"/></svg>`,

  // Solo reemplaza las publicaciones que cambiaron. Si se redibujara todo, se
  // cortaría el video que alguien está mirando o el comentario a medio escribir.
  // (Es la misma idea, en chiquito, que usa React.)
  dibujar(cont, posts, textoVacio) {
    const actuales = new Map([...cont.querySelectorAll(".postal")].map((el) => [el.dataset.id, el]));
    cont.querySelector(".vacio")?.remove();
    if (!posts.length) cont.innerHTML = `<p class="vacio">${Util.esc(textoVacio)}</p>`;

    posts.forEach((p, i) => {
      const html = Muro.html(p);
      let el = actuales.get(p.id);
      actuales.delete(p.id);
      if (!el || el.htmlPrevio !== html) {
        const nuevo = document.createElement("article");
        nuevo.className = "postal";
        nuevo.dataset.id = p.id;
        nuevo.innerHTML = html;
        nuevo.htmlPrevio = html;
        if (el) {
          const antes = el.querySelector(".comentar input");
          const despues = nuevo.querySelector(".comentar input");
          const conFoco = antes && document.activeElement === antes;
          if (antes && despues) despues.value = antes.value;
          const corrido = el.querySelector(".tira")?.scrollLeft;
          el.replaceWith(nuevo);
          if (corrido) nuevo.querySelector(".tira").scrollTo({ left: corrido, behavior: "instant" });
          if (conFoco) despues.focus();
        }
        el = nuevo;
      }
      if (cont.children[i] !== el) cont.insertBefore(el, cont.children[i] || null);
    });
    actuales.forEach((el) => el.remove());
    Muro.actualizarFechas();
    Musica.pintar();
    Pegatinas.animar();
  },

  actualizarFechas() {
    document.querySelectorAll("time[data-hace]").forEach((t) => (t.textContent = Util.hace(t.dateTime)));
  },

  html(p) {
    const autor = Datos.persona(p.familiarId);
    const yo = Sesion.actual.familiarId;
    const cancion = Musica.de(p);
    const explicacion = Explicar.de(p);
    const autores = Novedades.autores(p).map(Datos.persona);
    const comentarios = Datos.comentarios.filter((c) => c.postId === p.id);
    const tiempo = (fecha) => `<time data-hace datetime="${Util.esc(fecha)}"></time>`;

    return `
      <header>
        <div class="autor">
          <span class="caras">${autores.slice(0, 4).map((f) => Util.avatar(f)).join("")}</span>
          <span>${Muro.unir(autores.map((f) => `<a href="perfil.html?id=${encodeURIComponent(f.id)}">${Util.esc(f.nombre)}</a>`))}</span>
        </div>
        ${tiempo(p.fecha)}
        ${p.familiarId === yo && !Api.backendViejo ? `<button class="enlace" data-accion="borrar">Borrar</button>` : ""}
        ${p.familiarId !== yo && Novedades.autores(p).includes(yo) ? `<button class="enlace" data-accion="quitarme">Quitarme</button>` : ""}
        ${p.descripcion !== "" && !Api.backendViejo ? `<button class="enlace" data-accion="que-es">¿Qué es?</button>` : ""}
      </header>
      ${Muro.sello(p)}
      ${p.titulo ? `<p class="texto"><strong>${Util.esc(p.titulo)}</strong></p>` : ""}
      ${p.descripcion !== "" ? `<p class="texto">${Util.esc(p.descripcion)}</p>` : ""}
      ${Muro.media(p, autor)}
      ${cancion ? Musica.html(cancion) : ""}
      ${explicacion ? Explicar.html(explicacion) : ""}
      ${Api.backendViejo ? "" : `
        ${Muro.reacciones(p)}
        ${comentarios.length ? `<ul class="comentarios">${comentarios.map((c) => {
          const f = Datos.persona(c.familiarId);
          return `<li>${Util.avatar(f, "chico")}<div><strong>${Util.esc(f.nombre)}</strong> ${Util.esc(c.texto)}${Pegatinas.html(c, f.nombre)}
            <small>${tiempo(c.fecha)}${c.familiarId === yo ? ` <button class="enlace" data-accion="borrar-comentario" data-comentario="${Util.esc(c.id)}">Borrar</button>` : ""}</small></div></li>`;
        }).join("")}</ul>` : ""}
        <form class="comentar">
          <input name="texto" maxlength="1000" placeholder="Escribí un comentario" aria-label="Comentario para ${Util.esc(autor.nombre)}" autocomplete="off" required>
          <button type="button" class="con-pegatina" data-accion="pegatina-texto" aria-label="Sumar un sticker, GIF o imagen">${Muro.ICONO}</button>
          <button type="submit">Enviar</button>
        </form>`}`;
  },

  // ["Karen", "Paola", "Misa"] → "Karen con Paola y Misa"
  unir([primero, ...resto]) {
    if (!resto.length) return primero;
    const ultimo = resto.pop();
    return `${primero} con ${resto.length ? `${resto.join(", ")} y ` : ""}${ultimo}`;
  },

  nombres: (p) => Muro.unir(Novedades.autores(p).map((id) => Datos.persona(id).nombre)),

  media(p, autor) {
    if (p.tipo === "video" && p.fileId) {
      return `<iframe class="media" title="Video de ${Util.esc(autor.nombre)}" loading="lazy" src="https://drive.google.com/file/d/${encodeURIComponent(p.fileId)}/preview" allowfullscreen></iframe>`;
    }
    const fotos = Util.fotos(p);
    const una = (u, i) => `<button class="media" data-accion="ampliar" aria-label="Ampliar la foto${fotos.length > 1 ? ` ${i + 1} de ${fotos.length}` : ""}"><img src="${Util.url(u)}" alt="Foto de ${Util.esc(autor.nombre)}" loading="lazy"></button>`;
    if (fotos.length < 2) return fotos.map(una).join("");
    // Se desliza con el dedo; en la computadora, con las flechas.
    return `<div class="carrusel">
      <div class="tira" data-fotos>${fotos.map(una).join("")}</div>
      <button class="flecha" data-pasar="-1" aria-label="Foto anterior" hidden>‹</button>
      <button class="flecha" data-pasar="1" aria-label="Foto siguiente">›</button>
      <span class="cuenta" aria-hidden="true">1/${fotos.length}</span></div>`;
  },

  // El matasellos: desde dónde y a qué hora LOCAL se publicó.
  sello(p) {
    if (!p.ciudad) return "";
    const dt = luxon.DateTime.fromISO(p.fecha).setZone(p.zonaHoraria || Reloj.local()).setLocale("es");
    const corto = (t) => Util.esc(String(t).toUpperCase().slice(0, 18));
    const arriba = `arco-a-${Util.esc(p.id)}`;
    const abajo = `arco-b-${Util.esc(p.id)}`;
    const descripcion = `Desde ${Util.lugar(p)}${p.zonaHoraria ? `, a las ${Reloj.formatoHora(dt)} de allá` : ""}`;
    return `
      <svg class="sello" viewBox="0 0 100 100" role="img" aria-label="${Util.esc(descripcion)}">
        <title>${Util.esc(descripcion)}</title>
        <defs>
          <path id="${arriba}" d="M 15 50 A 35 35 0 0 1 85 50"/>
          <path id="${abajo}" d="M 8.500 50 A 41.500 41.500 0 0 0 91.500 50"/>
        </defs>
        <circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="29"/>
        <text><textPath href="#${arriba}" startOffset="50%">${corto(p.ciudad)}</textPath></text>
        <text><textPath href="#${abajo}" startOffset="50%">${corto(p.pais)}</textPath></text>
        ${p.zonaHoraria ? `<text class="hora" x="50" y="52">${Reloj.formatoHora(dt)}</text>` : ""}
        <text x="50" y="${p.zonaHoraria ? 64 : 53}">${Util.esc(dt.toFormat("d LLL").toUpperCase())}</text>
      </svg>`;
  },

  reacciones(p) {
    const todas = Datos.reacciones.filter((r) => r.postId === p.id);
    const mia = todas.find((r) => r.familiarId === Sesion.actual.familiarId)?.emoji;
    return `
      <div class="reacciones">
        ${Muro.EMOJIS.map((e) => {
          const n = todas.filter((r) => r.emoji === e).length;
          return `<button data-accion="reaccionar" data-emoji="${e}" aria-pressed="${e === mia}" aria-label="Reaccionar con ${e}">${e}${n ? `<span>${n}</span>` : ""}</button>`;
        }).join("")}
        <button class="con-pegatina" data-accion="pegatina" aria-label="Reaccionar con un sticker, GIF o imagen">${Muro.ICONO}</button>
        ${todas.length ? `<small>${todas.map((r) => Util.esc(Datos.persona(r.familiarId).nombre)).join(", ")}</small>` : ""}
      </div>`;
  },

  // Un solo "escuchador" en el contenedor atiende los clics de todas las
  // publicaciones, incluso las que aparezcan después (delegación de eventos).
  escuchar(cont) {
    // "scroll" no sube por la página como los clics: por eso el "true".
    cont.addEventListener("scroll", (e) => {
      if (!e.target.classList?.contains("tira")) return;
      const tira = e.target;
      const total = tira.children.length;
      const n = Math.round(tira.scrollLeft / tira.clientWidth);
      tira.parentElement.querySelector(".cuenta").textContent = `${n + 1}/${total}`;
      tira.parentElement.querySelector("[data-pasar='-1']").hidden = n === 0;
      tira.parentElement.querySelector("[data-pasar='1']").hidden = n === total - 1;
    }, true);

    cont.addEventListener("click", async (e) => {
      const flecha = e.target.closest("[data-pasar]");
      if (flecha) {
        const tira = flecha.parentElement.querySelector(".tira");
        tira.scrollBy({ left: flecha.dataset.pasar * tira.clientWidth, behavior: "smooth" });
        return;
      }
      const boton = e.target.closest("[data-accion]");
      if (!boton) return;
      const postId = boton.closest(".postal").dataset.id;

      if (boton.dataset.accion === "que-es") {
        // Quien lo averigua se lo puede contar a los demás en un comentario.
        Explicar.abrir(Datos.posts.find((p) => p.id === postId).descripcion, {
          texto: "Contarlo en un comentario",
          hacer: (x, b) => Util.conEspera(b, "Enviando...", () => Datos.enviar("comentar", { postId, texto: `📖 ${x.titulo}: ${x.texto}` }))
        });
      }
      if (boton.dataset.accion === "pegatina") Pegatinas.abrir(postId);
      if (boton.dataset.accion === "pegatina-texto") Pegatinas.abrir(postId, boton.form.texto);
      if (boton.dataset.accion === "reaccionar") Muro.reaccionar(postId, boton.dataset.emoji);
      if (boton.dataset.accion === "borrar" && confirm("¿Borrar esta publicación para todos?")) {
        await Util.conEspera(boton, "Borrando...", () => Datos.enviar("borrarPublicacion", { postId }));
      }
      if (boton.dataset.accion === "quitarme" && confirm("¿Sacarte de esta publicación? Va a dejar de aparecer en tu perfil.")) {
        await Util.conEspera(boton, "Un momento...", () => Datos.enviar("quitarme", { postId }));
      }
      if (boton.dataset.accion === "borrar-comentario" && confirm("¿Borrar este comentario?")) {
        await Util.conEspera(boton, "Borrando...", () => Datos.enviar("borrarComentario", { comentarioId: boton.dataset.comentario }));
      }
    });

    cont.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = e.target.texto;
      const texto = input.value.trim();
      const postId = e.target.closest(".postal").dataset.id;
      if (!texto) return;
      input.value = "";
      const ok = await Util.conEspera(e.target.querySelector("[type=submit]"), "Enviando...", () => Datos.enviar("comentar", { postId, texto }));
      // Si falló, se devuelve lo escrito para no perderlo.
      if (!ok) input.value = texto;
    });
  },

  // "Interfaz optimista": se pinta al toque y después se confirma con Google.
  async reaccionar(postId, emoji) {
    const antes = Datos.reacciones;
    const familiarId = Sesion.actual.familiarId;
    const esMia = (r) => r.postId === postId && r.familiarId === familiarId;
    const previa = antes.find(esMia);
    Datos.reacciones = antes.filter((r) => !esMia(r));
    if (previa?.emoji !== emoji) Datos.reacciones.push({ postId, familiarId, emoji });
    Datos.alCambiar();
    try {
      await Datos.enviar("reaccionar", { postId, emoji });
    } catch (err) {
      Datos.reacciones = antes;
      Datos.alCambiar();
      Util.avisar(err.message, true);
    }
  }
};
