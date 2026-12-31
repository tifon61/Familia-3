// El collage del día: junta las fotos y notas de un día y, con cada toque, las
// acomoda distinto al azar.
const Collage = {
  MAXIMO: 12, // si hubo más, en cada vuelta entran otras
  dias: [],   // [{ dia: "2026-12-31", posts: [...] }], del más nuevo al más viejo
  n: 0,

  dibujar() {
    const porDia = new Map();
    Datos.posts.forEach((p) => {
      if (!Util.fotos(p).length && !p.descripcion) return;
      const dia = luxon.DateTime.fromISO(p.fecha).toISODate();
      porDia.set(dia, [...(porDia.get(dia) || []), p]);
    });
    // Con una sola cosa no hay nada que mezclar.
    const cosas = (posts) => posts.reduce((n, p) => n + (Util.fotos(p).length || 1), 0);
    Collage.dias = [...porDia].filter(([, posts]) => cosas(posts) > 1)
      .map(([dia, posts]) => ({ dia, posts })).sort((a, b) => (a.dia < b.dia ? 1 : -1));
    document.getElementById("btn-collage").hidden = !Collage.dias.length;
  },

  // ---------- El azar ----------

  // Parte la lista en dos, y cada mitad en dos, hasta que queda una cosa por
  // rincón. Cada corte pone las mitades al lado o una arriba de la otra. Como se
  // sabe la forma de cada foto, se puede calcular la del conjunto: por eso
  // encajan justo sin recortar ninguna.
  arbol(cosas) {
    if (cosas.length === 1) return { cosa: cosas[0], forma: cosas[0].forma };
    const corte = 1 + Math.floor(Math.random() * (cosas.length - 1));
    const a = Collage.arbol(cosas.slice(0, corte));
    const b = Collage.arbol(cosas.slice(corte));
    const alLado = Math.random() < 0.5;
    return { a, b, alLado, forma: alLado ? a.forma + b.forma : 1 / (1 / a.forma + 1 / b.forma) };
  },

  // De los cortes al lugar de cada cosa, en fracciones del total.
  ubicar(nodo, x = 0, y = 0, ancho = 1, alto = 1) {
    if (nodo.cosa) return [{ cosa: nodo.cosa, x, y, ancho, alto }];
    const { a, b, alLado, forma } = nodo;
    const parte = alLado ? a.forma / forma : forma / a.forma;
    return alLado
      ? [...Collage.ubicar(a, x, y, ancho * parte, alto), ...Collage.ubicar(b, x + ancho * parte, y, ancho * (1 - parte), alto)]
      : [...Collage.ubicar(a, x, y, ancho, alto * parte), ...Collage.ubicar(b, x, y + alto * parte, ancho, alto * (1 - parte))];
  },

  mezclar: (lista) => {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  },

  // Prueba muchos al azar y elige uno entre los que mejor llenan la pantalla sin
  // dejar ninguna foto demasiado chiquita.
  elegir(cosas, forma) {
    const intentos = Array.from({ length: 400 }, () => {
      const arbol = Collage.arbol(Collage.mezclar(cosas));
      const lugares = Collage.ubicar(arbol);
      const menor = Math.min(...lugares.map((l) => l.ancho * l.alto)) * cosas.length;
      return { lugares, forma: arbol.forma, puntos: Math.abs(Math.log(arbol.forma / forma)) + Math.max(0, 0.45 - menor) * 2 };
    }).sort((a, b) => a.puntos - b.puntos);
    return intentos[Math.floor(Math.random() * 10)];
  },

  // ---------- La pantalla ----------

  async abrir(n) {
    const { dia, posts } = Collage.dias[n];
    Collage.n = n;
    const titulo = luxon.DateTime.fromISO(dia).setLocale("es").toFormat("cccc d 'de' LLLL");
    document.getElementById("t-collage").textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1);
    document.getElementById("collage-antes").disabled = n === Collage.dias.length - 1;
    document.getElementById("collage-despues").disabled = n === 0;
    const mesa = document.getElementById("mesa-collage");
    mesa.innerHTML = `<p class="nota">Juntando las fotos...</p>`;
    Collage.cosas = [];

    // Hay que esperar las fotos: sin saber qué forma tienen no se pueden encajar.
    const cosas = (await Promise.all(posts.flatMap((p) => {
      const fotos = Util.fotos(p);
      return fotos.length ? fotos.map((u) => Collage.foto(u)) : [Collage.nota(p)];
    }))).filter(Boolean);
    if (Collage.dias[Collage.n]?.dia !== dia) return; // ya pasó a otro día
    if (!cosas.length) return (mesa.innerHTML = `<p class="nota">No se pudieron cargar las fotos. Probá de nuevo en un rato.</p>`);
    Collage.cosas = cosas;
    mesa.innerHTML = `<div id="collage"></div>`;
    mesa.firstElementChild.append(...cosas.map((c) => c.el));
    Collage.armar();
  },

  foto(direccion) {
    return new Promise((listo) => {
      const img = new Image();
      const el = document.createElement("div");
      el.append(img);
      img.alt = "";
      img.onload = () => listo({ el, forma: img.naturalWidth / img.naturalHeight });
      img.onerror = () => listo(null);
      setTimeout(() => listo(null), 12000); // una que no llega no frena a las demás
      img.src = direccion.replace(/sz=w\d+/, "sz=w800");
    });
  },

  nota(p) {
    const el = document.createElement("div");
    el.className = `nota-collage color-${Muro.color(p.familiarId)}`;
    const texto = p.descripcion.length > 110 ? p.descripcion.slice(0, 108).trimEnd() + "…" : p.descripcion;
    el.innerHTML = `<p>${Util.esc(texto)}</p><small>${Util.esc(Datos.persona(p.familiarId).nombre)}</small>`;
    return { el, texto, forma: 1 + Math.random() * 0.5 };
  },

  armar() {
    const mesa = document.getElementById("mesa-collage");
    if (!Collage.cosas?.length || !mesa.clientWidth) return;
    const elegidas = Collage.mezclar(Collage.cosas).slice(0, Collage.MAXIMO);
    const { lugares, forma } = Collage.elegir(elegidas, mesa.clientWidth / mesa.clientHeight);
    // El más grande que entra con esa forma.
    const ancho = Math.min(mesa.clientWidth, mesa.clientHeight * forma);
    const alto = ancho / forma;
    Object.assign(document.getElementById("collage").style, { width: `${ancho}px`, height: `${alto}px` });

    Collage.cosas.forEach((c) => c.el.classList.toggle("afuera", !elegidas.includes(c)));
    lugares.forEach(({ cosa, ...l }) => {
      const [w, h] = [l.ancho * ancho, l.alto * alto];
      Object.assign(cosa.el.style, {
        left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.ancho * 100}%`, height: `${l.alto * 100}%`,
        rotate: `${(Math.random() * 3 - 1.5).toFixed(2)}deg`, zIndex: Math.floor(Math.random() * 9)
      });
      if (!cosa.texto) return;
      // La letra más grande con la que entra el texto, y su palabra más larga.
      const palabra = Math.max(...cosa.texto.split(/\s+/).map((t) => t.length));
      const letra = Math.min(0.72 * Math.sqrt((w * h) / (cosa.texto.length + 12)), (w * 0.8) / (palabra * 0.62), 40);
      cosa.el.style.fontSize = `${Math.max(9, letra)}px`;
    });
  },

  montar() {
    const dialogo = document.getElementById("dialogo-collage");
    document.getElementById("btn-collage").onclick = () => {
      dialogo.showModal();
      Collage.abrir(0);
    };
    document.getElementById("collage-antes").onclick = () => Collage.abrir(Collage.n + 1);
    document.getElementById("collage-despues").onclick = () => Collage.abrir(Collage.n - 1);
    document.getElementById("btn-mezclar").onclick = Collage.armar;
    document.getElementById("mesa-collage").onclick = Collage.armar;
    addEventListener("resize", () => dialogo.open && Collage.armar());
  }
};
Collage.montar();
