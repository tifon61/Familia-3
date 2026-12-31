// Modo oscuro o claro, a elección de cada uno y en cada aparato. Se carga en el
// <head>, antes de que se dibuje nada: si no, se vería un destello del otro modo.
// Los colores de cada modo están al principio de styles.css.
const Tema = {
  CLAVE: "familia.tema",

  actual: () => document.documentElement.dataset.tema,

  poner(tema) {
    document.documentElement.dataset.tema = tema;
    // El color de la barra del teléfono, arriba de la app.
    document.querySelector("meta[name=theme-color]").content = tema === "claro" ? "#eef0f3" : "#15161a";
  },

  cambiar() {
    const nuevo = Tema.actual() === "claro" ? "oscuro" : "claro";
    Tema.poner(nuevo);
    try { localStorage.setItem(Tema.CLAVE, nuevo); } catch { /* dura hasta cerrar la página */ }
  }
};

try {
  Tema.poner(localStorage.getItem(Tema.CLAVE) === "claro" ? "claro" : "oscuro");
} catch {
  Tema.poner("oscuro");
}
