/* Reproductor compartido (7-dic-2026) por «Mazo» (jugar con un solo móvil) y «Jugar» (escanear cartas de papel).
   YouTube va oculto debajo de la onda del fondo, que es opaca: no se ve el título. La canción suena por tramos y los datos curiosos
   van saliendo como burbujas mientras suena. Los ajustes se guardan en este móvil (localStorage «jugar_ajustes»). */
(function () {
  const DEF = {v: 2, inicio: "estribillo", t1: 5, t2: 10, dato: 3};
  const guardado = JSON.parse(localStorage.getItem("jugar_ajustes") || "{}");
  if (guardado.v !== 2) delete guardado.dato;   // antes: 1.er dato a los 8 s de escucha, con un 1.er tramo de 5 s → no salía
  const AJ = Object.assign({}, DEF, guardado, {v: 2});
  const EXPLICA = {principio: "Desde el segundo 0.",
                   estribillo: "Desde el segundo que pone la carta (donde se canta el título). Si la canción no lo tiene, desde el principio.",
                   azar: "Desde un punto al azar entre el principio y el 85 % de la canción."};
  const CIRC = 2 * Math.PI * 56;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  let PLAYER = null, LISTO = false, DESBLOQ = false, S = null, MONTADO = false;
  const SUENA = () => LISTO && PLAYER.getPlayerState && PLAYER.getPlayerState() === 1;

  // ------------------------------------------------------------ reproductor oculto
  document.body.insertAdjacentHTML("afterbegin", '<div id="reproductor"><div id="yt"></div></div>');
  window.onYouTubeIframeAPIReady = () => {
    PLAYER = new YT.Player("yt", {width: 200, height: 200, playerVars: {playsinline: 1, controls: 0, disablekb: 1, rel: 0},
      events: {onReady: () => { LISTO = true; if (S && S.pendiente) cargar(); },
               onStateChange: cambio, onError: error}});
  };
  const tag = document.createElement("script"); tag.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(tag);

  function anuncio(si) { document.body.classList.toggle("con-anuncio", si); }
  function cambio(ev) {
    if (ev.data === 1) anuncio(false);          // la canción empieza: que no se vea el título
    if (!S || !MONTADO) return;
    const suena = ev.data === 1;
    $("son-disco").classList.toggle("gira", suena);
    $("son-icono").textContent = suena ? "❚❚" : "▶";
    if (suena) { S.ultimo = performance.now(); S.empezo = true; if (S.tramo === 1 && !S.parado) rotulo(); }
    if (ev.data === 0) { rotulo("Se acabó la canción"); S.parado = false; $("son-tras").classList.add("oculto"); }
  }
  function error(ev) {
    if (!S) return;
    rotulo(`Este vídeo no deja sonar aquí (error ${ev.data})`);
    $("son-youtube").href = `https://www.youtube.com/watch?v=${S.carta.yt}&t=${Math.floor(S.ini)}s`;
    $("son-youtube").classList.remove("oculto");
  }

  // ------------------------------------------------------------ la pieza que se ve: disco, tramo, burbujas
  function montar(el) {
    el.innerHTML = `
      <button class="disco" id="son-disco" aria-label="Que suene o parar">
        <svg class="anillo" viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" class="pista"/>
          <circle cx="60" cy="60" r="56" class="avance" id="son-avance" style="stroke-dasharray:${CIRC};stroke-dashoffset:${CIRC}"/></svg>
        <span class="vinilo"><span class="centro"></span></span><span class="icono" id="son-icono">▶</span>
      </button>
      <div class="son-tramo" id="son-tramo"></div>
      <div class="fila oculto" id="son-tras">
        <button class="tecla" id="son-repetir">↺ Repetir</button>
        <button class="tecla clara" id="son-seguir"></button>
      </div>
      <a class="tecla oculto" id="son-youtube" target="_blank" rel="noopener">Abrir en YouTube (se verá el título)</a>
      <div class="burbujas" id="son-burbujas"></div>`;
    MONTADO = true;
    $("son-disco").onclick = () => {
      if (!S || !LISTO) return;
      if (SUENA()) { PLAYER.pauseVideo(); return; }
      if (S.parado) seguir(); else PLAYER.playVideo();
    };
    $("son-seguir").onclick = seguir;
    $("son-repetir").onclick = () => {
      S.fin = S.ini + (S.tramo === 1 ? AJ.t1 : AJ.t2); S.parado = false;
      PLAYER.seekTo(S.ini, true); PLAYER.playVideo(); $("son-tras").classList.add("oculto");
    };
  }

  function rotulo(txt) {
    $("son-tramo").textContent = txt || (S.tramo === 1 ? `Tramo 1 · ${AJ.t1} s` : S.tramo === 2 ? `Tramo 2 · ${AJ.t2} s más` : "Hasta el final");
  }

  function sonar(carta) {
    let ini = 0;
    if (AJ.inicio === "estribillo") ini = carta.s || 0;
    if (AJ.inicio === "azar") ini = Math.floor(Math.random() * 0.85 * (carta.d || 180));
    S = {carta, ini, fin: ini + AJ.t1, tramo: 1, oido: 0, vistos: 0, ultimo: null, parado: false, empezo: false};
    anuncio(false);
    $("son-burbujas").innerHTML = ""; $("son-tras").classList.add("oculto"); $("son-youtube").classList.add("oculto");
    $("son-avance").style.strokeDashoffset = CIRC; $("son-icono").textContent = "▶";
    if (!LISTO) { S.pendiente = true; rotulo("Preparando el sonido…"); return; }
    cargar();
  }
  function cargar() {
    const c = S.carta; S.pendiente = false; rotulo();
    PLAYER.loadVideoById({videoId: c.yt, startSeconds: S.ini});
    setTimeout(() => { if (S && S.carta === c && !S.empezo && !S.anuncio) rotulo("Toca el disco para que suene"); }, 2500);
  }

  function seguir() {
    if (!S) return;
    const ahora = PLAYER.getCurrentTime();
    if (S.tramo === 1) { S.tramo = 2; S.ini = ahora; S.fin = ahora + AJ.t2; }
    else { S.tramo = 3; S.ini = ahora; S.fin = Infinity; }
    S.parado = false; rotulo(); $("son-tras").classList.add("oculto"); PLAYER.playVideo();
  }
  function finTramo() {
    PLAYER.pauseVideo(); S.parado = true;
    $("son-seguir").textContent = S.tramo === 1 ? `▶ ${AJ.t2} s más` : "▶ Hasta el final";
    $("son-tras").classList.remove("oculto");
    rotulo(S.tramo === 1 ? "¿Lo tienes? Si no, otro poco" : "¿Y ahora?");
  }
  function parar() { anuncio(false); if (LISTO) PLAYER.stopVideo(); S = null; if (MONTADO) $("son-disco").classList.remove("gira"); }

  setInterval(() => {         // vigila el tramo y saca los datos curiosos según se va oyendo
    if (!S || !LISTO || !MONTADO) return;
    // Anuncio de YouTube (pasa en la página pública, no en localhost): el reproductor dice «sin empezar»
    // pero el tiempo corre. No cuenta para el tramo ni para los datos; se avisa para que nadie toque nada.
    if (!S.empezo && !S.pendiente) {
      const st = PLAYER.getPlayerState(), t = PLAYER.getCurrentTime();
      if ((st === -1 || st === 3) && S.tAnt != null && t > S.tAnt + 0.05) {
        if (!S.anuncio) { S.anuncio = true; rotulo("Anuncio de YouTube. Si sale «Saltar», tócalo"); anuncio(true); }
      }
      S.tAnt = t;
    }
    if (!SUENA()) { S.ultimo = null; return; }
    if (S.anuncio) { S.anuncio = false; anuncio(false); if (S.tramo === 1) rotulo(); }
    const now = performance.now();
    if (S.ultimo) S.oido += (now - S.ultimo) / 1000;
    S.ultimo = now;
    const t = PLAYER.getCurrentTime();
    let frac = 1;
    if (S.fin !== Infinity) { frac = Math.min(1, (t - S.ini) / (S.fin - S.ini)); if (t >= S.fin) finTramo(); }
    else { const d = PLAYER.getDuration() || 1; frac = Math.min(1, t / d); }
    $("son-avance").style.strokeDashoffset = CIRC * (1 - Math.max(0, frac));
    const datos = S.carta.x || [];
    while (S.vistos < datos.length && S.oido >= AJ.dato * (S.vistos + 1)) {
      $("son-burbujas").insertAdjacentHTML("beforeend", `<div class="burbuja">${esc(datos[S.vistos])}</div>`);
      S.vistos++;
    }
  }, 200);

  function desbloquear() {    // iPhone: el primer sonido tiene que salir de un toque (para «Jugar», que escanea después)
    if (DESBLOQ || !LISTO) return;
    try { PLAYER.mute(); PLAYER.loadVideoById({videoId: "M7lc1UVf-VE", startSeconds: 1});
          setTimeout(() => { if (!S) PLAYER.pauseVideo(); PLAYER.unMute(); }, 900); } catch (e) {}
    DESBLOQ = true;
  }

  // ------------------------------------------------------------ la carta de respuesta, igual que la de papel
  function esquina(n) {
    const xs = [3.0, 5.7, 8.4].slice(0, Math.max(0, Math.min(3, n || 0)));
    return `<svg class="esq" viewBox="0 0 14 14"><polygon points="0,0 14,0 0,14" fill="#1d1d1f"/>${xs.map(x =>
      `<circle cx="${x}" cy="3.9" r="1.15" fill="#fff"/>`).join("")}</svg>`;
  }
  function tarjeta(c, colores) {
    if (!c || !c.t) return `<div class="carta-dig"><div class="tit" style="padding:20px 0">Esta carta no está en el catálogo.</div></div>`;
    const col = (colores || {})[c.g] || ["#d0d0d0", "#1d1d1f"];
    return `<div class="carta-dig">${esquina(c.n)}${c.num ? `<div class="nnum">Nº ${String(c.num).padStart(4, "0")}</div>` : ""}
      <div class="ano">${c.y || "????"}</div><div class="tit">${esc(c.t)}</div><div class="art">${esc(c.a)}</div>
      ${(c.x || []).map(d => `<div class="dato">${esc(d)}</div>`).join("")}
      <div class="banda" style="background:${col[0]};color:${col[1]}">${esc(c.g || "Sin género")}</div></div>`;
  }
  function colorDe(c, colores) {    // el fondo toma el color del género (el mismo de la banda de la carta)
    const col = ((colores || {})[c && c.g] || ["#8a8a96"])[0];
    document.documentElement.style.setProperty("--c", col);
  }

  // ------------------------------------------------------------ ajustes del sonido (los mismos en las dos pantallas)
  function montarAjustes(el) {
    el.innerHTML = `
      <div class="etq">Empieza en</div>
      <div class="opc" id="o-inicio"><button data-v="principio">Principio</button><button data-v="estribillo">Estribillo</button><button data-v="azar">Al azar</button></div>
      <p class="nota izq" id="exp-inicio"></p>
      <div class="num"><span>1.er tramo</span><span class="ctl"><button data-k="t1" data-d="-1">−</button><b id="v-t1"></b><button data-k="t1" data-d="1">+</button></span></div>
      <div class="num"><span>2.º tramo</span><span class="ctl"><button data-k="t2" data-d="-1">−</button><b id="v-t2"></b><button data-k="t2" data-d="1">+</button></span></div>
      <div class="num"><span>Un dato curioso cada</span><span class="ctl"><button data-k="dato" data-d="-1">−</button><b id="v-dato"></b><button data-k="dato" data-d="1">+</button></span></div>`;
    const pinta = () => {
      el.querySelectorAll("#o-inicio button").forEach(b => b.classList.toggle("on", b.dataset.v === AJ.inicio));
      $("exp-inicio").textContent = EXPLICA[AJ.inicio];
      ["t1", "t2", "dato"].forEach(k => $("v-" + k).textContent = AJ[k] + " s");
      localStorage.setItem("jugar_ajustes", JSON.stringify(AJ));
    };
    $("o-inicio").onclick = ev => { if (ev.target.dataset.v) { AJ.inicio = ev.target.dataset.v; pinta(); } };
    el.querySelectorAll(".num button").forEach(b => b.onclick = () => {
      const k = b.dataset.k, paso = k === "t2" ? 5 : 1;
      AJ[k] = Math.max(1, Math.min(60, AJ[k] + paso * +b.dataset.d)); pinta();
    });
    pinta();
  }
  const resumenAjustes = () => `${{principio: "Principio", estribillo: "Estribillo", azar: "Al azar"}[AJ.inicio]} · ${AJ.t1}+${AJ.t2} s · dato ${AJ.dato} s`;

  window.Sonido = {AJ, montar, sonar, parar, desbloquear, tarjeta, colorDe, montarAjustes, resumenAjustes, esc,
                   listo: () => LISTO};
})();
