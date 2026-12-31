// Reseñas: cada fila es la opinión de UNA persona. Acá se juntan las que hablan
// de lo mismo para mostrar el promedio de la familia y qué dijo cada uno.
const TIPOS = {
  lugar:    { uno: "Lugar",    varios: "Lugares",   titulo: "¿Qué lugar es?",       detalle: "Tipo de lugar (opcional)", ejemplo: "museo, playa, bar", conSitio: true },
  comida:   { uno: "Comida",   varios: "Comidas",   titulo: "¿Qué comiste?",        detalle: "¿Dónde? (opcional)",       ejemplo: "restaurante o receta de quién", conSitio: true },
  pelicula: { uno: "Película", varios: "Películas", titulo: "¿Qué película es?",    detalle: "Dirección o año (opcional)", ejemplo: "" },
  serie:    { uno: "Serie",    varios: "Series",    titulo: "¿Qué serie es?",       detalle: "¿Dónde se ve? (opcional)", ejemplo: "" },
  libro:    { uno: "Libro",    varios: "Libros",    titulo: "¿Qué libro es?",       detalle: "¿De quién es? (opcional)", ejemplo: "autor o autora" }
};

const cont = document.getElementById("lista");
const filtros = document.getElementById("filtros");
const buscar = document.getElementById("buscar");
const orden = document.getElementById("orden");
const dialogo = document.getElementById("dialogo-resena");
const form = dialogo.querySelector("form");
let tipo = "";       // filtro actual; "" = todo
let editando = null; // la reseña propia que se está corrigiendo
let mapa, pines;

// "El Padrino", "el padrino " y "EL PADRÍNO" son la misma película.
const normalizar = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

function agrupar(resenas) {
  const grupos = new Map();
  resenas.forEach((r) => {
    const clave = [r.tipo, normalizar(r.titulo), TIPOS[r.tipo]?.conSitio ? normalizar(r.ciudad) : ""].join("|");
    if (!grupos.has(clave)) grupos.set(clave, { clave, tipo: r.tipo, resenas: [] });
    grupos.get(clave).resenas.push(r);
  });
  return [...grupos.values()].map((g) => {
    g.resenas.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    const con = (campo) => g.resenas.find((r) => r[campo] !== "" && r[campo] != null) || {};
    return {
      ...g,
      titulo: g.resenas[g.resenas.length - 1].titulo, // como lo escribió quien la agregó
      detalle: con("detalle").detalle || "",
      sitio: con("ciudad"),
      punto: con("lat"),
      promedio: g.resenas.reduce((s, r) => s + Number(r.puntaje), 0) / g.resenas.length,
      ultima: g.resenas[0].fecha
    };
  });
}

function dibujar() {
  Marco.dibujar();
  const buscado = normalizar(buscar.value);
  const grupos = agrupar(Datos.resenas.filter((r) => TIPOS[r.tipo] && (!tipo || r.tipo === tipo)))
    .filter((g) => !buscado || normalizar([g.titulo, g.detalle, Util.lugar(g.sitio)].join(" ")).includes(buscado))
    .sort((a, b) => (orden.value === "puntaje" && b.promedio - a.promedio) || new Date(b.ultima) - new Date(a.ultima));

  cont.innerHTML = grupos.map(html).join("") || `<p class="vacio">${
    buscado ? "No hay nada con ese nombre." : "Todavía no hay reseñas acá. Agregá la primera y que el resto opine."}</p>`;
  dibujarPines(grupos);
}

function html(g) {
  const yo = Sesion.actual.familiarId;
  const falta = !g.resenas.some((r) => r.familiarId === yo);
  return `
    <article class="tarjeta resena" data-clave="${Util.esc(g.clave)}">
      <header>
        <div>
          <p class="nota">${TIPOS[g.tipo].uno}</p>
          <h2>${Util.esc(g.titulo)}</h2>
          <p>${Util.esc([g.detalle, Util.lugar(g.sitio)].filter(Boolean).join(". "))}</p>
        </div>
        <p class="promedio"><strong>${g.promedio.toLocaleString("es", { maximumFractionDigits: 1 })}</strong>
          <small>${g.resenas.length === 1 ? "1 opinión" : `${g.resenas.length} opiniones`}</small></p>
      </header>
      ${g.resenas.map((r) => {
        const f = Datos.persona(r.familiarId);
        return `
        <div class="opinion">
          ${Util.avatar(f, "chico")}
          <div>
            <a href="perfil.html?id=${encodeURIComponent(f.id)}">${Util.esc(f.nombre)}</a> ${Util.estrellas(r.puntaje)}
            ${r.texto !== "" ? `<p class="texto">${Util.esc(r.texto)}</p>` : ""}
            ${r.driveUrl ? `<button class="miniatura" data-accion="ampliar" aria-label="Ampliar la foto"><img src="${Util.url(r.driveUrl)}" alt="Foto de ${Util.esc(f.nombre)}: ${Util.esc(r.titulo)}" loading="lazy"></button>` : ""}
            ${r.familiarId === yo ? `<small><button class="enlace" data-accion="corregir" data-id="${Util.esc(r.id)}">Corregir</button>
              <button class="enlace" data-accion="borrar" data-id="${Util.esc(r.id)}">Borrar</button></small>` : ""}
          </div>
        </div>`;
      }).join("")}
      ${falta ? `<button data-accion="opinar">Opinar yo también</button>` : ""}
      <button class="enlace" data-accion="que-es">¿Qué es?</button>
    </article>`;
}

// ---------- Mapa de lugares ----------

function dibujarPines(grupos) {
  const conPunto = grupos.filter((g) => TIPOS[g.tipo].conSitio && g.punto.id);
  const seccion = document.getElementById("mapa-lugares");
  seccion.hidden = !(tipo === "lugar" || tipo === "comida") || !conPunto.length;
  if (seccion.hidden) return;
  if (!mapa) {
    mapa = Mapa.crear("mapa-lugares", { scrollWheelZoom: false }).setView([5, 40], 1);
    pines = L.featureGroup().addTo(mapa);
  }
  const firma = conPunto.map((g) => g.clave + g.promedio + g.punto.lat + g.punto.lon).join();
  if (firma === dibujarPines.firma) return;
  dibujarPines.firma = firma;
  pines.clearLayers();
  conPunto.forEach((g) => {
    L.marker([g.punto.lat, g.punto.lon], {
      alt: g.titulo,
      icon: L.divIcon({ className: "punto", iconSize: [22, 22] })
    }).bindPopup(`<strong>${Util.esc(g.titulo)}</strong><br>${Util.esc(Util.lugar(g.sitio))}<br>${Util.estrellas(Math.round(g.promedio))}`).addTo(pines);
  });
  mapa.invalidateSize();
  mapa.fitBounds(pines.getBounds(), { padding: [40, 40], maxZoom: 9, animate: false });
}

// ---------- Agregar y corregir ----------

function acomodarCampos() {
  const t = TIPOS[form.tipo.value] || TIPOS.lugar;
  document.getElementById("rotulo-titulo").textContent = t.titulo;
  document.getElementById("rotulo-detalle").textContent = t.detalle;
  form.detalle.placeholder = t.ejemplo;
  document.getElementById("campos-sitio").hidden = !t.conSitio;
}

function abrir(datos = {}, propia = null) {
  editando = propia;
  form.reset();
  const yo = Datos.yo();
  form.tipo.value = datos.tipo || tipo || "lugar";
  form.titulo.value = datos.titulo ?? "";
  form.detalle.value = datos.detalle ?? "";
  form.ciudad.value = datos.ciudad ?? (yo.comparte ? yo.ciudad : "");
  form.pais.value = datos.pais ?? (yo.comparte ? yo.pais : "");
  form.puntaje.value = propia ? propia.puntaje : "";
  form.texto.value = propia ? propia.texto : "";
  form.fechaVisita.value = propia ? propia.fechaVisita : "";
  form.fechaVisita.max = luxon.DateTime.now().toISODate();
  document.getElementById("t-resena").textContent = propia ? "Corregir reseña" : "Nueva reseña";
  document.getElementById("rotulo-foto").textContent = propia?.driveUrl ? "Cambiar la foto (opcional)" : "Foto (opcional)";
  acomodarCampos();
  dialogo.showModal();
}

form.addEventListener("change", (e) => e.target.name === "tipo" && acomodarCampos());

form.onsubmit = async (e) => {
  e.preventDefault();
  const ok = await Util.conEspera(form.querySelector("[type=submit]"), "Guardando...", async () => {
    const valor = (campo) => form[campo].value.trim();
    const resena = { tipo: form.tipo.value, titulo: valor("titulo"), detalle: valor("detalle"), puntaje: +form.puntaje.value, texto: valor("texto") };
    if (TIPOS[resena.tipo].conSitio) {
      Object.assign(resena, { ciudad: valor("ciudad"), pais: valor("pais"), fechaVisita: form.fechaVisita.value });
      const igual = editando && ["titulo", "ciudad", "pais"].every((c) => String(editando[c]) === resena[c]);
      if (igual) {
        Object.assign(resena, { lat: editando.lat, lon: editando.lon });
      } else if (resena.ciudad) {
        // Primero el lugar exacto; si no está en el mapa, al menos la ciudad.
        const punto = (resena.tipo === "lugar" && await Api.coordenadasDe(`${resena.titulo}, ${resena.ciudad}`, resena.pais)) ||
          await Api.coordenadasDe(resena.ciudad, resena.pais);
        Object.assign(resena, punto || {});
      }
    }
    const datos = { resena };
    if (editando) datos.id = editando.id;
    if (form.archivo.files[0]) {
      const foto = await Api.prepararArchivo(form.archivo.files[0]);
      Object.assign(datos, { fileBase64: foto.base64, fileName: foto.nombre, mimeType: foto.tipo });
    }
    return Datos.enviar("resenar", datos);
  });
  if (ok) dialogo.close();
};

cont.addEventListener("click", async (e) => {
  const boton = e.target.closest("[data-accion]");
  if (!boton) return;
  const accion = boton.dataset.accion;
  if (accion === "que-es") {
    const g = agrupar(Datos.resenas).find((x) => x.clave === boton.closest(".resena").dataset.clave);
    return Explicar.abrir(g.titulo);
  }
  if (accion === "opinar") {
    // Se copian los datos del original para que las dos queden juntas.
    const g = agrupar(Datos.resenas).find((x) => x.clave === boton.closest(".resena").dataset.clave);
    abrir({ tipo: g.tipo, titulo: g.titulo, detalle: g.detalle, ciudad: g.sitio.ciudad || "", pais: g.sitio.pais || "" });
  }
  const mia = Datos.resenas.find((r) => r.id === boton.dataset.id);
  if (accion === "corregir") abrir(mia, mia);
  if (accion === "borrar" && confirm(`¿Borrar tu reseña de "${mia.titulo}"?`)) {
    await Util.conEspera(boton, "Borrando...", () => Datos.enviar("borrarResena", { id: mia.id }));
  }
});

filtros.innerHTML = [["", "Todo"], ...Object.entries(TIPOS).map(([id, t]) => [id, t.varios])]
  .map(([id, texto]) => `<button data-tipo="${id}" aria-pressed="${id === ""}">${texto}</button>`).join("");
filtros.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  tipo = b.dataset.tipo;
  filtros.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  dibujar();
};
document.getElementById("opciones-tipo").innerHTML = Object.entries(TIPOS)
  .map(([id, t]) => `<label><input type="radio" name="tipo" value="${id}" required>${t.uno}</label>`).join("");
buscar.oninput = orden.onchange = dibujar;
document.getElementById("btn-nueva").onclick = () => abrir();
Datos.iniciar(dibujar);
