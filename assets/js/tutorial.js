// El tutorial de la primera vez: oscurece la pantalla menos la parte de la que
// habla cada paso. Se guarda quién ya lo vio, así no vuelve a aparecer.
const Tutorial = {
  CLAVE: "familia.tutorial.", // más el id: dos personas pueden usar el mismo aparato

  // [título, texto, qué señala]. Sin nada que señalar, va al medio. Si lo que
  // señala no está a la vista (el muro vacío, por ejemplo), ese paso se saltea.
  pasos: () => [
    [`¡Hola, ${Datos.yo().nombre}!`, "Este es el lugar de la familia. En un minuto te mostramos cómo se usa."],
    ["La familia, ahora", "Qué hora es y cómo está el cielo donde vive cada uno. Tocá una tarjeta para ver su perfil.", "#cielos"],
    ["Contá en qué andás", "Avisá qué estás haciendo y dónde estás. La ubicación la ponés vos, y podés dejar de compartirla.", "#btn-estado, #btn-ubicacion"],
    ["Publicá", Datos.conMusica ? "Tocá acá para subir fotos, un video o unas líneas. También podés sumarle una canción." : "Tocá acá para subir fotos, un video o unas líneas.", "[data-publicar]"],
    ["Mirá, reaccioná y comentá", "Tocá una publicación para abrirla. Adentro están las reacciones y los comentarios.", "#feed .pieza"],
    ["El collage del día", "Junta lo que se publicó en el día. Cada toque lo arma distinto.", "#btn-collage"],
    ["¿Cuándo hablamos?", "El mapa con todos, y a qué hora conviene llamar para no despertar a nadie.", "#pestanas [data-vista=horas], .seccion-mapa"],
    ["Reseñas y viajes", "Recomendá lugares, comidas, pelis o libros. En Viajes está la bitácora de cada uno.", "[data-vista=resenas], [data-vista=viajes]"],
    ["Las novedades", "La campanita te muestra quién te comentó, reaccionó o etiquetó. Ahí también se activan los avisos.", "#btn-avisos"],
    ...(Avisos.iphoneSinInstalar() ? [["Ponela en tu iPhone", "En Safari, tocá Compartir y después “Agregar a inicio”. Queda como una app más, y puede mandarte avisos."]] : []),
    ["Tu perfil", "Acá cambiás tu foto y tu nombre. También podés volver a ver este tutorial.", "#mi-perfil"]
  ],

  aLaVista: (selector) => [...document.querySelectorAll(selector)].filter((e) => e.getClientRects().length),

  // Lo llama la home cada vez que se dibuja.
  ofrecer() {
    const pedido = location.hash === "#tutorial"; // desde el perfil
    if (pedido) history.replaceState(null, "", location.pathname);
    const visto = localStorage.getItem(Tutorial.CLAVE + Sesion.actual.familiarId);
    if (Tutorial.dialogo.open) return Tutorial.ubicar();
    if ((visto && !pedido) || document.querySelector("dialog[open]")) return;
    if (document.body.dataset.vista !== "muro") location.hash = "#ver-muro";
    Tutorial.lista = Tutorial.pasos().filter(([, , selector]) => !selector || Tutorial.aLaVista(selector).length);
    Tutorial.dialogo.showModal();
    Tutorial.ir(0);
  },

  ir(n) {
    if (n >= Tutorial.lista.length) return Tutorial.dialogo.close();
    Tutorial.n = n;
    const [titulo, texto, selector] = Tutorial.lista[n];
    const d = Tutorial.dialogo;
    d.querySelector("h2").textContent = titulo;
    d.querySelector("p").textContent = texto;
    d.querySelector("small").textContent = `${n + 1} de ${Tutorial.lista.length}`;
    d.querySelector("[data-atras]").hidden = n === 0;
    d.querySelector("[data-saltar]").hidden = n === Tutorial.lista.length - 1;
    const seguir = d.querySelector(".principal");
    seguir.textContent = n === 0 ? "Empezar" : n === Tutorial.lista.length - 1 ? "Listo" : "Siguiente";
    if (selector) Tutorial.aLaVista(selector)[0]?.scrollIntoView({ block: "center", behavior: "instant" });
    Tutorial.ubicar();
    seguir.focus();
  },

  // Pone el recuadro sobre lo que se señala y el cartel donde haya más lugar.
  ubicar() {
    if (!Tutorial.dialogo.open) return;
    const selector = Tutorial.lista[Tutorial.n][2];
    const foco = Tutorial.dialogo.querySelector(".foco");
    const cartel = Tutorial.dialogo.querySelector(".paso");
    let partes = selector ? Tutorial.aLaVista(selector) : [];
    if (selector === "#feed .pieza") partes = partes.slice(0, 1);
    foco.classList.toggle("nada", !partes.length);
    if (!partes.length) {
      cartel.style.top = `${(innerHeight - cartel.offsetHeight) / 2}px`;
      cartel.style.left = `${(innerWidth - cartel.offsetWidth) / 2}px`;
      return;
    }
    // Un solo recuadro que abarca todo, sin salirse de la pantalla.
    const r = partes.map((e) => e.getBoundingClientRect());
    const AIRE = 6;
    const x1 = Math.max(4, Math.min(...r.map((c) => c.left)) - AIRE);
    const y1 = Math.max(4, Math.min(...r.map((c) => c.top)) - AIRE);
    const x2 = Math.min(innerWidth - 4, Math.max(...r.map((c) => c.right)) + AIRE);
    let y2 = Math.min(innerHeight - 4, Math.max(...r.map((c) => c.bottom)) + AIRE);
    // Algo muy alto en una pantalla chica: se señala solo la parte de arriba.
    const lugar = cartel.offsetHeight + 28;
    if (y1 < lugar) y2 = Math.min(y2, innerHeight - lugar);
    Object.assign(foco.style, { left: `${x1}px`, top: `${y1}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
    const abajo = innerHeight - y2 >= Math.min(y1, lugar);
    const top = abajo ? y2 + 14 : y1 - 14 - cartel.offsetHeight;
    const left = (x1 + x2 - cartel.offsetWidth) / 2;
    cartel.style.top = `${Math.max(12, Math.min(top, innerHeight - cartel.offsetHeight - 12))}px`;
    cartel.style.left = `${Math.max(12, Math.min(left, innerWidth - cartel.offsetWidth - 12))}px`;
  },

  montar() {
    document.body.insertAdjacentHTML("beforeend", `
      <dialog id="tutorial" aria-labelledby="t-tutorial" aria-describedby="d-tutorial">
        <div class="foco"></div>
        <div class="paso">
          <div aria-live="polite"><h2 id="t-tutorial"></h2><p id="d-tutorial"></p></div>
          <div class="acciones">
            <small></small>
            <button class="enlace" data-saltar>Saltar</button>
            <button class="enlace" data-atras>Atrás</button>
            <button class="principal"></button>
          </div>
        </div>
      </dialog>`);
    const d = Tutorial.dialogo = document.getElementById("tutorial");
    d.querySelector(".principal").onclick = () => Tutorial.ir(Tutorial.n + 1);
    d.querySelector("[data-atras]").onclick = () => Tutorial.ir(Tutorial.n - 1);
    d.querySelector("[data-saltar]").onclick = () => d.close();
    // Terminarlo, saltarlo o cerrarlo con Escape: ya lo vio.
    d.addEventListener("close", () => {
      localStorage.setItem(Tutorial.CLAVE + Sesion.actual.familiarId, "visto");
      scrollTo(0, 0);
    });
    // Si algo se mueve (cargó una foto, giró el celular), el recuadro lo sigue.
    addEventListener("resize", Tutorial.ubicar);
    addEventListener("scroll", Tutorial.ubicar, { passive: true });
    new ResizeObserver(Tutorial.ubicar).observe(document.getElementById("app"));
  }
};
Tutorial.montar();
