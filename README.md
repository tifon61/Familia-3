# Familia Sedienta

Una red social para una familia repartida por el mundo: qué hora es
donde está cada uno, qué anda haciendo, dónde está (si quiere compartirlo) y
un muro con fotos, videos, reacciones y comentarios, reseñas con puntaje
(lugares, películas, series, libros y comidas) y una bitácora de viajes de cada
uno que se arma sola.

## Probarla en tu computadora

Con Node instalado, sin instalar nada más y sin tocar los datos reales:

```bash
node pruebas/servidor.js
```

Abrí http://localhost:8000 y elegí un nombre.

Pruebas del backend:

```bash
node --test pruebas/*.test.js
```

## Cómo funciona

```
navegador (GitHub Pages)  →  Code.gs (Google Apps Script)  →  Google Sheet (datos)
   HTML + CSS + JS              guarda y lee                  Google Drive (fotos)
```

| Archivo | Qué hace |
|---|---|
| `data/familiares.json` | Quiénes son, con ciudad y zona horaria iniciales |
| `google-apps-script/Code.gs` | El backend. Cada hoja de la planilla es una tabla |
| `assets/js/datos.js` | La única copia de los datos en el navegador; cuando cambia, se redibuja |
| `assets/js/api.js` | Backend, GPS, búsqueda de ciudades, clima, achicar fotos |
| `assets/js/sesion.js` | Entrada: elegir quién sos (y clave, si está activada) |
| `assets/js/muro.js` | Publicaciones, reacciones y comentarios |
| `assets/js/reloj.js` | Zonas horarias y posición del Sol |
| `assets/js/mapa.js` | Mapa con la sombra de la noche |
| `assets/js/marco.js` | Lo que se repite en todas las páginas: entrada, menú, visor de fotos |
| `assets/js/novedades.js` | Calcula qué pasó que te interese (reacciones, comentarios, etiquetas) |
| `assets/js/avisos.js`, `sw.js` | La campanita, y los avisos con la app cerrada |
| `assets/js/camara.js` | Sacar una foto, con la cámara del celular o la webcam |
| `assets/js/pegatinas.js` | Stickers, GIF e imágenes en los comentarios |
| `assets/js/explicar.js` | "¿Qué es?": buscar conceptos en Wikipedia |
| `assets/js/fondo.js` | El collage de fondo con las últimas fotos |
| `assets/js/collage.js` | El collage del día, armado al azar |
| `assets/js/cielo.js` | El cielo y el clima de cada uno en este momento |
| `assets/js/tutorial.js` | El tutorial por pasos de la primera vez |
| `assets/js/tema.js` | Modo claro u oscuro |
| `assets/js/musica.js` | Buscar, elegir y escuchar canciones (fragmentos de Apple Music) |
| `assets/js/bitacora.js` | Arma los viajes de cada uno a partir de lo que ya hizo en la app |
| `assets/js/main.js`, `perfil.js`, `resenas.js`, `viajes.js` | Lo propio de cada página |
| `pruebas/` | Un Google de mentira para correr el backend real en tu compu |

### Ideas para aprender leyendo el código

- **XSS**: `Util.esc` en `util.js`, por qué nunca se mete texto ajeno directo en el HTML.
- **Flujo en una dirección**: `datos.js`, la misma idea que usa React.
- **Interfaz optimista**: `Muro.reaccionar`, pintar primero y confirmar después.
- **Concurrencia**: `conTurno` en `Code.gs`, qué pasa si dos escriben a la vez.
- **Criptografía**: `Curva` en `Code.gs`, cómo se firma un mensaje sin revelar la clave.
- **Un poco de astronomía**: `Sol` en `reloj.js`.

## La casa nueva (`casa/`)

`casa/index.html` es una página aparte con el modelo 3D del monoambiente en
construcción en seco (5 × 2,5 m, rollizos, placa cementicia, techo a un
agua). Usa [Three.js](https://threejs.org/): todo el modelo sale de un
objeto de datos (`EJEMPLO`) con medidas, muros, aberturas y muebles, que
también se puede editar desde la propia página.

## Puesta en marcha

Los pasos (planilla, script y GitHub Pages) están en [`SETUP.md`](SETUP.md).

## Ideas para seguir

- Álbumes por viaje.
- Cumpleaños.
- Una cuenta por persona.
