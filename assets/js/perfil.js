// La página de una persona: su hora, dónde está y sus publicaciones.
const idFamiliar = new URLSearchParams(location.search).get("id");
const cabecera = document.getElementById("perfil-header");
const form = document.getElementById("form-perfil");
const btnEditar = document.getElementById("btn-editar");

function dibujar() {
  Marco.dibujar();
  if (!Datos.semilla.some((f) => f.id === idFamiliar)) {
    cabecera.innerHTML = "<p>No encontramos ese perfil.</p>";
    return;
  }
  const f = Datos.persona(idFamiliar);
  document.title = `${f.nombre} · Familia Sedienta`;
  cabecera.className = `perfil-header ${Cielo.clases(f)}`;
  const c = Cielo.de(f);
  cabecera.innerHTML = `
    ${Cielo.escena(f)}
    ${Util.avatar(f, "grande")}
    <div>
      <h1>${Util.esc(f.nombre)}</h1>
      <p>${f.comparte ? Util.esc(Util.lugar(f)) : "No comparte su ubicación"}${c ? `. ${c.grados}°, ${c.texto}` : ""}</p>
      <p class="hora" id="hora"></p>
      <p id="dia"></p>
      ${f.estado ? `<p class="estado">${Util.esc(f.estado.emoji)} ${Util.esc(f.estado.texto)}</p>` : ""}
      ${f.bio ? `<p>${Util.esc(f.bio)}</p>` : ""}
    </div>`;
  dibujarHora();
  const viajes = document.getElementById("ver-bitacora");
  viajes.hidden = false;
  viajes.href = `viajes.html?id=${encodeURIComponent(idFamiliar)}`;
  btnEditar.hidden = idFamiliar !== Sesion.actual.familiarId;
  document.getElementById("ver-tutorial").hidden = idFamiliar !== Sesion.actual.familiarId;
  Muro.mosaico(document.getElementById("historico"), Datos.posts.filter((p) => Novedades.autores(p).includes(idFamiliar)),
    `${f.nombre} todavía no publicó nada.`);
  Cielo.buscar([f], dibujar);
}

function dibujarHora() {
  const hora = document.getElementById("hora");
  if (!hora) return;
  const dt = Reloj.ahora(Datos.persona(idFamiliar).zonaHoraria);
  hora.textContent = Reloj.formatoHora(dt);
  document.getElementById("dia").textContent = `${Reloj.formatoDia(dt)}, ${Reloj.diferencia(dt)}`;
}

// La foto nueva se ve en el círculo antes de guardarla.
let fotoNueva = null;
function mostrarFoto(archivo) {
  fotoNueva = archivo;
  const previo = document.getElementById("avatar-previo");
  previo.innerHTML = Util.avatar(Datos.persona(idFamiliar), "grande");
  if (!archivo) return;
  const img = new Image();
  img.src = URL.createObjectURL(archivo);
  img.alt = "Foto nueva";
  img.onload = () => URL.revokeObjectURL(img.src);
  img.onerror = () => {
    mostrarFoto(null);
    Util.avisar("Este navegador no puede leer esa foto. Probá con una en JPG o PNG.", true);
  };
  previo.firstElementChild.querySelector("img")?.remove();
  previo.firstElementChild.append(img);
}
document.getElementById("btn-camara").onclick = () => Camara.sacar(mostrarFoto, "user");
form.avatarArchivo.onchange = () => {
  if (form.avatarArchivo.files[0]) mostrarFoto(form.avatarArchivo.files[0]);
  form.avatarArchivo.value = ""; // para poder elegir la misma otra vez
};

btnEditar.onclick = () => {
  const f = Datos.persona(idFamiliar);
  form.nombre.value = f.nombre;
  form.bio.value = f.bio || "";
  mostrarFoto(null);
  form.hidden = !form.hidden;
};

form.onsubmit = async (e) => {
  e.preventDefault();
  const ok = await Util.conEspera(form.querySelector("[type=submit]"), "Guardando...", async () => {
    // Se manda la foto actual: si no eligió otra, tiene que quedar la misma.
    const perfil = { nombre: form.nombre.value.trim(), bio: form.bio.value.trim(), avatar: Datos.persona(idFamiliar).avatar };
    if (fotoNueva) {
      const listo = await Api.prepararArchivo(fotoNueva, 400);
      Object.assign(perfil, { avatarBase64: listo.base64, avatarFileName: listo.nombre, avatarMimeType: listo.tipo });
    }
    return Datos.enviar("perfil", { perfil });
  });
  if (ok) {
    form.reset();
    form.hidden = true;
  }
};

Datos.iniciar(dibujar);
setInterval(dibujarHora, 5000);
