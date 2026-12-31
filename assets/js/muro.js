// Las publicaciones: se usan en la home (todas) y en el perfil (de una persona).
const Muro = {
  EMOJIS: ["❤️", "😂", "😮", "👏", "🥹"],

  // Un sticker con la punta despegada y un "+".
  ICONO: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5l8-8h-5a3 3 0 0 0-3 3v5M9 7v5M6.5 9.5h5"/></svg>`,

  // ---------- El muro: fotos y notas sueltas ----------

  // Cada pieza se toca y se abre entera. Las que no cambiaron no se rehacen, para
  // que las fotos no parpadeen.
  mosaico(cont, posts, textoVacio) {
    const ancho = cont.clientWidth || innerWidth;
    const columnas = Array.from({ length: posts.length < 2 ? 1 : ancho < 690 ? 2 : 3 }, () => []);
    const altos = columnas.map(() => 0);
    const previas = new Map([...cont.querySelectorAll(".pieza")].map((el) => [el.dataset.post, el]));
    posts.forEach((p) => {
      const html = Muro.pieza(p);
      let el = previas.get(p.id);
      if (el?.htmlPrevio !== html) {
        const molde = document.createElement("template");
        molde.innerHTML = html;
        el = molde.content.firstElementChild;
        el.htmlPrevio = html;
      }
      // Cada una va a la columna que venga más corta.
      const c = altos.indexOf(Math.min(...altos));
      columnas[c].push(el);
      altos[c] += (p.driveUrl ? 1.2 : 0.7);
    });

    if (!posts.length) {
      cont.innerHTML = `<p class="vacio">${Util.esc(textoVacio)}</p>`;
    } else {
      if (cont.querySelectorAll(":scope > .columna").length !== columnas.length) {
        cont.innerHTML = `<div class="columna"></div>`.repeat(columnas.length);
      }
      columnas.forEach((els, i) => {
        const col = cont.children[i];
        if (els.length !== col.children.length || els.some((el, n) => col.children[n] !== el)) col.replaceChildren(...els);
      });
    }
    Muro.actualizarFechas();
    Musica.pintar();
    Muro.pintarAbierta();
    Muro.redibujar = () => Muro.mosaico(cont, posts, textoVacio);
  },

  pieza(p) {
    const cancion = Musica.de(p);
    const nombres = Util.esc(Muro.nombres(p));
    const autores = Novedades.autores(p).map(Datos.persona);
    // Una canción sola se muestra con la tapa del disco.
    const src = p.driveUrl ? Util.url(p.driveUrl.replace(/sz=w\d+/, "sz=w600"))
      : cancion && !p.descripcion ? Musica.tapa(cancion, 600) : "";
    const dicho = p.descripcion || p.titulo || Explicar.de(p)?.titulo || "";
    const mas = Util.fotos(p).length - 1;
    const reacciones = Datos.reacciones.filter((r) => r.postId === p.id);
    const comentarios = Datos.comentarios.filter((c) => c.postId === p.id);
    const charla = [reacciones.length && `${reacciones.length} reacciones`, comentarios.length && `${comentarios.length} comentarios`].filter(Boolean).join(" y ");
    // Siempre la misma inclinación para la misma publicación, y el mismo color de
    // nota para la misma persona.
    const giro = [-1, 0.7, 1, -0.6, 0.4][[...String(p.id)].reduce((n, l) => n + l.charCodeAt(0), 0) % 5];
    const color = Math.max(0, Datos.semilla.findIndex((f) => f.id === p.familiarId)) % 8;
    return `<button class="pieza color-${color}" data-post="${Util.esc(p.id)}" style="rotate: ${giro}deg" aria-label="Abrir la publicación de ${nombres}${p.ciudad ? `. ${Util.esc(Muro.desde(p))}` : ""}${cancion ? `. Suena ${Util.esc(cancion.nombre)}` : ""}${charla ? `. ${charla}` : ""}">
      <span class="hoja">
        ${src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : ""}
        <span class="de-quien">${Util.avatar(autores[0])}<strong>${Util.esc(autores[0].nombre)}${autores.length > 1 ? ` +${autores.length - 1}` : ""}</strong></span>
        ${p.tipo === "video" ? `<i>▶</i>` : ""}${mas > 0 ? `<b class="mas-fotos">+${mas}</b>` : ""}
        <span class="pie">
          ${dicho !== "" ? `<span class="dicho">${Util.esc(dicho)}</span>` : ""}
          ${cancion ? `<span class="tema" data-tocar="${Util.esc(cancion.audio)}"><i></i><span>${Util.esc(cancion.nombre)}</span></span>` : ""}
          <span class="firma"><time data-hace datetime="${Util.esc(p.fecha)}"></time>${charla ? `<span class="cuentas">${reacciones.length ? `<span>${[...new Set(reacciones.map((r) => Util.esc(r.emoji)))].slice(0, 3).join("")} ${reacciones.length}</span>` : ""}${comentarios.length ? `<span>💬 ${comentarios.length}</span>` : ""}</span>` : ""}</span>
        </span>
      </span>
      ${p.ciudad ? `<span class="matasellos">${p.zonaHoraria ? `<strong>${Reloj.formatoHora(Muro.horaDe(p))}</strong>` : ""}<span>${Util.esc(p.pais || p.ciudad)}</span></span>` : ""}
      ${Muro.globos(reacciones, comentarios)}
    </button>`;
  },

  // Lo que dijo la familia, para mostrar en un globo. Primero, lo último.
  globos(reacciones, comentarios) {
    const globo = (id, contenido) => {
      const f = Datos.persona(id);
      return `<span class="globo">${Util.avatar(f, "chico")}<span><strong>${Util.esc(f.nombre)}</strong> ${contenido}</span></span>`;
    };
    return [
      ...comentarios.slice(-4).reverse().map((c) => globo(c.familiarId, `${Util.esc(c.texto)}${Pegatinas.chiquita(c)}`)),
      ...reacciones.slice(-4).reverse().map((r) => globo(r.familiarId, `<span class="emoji">${Util.esc(r.emoji)}</span>`))
    ].join("");
  },

  // Un solo globo por vez en toda la pantalla: aparece, se deja leer y se va. Le
  // toca a la pieza que hace más que no habla, entre las que se están viendo.
  turnarGlobos() {
    const actual = document.querySelector(".globo.visible");
    if (actual?.closest(".pieza").matches(":hover, :focus-visible")) return; // lo está leyendo
    actual?.classList.remove("visible");
    if (document.hidden || document.querySelector("dialog[open]") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tapado = innerWidth > 900 ? 0 : 150; // el menú de abajo, y lugar para el globo
    const toca = [...document.querySelectorAll(".pieza:has(.globo)")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && r.top > 0 && r.bottom < innerHeight - tapado;
    }).sort((a, b) => (a.hablo || 0) - (b.hablo || 0))[0];
    if (!toca) return;
    const globos = toca.querySelectorAll(".globo");
    toca.turno = ((toca.turno ?? -1) + 1) % globos.length;
    toca.hablo = Date.now();
    globos[toca.turno].classList.add("visible");
    setTimeout(() => {
      if (!toca.matches(":hover, :focus-visible")) globos[toca.turno].classList.remove("visible");
    }, 5000);
  },

  // Al reaccionar, el emoji sale volando.
  festejar(boton) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, top, width } = boton.getBoundingClientRect();
    for (let i = 0; i < 7; i++) {
      const e = document.createElement("span");
      e.className = "volador";
      e.setAttribute("aria-hidden", "true");
      e.textContent = boton.dataset.emoji;
      e.style.cssText = `left: ${left + width / 2 - 14}px; top: ${top - 8}px; --x: ${(i - 3) * 24}px; --y: ${-110 - (i * 37) % 90}px; animation-delay: ${i * 45}ms`;
      e.onanimationend = () => e.remove();
      document.getElementById("dialogo-post").append(e);
    }
  },

  // ---------- Una publicación abierta ----------

  abrir(postId) {
    const dialogo = document.getElementById("dialogo-post");
    Muro.abierta = postId;
    Muro.pintarAbierta();
    if (!dialogo.open) dialogo.showModal();
    dialogo.scrollTop = 0;
  },

  pintarAbierta() {
    if (!Muro.abierta) return;
    const p = Datos.posts.find((x) => x.id === Muro.abierta);
    if (p) Muro.dibujar(document.getElementById("post-abierto"), [p], "");
    else document.getElementById("dialogo-post").close(); // la borraron
  },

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

  // La hora que era allá, donde se publicó.
  horaDe: (p) => luxon.DateTime.fromISO(p.fecha).setZone(p.zonaHoraria || Reloj.local()).setLocale("es"),
  desde: (p) => `Desde ${Util.lugar(p)}${p.zonaHoraria ? `, a las ${Reloj.formatoHora(Muro.horaDe(p))} de allá` : ""}`,

  // El matasellos: desde dónde y a qué hora LOCAL se publicó.
  sello(p) {
    if (!p.ciudad) return "";
    const dt = Muro.horaDe(p);
    const corto = (t) => Util.esc(String(t).toUpperCase().slice(0, 18));
    const arriba = `arco-a-${Util.esc(p.id)}`;
    const abajo = `arco-b-${Util.esc(p.id)}`;
    const descripcion = Muro.desde(p);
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
      if (boton.dataset.accion === "reaccionar" && boton.getAttribute("aria-pressed") === "false") Muro.festejar(boton);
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

Muro.escuchar(document.getElementById("post-abierto"));
document.addEventListener("click", (e) => {
  const pieza = e.target.closest(".pieza");
  // El nombre de la canción es su propio botón: la hace sonar sin abrir nada.
  if (!pieza || e.target.closest("[data-tocar]")) return;
  Muro.abrir(pieza.dataset.post);
  // Al tocar la foto, su canción arranca sola.
  const audio = pieza.querySelector("[data-tocar]")?.dataset.tocar;
  if (audio && !Musica.suena(audio)) Musica.tocar(audio);
});
document.getElementById("dialogo-post").addEventListener("close", () => {
  Muro.abierta = null;
  Musica.audio.pause();
  document.getElementById("post-abierto").replaceChildren(); // corta también el video
});
// Al girar el celular o agrandar la ventana entran más (o menos) columnas.
addEventListener("resize", () => {
  clearTimeout(Muro.espera);
  Muro.espera = setTimeout(() => Muro.redibujar?.(), 300);
});
setInterval(Muro.turnarGlobos, 7000);
