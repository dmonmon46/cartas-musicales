/* Reproductor compartido (7-dic-2026) por «Mazo» (jugar con un solo móvil) y «Escanear cartas» (jugar.html).
   La canción suena por tramos y los datos curiosos van saliendo como burbujas mientras suena.
   Dos motores (8-dic, petición suya: «sobre todo quitar los anuncios»):
   - «Sin anuncios» (lo normal): el trozo de 30 s de Deezer. Gratis, sin cuenta y sin anuncios. El enlace del trozo
     caduca a los 15 min, así que se pide al sonar (api.deezer.com/track/<nº>?output=jsonp) y se guarda unos minutos.
     Si Deezer no la tiene, el trozo de 30 s de iTunes («it»: enlace fijo), también sin anuncios (8-dic).
   - «YouTube»: la canción entera, oculta debajo de la onda del fondo. En la página pública suele llevar un anuncio:
     8-dic, petición suya, el vídeo no se ve nunca (tampoco el anuncio) y el anuncio suena EN SILENCIO: el reproductor
     se pone mudo al cargar cada canción y vuelve a sonar solo cuando empieza la canción de verdad.
     Mientras dura el anuncio: cuenta atrás de los segundos que faltan (número grande en el disco y «La canción empieza
     en N s»). La duración la manda el propio reproductor en sus mensajes (infoDelivery → progressState: en un anuncio
     allowSeeking=false y duration = la del anuncio). 8-dic, petición suya: NUNCA se enseña la imagen (fuera el botón
     «Ver el anuncio»). Anuncio largo (los que se pueden saltar llegan a 3-4 min): si le quedan más de 25 s, o si no se
     sabe y ya lleva 20 s, y la canción tiene trozo de 30 s, suena el trozo.
     Precarga (8-dic, «salen siempre al menos un anuncio de 6 segundos y muchas veces dos»): dos reproductores, el que
     suena y el de reserva. En «Mazo», mientras suena una canción, la siguiente se carga en el de reserva, mudo y tapado:
     su anuncio pasa entonces y se para justo al empezar la canción. Al pulsar «Siguiente» se cambian y suena al momento.
   Los ajustes se guardan en este móvil (localStorage «jugar_ajustes»). */
(function () {
  const DEF = {v: 3, fuente: "deezer", inicio: "estribillo", t1: 5, t2: 10, dato: 3};
  const guardado = JSON.parse(localStorage.getItem("jugar_ajustes") || "{}");
  if ((guardado.v || 0) < 2) delete guardado.dato;  // antes: 1.er dato a los 8 s de escucha, con un 1.er tramo de 5 s → no salía
  if ((guardado.v || 0) < 3) delete guardado.fuente; // 8-dic: todos empiezan en «Sin anuncios»
  const AJ = Object.assign({}, DEF, guardado, {v: 3});
  const EXPLICA = {principio: "Desde el segundo 0.",
                   estribillo: "Desde el segundo que pone la carta (donde se canta el título). Si la canción no lo tiene, desde el principio.",
                   azar: "Desde un punto al azar entre el principio y el 85 % de la canción."};
  const FUENTE = {deezer: "Un trozo de 30 s de cada canción, de Deezer (o de iTunes si Deezer no la tiene): sin anuncios y sin cuenta. Lo elige la tienda (suele ser una parte conocida). Las pocas que no tienen trozo no salen en el Mazo.",
                  youtube: "La canción entera, desde el segundo que elijas abajo. YouTube suele poner antes un anuncio de 15-30 s: no se ve y suena en silencio; la canción empieza sola al acabar."};
  const CIRC = 2 * Math.PI * 56;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  let PLAYER = null, LISTO = false, DESBLOQ = false, S = null, MONTADO = false, MODO = "dz";
  const P = [null, null], LISTOS = [false, false];   // los dos reproductores: P[CUR] suena (PLAYER), el otro es la reserva
  let CUR = 0, PRE = null;                            // PRE: la canción que se está preparando en la reserva
  const SUENA_YT = () => LISTO && PLAYER.getPlayerState && PLAYER.getPlayerState() === 1;
  const PS = [null, null], PS_T = [0, 0];   // lo último que dijo cada reproductor de su avance (en un anuncio: el del anuncio)
  window.addEventListener("message", ev => {
    if (!String(ev.origin).includes("youtube")) return;
    let d = ev.data;
    if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { return; } }
    if (!d || d.event !== "infoDelivery" || !d.info || !d.info.progressState) return;
    const i = P.findIndex(p => { try { return p && p.getIframe().contentWindow === ev.source; } catch (e) { return false; } });
    if (i >= 0) { PS[i] = d.info.progressState; PS_T[i] = performance.now(); }
  });
  const enAnuncio = (i = CUR) => PS[i] && performance.now() - PS_T[i] < 1500 && PS[i].allowSeeking === false && PS[i].duration > 0 ? PS[i] : null;

  // ------------------------------------------------------------ motor 1: el trozo de Deezer en un <audio>
  const AUD = new Audio(); AUD.preload = "auto"; AUD.setAttribute("playsinline", "");
  const SILENCIO = (() => {        // 0,1 s de silencio, para que el iPhone deje sonar después (lo pide un toque)
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0));
    w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true);
    v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
    return URL.createObjectURL(new Blob([b], {type: "audio/wav"}));
  })();
  const TROZOS = {};               // nº de Deezer -> {url, hasta}
  function trozo(id) {
    const t = TROZOS[id];
    if (t && t.hasta > Date.now()) return Promise.resolve(t.url);
    return new Promise((ok, mal) => {
      const cb = `dz_${id}_${Date.now()}`, s = document.createElement("script");
      const fin = () => { clearTimeout(reloj); delete window[cb]; s.remove(); };
      const reloj = setTimeout(() => { fin(); mal(new Error("Deezer no contesta")); }, 9000);
      window[cb] = j => {
        fin();
        if (!j || !j.preview) return mal(new Error("Deezer no tiene el trozo"));
        const m = /exp=(\d+)/.exec(j.preview);
        TROZOS[id] = {url: j.preview, hasta: m ? +m[1] * 1000 - 90000 : Date.now() + 10 * 60000};
        ok(j.preview);
      };
      s.onerror = () => { fin(); mal(new Error("Deezer no contesta")); };
      s.src = `https://api.deezer.com/track/${id}?output=jsonp&callback=${cb}`;
      document.head.appendChild(s);
    });
  }
  const SUENA_DZ = () => !AUD.paused && !AUD.ended && AUD.readyState > 2 && AUD.src !== SILENCIO;
  AUD.addEventListener("playing", () => { if (MODO === "dz" && AUD.src !== SILENCIO) empieza(true); });
  AUD.addEventListener("pause", () => { if (MODO === "dz" && AUD.src !== SILENCIO) empieza(false); });
  AUD.addEventListener("ended", () => {
    if (MODO !== "dz" || !S || AUD.src === SILENCIO) return;
    empieza(false); rotulo("Se acabó el trozo de 30 s"); S.parado = false; $("son-tras").classList.add("oculto");
    if (S.carta.yt) { $("son-youtube").href = `https://www.youtube.com/watch?v=${S.carta.yt}`; $("son-youtube").textContent = "Oírla entera en YouTube (se verá el título)"; $("son-youtube").classList.remove("oculto"); }
  });
  AUD.addEventListener("error", () => {
    if (MODO !== "dz" || !S || AUD.src === SILENCIO || !AUD.src) return;
    if (S.de === "dz" && S.carta.it) return ponerTrozo(S.carta, S.carta.it, "it");   // Deezer falla: el de iTunes
    aYouTube(S.de === "it" ? "El trozo de iTunes no carga" : "El trozo de Deezer no carga");
  });

  // ------------------------------------------------------------ motor 2: YouTube oculto
  document.body.insertAdjacentHTML("afterbegin", '<div id="reproductor"><div id="yt0"></div><div id="yt1"></div></div>');
  window.onYouTubeIframeAPIReady = () => {
    [0, 1].forEach(i => {
      P[i] = new YT.Player("yt" + i, {width: 200, height: 200, playerVars: {playsinline: 1, controls: 0, disablekb: 1, rel: 0},
        events: {onReady: () => { LISTOS[i] = true;
                                  if (i === CUR) { LISTO = true; if (S && S.pendiente) cargarYT(); } else if (PRE && !PRE.cargado) cargarPre(); },
                 onStateChange: ev => i === CUR ? cambio(ev) : cambioPre(ev),
                 onError: ev => { if (i === CUR) error(ev); else PRE = null; }}});
    });
    PLAYER = P[CUR];
  };
  let API = false;
  function apiYT() {               // YouTube solo se carga si hace falta: con «Sin anuncios» ni se pide (ni su publicidad)
    if (API) return;
    API = true;
    const tag = document.createElement("script"); tag.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(tag);
  }
  if (AJ.fuente === "youtube") apiYT();

  // 8-dic: mudo mientras no suene la canción de verdad (así el anuncio, si sale, no se oye). Nunca se enseña el vídeo.
  function mudo(si) { if (!LISTO) return; try { si ? PLAYER.mute() : (PLAYER.unMute(), PLAYER.setVolume(100)); } catch (e) {} }
  function cambio(ev) {
    if (!S || !MONTADO || MODO !== "yt") return;
    if (ev.data === 1 && S.mudo && !enAnuncio()) { S.mudo = false; mudo(false); }   // empieza la canción: que suene
    empieza(ev.data === 1);
    if (ev.data === 2 && !S.parado && !S.yoPauso) rotulo("Toca el disco para que suene");
    if (ev.data === 0) { rotulo("Se acabó la canción"); S.parado = false; $("son-tras").classList.add("oculto"); }
  }
  function error(ev) {
    if (!S || MODO !== "yt") return;
    if (S.carta.dz || S.carta.it) return trozoEnVez(`YouTube no deja sonar este vídeo aquí (error ${ev.data}): suena el trozo de 30 s`);
    rotulo(`Este vídeo no deja sonar aquí (error ${ev.data})`);
    $("son-youtube").href = `https://www.youtube.com/watch?v=${S.carta.yt}&t=${Math.floor(S.ini)}s`;
    $("son-youtube").textContent = "Abrir en YouTube (se verá el título)";
    $("son-youtube").classList.remove("oculto");
  }

  // ------------------------------------------------------------ lo mismo para los dos motores
  const M = {
    suena: () => MODO === "dz" ? SUENA_DZ() : SUENA_YT(),
    play: () => { if (S) S.yoPauso = false; if (MODO === "dz") AUD.play().catch(() => S && rotulo("Toca el disco para que suene")); else PLAYER.playVideo(); },
    pausa: () => { if (S) S.yoPauso = true; if (MODO === "dz") AUD.pause(); else if (LISTO) PLAYER.pauseVideo(); },
    ir: t => { if (MODO === "dz") AUD.currentTime = t; else PLAYER.seekTo(t, true); },
    t: () => MODO === "dz" ? AUD.currentTime : PLAYER.getCurrentTime(),
    dur: () => MODO === "dz" ? (AUD.duration || 30) : (PLAYER.getDuration() || 1),
  };
  function empieza(suena) {
    if (!S || !MONTADO) return;
    $("son-disco").classList.toggle("gira", suena);
    $("son-icono").textContent = suena ? "❚❚" : "▶";
    if (suena) { S.ultimo = performance.now(); S.empezo = true; if (S.tramo === 1 && !S.parado) rotulo(S.aviso); }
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
      if (!S || S.cargando || (MODO === "yt" && !LISTO)) return;
      if (M.suena()) { M.pausa(); return; }
      if (S.parado) seguir(); else M.play();
    };
    $("son-seguir").onclick = seguir;
    $("son-repetir").onclick = () => {
      S.fin = S.ini + (S.tramo === 1 ? AJ.t1 : AJ.t2); S.parado = false;
      M.ir(S.ini); M.play(); $("son-tras").classList.add("oculto");
    };
  }

  function rotulo(txt) {
    const final = MODO === "dz" ? "Hasta el final del trozo" : "Hasta el final";
    $("son-tramo").textContent = txt || (S.tramo === 1 ? `Tramo 1 · ${AJ.t1} s` : S.tramo === 2 ? `Tramo 2 · ${AJ.t2} s más` : final);
  }

  const inicioDe = carta => AJ.inicio === "estribillo" ? (carta.s || 0)
    : AJ.inicio === "azar" ? Math.floor(Math.random() * 0.85 * (carta.d || 180)) : 0;
  function sonar(carta) {
    AUD.pause(); if (LISTO) try { PLAYER.pauseVideo(); } catch (e) {}
    MODO = AJ.fuente === "deezer" && (carta.dz || carta.it) ? "dz" : "yt";
    const reserva = MODO === "yt" && PRE && PRE.carta === carta && PRE.cargado && LISTOS[1 - CUR] ? PRE : null;
    const ini = MODO !== "yt" ? 0 : reserva ? reserva.ini : inicioDe(carta);
    S = {carta, ini, fin: ini + AJ.t1, tramo: 1, oido: 0, vistos: 0, ultimo: null, parado: false, empezo: false};
    $("son-burbujas").innerHTML = ""; $("son-tras").classList.add("oculto"); $("son-youtube").classList.add("oculto");
    $("son-avance").style.strokeDashoffset = CIRC; $("son-icono").textContent = "▶"; $("son-disco").classList.remove("gira");
    if (MODO === "dz") return cargarDZ();
    if (!carta.yt) { rotulo("Esta canción no tiene con qué sonar"); return; }
    apiYT();
    if (AJ.fuente === "deezer") S.aviso = "Sin trozo de 30 s: suena por YouTube (si hay anuncio, en silencio)";
    if (reserva) return usarReserva(reserva);
    if (!LISTO) { S.pendiente = true; rotulo("Preparando el sonido…"); return; }
    cargarYT();
  }
  // ------------------------------------------------------------ precarga en el reproductor de reserva (8-dic)
  function precargarYT(carta) {
    if (!carta.yt || (PRE && PRE.carta === carta)) return;
    PRE = {carta, ini: inicioDe(carta), cargado: false, lista: false};
    apiYT(); cargarPre();
  }
  function cargarPre() {           // la siguiente, en la reserva: muda, tapada; su anuncio (si sale) pasa ahora
    const i = 1 - CUR;
    if (!PRE || !LISTOS[i]) return;
    PRE.cargado = true;
    try { P[i].mute(); P[i].loadVideoById({videoId: PRE.carta.yt, startSeconds: PRE.ini}); } catch (e) { PRE = null; }
  }
  function cambioPre(ev) {         // en la reserva: en cuanto acaba el anuncio y empieza la canción, se para y espera
    if (!PRE || PRE.lista || ev.data !== 1 || enAnuncio(1 - CUR)) return;
    const p = P[1 - CUR];
    try { p.pauseVideo(); p.seekTo(PRE.ini, true); } catch (e) {}
    PRE.lista = true;
  }
  function usarReserva(r) {        // «Siguiente»: se cambian los reproductores y la canción suena al momento
    try { PLAYER.stopVideo(); } catch (e) {}
    CUR = 1 - CUR; PLAYER = P[CUR]; LISTO = true; PRE = null;
    if (r.lista) {
      S.mudo = false; mudo(false);
      try { PLAYER.seekTo(r.ini, true); PLAYER.playVideo(); } catch (e) {}
      rotulo(S.aviso);
    } else {                       // su anuncio aún no ha acabado: sigue mudo y sigue la cuenta atrás
      S.mudo = true; mudo(true);
      try { PLAYER.playVideo(); } catch (e) {}
      rotulo(S.aviso || "Preparando el sonido…");
    }
    setTimeout(() => { if (S && S.carta === r.carta && !S.empezo && !S.anuncio) rotulo("Toca el disco para que suene"); }, 2500);
  }
  function cargarDZ() {
    const c = S.carta; S.cargando = true; rotulo("Preparando el sonido…");
    if (!c.dz) return ponerTrozo(c, c.it, "it");
    trozo(c.dz).then(url => ponerTrozo(c, url, "dz"))
      .catch(ex => { if (!S || S.carta !== c) return; if (c.it) ponerTrozo(c, c.it, "it"); else aYouTube(ex.message); });
  }
  function ponerTrozo(c, url, de) {
    if (!S || S.carta !== c) return;
    S.cargando = false; S.de = de; AUD.src = url; AUD.currentTime = 0; rotulo(S.aviso);
    AUD.play().catch(() => { if (S && S.carta === c && !S.empezo) rotulo("Toca el disco para que suene"); });
  }
  function aYouTube(porque) {       // si Deezer falla, la canción suena por YouTube y se dice
    if (!S) return;
    S.cargando = false; MODO = "yt"; AUD.removeAttribute("src");
    if (!S.carta.yt) { rotulo(`${porque}. No hay otra forma de oírla`); return; }
    S.aviso = `${porque}: suena por YouTube (si hay anuncio, en silencio)`;
    apiYT();
    S.ini = 0; S.fin = AJ.t1;
    if (!LISTO) { S.pendiente = true; rotulo("Preparando el sonido…"); return; }
    cargarYT();
  }
  function cargarYT() {
    const c = S.carta; S.pendiente = false; rotulo(S.aviso);
    S.mudo = true; mudo(true);                       // mudo hasta que empiece la canción: el anuncio no se oye
    PLAYER.loadVideoById({videoId: c.yt, startSeconds: S.ini});
    setTimeout(() => { if (S && S.carta === c && !S.empezo && !S.anuncio) rotulo("Toca el disco para que suene"); }, 2500);
  }
  function trozoEnVez(porque) {    // anuncio largo (o vídeo que no suena) y la canción tiene trozo de 30 s: suena el trozo
    try { PLAYER.stopVideo(); } catch (e) {}
    S.anuncio = false; $("son-icono").textContent = "▶";
    MODO = "dz"; S.ini = 0; S.fin = AJ.t1; S.aviso = porque || "El anuncio era largo: suena el trozo de 30 s, sin anuncios";
    cargarDZ();
  }
  function precargar(carta) {      // la siguiente, pedida antes: al pasar, suena sin esperar
    if (!carta) return;
    if (AJ.fuente === "youtube" || !(carta.dz || carta.it)) return precargarYT(carta);   // sin trozo: también su YouTube
    if (carta.dz) trozo(carta.dz).catch(() => {});
    else if (carta.it) { const a = new Audio(); a.preload = "auto"; a.src = carta.it; }
  }

  function seguir() {
    if (!S) return;
    const ahora = M.t();
    if (S.tramo === 1) { S.tramo = 2; S.ini = ahora; S.fin = ahora + AJ.t2; }
    else { S.tramo = 3; S.ini = ahora; S.fin = Infinity; }
    S.parado = false; rotulo(); $("son-tras").classList.add("oculto"); M.play();
  }
  function finTramo() {
    M.pausa(); S.parado = true;
    $("son-seguir").textContent = S.tramo === 1 ? `▶ ${AJ.t2} s más` : (MODO === "dz" ? "▶ Hasta el final del trozo" : "▶ Hasta el final");
    $("son-tras").classList.remove("oculto");
    rotulo(S.tramo === 1 ? "¿Lo tienes? Si no, otro poco" : "¿Y ahora?");
  }
  function parar() {
    AUD.pause(); P.forEach((p, i) => { if (LISTOS[i]) try { p.stopVideo(); } catch (e) {} }); PRE = null;
    S = null; if (MONTADO) $("son-disco").classList.remove("gira");
  }

  setInterval(() => {         // vigila el tramo y saca los datos curiosos según se va oyendo
    if (!S || !MONTADO || (MODO === "yt" && !LISTO)) return;
    // Anuncio de YouTube (pasa en la página pública, no en localhost): el reproductor dice «sin empezar»
    // pero el tiempo corre. No cuenta para el tramo ni para los datos; se avisa para que nadie toque nada.
    if (MODO === "yt" && !S.empezo && !S.pendiente) {
      const st = PLAYER.getPlayerState(), t = PLAYER.getCurrentTime(), ps = enAnuncio();
      if (ps || ((st === -1 || st === 3) && S.tAnt != null && t > S.tAnt + 0.05)) {
        if (!S.anuncio) { S.anuncio = true; S.anuncioDesde = S.anuncioDesde || performance.now(); }
        if (!S.mudo) { S.mudo = true; mudo(true); }    // por si acaso: el anuncio, siempre mudo
        const queda = ps ? Math.max(0, Math.ceil(ps.duration - ps.current)) : null;
        if (ps) S.vioPS = true;        // YouTube sí dice cuánto queda: el «20 s a ciegas» ya no hace falta (y al acabar
        const dura = (performance.now() - S.anuncioDesde) / 1000;   // el anuncio, el arranque de la canción no es otro)
        if ((queda != null ? queda > 25 : dura > 20 && !S.vioPS) && (S.carta.dz || S.carta.it)) return trozoEnVez();
        // cuenta atrás: el número grande en el disco, el anillo avanza con el anuncio y el rótulo lo dice
        $("son-icono").textContent = queda != null ? queda : "…";
        if (ps) $("son-avance").style.strokeDashoffset = CIRC * (1 - Math.min(1, ps.current / ps.duration));
        if (queda != null && S.qAnt != null && queda > S.qAnt + 2) S.otro = true;   // dos anuncios seguidos: vuelve a contar
        if (queda != null) S.qAnt = queda;
        const cual = S.otro ? "Otro anuncio de YouTube" : "Anuncio de YouTube";
        rotulo(queda != null ? `${cual}, sin sonido. La canción empieza en ${queda} s` : `${cual}, sin sonido. La canción empieza enseguida`);
      }
      S.tAnt = t;
    }
    if (!M.suena()) { S.ultimo = null; return; }
    if (MODO === "yt" && S.mudo) { S.mudo = false; mudo(false); }
    if (S.anuncio) { S.anuncio = false; $("son-icono").textContent = "❚❚"; if (S.tramo === 1) rotulo(S.aviso); }
    const now = performance.now();
    if (S.ultimo) S.oido += (now - S.ultimo) / 1000;
    S.ultimo = now;
    const t = M.t();
    let frac = 1;
    if (S.fin !== Infinity) { frac = Math.min(1, (t - S.ini) / (S.fin - S.ini)); if (t >= S.fin) finTramo(); }
    else frac = Math.min(1, t / M.dur());
    $("son-avance").style.strokeDashoffset = CIRC * (1 - Math.max(0, frac));
    const datos = S.carta.x || [];
    while (S.vistos < datos.length && S.oido >= AJ.dato * (S.vistos + 1)) {
      $("son-burbujas").insertAdjacentHTML("beforeend", `<div class="burbuja">${esc(datos[S.vistos])}</div>`);
      S.vistos++;
    }
  }, 200);

  function desbloquear() {    // iPhone: el primer sonido tiene que salir de un toque. Llamarlo dentro del toque.
    if (DESBLOQ) return;
    DESBLOQ = true;
    if (!AUD.src || AUD.paused) {
      AUD.src = SILENCIO;
      AUD.play().then(() => { if (AUD.src === SILENCIO) AUD.pause(); }).catch(() => {});
    }
    if (AJ.fuente === "youtube" && LISTO) {
      try { PLAYER.mute(); PLAYER.loadVideoById({videoId: "M7lc1UVf-VE", startSeconds: 1});
            setTimeout(() => { if (!S) PLAYER.pauseVideo(); }, 900); } catch (e) {}   // sigue mudo: se quita al empezar una canción
    }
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
      <div class="etq">Sonido de</div>
      <div class="opc" id="o-fuente"><button data-v="deezer">Sin anuncios</button><button data-v="youtube">YouTube</button></div>
      <p class="nota izq" id="exp-fuente"></p>
      <div id="b-inicio">
        <div class="etq" style="margin-top:12px">Empieza en</div>
        <div class="opc" id="o-inicio"><button data-v="principio">Principio</button><button data-v="estribillo">Estribillo</button><button data-v="azar">Al azar</button></div>
        <p class="nota izq" id="exp-inicio"></p>
      </div>
      <div class="num"><span>1.er tramo</span><span class="ctl"><button data-k="t1" data-d="-1">−</button><b id="v-t1"></b><button data-k="t1" data-d="1">+</button></span></div>
      <div class="num"><span>2.º tramo</span><span class="ctl"><button data-k="t2" data-d="-1">−</button><b id="v-t2"></b><button data-k="t2" data-d="1">+</button></span></div>
      <div class="num"><span>Un dato curioso cada</span><span class="ctl"><button data-k="dato" data-d="-1">−</button><b id="v-dato"></b><button data-k="dato" data-d="1">+</button></span></div>`;
    const pinta = () => {
      el.querySelectorAll("#o-fuente button").forEach(b => b.classList.toggle("on", b.dataset.v === AJ.fuente));
      $("exp-fuente").textContent = FUENTE[AJ.fuente];
      $("b-inicio").classList.toggle("oculto", AJ.fuente === "deezer");
      el.querySelectorAll("#o-inicio button").forEach(b => b.classList.toggle("on", b.dataset.v === AJ.inicio));
      $("exp-inicio").textContent = EXPLICA[AJ.inicio];
      ["t1", "t2", "dato"].forEach(k => $("v-" + k).textContent = AJ[k] + " s");
      localStorage.setItem("jugar_ajustes", JSON.stringify(AJ));
      el.dispatchEvent(new Event("cambia", {bubbles: true}));
    };
    $("o-fuente").onclick = ev => { if (ev.target.dataset.v) { AJ.fuente = ev.target.dataset.v; if (AJ.fuente === "youtube") apiYT(); pinta(); } };
    $("o-inicio").onclick = ev => { if (ev.target.dataset.v) { AJ.inicio = ev.target.dataset.v; pinta(); } };
    el.querySelectorAll(".num button").forEach(b => b.onclick = () => {
      const k = b.dataset.k, paso = k === "t2" ? 5 : 1;
      AJ[k] = Math.max(1, Math.min(60, AJ[k] + paso * +b.dataset.d)); pinta();
    });
    pinta();
  }
  const resumenAjustes = () => (AJ.fuente === "deezer" ? "Sin anuncios" :
    `YouTube · ${{principio: "Principio", estribillo: "Estribillo", azar: "Al azar"}[AJ.inicio]}`) + ` · ${AJ.t1}+${AJ.t2} s · dato ${AJ.dato} s`;

  window.Sonido = {AJ, montar, sonar, parar, desbloquear, precargar, tarjeta, colorDe, montarAjustes, resumenAjustes, esc,
                   listo: () => LISTO};
})();
