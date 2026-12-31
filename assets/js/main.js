// La home: cielos de la familia, muro, mapa y "¿cuándo hablamos?".
const $ = (selector) => document.querySelector(selector);
const ESTADOS = [
  ["💬", "Libre para charlar"], ["💼", "Trabajando"], ["☕", "Desayunando"], ["🍽️", "Comiendo"],
  ["🏖️", "De paseo"], ["🎉", "De festejo"], ["✈️", "Viajando"], ["😴", "Durmiendo"]
];
const clima = {}; // por "lat,lon"

function dibujar() {
  Marco.dibujar();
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
  $("#btn-estado").textContent = yo.estado ? `${yo.estado.emoji} ${yo.estado.texto}` : "¿Qué andás haciendo?";
  $("#btn-ubicacion").textContent = yo.comparte ? `📍 ${Util.lugar(yo)}` : "📍 Ubicación sin compartir";
  $("#con-lugar").hidden = !yo.comparte || !yo.ciudad;
  $("#con-lugar span").textContent = `Sellar desde ${yo.ciudad}`;
  $("#aviso-viaje").hidden = !Viaje.hayQueAvisar(yo);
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
  let mapa, marca;
  let punto = null;     // { lat, lon } que se va a guardar
  let zona = null;      // promesa con la zona horaria de ese punto
  let aMano = false;    // ¿lo puso tocando el mapa? Entonces el nombre es libre

  let busqueda = Promise.resolve();
  let buscado = "";     // último nombre ya ubicado, para no buscarlo dos veces
  const nombre = () => `${form.ciudad.value.trim()}, ${form.pais.value.trim()}`;

  const elegida = () => Datos.persona(form.quien.value);
  const soyYo = () => form.quien.value === Sesion.actual.familiarId;

  const mostrarZona = (z) => {
    if (z && ![...form.zona.options].some((o) => o.value === z)) form.zona.add(new Option(z.replace(/_/g, " "), z));
    form.zona.value = z || "";
    $("#hora-lugar").textContent = z
      ? `Hora de ese lugar: ${Reloj.formatoHora(Reloj.ahora(z))}`
      : "No pudimos averiguar la hora de ese lugar. Elegí la zona horaria.";
  };

  // Mueve el punto y averigua qué hora es ahí. Si no se puede saber, se pide:
  // mejor preguntar que mostrarle a la familia una hora equivocada.
  const ponerPunto = async (nuevo, zonaConocida) => {
    punto = nuevo;
    if (!nuevo) {
      marca.remove();
    } else {
      marca.setLatLng([nuevo.lat, nuevo.lon]).addTo(mapa);
      if (!mapa.getBounds().contains(marca.getLatLng())) mapa.panTo(marca.getLatLng());
    }
    const pedida = zonaConocida ? Promise.resolve(zonaConocida) : Api.zonaDe(nuevo);
    zona = pedida;
    $("#hora-lugar").textContent = "Averiguando la hora...";
    const z = await pedida;
    // Si mientras tanto eligió otro punto, esta respuesta ya no sirve.
    if (zona === pedida) mostrarZona(z);
  };

  const nombrar = async (donde) => {
    const lugar = await Api.ciudadDe(donde);
    if (punto !== donde) return;
    form.ciudad.value = lugar?.ciudad || "";
    form.pais.value = lugar?.pais || "";
    buscado = nombre();
    if (!form.ciudad.value) Util.avisar("Ese punto no tiene ciudad. Ponele el nombre que quieras.");
  };

  const buscarPorNombre = async () => {
    buscado = nombre();
    const encontrado = await Api.coordenadasDe(form.ciudad.value.trim(), form.pais.value.trim());
    if (!encontrado) return false;
    aMano = false;
    ponerPunto(encontrado);
    return true;
  };

  const mostrarPersona = () => {
    const f = elegida();
    form.ciudad.value = f.ciudad || "";
    form.pais.value = f.pais || "";
    buscado = nombre();
    aMano = false;
    $("#btn-detectar").hidden = !soyYo(); // el GPS es el de este aparato
    $("#btn-ocultar").hidden = !soyYo() || !f.comparte || Api.backendViejo;
    ponerPunto(f.lat !== "" && f.lat != null ? { lat: +f.lat, lon: +f.lon } : null, f.zonaHoraria);
  };

  const abrir = () => {
    // Quien eligió no compartir su ubicación no aparece: lo decide esa persona.
    form.quien.innerHTML = Datos.familiares
      .filter((f) => f.comparte || f.id === Sesion.actual.familiarId)
      .map((f) => `<option value="${Util.esc(f.id)}">${Util.esc(f.nombre)}</option>`).join("");
    form.quien.value = Sesion.actual.familiarId;
    dialogo.showModal();
    if (!mapa) {
      // Se crea recién acá porque Leaflet necesita que el mapa esté a la vista.
      mapa = Mapa.crear("mapa-elegir").setView([10, 10], 1);
      marca = L.marker([0, 0], { icon: L.divIcon({ className: "punto", iconSize: [22, 22] }) });
      mapa.on("click", (e) => {
        const { lat, lng } = e.latlng.wrap();
        aMano = true;
        ponerPunto({ lat: +lat.toFixed(2), lon: +lng.toFixed(2) });
        nombrar(punto);
      });
    }
    mostrarPersona();
    if (punto) mapa.setView([punto.lat, punto.lon], 3);
  };

  $("#btn-ubicacion").onclick = abrir;
  $("#aviso-viaje [data-accion=actualizar]").onclick = abrir;
  form.zona.innerHTML = Intl.supportedValuesOf("timeZone")
    .map((z) => `<option value="${z}">${z.replace(/_/g, " ")}</option>`).join("");
  form.zona.onchange = () => {
    zona = Promise.resolve(form.zona.value);
    mostrarZona(form.zona.value);
  };
  form.quien.onchange = mostrarPersona;
  // Al cambiar el nombre, el punto lo sigue... salvo que lo haya puesto a mano:
  // así se puede tocar el mapa y llamarlo "Lo de la abuela".
  const seguirNombre = () => {
    if (aMano || !form.ciudad.value.trim() || nombre() === buscado) return;
    busqueda = buscarPorNombre().then((ok) => {
      if (!ok) Util.avisar("No encontramos ese lugar, así que el punto no se movió. Tocá el mapa para marcarlo.", true);
    });
  };
  form.ciudad.onchange = form.pais.onchange = seguirNombre;

  $("#btn-buscar").onclick = (e) => Util.conEspera(e.target, "Buscando...", async () => {
    if (!(await buscarPorNombre())) throw new Error("No encontramos ese lugar. Tocá el mapa para marcarlo.");
  });

  $("#btn-detectar").onclick = (e) => Util.conEspera(e.target, "Buscando...", async () => {
    const donde = await Api.posicionGps();
    aMano = false;
    ponerPunto(donde, Reloj.local()); // estoy ahí: vale la hora del aparato
    await nombrar(donde);
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const ok = await Util.conEspera(form.querySelector("[type=submit]"), "Guardando...", async () => {
      const familiarId = form.quien.value;
      const ciudad = form.ciudad.value.trim();
      const pais = form.pais.value.trim();
      // Por si guardó sin esperar a que el punto siguiera al nombre.
      seguirNombre();
      await busqueda;
      const zonaHoraria = await zona;
      if (!zonaHoraria) throw new Error("Elegí la zona horaria de ese lugar.");
      if (soyYo()) Viaje.aceptar(zonaHoraria);
      return Datos.enviar("ubicacion", {
        familiarId, ubicacion: { ciudad, pais, lat: punto ? punto.lat : "", lon: punto ? punto.lon : "", zonaHoraria }
      });
    });
    if (ok) dialogo.close();
  };

  $("#btn-ocultar").onclick = async (e) => {
    const ok = await Util.conEspera(e.target, "Guardando...", () => Datos.enviar("ocultarUbicacion", { zonaHoraria: Reloj.local() }));
    if (ok) dialogo.close();
  };
  $("#aviso-viaje [data-accion=dejar]").onclick = () => {
    Viaje.aceptar(Datos.yo().zonaHoraria);
    dibujarYo();
  };
}

// Avisa si el aparato está en otra hora que mi lugar guardado. Si elegí ese
// lugar a propósito, no vuelve a preguntar hasta que algo cambie.
const Viaje = {
  CLAVE: "familia.viaje",
  par: (zona) => `${Reloj.local()} ${zona}`,
  aceptar(zona) { localStorage.setItem(Viaje.CLAVE, Viaje.par(zona)); },
  hayQueAvisar(yo) {
    return yo.comparte && localStorage.getItem(Viaje.CLAVE) !== Viaje.par(yo.zonaHoraria) &&
      Reloj.ahora(yo.zonaHoraria).offset !== Reloj.ahora(Reloj.local()).offset;
  }
};

// ---------- Publicar ----------

function configurarPublicar() {
  const form = $("#form-publicar");
  const vista = $("#vista-previa");
  const opcion = $("#opcion-figurita");
  let recorte = null; // promesa con la figurita de la foto elegida
  let archivo = null; // venga de la cámara o de los archivos, se trata igual
  const limpiarArchivo = () => {
    archivo = null;
    form.archivo.value = "";
    recorte = null;
    opcion.hidden = true;
    vista.querySelectorAll(":scope > :is(img, video)").forEach((m) => { URL.revokeObjectURL(m.src); m.remove(); });
    vista.hidden = true;
  };

  const elegir = (nuevo) => {
    if (!nuevo) return;
    limpiarArchivo();
    archivo = nuevo;
    const media = document.createElement(archivo.type.startsWith("video/") ? "video" : "img");
    media.src = URL.createObjectURL(archivo);
    if (media.tagName === "VIDEO") media.controls = true;
    else media.alt = "Foto elegida";
    vista.prepend(media);
    vista.hidden = false;
    if (media.tagName === "IMG" && Datos.conRecortes) probarFigurita(nuevo, media.src);
  };
  // Se va recortando mientras la persona escribe, para no hacerla esperar.
  const probarFigurita = async (foto, src) => {
    const pedido = Recorte.hacer(foto).catch(() => "");
    recorte = pedido;
    const texto = await pedido;
    if (recorte !== pedido || !texto.startsWith("{")) return; // eligió otra, o no hay a quién recortar
    opcion.firstElementChild.innerHTML = Recorte.html(texto, src);
    form.figurita.checked = true;
    opcion.hidden = false;
  };

  form.archivo.onchange = () => elegir(form.archivo.files[0]);
  $("#btn-quitar").onclick = limpiarArchivo;
  configurarCamara(elegir);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const descripcion = form.descripcion.value.trim();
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
        if (recorte) {
          // Si el recorte se demora, se publica igual y se hace después.
          const texto = await Promise.race([recorte, new Promise((r) => setTimeout(r, 6000, ""))]);
          datos.recorte = opcion.hidden || form.figurita.checked ? texto : "no";
        }
      }
      return Datos.enviar("publicar", datos);
    });
    if (!ok) return;
    form.descripcion.value = "";
    limpiarArchivo();
    Util.avisar("Publicado.");
  };
}

// En el celular se abre la cámara del teléfono (la de siempre, con zoom y
// flash). En la computadora no existe eso: se muestra la webcam en la página.
function configurarCamara(alSacar) {
  const celular = $("#camara-celular");
  const dialogo = $("#dialogo-camara");
  const video = dialogo.querySelector("video");
  const sacar = dialogo.querySelector("[type=submit]");

  celular.onchange = () => {
    alSacar(celular.files[0]);
    celular.value = "";
  };

  $("#btn-camara").onclick = async () => {
    if (matchMedia("(pointer: coarse)").matches) return celular.click();
    sacar.disabled = true;
    dialogo.showModal();
    try {
      const imagen = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 } } });
      if (!dialogo.open) return imagen.getTracks().forEach((t) => t.stop()); // canceló mientras tanto
      video.srcObject = imagen;
      await video.play();
      sacar.disabled = false;
    } catch (err) {
      dialogo.close();
      Util.avisar(err.name === "NotAllowedError"
        ? "El navegador no tiene permiso para usar la cámara. Habilitalo en el candado, al lado de la dirección."
        : "No encontramos una cámara que se pueda usar.", true);
    }
  };

  dialogo.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const lienzo = document.createElement("canvas");
    lienzo.width = video.videoWidth;
    lienzo.height = video.videoHeight;
    lienzo.getContext("2d").drawImage(video, 0, 0);
    const blob = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", 0.92));
    alSacar(new File([blob], "camara.jpg", { type: "image/jpeg" }));
    dialogo.close();
  };

  // Se cierre como se cierre, hay que soltar la cámara (se apaga la lucecita).
  dialogo.addEventListener("close", () => {
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  });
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

// En el celular se ve una sección por vez; en pantallas grandes, todas. La
// sección va en la dirección (#ver-mapa), así funciona el botón "atrás".
function mostrarVista() {
  const vista = { "#ver-mapa": "mapa", "#ver-horas": "horas" }[location.hash] || "muro";
  document.body.dataset.vista = vista;
  $("#pestanas").querySelectorAll("a").forEach((a) => {
    if (a.dataset.vista === vista) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  scrollTo(0, 0);
}

function configurarPestanas() {
  // Dentro de la home alcanza con cambiar el final de la dirección, sin recargar.
  $("#pestanas [data-vista=muro]").href = "#ver-muro";
  $("#pestanas [data-vista=mapa]").href = "#ver-mapa";
  $("#pestanas [data-vista=horas]").href = "#ver-horas";
  addEventListener("hashchange", mostrarVista);
  mostrarVista();
}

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
