// El "estado" de la app: una sola copia de los datos. Cuando cambian, se llama
// a Datos.alCambiar y la página se vuelve a dibujar. Los datos van siempre en
// una dirección: backend → Datos → pantalla.
const Datos = {
  CACHE: "familia.cache",
  semilla: [],
  familiares: [],
  posts: [],
  reacciones: [],
  comentarios: [],
  resenas: [],
  estadias: [],
  conResenas: false, // false si el script de Google es anterior a las reseñas
  clavePush: "",    // vacía si es anterior a los avisos y las etiquetas
  conMusica: false, // lo mismo, para las canciones
  conVariasFotos: false,
  conPegatinas: false,
  conExplicaciones: false,
  fresco: false,    // false mientras se muestra lo guardado de la última vez
  alCambiar() {},

  async iniciar(alCambiar) {
    Datos.alCambiar = alCambiar;
    // "no-cache": preguntar siempre si la lista cambió, así quien se suma a la
    // familia aparece enseguida. Si no cambió, no se vuelve a bajar.
    Datos.semilla = await (await fetch("data/familiares.json", { cache: "no-cache" })).json();

    if (!Sesion.cargar() || !Datos.semilla.some((f) => f.id === Sesion.actual.familiarId)) {
      Datos.aplicar(await Sesion.entrar(Datos.semilla));
    } else {
      document.body.classList.remove("sin-sesion");
      // Google tarda 2-3 segundos: mientras tanto se muestra lo último visto.
      const previo = localStorage.getItem(Datos.CACHE);
      if (previo) Datos.aplicar(JSON.parse(previo), false, true);
      await Datos.actualizar();
    }

    // Novedades cada minuto y medio, solo con la pestaña a la vista.
    setInterval(() => document.hidden || Datos.actualizar(true), 90000);
    document.addEventListener("visibilitychange", () => document.hidden || Datos.actualizar(true));
  },

  async actualizar(enSilencio = false) {
    try {
      Datos.aplicar(await Api.pedir("leer"));
    } catch (err) {
      if (err.codigo === "clave") {
        Datos.aplicar(await Sesion.entrar(Datos.semilla, "Escribí la clave de la familia para seguir."));
      } else if (!enSilencio) {
        Util.avisar(err.message, true);
        Datos.aplicar({}, true);
      }
    }
  },

  // Manda una acción y redibuja con lo que responde el backend.
  async enviar(accion, datos) {
    Datos.aplicar(await Api.pedir(accion, datos));
    return true;
  },

  aplicar(r, soloSiVacio = false, guardado = false) {
    if (soloSiVacio && Datos.familiares.length) return;
    const porId = (lista) => Object.fromEntries((lista || []).map((x) => [x.familiarId, x]));
    const ubicaciones = porId(r.ubicaciones);
    const perfiles = porId(r.perfiles);
    const estados = porId(r.estados);

    // Lo fijo (familiares.json) + lo que cada uno fue actualizando.
    Datos.familiares = Datos.semilla.map((f) => {
      const u = ubicaciones[f.id];
      const p = perfiles[f.id] || {};
      const conLugar = u && (u.ciudad || u.compartir === "no");
      return {
        ...f,
        ...(conLugar ? { ciudad: u.ciudad, pais: u.pais, lat: u.lat, lon: u.lon } : {}),
        zonaHoraria: (u && u.zonaHoraria) || f.zonaHoraria,
        ubicadoEn: u && u.ciudad ? u.actualizadoEn : "",
        comparte: !(u && u.compartir === "no"),
        nombre: p.nombre || f.nombre,
        avatar: p.avatar || f.avatar,
        bio: p.bio || f.bio,
        estado: Datos.estadoVigente(estados[f.id])
      };
    });
    Datos.posts = [...(r.posts || [])].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    Datos.reacciones = r.reacciones || [];
    Datos.comentarios = r.comentarios || [];
    Datos.resenas = r.resenas || [];
    Datos.estadias = r.estadias || [];
    Datos.conResenas = Boolean(r.resenas);
    Datos.clavePush = r.clavePush || "";
    Datos.conMusica = Boolean(r.musica);
    Datos.conVariasFotos = Boolean(r.variasFotos);
    Datos.conPegatinas = Boolean(r.pegatinas);
    Datos.conExplicaciones = Boolean(r.explicaciones);
    Datos.fresco = !guardado;
    if (r.posts) {
      try { localStorage.setItem(Datos.CACHE, JSON.stringify(r)); } catch { /* sin lugar: no importa */ }
    }
    Datos.alCambiar();
  },

  // "Desayunando" de hace dos días ya no dice nada: vence a las 12 horas.
  estadoVigente(e) {
    if (!e || !(e.emoji || e.texto)) return null;
    return Date.now() - new Date(e.actualizadoEn) < 12 * 3600 * 1000 ? e : null;
  },

  persona(id) {
    return Datos.familiares.find((f) => f.id === id) || { id, nombre: id, avatar: "" };
  },

  yo() {
    return Datos.persona(Sesion.actual?.familiarId);
  }
};
