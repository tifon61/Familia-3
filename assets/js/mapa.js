// El mapa (Leaflet) con la familia y la sombra de la noche en tiempo real.
const Mapa = {
  crear(id, opciones) {
    const mapa = L.map(id, { worldCopyJump: true, minZoom: 0, zoomSnap: 0.25, ...opciones });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 12,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);
    return mapa;
  },

  iniciar() {
    Mapa.mapa = Mapa.crear("mapa", { scrollWheelZoom: false }).setView([5, 40], 1);
    Mapa.noche = L.polygon([], { stroke: false, fillColor: "#0f1c3f", fillOpacity: 0.42, interactive: false }).addTo(Mapa.mapa);
    Mapa.personas = L.layerGroup().addTo(Mapa.mapa);
    Mapa.dibujarNoche();
    // El mapa arranca oculto (detrás de la entrada, o en otra pestaña del
    // celular) y Leaflet mide 0 px. Cuando aparece, hay que avisarle.
    new ResizeObserver(() => {
      Mapa.mapa.invalidateSize();
      Mapa.encuadrar();
    }).observe(document.getElementById("mapa"));
  },

  // Que entre toda la familia. Una sola vez, para no pelear con quien lo mueve.
  encuadrar() {
    const puntos = Mapa.personas.getLayers().map((m) => m.getLatLng());
    if (Mapa.encuadrado || !puntos.length || !Mapa.mapa.getSize().x) return;
    Mapa.encuadrado = true;
    Mapa.mapa.fitBounds(L.latLngBounds(puntos), { padding: [48, 40], maxZoom: 5, animate: false });
  },

  // Para cada longitud, en qué latitud el Sol está justo en el horizonte. Esa
  // curva separa el día de la noche.
  dibujarNoche() {
    const rad = Math.PI / 180;
    const sol = Sol.posicion();
    const borde = [];
    for (let lon = -360; lon <= 360; lon += 3) {
      borde.push([Math.atan(-Math.cos((lon - sol.lon) * rad) / Math.tan(sol.lat * rad)) / rad, lon]);
    }
    const poloOscuro = sol.lat > 0 ? -89 : 89;
    Mapa.noche.setLatLngs([[poloOscuro, -360], ...borde, [poloOscuro, 360]]);
  },

  dibujarPersonas(familiares) {
    // Los que están en la misma ciudad van juntos; si no, se taparían.
    const grupos = new Map();
    familiares.filter((f) => f.comparte && f.lat !== "" && f.lat != null).forEach((f) => {
      const clave = `${(+f.lat).toFixed(1)},${(+f.lon).toFixed(1)}`;
      grupos.set(clave, [...(grupos.get(clave) || []), f]);
    });
    const firma = JSON.stringify([...grupos.values()].flat().map((f) => [f.nombre, f.avatar, f.lat, f.lon]));
    if (firma === Mapa.firma) return; // no cerrar un globito abierto por nada
    Mapa.firma = firma;

    Mapa.personas.clearLayers();
    grupos.forEach((grupo) => {
      const ancho = 36 + (grupo.length - 1) * 22;
      L.marker([grupo[0].lat, grupo[0].lon], {
        alt: `${grupo.map((f) => f.nombre).join(", ")} en ${grupo[0].ciudad}`,
        icon: L.divIcon({
          className: "marcador",
          html: grupo.map((f) => Util.avatar(f)).join(""),
          iconSize: [ancho, 36]
        })
      }).bindPopup(() => `
        <strong>${Util.esc(Util.lugar(grupo[0]))}</strong><br>
        ${Reloj.formatoHora(Reloj.ahora(grupo[0].zonaHoraria))}, ${Reloj.diferencia(Reloj.ahora(grupo[0].zonaHoraria))}<br>
        ${grupo.map((f) => `<a href="perfil.html?id=${encodeURIComponent(f.id)}">${Util.esc(f.nombre)}</a>`).join(" · ")}
      `).addTo(Mapa.personas);
    });
    Mapa.encuadrar();
  }
};
