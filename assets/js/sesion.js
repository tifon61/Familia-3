// Quién está usando la app en este aparato. Se guarda en el navegador
// (localStorage), así hay que entrar una sola vez.
const Sesion = {
  CLAVE: "familia.sesion",
  actual: null,

  cargar() {
    try {
      Sesion.actual = JSON.parse(localStorage.getItem(Sesion.CLAVE));
    } catch {
      Sesion.actual = null;
    }
    return Sesion.actual;
  },

  guardar(datos) {
    Sesion.actual = datos;
    localStorage.setItem(Sesion.CLAVE, JSON.stringify(datos));
  },

  salir() {
    localStorage.removeItem(Sesion.CLAVE);
    localStorage.removeItem(Datos.CACHE);
    location.href = "index.html";
  },

  // Muestra la entrada y espera hasta poder leer los datos. La clave solo se
  // pide si el backend tiene una configurada.
  // Devuelve los datos que mandó el backend.
  entrar(familiares, mensaje = "") {
    const pantalla = document.getElementById("entrada");
    const form = pantalla.querySelector("form");
    const error = pantalla.querySelector(".error-form");
    const previo = Sesion.actual?.familiarId;
    pantalla.querySelector(".quienes").innerHTML = familiares.map((f) => `
      <label class="quien">
        <input type="radio" name="familiarId" value="${Util.esc(f.id)}" required ${f.id === previo ? "checked" : ""}>
        ${Util.avatar(f)}<span>${Util.esc(f.nombre)}</span>
      </label>`).join("");
    error.textContent = mensaje;
    document.getElementById("campo-clave").hidden = !mensaje;
    document.body.classList.add("sin-sesion");

    return new Promise((resolve) => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        error.textContent = "";
        const boton = form.querySelector("button");
        boton.disabled = true;
        boton.textContent = "Entrando...";
        Sesion.actual = { familiarId: form.familiarId.value, clave: form.clave.value.trim() };
        try {
          const datos = await Api.pedir("leer");
          Sesion.guardar(Sesion.actual);
          document.body.classList.remove("sin-sesion");
          form.clave.value = "";
          resolve(datos);
        } catch (err) {
          error.textContent = err.message;
          if (err.codigo === "clave") {
            document.getElementById("campo-clave").hidden = false;
            form.clave.focus();
          }
        } finally {
          boton.disabled = false;
          boton.textContent = "Entrar";
        }
      };
    });
  }
};
