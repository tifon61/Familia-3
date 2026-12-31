// La página de viajes: elegís a alguien y ves su recorrido en el mapa y contado.
const quienes = document.getElementById("quienes");
const lista = document.getElementById("paradas");
const dialogo = document.getElementById("dialogo-viaje");
const form = dialogo.querySelector("form");
let id = new URLSearchParams(location.search).get("id");
let mapa, ruta;

function dibujar() {
  Marco.dibujar();
  if (!Datos.semilla.some((f) => f.id === id)) id = Sesion.actual.familiarId;
  const f = Datos.persona(id);
  const soyYo = id === Sesion.actual.familiarId;
  const paradas = Bitacora.armar(id);
  const r = Bitacora.resumen(paradas);

  quienes.innerHTML = Datos.familiares.map((x) =>
    `<button data-id="${Util.esc(x.id)}" aria-pressed="${x.id === id}">${Util.avatar(x, "chico")} ${Util.esc(x.nombre)}</button>`).join("");
  document.getElementById("titulo").textContent = `Bitácora de ${f.nombre}`;
  const n = (cuantos, uno, varios) => `${cuantos.toLocaleString("es")} ${cuantos === 1 ? uno : varios}`;
  document.getElementById("resumen").textContent = paradas.length
    ? [n(r.ciudades, "ciudad", "ciudades"), n(r.paises, "país", "países"), r.km ? `${n(r.km, "km", "km")} en línea recta` : ""].filter(Boolean).join(", ")
    : "";
  document.getElementById("btn-viaje").hidden = !soyYo || !Datos.conResenas;

  // La más reciente arriba.
  lista.innerHTML = paradas.map((p, i) => html(p, paradas[i + 1], soyYo)).reverse().join("") ||
    `<p class="vacio">${soyYo
      ? "Tu bitácora se arma sola cuando cambiás tu ubicación o publicás con sello. También podés agregar viajes que ya hiciste."
      : `Cuando ${Util.esc(f.nombre)} cambie su ubicación o publique con sello, su recorrido va a aparecer acá.`}</p>`;
  dibujarRuta(paradas);
}

function html(p, siguiente, soyYo) {
  const estadias = p.rastros.filter((r) => r.clase === "estadia" && r.id);
  const partes = p.rastros.map((r) => {
    if (r.clase === "estadia") return r.nota ? `<p class="texto">${Util.esc(r.nota)}</p>` : "";
    if (r.clase === "resena") return `<p><a href="resenas.html">${Util.esc(r.titulo)}</a> ${Util.estrellas(r.puntaje)}</p>`;
    const foto = r.tipo === "foto" && r.driveUrl;
    return `<div class="recuerdo">
      ${foto ? `<div class="miniaturas" data-fotos>${Util.fotos(r).map((u) =>
        `<button class="miniatura" data-accion="ampliar" aria-label="Ampliar la foto"><img src="${Util.url(u)}" alt="Foto en ${Util.esc(p.ciudad)}" loading="lazy"></button>`).join("")}</div>` : ""}
      <p class="texto">${Util.esc(r.descripcion) || (foto ? "" : "Publicó un video")}</p></div>`;
  }).join("");
  return `
    <li>
      <h2>${Util.esc(Util.lugar(p))}</h2>
      <p class="nota">${Bitacora.periodo(p, siguiente)}</p>
      ${partes}
      ${soyYo && estadias.length ? `<button class="enlace" data-ids="${Util.esc(estadias.map((e) => e.id).join(","))}">Quitar parada</button>` : ""}
    </li>`;
}

function dibujarRuta(paradas) {
  const puntos = paradas.filter((p) => p.lat != null);
  const caja = document.getElementById("mapa-ruta");
  caja.hidden = !puntos.length;
  if (caja.hidden) return;
  if (!mapa) {
    mapa = Mapa.crear("mapa-ruta", { scrollWheelZoom: false }).setView([5, 40], 1);
    ruta = L.featureGroup().addTo(mapa);
  }
  const firma = id + puntos.map((p) => [p.lat, p.lon, p.desde]).join();
  if (firma === dibujarRuta.firma) return;
  dibujarRuta.firma = firma;
  ruta.clearLayers();

  // De Australia a la Argentina se va por el Pacífico: si conviene cruzar el
  // borde del mapa, se dibuja del otro lado en vez de dar toda la vuelta.
  let previa = null;
  const linea = puntos.map((p) => {
    let lon = p.lon;
    if (previa !== null) lon += 360 * Math.round((previa - lon) / 360);
    previa = lon;
    return [p.lat, lon];
  });
  L.polyline(linea, { color: "#c9332b", weight: 2.5, dashArray: "6 7" }).addTo(ruta);
  linea.forEach((punto, i) => {
    const p = puntos[i];
    L.marker(punto, { alt: p.ciudad, icon: L.divIcon({ className: "punto", iconSize: [18, 18] }) })
      .bindPopup(`<strong>${Util.esc(Util.lugar(p))}</strong><br>${Bitacora.periodo(p, paradas[paradas.indexOf(p) + 1])}`).addTo(ruta);
  });
  mapa.invalidateSize();
  mapa.fitBounds(ruta.getBounds(), { padding: [36, 36], maxZoom: 6, animate: false });
}

quienes.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  id = b.dataset.id;
  history.replaceState(null, "", `?id=${encodeURIComponent(id)}`); // para poder compartir el enlace
  dibujar();
};

lista.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-ids]");
  if (!b || !confirm("¿Quitar esta parada de tu bitácora? Tus publicaciones no se borran.")) return;
  await Util.conEspera(b, "Quitando...", () => Datos.enviar("borrarEstadias", { ids: b.dataset.ids.split(",") }));
});

document.getElementById("btn-viaje").onclick = () => {
  form.reset();
  form.desde.max = form.hasta.max = luxon.DateTime.now().toISODate();
  dialogo.showModal();
};
form.onsubmit = async (e) => {
  e.preventDefault();
  const ok = await Util.conEspera(form.querySelector("[type=submit]"), "Guardando...", async () => {
    const valor = (campo) => form[campo].value.trim();
    const estadia = { ciudad: valor("ciudad"), pais: valor("pais"), desde: valor("desde"), hasta: valor("hasta"), nota: valor("nota") };
    const punto = await Api.coordenadasDe(estadia.ciudad, estadia.pais);
    if (!punto) Util.avisar("No encontramos esa ciudad en el mapa. El viaje se guarda igual.");
    return Datos.enviar("agregarEstadia", { estadia: { ...estadia, ...punto } });
  });
  if (ok) dialogo.close();
};
Datos.iniciar(dibujar);
