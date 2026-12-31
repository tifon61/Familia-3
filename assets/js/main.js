// La home: cielos de la familia, muro, mapa y "¿cuándo hablamos?".
const $ = (selector) => document.querySelector(selector);
const ESTADOS = [
  ["💬", "Libre para charlar"], ["💼", "Trabajando"], ["☕", "Desayunando"], ["🍽️", "Comiendo"],
  ["🏖️", "De paseo"], ["🎉", "De festejo"], ["✈️", "Viajando"], ["😴", "Durmiendo"]
];
const clima = {}; // por "lat,lon"

function dibujar() {
  document.body.classList.toggle("backend-viejo", Api.backendViejo);
  dibujarCielos();
  dibujarYo();
  Mapa.dibujarPersonas(Datos.familiares);
  dibujarHoras();
  Muro.dibujar($("#feed"), Datos.posts, "El muro está vacío. Mandá la primera postal: una foto o dos líneas de cómo va tu día.");
  buscarClima();
}

// ---------- Cielos: una tarjeta por persona, del color de su cielo ----------

function dibujarCielos() {
  const html = Datos.familiares.map((f) => {
    const dt = Reloj.ahora(f.zonaHoraria);
    const c = f.comparte && clima[`${f.lat},${f.lon}`];
    return `
      <a class="cielo ${Sol.cielo(f)}" href="perfil.html?id=${encodeURIComponent(f.id)}">
        <span class="quien-es">${Util.avatar(f)}<strong>${Util.esc(f.nombre)}</strong></span>
        <span class="hora">${Reloj.formatoHora(dt)} <small>${Reloj.otroDia(dt)}</small></span>
        <span>${f.comparte ? Util.esc(Util.lugar(f)) : "No comparte su ubicación"}</span>
        ${c ? `<span>${c.grados}°, ${c.texto}</span>` : ""}
        ${f.estado ? `<span class="estado">${Util.esc(f.estado.emoji)} ${Util.esc(f.estado.texto)}</span>` : ""}
      </a>`;
  }).join("");
  if (html !== dibujarCielos.previo) $("#cielos").innerHTML = dibujarCielos.previo = html;
}

async function buscarClima() {
  const lugares = [...new Map(Datos.familiares
    .filter((f) => f.comparte && f.lat !== "" && f.lat != null)
    .map((f) => [`${f.lat},${f.lon}`, f])).entries()];
  const firma = lugares.map(([k]) => k).join(";") + Math.floor(Date.now() / 1800000); // cada 30 min
  if (firma === buscarClima.firma) return;
  buscarClima.firma = firma;
  (await Api.clima(lugares.map(([, f]) => f))).forEach((c, i) => (clima[lugares[i][0]] = c));
  dibujarCielos();
}

// ---------- Yo: estado y ubicación ----------

function dibujarYo() {
  const yo = Datos.yo();
  $("#mi-perfil").innerHTML = `${Util.avatar(yo)}<span>${Util.esc(yo.nombre)}</span>`;
  $("#mi-perfil").href = `perfil.html?id=${encodeURIComponent(yo.id)}`;
  $("#btn-estado").textContent = yo.estado ? `${yo.estado.emoji} ${yo.estado.texto}` : "¿Qué andás haciendo?";
  $("#btn-ubicacion").textContent = yo.comparte ? `📍 ${Util.lugar(yo)}` : "📍 Ubicación sin compartir";
  $("#con-lugar").hidden = !yo.comparte || !yo.ciudad;
  $("#con-lugar span").textContent = `Sellar desde ${yo.ciudad}`;
  // Si el aparato está en otra hora que mi ciudad guardada, seguro viajé.
  const viaje = yo.comparte && Reloj.ahora(yo.zonaHoraria).offset !== Reloj.ahora(Reloj.local()).offset;
  $("#aviso-viaje").hidden = !viaje;
}

function configurarEstado() {
  const dialogo = $("#dialogo-estado");
  const form = dialogo.querySelector("form");
  $("#opciones-estado").innerHTML = ESTADOS.map(([emoji, texto]) =>
    `<button type="button" data-emoji="${emoji}" data-texto="${texto}">${emoji} ${texto}</button>`).join("");
  const guardar = async (boton, emoji, texto) => {
    if (await Util.conEspera(boton, "Guardando...", () => Datos.enviar("estado", { emoji, texto }))) dialogo.close();
  };

  $("#btn-estado").onclick = () => {
    form.texto.value = Datos.yo().estado?.texto || "";
    dialogo.showModal();
  };
  $("#opciones-estado").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) guardar(b, b.dataset.emoji, b.dataset.texto);
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const texto = form.texto.value.trim();
    const conocido = ESTADOS.find(([, t]) => t === texto);
    guardar(form.querySelector("[type=submit]"), conocido ? conocido[0] : "💬", texto);
  };
  $("#btn-borrar-estado").onclick = (e) => guardar(e.target, "", "");
}

function configurarUbicacion() {
  const dialogo = $("#dialogo-ubicacion");
  const form = dialogo.querySelector("form");
  let gps = null; // coordenadas detectadas; se descartan si se edita la ciudad

  const abrir = () => {
    const yo = Datos.yo();
    form.ciudad.value = yo.ciudad || "";
    form.pais.value = yo.pais || "";
    gps = null;
    $("#zona-aparato").textContent = Reloj.local().replace(/_/g, " ");
    $("#btn-ocultar").hidden = !yo.comparte || Api.backendViejo;
    dialogo.showModal();
  };
  $("#btn-ubicacion").onclick = abrir;
  $("#aviso-viaje button").onclick = abrir;
  form.ciudad.oninput = form.pais.oninput = () => (gps = null);

  $("#btn-detectar").onclick = (e) => Util.conEspera(e.target, "Buscando...", async () => {
    const posicion = await Api.posicionGps();
    const lugar = await Api.ciudadDe(posicion);
    if (!lugar || !lugar.ciudad) throw new Error("No se pudo averiguar la ciudad. Escribila a mano.");
    form.ciudad.value = lugar.ciudad;
    form.pais.value = lugar.pais;
    gps = posicion;
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const ok = await Util.conEspera(form.querySelector("[type=submit]"), "Guardando...", async () => {
      const ciudad = form.ciudad.value.trim();
      const pais = form.pais.value.trim();
      const donde = gps || (await Api.coordenadasDe(ciudad, pais));
      if (!donde) Util.avisar("No encontramos esa ciudad en el mapa. Se guarda igual, sin marcador.");
      return Datos.enviar("ubicacion", {
        ubicacion: { ciudad, pais, lat: donde ? donde.lat : "", lon: donde ? donde.lon : "", zonaHoraria: Reloj.local() }
      });
    });
    if (ok) dialogo.close();
  };

  $("#btn-ocultar").onclick = async (e) => {
    const ok = await Util.conEspera(e.target, "Guardando...", () => Datos.enviar("ocultarUbicacion", { zonaHoraria: Reloj.local() }));
    if (ok) dialogo.close();
  };
}

// ---------- Publicar ----------

function configurarPublicar() {
  const form = $("#form-publicar");
  const vista = $("#vista-previa");
  const limpiarArchivo = () => {
    form.archivo.value = "";
    vista.querySelectorAll("img, video").forEach((m) => { URL.revokeObjectURL(m.src); m.remove(); });
    vista.hidden = true;
  };

  form.archivo.onchange = () => {
    const archivo = form.archivo.files[0];
    if (!archivo) return limpiarArchivo();
    vista.querySelectorAll("img, video").forEach((m) => m.remove());
    const media = document.createElement(archivo.type.startsWith("video/") ? "video" : "img");
    media.src = URL.createObjectURL(archivo);
    if (media.tagName === "VIDEO") media.controls = true;
    else media.alt = "Foto elegida";
    vista.prepend(media);
    vista.hidden = false;
  };
  $("#btn-quitar").onclick = limpiarArchivo;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const descripcion = form.descripcion.value.trim();
    const archivo = form.archivo.files[0];
    if (!descripcion && !archivo) return Util.avisar("Escribí algo o elegí una foto.", true);

    const ok = await Util.conEspera(form.querySelector("[type=submit]"), archivo ? "Subiendo..." : "Publicando...", async () => {
      const yo = Datos.yo();
      const datos = { descripcion };
      if (form.conLugar.checked && !$("#con-lugar").hidden) {
        datos.ubicacion = { ciudad: yo.ciudad, pais: yo.pais, lat: yo.lat, lon: yo.lon, zonaHoraria: yo.zonaHoraria };
      }
      if (archivo) {
        const listo = await Api.prepararArchivo(archivo);
        Object.assign(datos, { fileBase64: listo.base64, fileName: listo.nombre, mimeType: listo.tipo });
      }
      return Datos.enviar("publicar", datos);
    });
    if (!ok) return;
    form.descripcion.value = "";
    limpiarArchivo();
    Util.avisar("Publicado.");
  };
}

// ---------- ¿Cuándo hablamos? ----------

// Media hora por paso, de acá a 24 horas.
const pasoAHora = (paso) => luxon.DateTime.now().startOf("hour").plus({ minutes: 30 * paso });

// Dejar a alguien durmiendo resta mucho: antes que "perfecta para casi todos",
// se prefiere una hora aceptable para todos.
function mejorPaso() {
  let mejor = { paso: 0, puntos: -Infinity };
  for (let paso = 1; paso < 48; paso++) {
    const t = pasoAHora(paso);
    const puntos = Datos.familiares.reduce((s, f) => s + (Reloj.despierto(t.setZone(f.zonaHoraria)) || -5), 0);
    if (puntos > mejor.puntos) mejor = { paso, puntos };
  }
  return mejor.paso;
}

function dibujarHoras() {
  const control = $("#control-hora");
  const paso = +control.value;
  const t = paso === 0 ? luxon.DateTime.now() : pasoAHora(paso);
  const texto = paso === 0 ? "Ahora" : `${Reloj.otroDia(t) ? "Mañana" : "Hoy"} a las ${Reloj.formatoHora(t)}`;
  $("#hora-elegida").textContent = paso === 0 ? texto : `${texto}, hora tuya`;
  control.setAttribute("aria-valuetext", texto);

  $("#horas").innerHTML = Datos.familiares.map((f) => {
    const dt = t.setZone(f.zonaHoraria);
    const puntos = Reloj.despierto(dt);
    const como = puntos === 1 ? "bien" : puntos ? "justo" : "mal";
    return `<li class="${como}"><span>${Util.esc(f.nombre)}</span>
      <span>${{ bien: "buena hora", justo: "medio justo", mal: "durmiendo" }[como]}</span>
      <strong>${Reloj.formatoHora(dt)}</strong><small>${Reloj.otroDia(dt, t)}</small></li>`;
  }).join("");
}

// ---------- Arranque ----------

function configurarPestanas() {
  // En el celular se ve una sección por vez; en pantallas grandes, todas.
  $("#pestanas").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    document.body.dataset.vista = b.dataset.vista;
    $("#pestanas").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    scrollTo(0, 0);
  };
}

document.querySelectorAll("dialog").forEach((d) => {
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest("[data-cerrar]")) d.close();
  });
});
$("#btn-salir").onclick = () => confirm("¿Salir en este aparato?") && Sesion.salir();
$("#control-hora").oninput = dibujarHoras;
$("#btn-mejor").onclick = () => {
  $("#control-hora").value = mejorPaso();
  dibujarHoras();
};
Mapa.iniciar();
Muro.escuchar($("#feed"));
configurarEstado();
configurarUbicacion();
configurarPublicar();
configurarPestanas();
Datos.iniciar(dibujar);

// Los relojes no muestran segundos: alcanza con mirar cada 5.
setInterval(() => {
  if (!Datos.familiares.length) return;
  dibujarCielos();
  Muro.actualizarFechas();
  if ($("#control-hora").value === "0") dibujarHoras();
}, 5000);
setInterval(() => { Mapa.dibujarNoche(); buscarClima(); }, 60000);
