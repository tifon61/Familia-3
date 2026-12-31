// Arma la bitácora de una persona a partir de lo que ya hizo en la app. No hay
// una tabla de "viajes": se calcula cada vez, juntando rastros sueltos.
const Bitacora = {
  fecha: (texto) => luxon.DateTime.fromISO(texto).setLocale("es"),

  armar(id) {
    const f = Datos.persona(id);
    const mio = (x) => x.familiarId === id;
    const rastros = [
      ...Datos.estadias.filter(mio).map((e) => ({ ...e, clase: "estadia", cuando: e.desde })),
      ...Datos.posts.filter((p) => mio(p) && p.ciudad).map((p) => ({ ...p, clase: "post", cuando: p.fecha })),
      ...Datos.resenas.filter((r) => mio(r) && r.ciudad).map((r) => ({ ...r, clase: "resena", cuando: r.fechaVisita || r.fecha }))
    ];
    // Todavía no se movió desde que existe la bitácora: empieza donde está.
    if (f.comparte && f.ciudad && f.ubicadoEn && !Datos.estadias.some(mio)) {
      rastros.push({ clase: "estadia", ciudad: f.ciudad, pais: f.pais, lat: f.lat, lon: f.lon, cuando: f.ubicadoEn, origen: "auto" });
    }
    rastros.sort((a, b) => Bitacora.fecha(a.cuando) - Bitacora.fecha(b.cuando));

    // Rastros seguidos en la misma ciudad son una sola parada.
    const paradas = [];
    rastros.forEach((r) => {
      let p = paradas[paradas.length - 1];
      if (!p || p.ciudad !== r.ciudad || p.pais !== r.pais) {
        p = { ciudad: r.ciudad, pais: r.pais, desde: r.cuando, hasta: "", rastros: [] };
        paradas.push(p);
      }
      if (r.hasta) p.hasta = r.hasta;
      p.rastros.push(r);
    });

    // Las publicaciones no guardan coordenadas: se toman de cualquier otro
    // dato de la familia sobre la misma ciudad.
    paradas.forEach((p) => {
      const conPunto = [...p.rastros, ...Datos.estadias, ...Datos.familiares, ...Datos.semilla, ...Datos.resenas]
        .find((x) => x.ciudad === p.ciudad && x.pais === p.pais && x.lat !== "" && x.lat != null);
      if (conPunto) Object.assign(p, { lat: +conPunto.lat, lon: +conPunto.lon });
    });
    return paradas;
  },

  resumen(paradas) {
    const unicos = (campo) => new Set(paradas.map((p) => p[campo]).filter(Boolean)).size;
    const puntos = paradas.filter((p) => p.lat != null);
    const km = puntos.slice(1).reduce((s, p, i) => s + Bitacora.distancia(puntos[i], p), 0);
    return { ciudades: unicos("ciudad"), paises: unicos("pais"), km: Math.round(km) };
  },

  // Kilómetros en línea recta sobre la esfera (fórmula del haversine).
  distancia(a, b) {
    const rad = Math.PI / 180;
    const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  },

  periodo(p, siguiente) {
    const texto = (f) => Bitacora.fecha(f).toFormat("d LLL yyyy");
    const fin = p.hasta || siguiente?.desde;
    if (!fin) return `Desde el ${texto(p.desde)}`;
    return texto(p.desde) === texto(fin) ? texto(p.desde) : `${texto(p.desde)} al ${texto(fin)}`;
  }
};
