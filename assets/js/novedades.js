// Qué pasó que me interese: reacciones y comentarios en mis publicaciones,
// respuestas donde comenté y publicaciones hechas conmigo. No se guarda en
// ningún lado: se calcula mirando los datos, igual que la bitácora.
// Lo usan la campanita (avisos.js) y el que muestra avisos con la app cerrada (sw.js).
const Novedades = {
  autores: (p) => [p.familiarId, ...String(p.con || "").split(",").filter(Boolean)],

  armar({ posts = [], reacciones = [], comentarios = [] }, yo, nombre) {
    const porId = new Map(posts.map((p) => [p.id, p]));
    const esMia = (p) => Novedades.autores(p).includes(yo);
    const lista = [];

    posts.forEach((p) => {
      if (p.familiarId !== yo && esMia(p)) {
        lista.push({ id: `con-${p.id}`, postId: p.id, familiarId: p.familiarId, fecha: p.fecha, texto: "publicó algo con vos" });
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
      const cita = String(c.texto).length > 90 ? String(c.texto).slice(0, 90) + "…" : c.texto;
      lista.push({ id: `c-${c.id}`, postId: p.id, familiarId: c.familiarId, fecha: c.fecha, texto: `comentó ${donde}: “${cita}”` });
    });
    // Las fechas son todas de la misma forma (ISO), así que se comparan como texto.
    return lista.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 40);
  }
};
