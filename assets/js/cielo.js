// El cielo de cada uno en este momento: de día, al atardecer o de noche (eso lo
// calcula Sol, en reloj.js), y si está despejado, nublado o llueve (Open-Meteo).
const Cielo = {
  clima: {}, // por "lat,lon"

  de: (f) => (f.comparte && Cielo.clima[`${f.lat},${f.lon}`]) || null,

  // Avisa cuando llega algo nuevo. Se pregunta como mucho cada 30 minutos.
  async buscar(familiares, alLlegar) {
    const lugares = [...new Map(familiares
      .filter((f) => f.comparte && f.lat !== "" && f.lat != null)
      .map((f) => [`${f.lat},${f.lon}`, f])).entries()];
    const firma = lugares.map(([k]) => k).join(";") + Math.floor(Date.now() / 1800000);
    if (firma === Cielo.firma) return;
    Cielo.firma = firma;
    (await Api.clima(lugares.map(([, f]) => f))).forEach((c, i) => (Cielo.clima[lugares[i][0]] = c));
    alLlegar();
  },

  // Las clases con los colores del fondo. Si no hay sol a la vista, va más gris.
  clases(f) {
    const texto = Cielo.de(f)?.texto;
    return `cielo ${Sol.cielo(f)}${texto && !/despejado|algo/.test(texto) ? " cubierto" : ""}`;
  },

  // El dibujo: solo decora, porque el clima también está escrito.
  escena(f) {
    const texto = Cielo.de(f)?.texto || "despejado";
    const noche = Sol.cielo(f) === "noche";
    const partes = [];
    if (/despejado|algo/.test(texto)) partes.push(noche ? `<i class="luna"></i>` : `<i class="sol"></i>`);
    if (texto === "despejado" && noche) partes.push(`<i class="estrellitas"></i>`);
    if (/nublado|llov|lluvia|nieve|tormenta/.test(texto)) {
      partes.push(`<svg class="nube" viewBox="0 0 64 36" fill="currentColor"><path d="M16 35a12 12 0 0 1-1-24 17 17 0 0 1 32-2 13 13 0 0 1 2 26z"/></svg>`);
    }
    if (/llov|lluvia|tormenta/.test(texto)) partes.push(`<i class="lluvia"></i>`);
    if (texto === "nieve") partes.push(`<i class="nieve"></i>`);
    if (texto === "niebla") partes.push(`<i class="niebla"></i>`);
    if (texto === "tormenta") partes.push(`<svg class="rayo" viewBox="0 0 16 24"><path d="M10 0L1 14h6l-2 10L15 9H9z" fill="#ffd25e"/></svg>`);
    return `<span class="escena" aria-hidden="true">${partes.join("")}</span>`;
  }
};
