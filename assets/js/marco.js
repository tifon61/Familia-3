// Lo que comparten todas las páginas: la entrada, el encabezado, el menú, el
// visor de fotos y los avisos. Está una sola vez acá en vez de copiado en cada
// HTML. Se carga antes que los demás archivos, porque ellos buscan estos elementos.
const Marco = {
  SECCIONES: [
    // En el celular, Muro, Mapa y Hablar son tres vistas de la home.
    ["muro", "index.html", "Muro"],
    ["mapa", "index.html#ver-mapa", "Mapa"],
    ["horas", "index.html#ver-horas", "Hablar"],
    ["resenas", "resenas.html", "Reseñas"],
    ["viajes", "viajes.html", "Viajes"]
  ],

  montar() {
    const actual = document.body.dataset.pagina;
    const enlace = ([id, href, texto]) =>
      `<a href="${href}" data-vista="${id}" ${id === actual ? 'aria-current="page"' : ""}>${texto}</a>`;

    document.body.insertAdjacentHTML("afterbegin", `
      <div id="fondo" aria-hidden="true"></div>
      <div id="figuritas" aria-hidden="true"></div>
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
          ${Marco.SECCIONES.filter(([id]) => id !== "mapa" && id !== "horas").map(enlace).join("")}
        </nav>
        <a id="mi-perfil" href="#"></a>
        <button class="enlace" id="btn-salir">Salir</button>
      </header>
      <p id="aviso-viejo" class="aviso">Falta actualizar el script de Google: hasta entonces, algunas funciones no están disponibles. Los pasos están en SETUP.md.</p>`);

    document.body.insertAdjacentHTML("beforeend", `
      <nav id="pestanas" aria-label="Secciones">${Marco.SECCIONES.map(enlace).join("")}</nav>
      <dialog id="visor" aria-label="Foto ampliada"><img src="data:," alt=""><button data-cerrar>Cerrar</button></dialog>
      <div id="avisos" role="status" popover="manual"></div>`);

    document.getElementById("btn-salir").onclick = () => confirm("¿Salir en este aparato?") && Sesion.salir();

    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("click", (e) => {
        if (e.target === d || e.target.closest("[data-cerrar]")) d.close();
      });
    });

    // Cualquier foto con data-accion="ampliar", esté en la página que esté.
    document.addEventListener("click", (e) => {
      const img = e.target.closest("[data-accion=ampliar]")?.querySelector("img");
      if (!img) return;
      const grande = document.querySelector("#visor img");
      grande.src = img.src.replace(/sz=w\d+/, "sz=w2000");
      grande.alt = img.alt;
      document.getElementById("visor").showModal();
    });
  },

  dibujar() {
    Fondo.dibujar();
    const yo = Datos.yo();
    document.body.classList.toggle("backend-viejo", Api.backendViejo);
    document.body.classList.toggle("sin-resenas", !Datos.conResenas || !Datos.conRecortes);
    const perfil = document.getElementById("mi-perfil");
    perfil.innerHTML = `${Util.avatar(yo)}<span>${Util.esc(yo.nombre)}</span>`;
    perfil.href = `perfil.html?id=${encodeURIComponent(yo.id)}`;
  }
};
Marco.montar();
