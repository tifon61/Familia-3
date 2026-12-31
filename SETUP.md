# Guía de configuración (paso a paso)

Esta app tiene dos partes:

1. **El sitio** (mapa + relojes + perfiles) — no necesita configuración, se publica solo con GitHub Pages.
2. **El backend de fotos/videos** — corre gratis en tu cuenta de Google usando Google Apps Script + una Google Sheet + una carpeta de Drive. Estos son los pasos para activarlo.

No hace falta crear credenciales OAuth ni tocar Google Cloud Console: Apps Script se ocupa de eso por vos.

## Paso 1 — Crear la carpeta de Drive

1. Entrá a [Google Drive](https://drive.google.com) con la cuenta que va a "ser dueña" del álbum familiar (puede ser la tuya).
2. Creá una carpeta nueva, por ejemplo `Familia - Fotos y Videos`.
3. Abrila y copiá el ID de la carpeta: es la parte de la URL después de `/folders/`.
   Ejemplo: `https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrSt` → el ID es `1AbCdEfGhIjKlMnOpQrSt`.

## Paso 2 — Crear la Google Sheet + el script

1. Entrá a [Google Sheets](https://sheets.google.com) y creá una planilla nueva, por ejemplo `Familia - Base de datos`.
2. Menú **Extensiones → Apps Script**. Se abre un editor de código en una pestaña nueva.
3. Borrá el contenido de `Code.gs` que aparece por defecto y pegá todo el contenido del archivo [`google-apps-script/Code.gs`](google-apps-script/Code.gs) de este repositorio.
4. En la línea `const FOLDER_ID = "PON_AQUI_EL_ID_DE_TU_CARPETA_DE_DRIVE";` reemplazá el texto por el ID que copiaste en el Paso 1.
5. Guardá el proyecto (ícono de disquete, o `Ctrl+S`).

## Paso 3 — Elegir la clave y publicar el script

1. En el editor de Apps Script: **Configuración del proyecto** (el engranaje) → **Propiedades de la secuencia de comandos** → **Agregar propiedad**.
   - Propiedad: `CLAVE_FAMILIA`
   - Valor: una frase larga que solo conozca la familia (ej. cuatro palabras al azar).

   La clave no se escribe nunca en el código, porque el repositorio es público. Pasala por un chat privado.
2. Arriba a la derecha: **Implementar → Nueva implementación**, tipo **Aplicación web**.
   - **Ejecutar como**: Yo (tu cuenta).
   - **Quién tiene acceso**: Cualquier usuario. (La clave la revisa el script.)
3. Tocá **Implementar** y autorizá el script la primera vez.
4. Copiá la **URL de la aplicación web** (termina en `/exec`).

### Si ya tenías la versión anterior funcionando

No se pierde nada: la planilla y las fotos siguen sirviendo. En este orden:

1. Publicá primero el sitio nuevo. Mientras el script sea el viejo, el sitio funciona y muestra un aviso.
2. Reemplazá todo `Code.gs` por el de este repositorio y guardá.
3. Creá la propiedad `CLAVE_FAMILIA` (punto 1 de arriba).
4. **Implementar → Administrar implementaciones → lápiz → Versión: Nueva versión → Implementar**. Así la URL sigue siendo la misma.

## Paso 4 — Conectar el sitio con el script

1. Abrí `assets/js/config.js` en este repositorio.
2. Pegá la URL copiada en el paso anterior:

   ```js
   window.APP_CONFIG = {
     APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycb.../exec"
   };
   ```

3. Guardá, hacé commit y push. Listo: en cada perfil ya vas a poder subir fotos/videos y van a aparecer en el histórico de todos.

## Paso 5 — Publicar el sitio en GitHub Pages

1. En GitHub, andá a **Settings → Pages** del repositorio.
2. En **Source**, elegí la rama principal (`main`) y carpeta `/ (root)`.
3. Guardá. GitHub te va a dar una URL tipo `https://tifon61.github.io/familia-3/` en unos minutos.

## Notas y límites a tener en cuenta

- **Tamaño de archivos**: las fotos se achican solas a 1600 px antes de subir. Los videos pueden pesar hasta 35 MB.
- **Seguridad**: sin la clave no se puede leer ni escribir. La clave es la misma para todos, así que entre ustedes alguien podría elegir el nombre de otro. Para cambiarla, editá la propiedad `CLAVE_FAMILIA`: a todos se les va a pedir de nuevo.
- **Fotos**: en Drive quedan como "cualquiera con el enlace". El enlace es imposible de adivinar, pero quien lo reciba puede ver esa foto sin la clave.
- **Este repositorio es público**: `data/familiares.json` muestra nombres y ciudad inicial. Si preferís que no se vean, poné ciudades vacías ahí y que cada uno comparta la suya desde la app.
- **Editar quién sale en el mapa**: la lista de personas (nombre, avatar, bio) se edita en [`data/familiares.json`](data/familiares.json). La ubicación *actual* de cada uno, en cambio, no se edita ahí: se actualiza sola cuando esa persona hace "check-in" desde el formulario de la home (queda guardada en la hoja "Ubicaciones" de tu Google Sheet).
- **Troubleshooting "ID de archivo o carpeta no válido"**: pasa cuando `FOLDER_ID` en `Code.gs` no apunta a una carpeta real que tu cuenta (la que ejecuta el script) pueda ver. Revisá que copiaste solo el ID (sin `?usp=drive_link` ni el resto de la URL), que la carpeta pertenece a la misma cuenta de Google del script, y que volviste a implementar como "Nueva versión" después de cambiarlo.
