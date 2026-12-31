// Sacar una foto desde la app: para publicar y para la foto de perfil.
// En el celular se abre la cámara del teléfono (la de siempre, con zoom y
// flash). En la computadora no existe eso: se muestra la webcam en la página.
const Camara = {
  alSacar() {},
  apertura: 0, // para saber si, mientras la cámara arrancaba, se canceló

  montar() {
    document.body.insertAdjacentHTML("beforeend", `
      <input type="file" id="camara-celular" accept="image/*" hidden>
      <dialog id="dialogo-camara" aria-label="Sacar una foto">
        <form>
          <video autoplay playsinline muted></video>
          <div class="acciones">
            <button type="button" class="enlace" data-cerrar>Cancelar</button>
            <button type="submit" class="principal" disabled>Sacar</button>
          </div>
        </form>
      </dialog>`);
    const celular = document.getElementById("camara-celular");
    const dialogo = document.getElementById("dialogo-camara");
    const video = dialogo.querySelector("video");

    celular.onchange = () => {
      if (celular.files[0]) Camara.alSacar(celular.files[0]);
      celular.value = "";
    };

    dialogo.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const lienzo = document.createElement("canvas");
      lienzo.width = video.videoWidth;
      lienzo.height = video.videoHeight;
      lienzo.getContext("2d").drawImage(video, 0, 0);
      const blob = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", 0.92));
      Camara.alSacar(new File([blob], "camara.jpg", { type: "image/jpeg" }));
      dialogo.close();
    };

    // Se cierre como se cierre, hay que soltar la cámara (se apaga la lucecita).
    dialogo.addEventListener("close", () => {
      Camara.apertura++;
      video.srcObject?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    });
  },

  // cual: "environment" (la de atrás) o "user" (la de selfies).
  async sacar(alSacar, cual = "environment") {
    Camara.alSacar = alSacar;
    if (matchMedia("(pointer: coarse)").matches) {
      const celular = document.getElementById("camara-celular");
      celular.setAttribute("capture", cual);
      return celular.click();
    }
    const dialogo = document.getElementById("dialogo-camara");
    const video = dialogo.querySelector("video");
    const boton = dialogo.querySelector("[type=submit]");
    boton.disabled = true;
    dialogo.showModal();
    const esta = ++Camara.apertura;
    try {
      const imagen = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 } } });
      if (esta !== Camara.apertura) return imagen.getTracks().forEach((t) => t.stop()); // canceló mientras tanto
      video.srcObject = imagen;
      await video.play();
      boton.disabled = false;
    } catch (err) {
      if (esta !== Camara.apertura) return; // canceló: no es un error
      dialogo.close();
      Util.avisar(err.name === "NotAllowedError"
        ? "El navegador no tiene permiso para usar la cámara. Habilitalo en el candado, al lado de la dirección."
        : "No encontramos una cámara que se pueda usar.", true);
    }
  }
};
// Antes que marco.js, que es el que les pone a los diálogos cómo cerrarse.
Camara.montar();
