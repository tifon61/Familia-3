// Utilidades de hora local por zona horaria (IANA), usando Luxon.
const Reloj = {
  local() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  },
  ahora(zonaHoraria) {
    return luxon.DateTime.now().setZone(zonaHoraria);
  },
  formatoHora(dt) {
    return dt.toFormat("HH:mm");
  },
  formatoDia(dt) {
    return dt.setLocale("es").toFormat("cccc d 'de' LLLL");
  },

  // Diferencia con MI hora: más útil que "UTC+10".
  diferencia(dt) {
    const minutos = dt.offset - luxon.DateTime.now().offset;
    if (minutos === 0) return "misma hora que vos";
    const h = Math.floor(Math.abs(minutos) / 60);
    const m = Math.abs(minutos) % 60;
    return `${h ? h + " h" : ""}${m ? ` ${m} min` : ""} ${minutos > 0 ? "más" : "menos"} que vos`.trim();
  },

  // "mañana" / "ayer" si allá es otro día que acá.
  otroDia(dt, referencia = luxon.DateTime.now()) {
    const dia = (d) => Date.UTC(d.year, d.month - 1, d.day);
    const dif = Math.round((dia(dt) - dia(referencia)) / 86400000);
    return dif > 0 ? "mañana" : dif < 0 ? "ayer" : "";
  },

  // ¿Es buena hora para llamar? 1 = sí, 0.5 = justo, 0 = durmiendo.
  despierto(dt) {
    if (dt.hour >= 9 && dt.hour < 22) return 1;
    if (dt.hour === 8 || dt.hour === 22) return 0.5;
    return 0;
  }
};

// Dónde está el Sol. Es una aproximación (error de pocos minutos), suficiente
// para pintar el cielo de cada uno y la sombra de la noche en el mapa.
const Sol = {
  posicion(fecha = new Date()) {
    const dia = (fecha - Date.UTC(fecha.getUTCFullYear(), 0, 1)) / 86400000;
    const horas = fecha.getUTCHours() + fecha.getUTCMinutes() / 60;
    return {
      // El eje de la Tierra está inclinado 23,44°: por eso hay estaciones.
      lat: -23.44 * Math.cos((2 * Math.PI * (dia + 10)) / 365.25),
      // La Tierra gira 15° por hora; a las 12 UTC el Sol está sobre Greenwich.
      lon: (12 - horas) * 15
    };
  },

  // Altura del Sol en grados: >0 es de día, <0 de noche.
  altura(lat, lon, fecha) {
    const rad = Math.PI / 180;
    const s = Sol.posicion(fecha);
    return Math.asin(
      Math.sin(lat * rad) * Math.sin(s.lat * rad) +
      Math.cos(lat * rad) * Math.cos(s.lat * rad) * Math.cos((lon - s.lon) * rad)
    ) / rad;
  },

  // "dia" | "crepusculo" | "noche" para una persona.
  cielo(f) {
    let altura;
    if (f.lat !== "" && f.lat != null) {
      altura = Sol.altura(f.lat, f.lon);
    } else {
      const h = Reloj.ahora(f.zonaHoraria).hour; // sin coordenadas, por la hora
      altura = h >= 8 && h < 18 ? 30 : h >= 6 && h < 20 ? 0 : -30;
    }
    return altura > 6 ? "dia" : altura > -6 ? "crepusculo" : "noche";
  }
};
