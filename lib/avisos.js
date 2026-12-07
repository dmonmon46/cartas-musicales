/* «⚑ Algo no cuadra» (8-dic-2026, petición suya): un botón pequeño debajo de la carta de respuesta, en «Mazo» y en
   «Escanear cartas», para marcar una canción con algún dato que no cuadra. Luego sale en la Biblioteca del PC para
   revisarla a mano.
   - El aviso se guarda primero en ESTE móvil (localStorage «cartas_avisos») y después se manda al PC.
   - El PC solo se alcanza por su red privada (Tailscale: https://<pc>.ts.net:8445). Un visitante cualquiera de la
     página pública no llega: sus avisos se quedan en su móvil y no tocan la biblioteca (lo pidió ella el 7-dic).
   - Si el PC está apagado o el móvil fuera de la red, se reintenta al abrir otra vez Mazo o Escanear. */
(function () {
  const PC = localStorage.getItem("cartas_pc") || "https://jim2.tail1d8f50.ts.net:8445";
  const QUE = ["Año", "Título", "Cantante", "Género", "Suena otra canción", "Suena mal o no suena", "Dato curioso", "Otra cosa"];
  const CLAVE = "cartas_avisos";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || "[]"); } catch (e) { return []; } };
  const guardar = l => localStorage.setItem(CLAVE, JSON.stringify(l));
  const pendientes = () => leer().filter(a => !a.llegado);
  const deCarta = c => leer().filter(a => (c.id && a.id === c.id) || (!c.id && c.yt && a.yt === c.yt));
  const FUERA = "Guardado en este móvil. Llegará a tu biblioteca cuando el PC esté encendido y el móvil, en tu red privada (Tailscale).";
  const DENTRO = "✓ Ya está en tu biblioteca del PC, en «⚑ Avisos del móvil».";

  let ENVIANDO = null, LINEA = null, FALLO = false, MANUAL = false;
  const ahoraLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);   // hora de aquí
  function enviar() {             // manda los que faltan; devuelve true si el PC los ha recibido todos
    if (ENVIANDO) return ENVIANDO;
    const p = pendientes();
    if (!p.length) return Promise.resolve(true);
    const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), 9000);
    ENVIANDO = fetch(PC + "/api/aviso", {method: "POST", headers: {"Content-Type": "application/json"},
                                         body: JSON.stringify({avisos: p}), signal: ctl.signal})
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (!j || !j.ok) { FALLO = true; return false; }
        const ok = new Set(j.uids || []), ahora = new Date().toISOString();
        const l = leer(); l.forEach(a => { if (ok.has(a.uid)) a.llegado = ahora; });
        guardar(l.filter(a => !a.llegado || Date.now() - Date.parse(a.llegado) < 60 * 864e5));   // 60 días de recuerdo
        FALLO = !l.every(a => a.llegado);
        return !FALLO;
      })
      .catch(() => { FALLO = true; return false; })
      .finally(() => { clearTimeout(reloj); ENVIANDO = null; if (LINEA) setTimeout(() => pendientesEn(LINEA), 0); });
    return ENVIANDO;
  }

  function poner(el, carta, donde) {   // el botón, debajo de la carta de respuesta
    if (!carta) return;
    const caja = document.createElement("div"); caja.className = "aviso"; el.appendChild(caja);
    const pintar = (msg) => {
      const ya = deCarta(carta);
      caja.innerHTML = `<button class="b-aviso ${ya.length ? "hecho" : ""}">⚑ ${ya.length
        ? `Avisado: ${esc([...new Set(ya.flatMap(a => a.que))].join(", ") || "nota")}` : "Algo no cuadra"}</button>` +
        (msg ? `<div class="estado">${esc(msg)}</div>` : "");
      caja.querySelector(".b-aviso").onclick = abrir;
    };
    const abrir = () => {
      caja.innerHTML = `<div class="panel"><div class="etq">¿Qué no cuadra?</div>
        <div class="chips">${QUE.map(q => `<label class="chip"><input type="checkbox" value="${esc(q)}"><span>${esc(q)}</span></label>`).join("")}</div>
        <textarea placeholder="Si quieres, cuéntalo (por ejemplo: «es de 1985, no de 1987»)"></textarea>
        <div class="fila"><button class="tecla" data-no>Cancelar</button><button class="tecla clara" data-si>Guardar aviso</button></div></div>`;
      caja.querySelector("[data-no]").onclick = () => pintar();
      caja.querySelector("[data-si]").onclick = () => {
        const que = [...caja.querySelectorAll("input:checked")].map(x => x.value), nota = caja.querySelector("textarea").value.trim();
        if (!que.length && !nota) { caja.querySelector(".etq").textContent = "Elige al menos una cosa, o escríbela"; return; }
        const l = leer();
        l.push({uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), id: carta.id || null, yt: carta.yt || null,
                t: carta.t || "", a: carta.a || "", y: carta.y || null, g: carta.g || "", que, nota: nota.slice(0, 1000),
                cuando: ahoraLocal(), visto: donde});
        guardar(l);
        pintar("Enviando a tu biblioteca…");
        enviar().then(ok => pintar(ok ? DENTRO : FUERA));
      };
    };
    pintar();
  }

  function pendientesEn(el) {      // en la pantalla de elegir: «N avisos esperando a llegar al PC · Enviar ahora»
    if (!el) return;
    LINEA = el;
    const n = pendientes().length;
    el.classList.toggle("oculto", !n);
    if (!n) return;
    el.innerHTML = `⚑ ${n === 1 ? "1 aviso espera" : `${n} avisos esperan`} a llegar a tu biblioteca del PC. <a href="#">Enviar ahora</a>` +
      (MANUAL && FALLO ? " El PC no contesta: ¿está apagado, o el móvil fuera de tu red Tailscale?" : "");
    el.querySelector("a").onclick = ev => { ev.preventDefault(); el.textContent = "Enviando…"; MANUAL = true; enviar(); };
  }

  window.Avisos = {poner, enviar, pendientesEn, pendientes};
  if (pendientes().length) enviar();       // al abrir la página, los que se quedaron sin llegar
})();
