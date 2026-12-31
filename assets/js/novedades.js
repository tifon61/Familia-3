// Qué pasó que me interese: reacciones y comentarios en mis publicaciones,
// respuestas donde comenté y publicaciones hechas conmigo. No se guarda en
// ningún lado: se calcula mirando los datos, igual que la bitácora.
// Lo usan la campanita (avisos.js) y el que muestra avisos con la app cerrada (sw.js).
const Novedades = {
  autores: (p) => [p.familiarId, ...String(p.con || "").split(",").filter(Boolean)],

  cita: (texto) => (String(texto).length > 90 ? String(texto).slice(0, 90) + "…" : String(texto)),

  comentario(c, donde) {
    if (!c.imagen) return `comentó ${donde}: “${Novedades.cita(c.texto)}”`;
    const que = String(c.imagen).includes('"sticker"') ? "un sticker" : "una imagen";
    return c.texto ? `comentó ${donde} con ${que}: “${Novedades.cita(c.texto)}”` : `mandó ${que} en ${donde}`;
  },

  describir(p) {
    let fotos = 0;
    try { fotos = p.fotos ? JSON.parse(p.fotos).length + 1 : 0; } catch { /* se dice "una foto" */ }
    const que = p.tipo === "video" ? "publicó un video" : fotos > 1 ? `publicó ${fotos} fotos`
      : p.tipo === "foto" ? "publicó una foto" : p.cancion && !p.descripcion ? "compartió una canción"
      : p.explicacion && !p.descripcion ? "compartió algo para aprender" : "publicó";
    return p.descripcion ? `${que}: “${Novedades.cita(p.descripcion)}”` : que;
  },

  // "desde": a partir de qué fecha contar también las publicaciones de los demás
  // ("no" o vacío si esta persona no quiere enterarse de cada una).
  armar({ posts = [], reacciones = [], comentarios = [] }, yo, nombre, desde) {
    const porId = new Map(posts.map((p) => [p.id, p]));
    const esMia = (p) => Novedades.autores(p).includes(yo);
    const lista = [];

    posts.forEach((p) => {
      if (p.familiarId !== yo && esMia(p)) {
        lista.push({ id: `con-${p.id}`, postId: p.id, familiarId: p.familiarId, fecha: p.fecha, texto: "publicó algo con vos" });
      } else if (!esMia(p) && desde && desde !== "no" && p.fecha > desde) {
        lista.push({ id: `p-${p.id}`, postId: p.id, familiarId: p.familiarId, fecha: p.fecha, texto: Novedades.describir(p) });
      }
    });
    reacciones.forEach((r) => {
      const p = porId.get(r.postId);
      if (!p || !r.fecha || r.familiarId === yo || !esMia(p)) return;
      lista.push({ id: `r-${p.id}-${r.familiarId}`, postId: p.id, familiarId: r.familiarId, fecha: r.fecha, texto: `reaccionó ${r.emoji} a tu publicación` });
    });
    comentarios.forEach((c) => {
      const p = porId.get(c.postId);
      if (!p || c.familiarId === yo) return;
      const enCharla = comentarios.some((o) => o.postId === p.id && o.familiarId === yo && o.fecha < c.fecha);
      if (!esMia(p) && !enCharla) return;
      const donde = esMia(p) ? "tu publicación" : p.familiarId === c.familiarId ? "su publicación" : `la publicación de ${nombre(p.familiarId)}`;
      lista.push({ id: `c-${c.id}`, postId: p.id, familiarId: c.familiarId, fecha: c.fecha, texto: Novedades.comentario(c, donde) });
    });
    // Las fechas son todas de la misma forma (ISO), así que se comparan como texto.
    return lista.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 40);
  }
};
