// El fondo: un collage con las últimas fotos de la familia. Cuando alguien sube
// una nueva, entra primera y empuja a las demás.
const Fondo = {
  MAXIMO: 24, // fotos distintas: más no se notan y harían lenta la página
  FORMAS: ["3 / 4", "1", "4 / 5", "4 / 3", "2 / 3"],

  fotos() {
    return [...Datos.posts.filter((p) => p.tipo === "foto"), ...Datos.resenas]
      .filter((x) => x.driveUrl && Util.url(x.driveUrl))
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
      .slice(0, Fondo.MAXIMO)
      // Drive achica la imagen a pedido: para un mosaico alcanza con 400 px.
      .map((x) => x.driveUrl.replace(/sz=w\d+/, "sz=w400"));
  },

  dibujar() {
    // Si la persona pidió ahorrar datos en su celular, no se baja el collage.
    const fotos = navigator.connection?.saveData ? [] : Fondo.fotos();
    document.body.classList.toggle("con-fondo", fotos.length > 0);
    const columnas = Math.max(3, Math.ceil(innerWidth / 230));
    const firma = columnas + fotos.join();
    if (firma === Fondo.firma) return; // nada nuevo: no volver a armarlo
    Fondo.firma = firma;

    const caja = document.getElementById("fondo");
    const conocidas = new Set([...caja.querySelectorAll("img")].map((i) => i.getAttribute("src")));
    if (!fotos.length) return caja.replaceChildren();

    // Se reparte por filas (las nuevas quedan arriba) y se repite hasta llenar
    // la pantalla. Cada fila arranca corrida para que no se junten las iguales.
    const filas = Math.ceil(innerHeight / 180) + 2;
    const corrimiento = Math.max(1, Math.floor(fotos.length / 2));
    caja.innerHTML = Array.from({ length: columnas }, (_, c) => `<div>${
      Array.from({ length: filas }, (_, f) => {
        const n = f * columnas + c;
        const vuelta = Math.floor(n / fotos.length);
        const src = fotos[(n + vuelta * corrimiento) % fotos.length];
        const nueva = conocidas.size && !conocidas.has(src);
        return `<img src="${Util.url(src)}" alt="" decoding="async" class="${nueva ? "nueva" : ""}"
          style="aspect-ratio: ${Fondo.FORMAS[(f * 2 + c * 3) % Fondo.FORMAS.length]}" onerror="this.removeAttribute('src')">`;
      }).join("")
    }</div>`).join("");
  }
};

// Al girar el celular o agrandar la ventana entran más (o menos) columnas.
addEventListener("resize", () => {
  clearTimeout(Fondo.espera);
  Fondo.espera = setTimeout(() => Datos.familiares.length && Fondo.dibujar(), 300);
});
