// Funciones chicas que usan todas las páginas.
const Util = {
  // Todo lo que escribió una persona pasa por acá antes de entrar en el HTML.
  // Sin esto, alguien podría "comentar" <script>...</script> y el navegador
  // de los demás lo ejecutaría (ese ataque se llama XSS).
  esc(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  },

  // Solo deja pasar direcciones web comunes (nada de "javascript:...").
  url(direccion) {
    try {
      const u = new URL(direccion, location.href);
      return /^https?:$/.test(u.protocol) ? Util.esc(u.href) : "";
    } catch {
      return "";
    }
  },

  // "hace 5 min", "ayer"... Intl ya sabe decirlo en español.
  hace(fecha) {
    const segundos = (new Date(fecha) - Date.now()) / 1000;
    if (Number.isNaN(segundos)) return "";
    if (segundos > -60) return "recién";
    const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto", style: "short" });
    for (const [unidad, tamano, limite] of [["minute", 60, 3600], ["hour", 3600, 86400], ["day", 86400, 604800]]) {
      if (-segundos < limite) return rtf.format(Math.ceil(segundos / tamano), unidad);
    }
    return new Date(fecha).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
  },

  avatar(f, clase = "") {
    const inicial = Util.esc((f.nombre || "?").charAt(0));
    const src = Util.url(f.avatar);
    // La inicial queda atrás: si la foto no carga, se ve la letra.
    return `<span class="avatar ${clase}" aria-hidden="true">${inicial}${
      f.avatar && src ? `<img src="${src}" alt="" onerror="this.remove()">` : ""
    }</span>`;
  },

  // Todas las fotos de una publicación, en orden.
  fotos(p) {
    if (!p.driveUrl) return [];
    let otras = [];
    try { otras = p.fotos ? JSON.parse(p.fotos) : []; } catch { /* con la primera alcanza */ }
    return [p.driveUrl, ...otras.map((f) => f.driveUrl)].filter((u) => Util.url(u));
  },

  lugar(x) {
    return [x.ciudad, x.pais].filter(Boolean).join(", ");
  },

  estrellas(n) {
    n = Math.max(0, Math.min(5, Math.round(n) || 0));
    return `<span class="estrellas" role="img" aria-label="${n} de 5 estrellas">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
  },

  // Aviso que aparece abajo unos segundos.
  avisar(texto, esError = false) {
    const caja = document.getElementById("avisos");
    const div = document.createElement("div");
    div.className = "toast" + (esError ? " error" : "");
    div.textContent = texto;
    caja.append(div);
    // Los diálogos tapan todo lo demás; volver a mostrar la caja como
    // "popover" la pone por encima del que esté abierto.
    if (caja.showPopover) {
      if (caja.matches(":popover-open")) caja.hidePopover();
      caja.showPopover();
    }
    setTimeout(() => div.remove(), esError ? 7000 : 3500);
  },

  // Deshabilita el botón mientras se manda algo, para no publicar dos veces.
  async conEspera(boton, texto, tarea) {
    const original = boton.innerHTML;
    boton.disabled = true;
    boton.textContent = texto;
    try {
      return await tarea();
    } catch (err) {
      Util.avisar(err.message, true);
      return null;
    } finally {
      boton.disabled = false;
      boton.innerHTML = original;
    }
  }
};
