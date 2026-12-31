// La campanita, y los avisos en el teléfono con la app cerrada.
const Avisos = {
  CLAVE: "familia.push", // en este aparato: quién pidió avisos y con qué dirección
  lista: [],
  pendiente: new URLSearchParams(location.search).get("post"), // vengo de tocar un aviso

  // Hasta qué fecha ya miró esta persona, en este aparato.
  claveVisto: () => `familia.visto.${Sesion.actual.familiarId}`,

  // ¿Quiere enterarse de cada publicación? Se guarda desde cuándo (las de antes no
  // cuentan como novedad) o "no". Viene activado, y es por aparato.
  claveTodo: () => `familia.todo.${Sesion.actual.familiarId}`,
  desde: () => localStorage.getItem(Avisos.claveTodo()),
  quiereTodo: () => (Avisos.desde() === "no" ? "no" : "si"),

  elegirTodo(si) {
    const ultima = Datos.posts.map((p) => p.fecha).sort().pop();
    localStorage.setItem(Avisos.claveTodo(), si ? ultima || new Date(0).toISOString() : "no");
  },

  dibujar() {
    if (Datos.fresco && Datos.posts.length && !Avisos.desde()) Avisos.elegirTodo(true);
    const anterior = Avisos.lista[0]?.fecha;
    const nombre = (id) => Datos.persona(id).nombre;
    Avisos.lista = Novedades.armar(Datos, Sesion.actual.familiarId, nombre, Avisos.desde());
    const ultima = Avisos.lista[0]?.fecha || "";
    // Primera vez en este aparato: lo de antes ya se da por visto.
    if (Datos.posts.length && localStorage.getItem(Avisos.claveVisto()) === null) localStorage.setItem(Avisos.claveVisto(), ultima);

    // Si llegó algo mientras miraba la página, y el teléfono no lo va a avisar.
    if (Avisos.arrancado && ultima > (anterior || "") && !Avisos.activos()) {
      const n = Avisos.lista[0];
      Util.avisar(`${nombre(n.familiarId)} ${n.texto}`);
    }
    Avisos.arrancado ||= Datos.fresco;

    Avisos.contar();
    Avisos.dibujarPermiso();
    if (Datos.fresco) Avisos.revisarSuscripcion();
    Avisos.contarleAlSw();
    // Después de que la página termine de dibujar sus publicaciones.
    if (Avisos.pendiente) setTimeout(() => Avisos.ir(Avisos.pendiente));
  },

  contar() {
    const visto = localStorage.getItem(Avisos.claveVisto()) || "";
    const n = Avisos.lista.filter((x) => x.fecha > visto).length;
    const boton = document.getElementById("btn-avisos");
    boton.querySelector("b").textContent = n > 9 ? "9+" : n || "";
    boton.setAttribute("aria-label", n ? `Novedades: ${n} sin ver` : "Novedades");
    // El numerito en el ícono de la app, si está instalada.
    (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {});
  },

  abrir() {
    const visto = localStorage.getItem(Avisos.claveVisto()) || "";
    document.getElementById("lista-avisos").innerHTML = Avisos.lista.map((n) => {
      const f = Datos.persona(n.familiarId);
      return `<li class="${n.fecha > visto ? "nueva" : ""}"><button data-post="${Util.esc(n.postId)}">
        ${Util.avatar(f)}<span><strong>${Util.esc(f.nombre)}</strong> ${Util.esc(n.texto)} <small>${Util.hace(n.fecha)}</small></span></button></li>`;
    }).join("") || `<li class="vacio">Cuando haya algo nuevo, aparece acá.</li>`;
    Avisos.dibujarPermiso();
    document.getElementById("dialogo-avisos").showModal();
    localStorage.setItem(Avisos.claveVisto(), Avisos.lista[0]?.fecha || visto);
    Avisos.contar();
  },

  // Lleva a una publicación, desde cualquier página.
  ir(postId) {
    if (document.body.dataset.pagina !== "muro") {
      location.href = `index.html?post=${encodeURIComponent(postId)}`;
      return;
    }
    const mostrar = () => {
      const el = [...document.querySelectorAll("#feed .postal")].find((p) => p.dataset.id === postId);
      if (!el) {
        if (!Datos.fresco) return; // capaz todavía no se bajó
        Util.avisar("Esa publicación ya no está.");
      }
      Avisos.pendiente = null;
      if (location.search) history.replaceState(null, "", location.pathname + location.hash);
      if (!el) return;
      el.scrollIntoView({ block: "start" });
      el.classList.remove("destacada");
      requestAnimationFrame(() => el.classList.add("destacada"));
    };
    if (document.body.dataset.vista === "muro") return mostrar();
    // Cambiar de pestaña vuelve arriba de todo: recién después se baja.
    addEventListener("hashchange", mostrar, { once: true });
    location.hash = "#ver-muro";
  },

  // ---------- Avisos con la app cerrada ----------

  guardado() {
    try { return JSON.parse(localStorage.getItem(Avisos.CLAVE)); } catch { return null; }
  },

  activos() {
    return Avisos.soporta() && Notification.permission === "granted" &&
      Avisos.guardado()?.familiarId === Sesion.actual.familiarId;
  },

  soporta: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,

  dibujarPermiso() {
    const boton = document.getElementById("btn-permiso");
    const nota = document.getElementById("nota-permiso");
    // El iPad dice ser una Mac: se lo reconoce porque tiene pantalla táctil.
    const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const iphone = apple && !navigator.standalone;
    document.querySelector("#con-todo input").checked = Avisos.quiereTodo() === "si";
    const activos = Avisos.activos();
    boton.hidden = !Datos.clavePush || !Avisos.soporta() || iphone;
    boton.textContent = activos ? "Desactivar en este aparato" : "Avisarme aunque la app esté cerrada";
    nota.hidden = !Datos.clavePush;
    nota.textContent = iphone
      ? "Para que el iPhone te avise: tocá Compartir, después “Agregar a inicio”, y abrí la app desde ese ícono."
      : !Avisos.soporta() ? "Este navegador no permite avisos con la app cerrada."
      : activos ? "Este aparato te avisa aunque la app esté cerrada."
      : "Se activa en cada aparato por separado.";
  },

  async activar() {
    if ((await Notification.requestPermission()) !== "granted") {
      throw new Error("El navegador tiene bloqueados los avisos. Habilitalos en el candado, al lado de la dirección.");
    }
    await navigator.serviceWorker.register("sw.js");
    const registro = await navigator.serviceWorker.ready;
    let sub;
    try {
      sub = (await registro.pushManager.getSubscription()) ||
        (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Datos.clavePush }));
    } catch {
      throw new Error(navigator.brave
        ? "Brave trae los avisos apagados. En brave://settings/privacy activá “Usar los servicios de Google para mensajería push”, reiniciá Brave y probá de nuevo."
        : "El navegador no pudo activar los avisos.");
    }
    await Avisos.suscribir(sub.endpoint);
  },

  async suscribir(endpoint) {
    const todo = Avisos.quiereTodo();
    await Api.pedir("suscribir", { endpoint, todo });
    localStorage.setItem(Avisos.CLAVE, JSON.stringify({ familiarId: Sesion.actual.familiarId, endpoint, todo }));
  },

  async desactivar() {
    const endpoint = Avisos.guardado()?.endpoint;
    localStorage.removeItem(Avisos.CLAVE);
    if (!endpoint) return;
    const registro = await navigator.serviceWorker.getRegistration();
    await (await registro?.pushManager.getSubscription())?.unsubscribe();
    await Api.pedir("desuscribir", { endpoint });
  },

  // El navegador puede cambiar la dirección por su cuenta: se controla una vez
  // por visita, para no dejar de recibir avisos sin enterarse.
  async revisarSuscripcion() {
    if (Avisos.revisado || !Datos.clavePush || !Avisos.activos()) return;
    Avisos.revisado = true;
    try {
      const registro = await navigator.serviceWorker.getRegistration();
      const sub = await registro?.pushManager.getSubscription();
      if (sub?.endpoint !== Avisos.guardado().endpoint) await Avisos.activar();
      else if (Avisos.guardado().todo !== Avisos.quiereTodo() && Datos.conVariasFotos) await Avisos.suscribir(sub.endpoint);
    } catch (err) {
      console.warn("No se pudo revisar la suscripción:", err);
    }
  },

  // sw.js no puede leer localStorage: se le deja anotado lo que necesita.
  async contarleAlSw() {
    if (!Avisos.activos()) return;
    const nota = JSON.stringify({
      url: new URL(APP_CONFIG.APPS_SCRIPT_URL, location.href).href,
      ...Sesion.actual,
      desde: Avisos.desde(),
      nombres: Object.fromEntries(Datos.familiares.map((f) => [f.id, f.nombre]))
    });
    if (nota === Avisos.notaSw) return;
    Avisos.notaSw = nota;
    await (await caches.open("familia-avisos")).put("quien-soy", new Response(nota));
  },

  async olvidar() {
    await Avisos.desactivar();
    await caches.delete("familia-avisos");
    await caches.delete("familia-imagenes");
  }
};

document.getElementById("btn-avisos").onclick = Avisos.abrir;
document.getElementById("lista-avisos").onclick = (e) => {
  const boton = e.target.closest("[data-post]");
  if (!boton) return;
  document.getElementById("dialogo-avisos").close();
  Avisos.ir(boton.dataset.post);
};
document.getElementById("btn-permiso").onclick = async (e) => {
  const activos = Avisos.activos();
  await Util.conEspera(e.target, "Un momento...", activos ? Avisos.desactivar : Avisos.activar);
  Avisos.dibujarPermiso();
  Avisos.contarleAlSw();
};
document.querySelector("#con-todo input").onchange = async (e) => {
  const casilla = e.target;
  const antes = Avisos.desde();
  Avisos.elegirTodo(casilla.checked);
  if (Avisos.activos()) {
    casilla.disabled = true;
    try {
      await Avisos.suscribir(Avisos.guardado().endpoint);
    } catch (err) {
      localStorage.setItem(Avisos.claveTodo(), antes); // que diga lo que de verdad quedó
      Util.avisar(err.message, true);
    }
    casilla.disabled = false;
  }
  Avisos.dibujar();
};
navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.ir) Avisos.ir(e.data.ir);
  else if (Datos.familiares.length) Datos.actualizar(true);
});
