# Familia Alrededor del Mundo

Una red social privada para una familia repartida por el mundo: qué hora es
donde está cada uno, qué anda haciendo, dónde está (si quiere compartirlo) y
un muro con fotos, videos, reacciones y comentarios.

## Probarla en tu computadora

Con Node instalado, sin instalar nada más y sin tocar los datos reales:

```bash
node pruebas/servidor.js
```

Abrí http://localhost:8000 y entrá con la clave `prueba`.

Pruebas del backend:

```bash
node --test pruebas/*.test.js
```

## Cómo funciona

```
navegador (GitHub Pages)  →  Code.gs (Google Apps Script)  →  Google Sheet (datos)
   HTML + CSS + JS              revisa la clave               Google Drive (fotos)
```

| Archivo | Qué hace |
|---|---|
| `data/familiares.json` | Quiénes son, con ciudad y zona horaria iniciales |
| `google-apps-script/Code.gs` | El backend. Cada hoja de la planilla es una tabla |
| `assets/js/datos.js` | La única copia de los datos en el navegador; cuando cambia, se redibuja |
| `assets/js/api.js` | Backend, GPS, búsqueda de ciudades, clima, achicar fotos |
| `assets/js/sesion.js` | Entrada con nombre y clave |
| `assets/js/muro.js` | Publicaciones, reacciones y comentarios |
| `assets/js/reloj.js` | Zonas horarias y posición del Sol |
| `assets/js/mapa.js` | Mapa con la sombra de la noche |
| `assets/js/main.js`, `perfil.js` | Lo propio de cada página |
| `pruebas/` | Un Google de mentira para correr el backend real en tu compu |

### Ideas para aprender leyendo el código

- **XSS**: `Util.esc` en `util.js`, por qué nunca se mete texto ajeno directo en el HTML.
- **Flujo en una dirección**: `datos.js`, la misma idea que usa React.
- **Interfaz optimista**: `Muro.reaccionar`, pintar primero y confirmar después.
- **Concurrencia**: `conTurno` en `Code.gs`, qué pasa si dos escriben a la vez.
- **Un poco de astronomía**: `Sol` en `reloj.js`.

## La casa nueva (`casa/`)

`casa/index.html` es una página aparte con el modelo 3D del monoambiente en
construcción en seco (5 × 2,5 m, rollizos, placa cementicia, techo a un
agua). Usa [Three.js](https://threejs.org/): todo el modelo sale de un
objeto de datos (`EJEMPLO`) con medidas, muros, aberturas y muebles, que
también se puede editar desde la propia página.

## Puesta en marcha

Los pasos (planilla, clave, script y GitHub Pages) están en [`SETUP.md`](SETUP.md).

## Ideas para seguir

- Avisos cuando alguien publica (email desde Apps Script es lo más fácil).
- Varias fotos por publicación y álbumes por viaje.
- Cumpleaños.
- Una cuenta por persona en vez de una clave compartida.
