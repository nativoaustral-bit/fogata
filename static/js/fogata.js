/**
 * FOGATA — JavaScript Progresivo (ES5 Estricto)
 * Compatible con Legacy Compatibility Targets: iOS 9.3+, Android 4.4/5+, Safari 9+
 * Cero dependencias externas. Fallback silencioso ante ausencia de APIs modernas.
 * Fase 2: Auto-Scroll, Velocidad Ajustable, Navegación de Bloques y Prioridad Manual.
 */

(function () {
  'use strict';

  // =========================================================================
  // 1. Control de Zoom Tipográfico (A- / A+)
  // =========================================================================
  function initZoomControl(onSizeChange) {
    var letraEl = document.getElementById('cuerpo-letra');
    var btnMenos = document.getElementById('btn-zoom-menos');
    var btnMas = document.getElementById('btn-zoom-mas');

    if (!letraEl) {
      return;
    }

    var STORAGE_KEY = 'fogata_font_size';
    var MIN_SIZE = 12;
    var MAX_SIZE = 40;
    var STEP = 2;

    // Obtener tamaño guardado o inicial
    var currentSize = 18;
    try {
      var saved = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= MIN_SIZE && parsed <= MAX_SIZE) {
          currentSize = parsed;
        }
      }
    } catch (e) {
      // Ignorar fallos de acceso a localStorage (ej: modo incógnito en iOS 9)
    }

    function aplicarTamanio(size) {
      // Conservar ratio de lectura aproximado antes del cambio
      var totalScroll = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = totalScroll > 0 ? (window.pageYOffset / totalScroll) : 0;

      letraEl.style.fontSize = size + 'px';

      // Reajustar scroll proporcional para mantener la estrofa actual visible
      var newTotalScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (newTotalScroll > 0 && ratio > 0) {
        window.scrollTo(0, Math.round(ratio * newTotalScroll));
      }

      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, size.toString());
        }
      } catch (e) {
        // Fallback silencioso
      }

      if (typeof onSizeChange === 'function') {
        onSizeChange();
      }
    }

    aplicarTamanio(currentSize);

    if (btnMenos) {
      btnMenos.addEventListener('click', function (e) {
        e.preventDefault();
        if (currentSize - STEP >= MIN_SIZE) {
          currentSize -= STEP;
          aplicarTamanio(currentSize);
        }
      });
    }

    if (btnMas) {
      btnMas.addEventListener('click', function (e) {
        e.preventDefault();
        if (currentSize + STEP <= MAX_SIZE) {
          currentSize += STEP;
          aplicarTamanio(currentSize);
        }
      });
    }
  }

  // =========================================================================
  // 2. Wake Lock API (Mantener pantalla encendida en atril)
  // =========================================================================
  function initWakeLock() {
    var btnWake = document.getElementById('btn-wakelock');
    if (!btnWake) {
      return;
    }

    // Si la API no existe en el navegador (Legacy Targets), degradar limpiamente
    if (!('wakeLock' in navigator) || !navigator.wakeLock.request) {
      btnWake.title = 'Bloqueo de suspensión no soportado por este navegador';
      btnWake.innerHTML = '<span>📱 Mantener encendido no disp.</span>';
      btnWake.style.opacity = '0.5';
      btnWake.style.cursor = 'default';
      btnWake.disabled = true;
      return;
    }

    var wakeLockObj = null;

    function activarWakeLock() {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakeLockObj = lock;
        btnWake.className = 'wakelock-btn active';
        btnWake.innerHTML = '<span>💡 Pantalla fija</span>';

        wakeLockObj.addEventListener('release', function () {
          wakeLockObj = null;
          btnWake.className = 'wakelock-btn';
          btnWake.innerHTML = '<span>💤 Mantener activa</span>';
        });
      })['catch'](function () {
        wakeLockObj = null;
        btnWake.className = 'wakelock-btn';
        btnWake.innerHTML = '<span>💤 Mantener activa</span>';
      });
    }

    function liberarWakeLock() {
      if (wakeLockObj !== null) {
        wakeLockObj.release();
        wakeLockObj = null;
      }
    }

    btnWake.addEventListener('click', function (e) {
      e.preventDefault();
      if (wakeLockObj === null) {
        activarWakeLock();
      } else {
        liberarWakeLock();
      }
    });

    // Intentar activar por defecto al entrar a Modo Músico
    activarWakeLock();

    // Re-adquirir si el usuario cambia de pestaña y regresa
    document.addEventListener('visibilitychange', function () {
      if (wakeLockObj !== null && document.visibilityState === 'visible') {
        activarWakeLock();
      }
    });
  }

  // =========================================================================
  // 3. Copiar Enlace de Sesión Compartida
  // =========================================================================
  function initCopyLink() {
    var btnCopy = document.getElementById('btn-copiar-enlace');
    var inputUrl = document.getElementById('input-enlace-compartido');

    if (!btnCopy || !inputUrl) {
      return;
    }

    btnCopy.addEventListener('click', function (e) {
      e.preventDefault();
      inputUrl.select();
      if (inputUrl.setSelectionRange) {
        inputUrl.setSelectionRange(0, 99999);
      }

      var copiado = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(inputUrl.value).then(function () {
          mostrarMensajeCopiado();
        })['catch'](function () {
          fallbackCopy();
        });
      } else {
        fallbackCopy();
      }

      function fallbackCopy() {
        try {
          copiado = document.execCommand('copy');
          if (copiado) {
            mostrarMensajeCopiado();
          }
        } catch (err) {
          // Si falla, el input ya está seleccionado para copia manual
        }
      }

      function mostrarMensajeCopiado() {
        var textoOriginal = btnCopy.innerHTML;
        btnCopy.innerHTML = '✓ ¡Copiado!';
        btnCopy.style.borderColor = '#4caf50';
        setTimeout(function () {
          btnCopy.innerHTML = textoOriginal;
          btnCopy.style.borderColor = '';
        }, 2200);
      }
    });
  }

  // =========================================================================
  // 4. Auto-Scroll y Navegación por Bloques (Fase 2)
  // =========================================================================
  function initAutoScrollAndBloques() {
    var cuerpoLetra = document.getElementById('cuerpo-letra');
    var btnScrollToggle = document.getElementById('btn-scroll-toggle');

    if (!cuerpoLetra || !btnScrollToggle) {
      return null;
    }

    var iconoPlay = document.getElementById('icono-scroll-play');
    var textoPlay = document.getElementById('texto-scroll-play');
    var btnVelMenos = document.getElementById('btn-vel-menos');
    var btnVelMas = document.getElementById('btn-vel-mas');
    var indicadorVel = document.getElementById('indicador-velocidad');
    var btnBloqueAnt = document.getElementById('btn-bloque-ant');
    var btnBloqueSig = document.getElementById('btn-bloque-sig');

    var STORAGE_KEY_SPEED = 'fogata_scroll_speed';
    var NIVELES_VELOCIDAD = [
      { nivel: 1, etiqueta: 'Muy lenta', pxPorSegundo: 14 },
      { nivel: 2, etiqueta: 'Lenta',     pxPorSegundo: 24 },
      { nivel: 3, etiqueta: 'Normal',    pxPorSegundo: 38 },
      { nivel: 4, etiqueta: 'Rápida',    pxPorSegundo: 58 },
      { nivel: 5, etiqueta: 'Muy rápida',pxPorSegundo: 88 }
    ];

    // Recuperar velocidad guardada (por defecto nivel 3: Normal)
    var nivelActual = 3;
    try {
      var savedSpeed = window.localStorage && window.localStorage.getItem(STORAGE_KEY_SPEED);
      if (savedSpeed) {
        var parsedSpeed = parseInt(savedSpeed, 10);
        if (!isNaN(parsedSpeed) && parsedSpeed >= 1 && parsedSpeed <= 5) {
          nivelActual = parsedSpeed;
        }
      }
    } catch (e) {
      // Fallback silencioso
    }

    function actualizarEtiquetaVelocidad() {
      if (indicadorVel) {
        indicadorVel.textContent = NIVELES_VELOCIDAD[nivelActual - 1].etiqueta;
      }
      if (btnVelMenos) {
        btnVelMenos.disabled = (nivelActual <= 1);
        btnVelMenos.style.opacity = (nivelActual <= 1) ? '0.35' : '1';
      }
      if (btnVelMas) {
        btnVelMas.disabled = (nivelActual >= 5);
        btnVelMas.style.opacity = (nivelActual >= 5) ? '0.35' : '1';
      }
      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY_SPEED, nivelActual.toString());
        }
      } catch (e) {}
    }

    actualizarEtiquetaVelocidad();

    if (btnVelMenos) {
      btnVelMenos.addEventListener('click', function (e) {
        e.preventDefault();
        if (nivelActual > 1) {
          nivelActual -= 1;
          actualizarEtiquetaVelocidad();
        }
      });
    }

    if (btnVelMas) {
      btnVelMas.addEventListener('click', function (e) {
        e.preventDefault();
        if (nivelActual < 5) {
          nivelActual += 1;
          actualizarEtiquetaVelocidad();
        }
      });
    }

    // Estado del Auto-Scroll
    var isAutoScrolling = false;
    var animFrameId = null;
    var timerFallbackId = null;
    var lastTime = null;
    var acumuladorPx = 0;
    var lastProgrammaticScrollY = -1;
    var isPerformingBlockJump = false;

    function pausarAutoScroll() {
      if (!isAutoScrolling) {
        return;
      }
      isAutoScrolling = false;

      if (animFrameId !== null) {
        if (window.cancelAnimationFrame) {
          window.cancelAnimationFrame(animFrameId);
        }
        animFrameId = null;
      }
      if (timerFallbackId !== null) {
        window.clearTimeout(timerFallbackId);
        timerFallbackId = null;
      }

      lastTime = null;
      acumuladorPx = 0;

      btnScrollToggle.className = 'atril-play-btn';
      btnScrollToggle.title = 'Iniciar auto-scroll';
      btnScrollToggle.setAttribute('aria-label', 'Iniciar auto-scroll');
      if (iconoPlay) {
        iconoPlay.innerHTML = '&#9654;'; // ▶
      }
      if (textoPlay) {
        textoPlay.textContent = 'Auto-scroll';
      }
    }

    function tick() {
      if (!isAutoScrolling) {
        return;
      }

      var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (!lastTime) {
        lastTime = now;
      }
      var dt = (now - lastTime) / 1000;
      lastTime = now;

      // Tope de seguridad para evitar saltos en background/tab inactivo
      if (dt > 0.1) {
        dt = 0.1;
      }

      var velPxSec = NIVELES_VELOCIDAD[nivelActual - 1].pxPorSegundo;
      acumuladorPx += velPxSec * dt;

      var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      if (acumuladorPx >= 1) {
        var step = Math.floor(acumuladorPx);
        acumuladorPx -= step;

        var nextY = window.pageYOffset + step;
        if (nextY >= maxScroll) {
          window.scrollTo(0, maxScroll);
          lastProgrammaticScrollY = maxScroll;
          pausarAutoScroll();
          return;
        }

        window.scrollBy(0, step);
        lastProgrammaticScrollY = window.pageYOffset;
      }

      // Verificación de fin de canción
      if (window.pageYOffset >= maxScroll - 4) {
        pausarAutoScroll();
        return;
      }

      programarFrame();
    }

    function programarFrame() {
      if (!isAutoScrolling) {
        return;
      }
      if (window.requestAnimationFrame) {
        animFrameId = window.requestAnimationFrame(tick);
      } else {
        timerFallbackId = window.setTimeout(tick, 30);
      }
    }

    function iniciarAutoScroll() {
      if (isAutoScrolling) {
        return;
      }

      var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (window.pageYOffset >= maxScroll - 4) {
        return; // Ya está al final de la canción
      }

      isAutoScrolling = true;
      lastTime = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      acumuladorPx = 0;
      lastProgrammaticScrollY = window.pageYOffset;

      btnScrollToggle.className = 'atril-play-btn is-playing';
      btnScrollToggle.title = 'Pausar auto-scroll';
      btnScrollToggle.setAttribute('aria-label', 'Pausar auto-scroll');
      if (iconoPlay) {
        iconoPlay.innerHTML = '&#10074;&#10074;'; // ⏸
      }
      if (textoPlay) {
        textoPlay.textContent = 'Pausar';
      }

      programarFrame();
    }

    btnScrollToggle.addEventListener('click', function (e) {
      e.preventDefault();
      if (isAutoScrolling) {
        pausarAutoScroll();
      } else {
        iniciarAutoScroll();
      }
    });

    // Criterio 1: Scroll manual del usuario -> PAUSAR
    function onManualUserScroll() {
      if (isAutoScrolling && !isPerformingBlockJump) {
        pausarAutoScroll();
      }
    }

    window.addEventListener('wheel', onManualUserScroll, false);
    window.addEventListener('touchmove', onManualUserScroll, false);
    window.addEventListener('scroll', function () {
      if (isAutoScrolling && !isPerformingBlockJump) {
        if (lastProgrammaticScrollY >= 0) {
          var diff = Math.abs(window.pageYOffset - lastProgrammaticScrollY);
          // Si el usuario movió la barra de scroll manualmente más de 20px
          if (diff > 20) {
            pausarAutoScroll();
          }
        }
      }
    }, false);

    // Criterio 9: Pausar al pasar a segundo plano y PERMANECER pausado al regresar
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        if (isAutoScrolling) {
          pausarAutoScroll();
        }
      }
    });

    // =========================================================================
    // Detección y Navegación de Bloques
    // =========================================================================
    var posicionesBloques = [];

    function recalcularBloques() {
      posicionesBloques = [];
      if (!cuerpoLetra) return;

      var text = cuerpoLetra.textContent || cuerpoLetra.innerText || '';
      var lines = text.split('\n');
      if (lines.length === 0) return;

      var lineHeight = 26;
      if (window.getComputedStyle) {
        var computedLh = parseFloat(window.getComputedStyle(cuerpoLetra).lineHeight);
        if (!isNaN(computedLh) && computedLh > 0) {
          lineHeight = computedLh;
        }
      }

      var preTop = cuerpoLetra.offsetTop || 0;
      var blockLineIndices = [0];

      for (var i = 1; i < lines.length; i++) {
        var lineTrim = lines[i].trim();
        var prevTrim = lines[i - 1].trim();
        var esInicioBloque = false;

        if (lineTrim !== '' && prevTrim === '') {
          esInicioBloque = true;
        } else if (lineTrim.indexOf('[') === 0 && lineTrim.indexOf(']') > 1) {
          esInicioBloque = true;
        }

        if (esInicioBloque) {
          blockLineIndices.push(i);
        }
      }

      for (var b = 0; b < blockLineIndices.length; b++) {
        var idx = blockLineIndices[b];
        var y = Math.max(0, preTop + (idx * lineHeight) - 20);
        posicionesBloques.push(y);
      }

      // Deduplicar posiciones muy cercanas (< 25px)
      var filtrados = [];
      for (var f = 0; f < posicionesBloques.length; f++) {
        if (f === 0 || (posicionesBloques[f] - filtrados[filtrados.length - 1] > 25)) {
          filtrados.push(posicionesBloques[f]);
        }
      }
      posicionesBloques = filtrados;
    }

    recalcularBloques();

    function ejecutarSaltoBloque(targetY) {
      var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (targetY > maxScroll) targetY = maxScroll;
      if (targetY < 0) targetY = 0;

      isPerformingBlockJump = true;
      lastProgrammaticScrollY = targetY;

      try {
        if ('scrollBehavior' in document.documentElement.style) {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        } else {
          window.scrollTo(0, targetY);
        }
      } catch (err) {
        window.scrollTo(0, targetY);
      }

      setTimeout(function () {
        isPerformingBlockJump = false;
        lastProgrammaticScrollY = window.pageYOffset;
      }, 450);
    }

    function avanzarBloque() {
      var currentY = window.pageYOffset;
      var targetY = null;

      if (posicionesBloques.length > 1) {
        for (var i = 0; i < posicionesBloques.length; i++) {
          if (posicionesBloques[i] > currentY + 30) {
            targetY = posicionesBloques[i];
            break;
          }
        }
        if (targetY === null) {
          targetY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        }
      } else {
        // Criterio 4: Fallback tolerante para canciones sin bloques (65% del viewport)
        targetY = currentY + (window.innerHeight * 0.65);
      }

      ejecutarSaltoBloque(targetY);
    }

    function retrocederBloque() {
      var currentY = window.pageYOffset;
      var targetY = null;

      if (posicionesBloques.length > 1) {
        for (var i = posicionesBloques.length - 1; i >= 0; i--) {
          if (posicionesBloques[i] < currentY - 30) {
            targetY = posicionesBloques[i];
            break;
          }
        }
        if (targetY === null) {
          targetY = 0;
        }
      } else {
        // Fallback
        targetY = currentY - (window.innerHeight * 0.65);
        if (targetY < 0) targetY = 0;
      }

      ejecutarSaltoBloque(targetY);
    }

    if (btnBloqueSig) {
      btnBloqueSig.addEventListener('click', function (e) {
        e.preventDefault();
        avanzarBloque();
      });
    }

    if (btnBloqueAnt) {
      btnBloqueAnt.addEventListener('click', function (e) {
        e.preventDefault();
        retrocederBloque();
      });
    }

    // Recalcular bloques ante redimensión o rotación de pantalla
    window.addEventListener('resize', recalcularBloques);
    window.addEventListener('orientationchange', recalcularBloques);

    return {
      recalcularBloques: recalcularBloques,
      pausarAutoScroll: pausarAutoScroll
    };
  }

  // =========================================================================
  // 6. Transposición y Notación Dinámica en Atril (Fase 3)
  // =========================================================================
  function initTransposicionYNotacion() {
    var letraEl = document.getElementById('cuerpo-letra');
    if (!letraEl) {
      return;
    }

    var btnSubir = document.getElementById('btn-tono-subir');
    var btnBajar = document.getElementById('btn-tono-bajar');
    var btnReset = document.getElementById('btn-tono-reset');
    var btnToggleNotacion = document.getElementById('btn-toggle-notacion');
    var indicadorTono = document.getElementById('indicador-tono');
    var indicadorNotacionTexto = document.getElementById('indicador-notacion-texto');
    var atrilTagTonalidad = document.getElementById('atril-tag-tonalidad');
    var atrilListaAcordes = document.getElementById('atril-lista-acordes');

    var PITCH_SHARP_AMERICAN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    var PITCH_FLAT_AMERICAN  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
    var PITCH_SHARP_LATIN    = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
    var PITCH_FLAT_LATIN     = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

    var TONALIDADES_BEMOLES = {
      'F': 1, 'BB': 1, 'EB': 1, 'AB': 1, 'DB': 1, 'GB': 1,
      'DM': 1, 'GM': 1, 'CM': 1, 'FM': 1, 'BBM': 1, 'EBM': 1,
      'FA': 1, 'SIB': 1, 'MIB': 1, 'LAB': 1, 'REB': 1, 'SOLB': 1,
      'REM': 1, 'SOLM': 1, 'DOM': 1, 'FAM': 1, 'SIBM': 1
    };

    var STORAGE_NOTATION_KEY = 'fogata_chord_notation';

    // Leer estado inicial desde el servidor
    var semitonos = parseInt(letraEl.getAttribute('data-semitonos') || '0', 10);
    if (isNaN(semitonos) || semitonos < -6 || semitonos > 6) {
      semitonos = 0;
    }

    var tonalidadOriginal = (letraEl.getAttribute('data-tonalidad') || '').trim();
    var notacion = letraEl.getAttribute('data-notacion') || 'original';

    // Recuperar preferencia de notación guardada en localStorage si existe (Criterio 11)
    try {
      if (window.localStorage) {
        var savedNotation = window.localStorage.getItem(STORAGE_NOTATION_KEY);
        if (savedNotation === 'american' || savedNotation === 'latin') {
          notacion = savedNotation;
        }
      }
    } catch (e) {
      // Ignorar fallos de localStorage
    }

    function resolverUsarBemoles(semitones) {
      if (tonalidadOriginal) {
        var tUpper = tonalidadOriginal.toUpperCase();
        if (tUpper.indexOf('B') !== -1 || tUpper.indexOf('♭') !== -1 || TONALIDADES_BEMOLES[tUpper]) {
          return true;
        }
        if (tUpper.indexOf('#') !== -1 || tUpper.indexOf('♯') !== -1) {
          return false;
        }
      }

      // Conteo de bemoles vs sostenidos en acordes originales
      var chords = letraEl.querySelectorAll('.acorde');
      var bCount = 0;
      var sharpCount = 0;
      for (var i = 0; i < chords.length; i++) {
        var orig = chords[i].getAttribute('data-original') || '';
        if (orig.indexOf('b') !== -1 || orig.indexOf('♭') !== -1) {
          bCount++;
        }
        if (orig.indexOf('#') !== -1 || orig.indexOf('♯') !== -1) {
          sharpCount++;
        }
      }
      if (bCount > sharpCount) return true;
      if (sharpCount > bCount) return false;

      return semitones < 0;
    }

    function formatearPitch(pitch, usarBemoles, targetNotation) {
      var p = ((pitch % 12) + 12) % 12;
      if (targetNotation === 'latin') {
        return usarBemoles ? PITCH_FLAT_LATIN[p] : PITCH_SHARP_LATIN[p];
      }
      return usarBemoles ? PITCH_FLAT_AMERICAN[p] : PITCH_SHARP_AMERICAN[p];
    }

    function transformarAcordeSpan(span, semitones, targetNotation) {
      var rootAttr = span.getAttribute('data-root');
      if (rootAttr === null || rootAttr === '') {
        return span.getAttribute('data-original') || span.textContent;
      }

      var rootPitch = parseInt(rootAttr, 10);
      if (isNaN(rootPitch)) {
        return span.getAttribute('data-original') || span.textContent;
      }

      var mod = span.getAttribute('data-mod') || '';
      var bassAttr = span.getAttribute('data-bass');
      var usarBemoles = resolverUsarBemoles(semitones);

      var effectiveNotation = targetNotation;
      if (effectiveNotation === 'original') {
        var origText = span.getAttribute('data-original') || '';
        var esLatina = /^(Do|Re|Mi|Fa|Sol|La|Si)/i.test(origText);
        effectiveNotation = esLatina ? 'latin' : 'american';
      }

      var newRoot = formatearPitch(rootPitch + semitones, usarBemoles, effectiveNotation);
      var newBass = '';

      if (bassAttr !== null && bassAttr !== '') {
        var bassPitch = parseInt(bassAttr, 10);
        if (!isNaN(bassPitch)) {
          newBass = '/' + formatearPitch(bassPitch + semitones, usarBemoles, effectiveNotation);
        }
      }

      return newRoot + mod + newBass;
    }

    function generarTextoTonalidad(semitones, targetNotation) {
      var usarBemoles = resolverUsarBemoles(semitones);
      var signo = semitones > 0 ? ('+' + semitones) : ('' + semitones);

      if (tonalidadOriginal) {
        var MAPA_TONO = {
          'C': 0, 'DO': 0, 'D': 2, 'RE': 2, 'E': 4, 'MI': 4,
          'F': 5, 'FA': 5, 'G': 7, 'SOL': 7, 'A': 9, 'LA': 9, 'B': 11, 'SI': 11
        };
        var m = tonalidadOriginal.match(/^(Sol|Do|Re|Mi|Fa|La|Si|[A-G])([#b♯♭])?(.*)$/i);
        if (m) {
          var rName = m[1].toUpperCase();
          var acc = m[2] || '';
          var tMod = m[3] || '';
          var baseP = MAPA_TONO[rName];
          if (baseP !== undefined) {
            if (acc === '#' || acc === '♯') baseP = (baseP + 1) % 12;
            else if (acc === 'b' || acc === '♭') baseP = (baseP - 1 + 12) % 12;
            var effNotation = targetNotation === 'original' ? (/^(Do|Re|Mi|Fa|Sol|La|Si)/i.test(m[1]) ? 'latin' : 'american') : targetNotation;
            var newTonoName = formatearPitch(baseP + semitones, usarBemoles, effNotation) + tMod;

            if (semitones === 0) {
              if (targetNotation !== 'original') {
                return 'Tono: ' + newTonoName;
              }
              return 'Tono: ' + tonalidadOriginal;
            }
            return 'Original: ' + tonalidadOriginal + ' (' + signo + ': ' + newTonoName + ')';
          }
        }
        if (semitones === 0) return 'Tono: ' + tonalidadOriginal;
        return 'Original: ' + tonalidadOriginal + ' (' + signo + ')';
      }

      if (semitones === 0) return 'Tono: Original';
      return 'Tono: ' + signo;
    }

    function actualizarAtrilDOM() {
      // 1. Transformar todos los acordes en el DOM
      var chords = letraEl.querySelectorAll('.acorde');
      var uniqueChords = [];
      var seenChords = {};

      for (var i = 0; i < chords.length; i++) {
        var span = chords[i];
        var nuevoTexto = transformarAcordeSpan(span, semitonos, notacion);
        span.textContent = nuevoTexto;

        if (!seenChords[nuevoTexto]) {
          seenChords[nuevoTexto] = true;
          uniqueChords.push(nuevoTexto);
        }
      }

      // 2. Actualizar etiquetas de tonalidad
      var textoTono = generarTextoTonalidad(semitonos, notacion);
      if (indicadorTono) {
        indicadorTono.textContent = textoTono;
      }
      if (atrilTagTonalidad) {
        atrilTagTonalidad.textContent = textoTono;
      }

      // 3. Actualizar resumen de acordes
      if (atrilListaAcordes) {
        atrilListaAcordes.textContent = uniqueChords.join(' · ');
      }

      // 4. Actualizar texto de botón de notación
      if (indicadorNotacionTexto) {
        indicadorNotacionTexto.textContent = (notacion === 'latin') ? 'Do Re Mi' : 'A B C';
      }

      // 5. Actualizar atributos en pre
      letraEl.setAttribute('data-semitonos', semitonos.toString());
      letraEl.setAttribute('data-notacion', notacion);

      // 6. Actualizar enlaces GET de fallback para sincronía si recarga
      actualizarHrefs();
    }

    function actualizarHrefs() {
      var posMatch = window.location.search.match(/pos=(\d+)/);
      var posParam = posMatch ? ('&pos=' + posMatch[1]) : '';

      var semMenos = Math.max(-6, semitonos - 1);
      var semMas = Math.min(6, semitonos + 1);
      var notacionAlterna = (notacion === 'latin') ? 'american' : 'latin';

      if (btnBajar) {
        btnBajar.href = '?semitonos=' + semMenos + '&notacion=' + notacion + posParam;
      }
      if (btnReset) {
        btnReset.href = '?semitonos=0&notacion=' + notacion + posParam;
      }
      if (btnSubir) {
        btnSubir.href = '?semitonos=' + semMas + '&notacion=' + notacion + posParam;
      }
      if (btnToggleNotacion) {
        btnToggleNotacion.href = '?semitonos=' + semitonos + '&notacion=' + notacionAlterna + posParam;
      }
      var btnImprimirAtril = document.getElementById('btn-imprimir-desde-atril');
      if (btnImprimirAtril) {
        var baseImp = btnImprimirAtril.getAttribute('data-base-url') || '';
        if (baseImp) {
          btnImprimirAtril.href = baseImp + '?semitonos=' + semitonos + '&notacion=' + notacion;
        }
      }
    }

    // Interceptar clics para actualización instantánea sin recarga de página (Criterio 13)
    if (btnSubir) {
      btnSubir.addEventListener('click', function (e) {
        e.preventDefault();
        if (semitonos < 6) {
          semitonos++;
          actualizarAtrilDOM();
        }
      });
    }

    if (btnBajar) {
      btnBajar.addEventListener('click', function (e) {
        e.preventDefault();
        if (semitonos > -6) {
          semitonos--;
          actualizarAtrilDOM();
        }
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', function (e) {
        e.preventDefault();
        semitonos = 0;
        actualizarAtrilDOM();
      });
    }

    if (btnToggleNotacion) {
      btnToggleNotacion.addEventListener('click', function (e) {
        e.preventDefault();
        notacion = (notacion === 'latin') ? 'american' : 'latin';
        try {
          if (window.localStorage) {
            window.localStorage.setItem(STORAGE_NOTATION_KEY, notacion);
          }
        } catch (err) {
          // Ignorar fallos de localStorage
        }
        actualizarAtrilDOM();
      });
    }

    // Aplicar estado inicial
    actualizarAtrilDOM();
  }

  // =========================================================================
  // 7. Edición Rápida de Acordes (Fase 3: Criterios 2, 3, 4, 5)
  // =========================================================================
  function initEdicionAcordesRapida() {
    var preEdicion = document.getElementById('cuerpo-edicion-acordes');
    if (!preEdicion) {
      return;
    }

    var formEdicion = document.getElementById('form-edicion-acorde');
    var modal = document.getElementById('modal-edicion-acorde');
    var modalBtnCerrar = document.getElementById('modal-btn-cerrar');
    var modalBtnCancelar = document.getElementById('modal-btn-cancelar');
    var modalBtnGuardarUno = document.getElementById('modal-btn-guardar-uno');
    var modalBtnGuardarTodos = document.getElementById('modal-btn-guardar-todos');
    var modalBtnEditarFigura = document.getElementById('modal-btn-editar-figura');
    var modalLabelActual = document.getElementById('modal-acorde-actual-label');
    var modalInputNuevo = document.getElementById('modal-input-nuevo-acorde');

    var inputNumLinea = document.getElementById('edit-num-linea');
    var inputColInicio = document.getElementById('edit-col-inicio');
    var inputColFin = document.getElementById('edit-col-fin');
    var inputTextoOriginal = document.getElementById('edit-texto-original');
    var inputModo = document.getElementById('edit-modo');
    var inputNuevoAcorde = document.getElementById('input-nuevo-acorde');
    var badgeAcordeActual = document.getElementById('badge-acorde-actual');
    var btnCancelar = document.getElementById('btn-cancelar-edicion');
    var btnGuardarUno = document.getElementById('btn-guardar-uno');
    var btnGuardarTodos = document.getElementById('btn-guardar-todos');

    var acordeSeleccionadoEl = null;

    function deseleccionar() {
      if (acordeSeleccionadoEl) {
        acordeSeleccionadoEl.className = acordeSeleccionadoEl.className.replace(/\bacorde-seleccionado\b/g, '').trim();
        acordeSeleccionadoEl = null;
      }
      if (modal) {
        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');
      }
      if (btnCancelar) {
        btnCancelar.style.display = 'none';
      }
    }

    function seleccionarAcorde(span) {
      deseleccionar();
      acordeSeleccionadoEl = span;
      span.className = (span.className + ' acorde-seleccionado').trim();

      var linea = span.getAttribute('data-linea');
      var inicio = span.getAttribute('data-inicio');
      var fin = span.getAttribute('data-fin');
      var original = span.getAttribute('data-original') || span.textContent.trim();

      if (inputNumLinea) inputNumLinea.value = linea;
      if (inputColInicio) inputColInicio.value = inicio;
      if (inputColFin) inputColFin.value = fin;
      if (inputTextoOriginal) inputTextoOriginal.value = original;
      if (inputNuevoAcorde) inputNuevoAcorde.value = original;
      if (badgeAcordeActual) badgeAcordeActual.textContent = original;

      if (modalLabelActual) modalLabelActual.textContent = original;
      if (modalInputNuevo) modalInputNuevo.value = original;
      if (modalBtnEditarFigura) {
        var rAttr = span.getAttribute('data-root') || '';
        var mAttr = span.getAttribute('data-mod') || '';
        var bAttr = span.getAttribute('data-bass') || '';
        var notacSpan = /^(Do|Re|Mi|Fa|Sol|La|Si)/i.test(original) ? 'latin' : 'american';
        modalBtnEditarFigura.setAttribute('data-root', rAttr);
        modalBtnEditarFigura.setAttribute('data-mod', mAttr);
        modalBtnEditarFigura.setAttribute('data-bass', bAttr);
        modalBtnEditarFigura.setAttribute('data-notacion', notacSpan);
      }

      if (btnCancelar) {
        btnCancelar.style.display = 'inline-flex';
      }

      // Si existe modal, mostrarlo para mejor ergonomía en pantallas táctiles y móviles
      if (modal) {
        modal.style.display = 'flex';
        modal.setAttribute('aria-hidden', 'false');
        if (modalInputNuevo) {
          setTimeout(function () {
            modalInputNuevo.focus();
            modalInputNuevo.select();
          }, 60);
        }
      } else if (inputNuevoAcorde) {
        inputNuevoAcorde.focus();
        inputNuevoAcorde.select();
      }
    }

    // Manejar clics y pulsaciones sobre los acordes editables
    preEdicion.addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== preEdicion) {
        if (target.className && target.className.indexOf('acorde-editable') !== -1) {
          e.preventDefault();
          seleccionarAcorde(target);
          return;
        }
        target = target.parentNode;
      }
    });

    preEdicion.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
        var target = e.target;
        if (target && target.className && target.className.indexOf('acorde-editable') !== -1) {
          e.preventDefault();
          seleccionarAcorde(target);
        }
      }
    });

    if (btnGuardarUno) {
      btnGuardarUno.addEventListener('click', function () {
        if (inputModo) inputModo.value = 'uno';
      });
    }

    if (btnGuardarTodos) {
      btnGuardarTodos.addEventListener('click', function () {
        if (inputModo) inputModo.value = 'todos';
      });
    }

    if (btnCancelar) {
      btnCancelar.addEventListener('click', function (e) {
        e.preventDefault();
        deseleccionar();
      });
    }

    if (modalBtnCerrar) {
      modalBtnCerrar.addEventListener('click', function () {
        deseleccionar();
      });
    }

    if (modalBtnCancelar) {
      modalBtnCancelar.addEventListener('click', function () {
        deseleccionar();
      });
    }

    if (modalBtnGuardarUno && formEdicion) {
      modalBtnGuardarUno.addEventListener('click', function () {
        if (inputNuevoAcorde && modalInputNuevo) {
          inputNuevoAcorde.value = modalInputNuevo.value.trim();
        }
        if (inputModo) inputModo.value = 'uno';
        formEdicion.submit();
      });
    }

    if (modalBtnGuardarTodos && formEdicion) {
      modalBtnGuardarTodos.addEventListener('click', function () {
        if (inputNuevoAcorde && modalInputNuevo) {
          inputNuevoAcorde.value = modalInputNuevo.value.trim();
        }
        if (inputModo) inputModo.value = 'todos';
        formEdicion.submit();
      });
    }

    if (modalBtnEditarFigura) {
      modalBtnEditarFigura.addEventListener('click', function () {
        deseleccionar();
      });
    }

    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) {
          deseleccionar();
        }
      });
    }

    // Tecla Escape para cerrar
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Escape' || e.keyCode === 27) && modal && modal.style.display === 'flex') {
        deseleccionar();
      }
    });
  }

  // =========================================================================
  // 8. Diagramas de Acordes y Editor Visual por Canción (Fase 4 + Editor)
  // =========================================================================
  function initDiagramasAtril(autoScrollCtrl) {
    var letraEl = document.getElementById('cuerpo-letra');
    var previewLetraEl = document.getElementById('cuerpo-vista-previa');
    var modal = document.getElementById('modal-diagrama-acorde');
    if (!modal) {
      return;
    }

    var modalBox = document.getElementById('modal-diagrama-box');
    var modalTitulo = document.getElementById('modal-diagrama-titulo');
    var modalBadgeCustom = document.getElementById('modal-diagrama-badge-personalizada');
    var modalVista = document.getElementById('modal-diagrama-vista');
    var modalEditor = document.getElementById('modal-diagrama-editor');
    var modalSvg = document.getElementById('modal-diagrama-svg');
    var modalMensaje = document.getElementById('modal-diagrama-mensaje');
    var modalAlerta = document.getElementById('modal-diagrama-alerta');
    var modalNotaTransp = document.getElementById('modal-diagrama-nota-transposicion');
    var modalExito = document.getElementById('modal-diagrama-exito');
    var btnCerrar = document.getElementById('btn-cerrar-diagrama');
    var btnCerrarPie = document.getElementById('btn-cerrar-diagrama-pie');
    var btnAbrirEditor = document.getElementById('btn-abrir-editor-figura');

    // Controles del editor visual
    var btnTrasteMenos = document.getElementById('editor-traste-menos');
    var btnTrasteMas = document.getElementById('editor-traste-mas');
    var lblTrasteValor = document.getElementById('editor-traste-valor');
    var btnLimpiar = document.getElementById('editor-btn-limpiar');
    var cejillaPillsWrap = document.getElementById('editor-cejilla-pills');
    var cejillaTrasteWrap = document.getElementById('editor-cejilla-traste-wrap');
    var cejillaTrastesEl = document.getElementById('editor-cejilla-trastes');
    var dedosPillsWrap = document.getElementById('editor-dedos-pills');
    var gridEl = document.getElementById('editor-fretboard-grid');
    var previewEl = document.getElementById('editor-figura-preview');
    var errorEl = document.getElementById('editor-figura-error');
    var btnGuardarFigura = document.getElementById('btn-guardar-figura');
    var btnCancelarEditor = document.getElementById('btn-cancelar-editor-figura');
    var btnRestaurarFigura = document.getElementById('btn-restaurar-figura');
    var sugerenciasPillsEl = document.getElementById('editor-sugerencias-pills');
    var checkRenombrar = document.getElementById('editor-check-renombrar');
    var inputRenombrar = document.getElementById('editor-input-renombrar');

    // Caché en memoria para catálogo general (Criterio 9)
    // Clave conceptual: root|mod|bass|notacion
    var diagramCache = {};
    window.__FOGATA_DIAGRAM_CACHE__ = diagramCache;

    // Caché por canción para figuras personalizadas / estado de edición
    var songDiagramCache = {};

    // Estado activo del modal y del editor
    var estadoActual = null;
    var editorEstado = {
      trastes: [-1, -1, -1, -1, -1, -1],
      dedos: [0, 0, 0, 0, 0, 0],
      baseFret: 1,
      cejilla: null,
      dedoActivo: 0,
      renombrarActivo: false,
      nuevoNombre: ''
    };

    var NOMBRES_CUERDAS = ['6 E', '5 A', '4 D', '3 G', '2 B', '1 e'];
    var CUERDAS_PITCH = [4, 9, 2, 7, 11, 4];
    var NOTAS_AMERICAN_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    var NOTAS_LATIN_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

    var FORMULAS_ACORDES = [
      { mod: '', ints: [0, 4, 7], peso: 100 },
      { mod: 'm', ints: [0, 3, 7], peso: 100 },
      { mod: '7', ints: [0, 4, 7, 10], peso: 96 },
      { mod: 'maj7', ints: [0, 4, 7, 11], peso: 95 },
      { mod: 'm7', ints: [0, 3, 7, 10], peso: 95 },
      { mod: '5', ints: [0, 7], peso: 90 },
      { mod: 'dim7', ints: [0, 3, 6, 9], peso: 90 },
      { mod: 'sus4', ints: [0, 5, 7], peso: 89 },
      { mod: 'sus2', ints: [0, 2, 7], peso: 89 },
      { mod: 'm7b5', ints: [0, 3, 6, 10], peso: 88 },
      { mod: 'add9', ints: [0, 2, 4, 7], peso: 87 },
      { mod: '9', ints: [0, 2, 4, 7, 10], peso: 86 },
      { mod: '9', ints: [0, 2, 4, 10], peso: 85 },
      { mod: '7b9', ints: [0, 1, 4, 7, 10], peso: 85 },
      { mod: '7b9', ints: [0, 1, 4, 10], peso: 84 },
      { mod: '7#9', ints: [0, 3, 4, 7, 10], peso: 84 },
      { mod: '7#9', ints: [0, 3, 4, 10], peso: 83 },
      { mod: '7#5', ints: [0, 4, 8, 10], peso: 84 },
      { mod: '7b5', ints: [0, 4, 6, 10], peso: 84 },
      { mod: '7sus4', ints: [0, 5, 7, 10], peso: 85 },
      { mod: '7sus2', ints: [0, 2, 7, 10], peso: 83 },
      { mod: '6', ints: [0, 4, 7, 9], peso: 84 },
      { mod: 'm6', ints: [0, 3, 7, 9], peso: 84 },
      { mod: 'm9', ints: [0, 2, 3, 7, 10], peso: 84 },
      { mod: 'm9', ints: [0, 2, 3, 10], peso: 83 },
      { mod: 'm11', ints: [0, 3, 5, 7, 10], peso: 83 },
      { mod: 'm11', ints: [0, 3, 5, 10], peso: 82 },
      { mod: 'maj9', ints: [0, 2, 4, 7, 11], peso: 84 },
      { mod: 'maj9', ints: [0, 2, 4, 11], peso: 83 },
      { mod: '13', ints: [0, 4, 7, 9, 10], peso: 83 },
      { mod: '13', ints: [0, 4, 9, 10], peso: 82 },
      { mod: '7', ints: [0, 4, 10], peso: 83 },
      { mod: 'maj7', ints: [0, 4, 11], peso: 82 },
      { mod: 'm7', ints: [0, 3, 10], peso: 82 },
      { mod: 'madd9', ints: [0, 2, 3, 7], peso: 82 },
      { mod: 'm4', ints: [0, 3, 5, 7], peso: 81 },
      { mod: 'add4', ints: [0, 4, 5, 7], peso: 81 },
      { mod: 'dim', ints: [0, 3, 6], peso: 80 },
      { mod: 'm(maj7)', ints: [0, 3, 7, 11], peso: 79 },
      { mod: '6/9', ints: [0, 2, 4, 7, 9], peso: 78 },
      { mod: '6/9', ints: [0, 2, 4, 9], peso: 77 },
      { mod: 'aug', ints: [0, 4, 8], peso: 76 }
    ];

    function notaDesdePitch(pitch, notacion) {
      var p = ((pitch % 12) + 12) % 12;
      return notacion === 'latin' ? NOTAS_LATIN_SHARP[p] : NOTAS_AMERICAN_SHARP[p];
    }

    function arraysIgualesOrdenados(a, b) {
      if (a.length !== b.length) {
        return false;
      }
      for (var i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
          return false;
        }
      }
      return true;
    }

    function identificarAcordeLocal(trastes, notacion, preferRoot) {
      var pitchMap = {};
      var pitches = [];
      var bajoPitch = null;
      var i;

      for (i = 0; i < 6; i++) {
        if (trastes[i] >= 0) {
          var p = (CUERDAS_PITCH[i] + trastes[i]) % 12;
          if (!pitchMap[p]) {
            pitchMap[p] = true;
            pitches.push(p);
          }
          if (bajoPitch === null) {
            bajoPitch = p;
          }
        }
      }

      if (pitches.length < 2 || bajoPitch === null) {
        return [];
      }

      pitches.sort(function (x, y) { return x - y; });

      var candidatosMap = {};
      var candidatos = [];
      var rIdx, fIdx, j;

      for (rIdx = 0; rIdx < pitches.length; rIdx++) {
        var root = pitches[rIdx];
        var intervalos = [];
        for (j = 0; j < pitches.length; j++) {
          intervalos.push(((pitches[j] - root) % 12 + 12) % 12);
        }
        intervalos.sort(function (x, y) { return x - y; });

        for (fIdx = 0; fIdx < FORMULAS_ACORDES.length; fIdx++) {
          var form = FORMULAS_ACORDES[fIdx];
          if (!arraysIgualesOrdenados(intervalos, form.ints)) {
            continue;
          }

          var esBajoRaiz = (root === bajoPitch);
          var bajoSlash = esBajoRaiz ? null : bajoPitch;
          var score = form.peso + (esBajoRaiz ? 40 : 10);
          if (preferRoot !== null && preferRoot !== undefined && root === preferRoot) {
            score += 2;
          }

          var nombre = notaDesdePitch(root, notacion) + form.mod;
          if (bajoSlash !== null) {
            nombre += '/' + notaDesdePitch(bajoSlash, notacion);
          }

          var clave = root + '|' + form.mod + '|' + (bajoSlash !== null ? bajoSlash : '');
          if (!candidatosMap[clave] || score > candidatosMap[clave].score) {
            candidatosMap[clave] = {
              nombre: nombre,
              root: root,
              mod: form.mod,
              bass: bajoSlash,
              score: score
            };
          }
        }
      }

      for (var k in candidatosMap) {
        if (Object.prototype.hasOwnProperty.call(candidatosMap, k)) {
          candidatos.push(candidatosMap[k]);
        }
      }

      candidatos.sort(function (a, b) {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        if (a.nombre.length !== b.nombre.length) {
          return a.nombre.length - b.nombre.length;
        }
        return a.nombre < b.nombre ? -1 : (a.nombre > b.nombre ? 1 : 0);
      });

      return candidatos.slice(0, 3);
    }

    function escapeXml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function obtenerCsrfToken() {
      var input = modal.querySelector('input[name="csrfmiddlewaretoken"]');
      if (input && input.value) {
        return input.value;
      }
      var cookies = document.cookie ? document.cookie.split(';') : [];
      for (var i = 0; i < cookies.length; i++) {
        var c = cookies[i].trim();
        if (c.indexOf('csrftoken=') === 0) {
          return decodeURIComponent(c.substring('csrftoken='.length));
        }
      }
      return '';
    }

    // Criterio 6 (Fase 5): Precargar biblioteca completa de digitaciones estándar
    function precargarBatchDiagramas() {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/canciones/diagramas/batch/', true);
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4 && xhr.status === 200) {
          try {
            var data = JSON.parse(xhr.responseText);
            if (data && data.ok && data.diagramas) {
              for (var k in data.diagramas) {
                if (Object.prototype.hasOwnProperty.call(data.diagramas, k)) {
                  var it = data.diagramas[k];
                  var bassKey = (it.bass !== null && it.bass !== undefined) ? it.bass.toString() : '';
                  var baseKey = it.root + '|' + it.mod + '|' + bassKey;
                  diagramCache[baseKey + '|american'] = {
                    ok: true,
                    disponible: true,
                    nombre: it.nombre_american,
                    svg: it.svg_american,
                    es_personalizada: false,
                    tiene_predeterminada: true,
                    puede_editar: false
                  };
                  diagramCache[baseKey + '|latin'] = {
                    ok: true,
                    disponible: true,
                    nombre: it.nombre_latin,
                    svg: it.svg_latin,
                    es_personalizada: false,
                    tiene_predeterminada: true,
                    puede_editar: false
                  };
                }
              }
            }
          } catch (e) {
            // Silencioso
          }
        }
      };

      xhr.send();
    }

    precargarBatchDiagramas();

    function ocultarMensajesEditor() {
      if (errorEl) {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
      }
    }

    function mostrarErrorEditor(msg) {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.style.display = 'block';
      }
    }

    function activarModoVista() {
      if (modalBox) {
        modalBox.classList.remove('modo-editor');
      }
      if (modalEditor) {
        modalEditor.style.display = 'none';
      }
      if (modalVista) {
        modalVista.style.display = 'block';
      }
      ocultarMensajesEditor();
    }

    function cerrarModal() {
      activarModoVista();
      modal.style.display = 'none';
      if (modalSvg) {
        modalSvg.innerHTML = '';
      }
      if (modalMensaje) {
        modalMensaje.style.display = 'none';
      }
      if (modalAlerta) {
        modalAlerta.style.display = 'none';
      }
      if (modalNotaTransp) {
        modalNotaTransp.style.display = 'none';
      }
      if (modalExito) {
        modalExito.style.display = 'none';
      }
      if (modalBadgeCustom) {
        modalBadgeCustom.style.display = 'none';
      }
      // Criterio 8.6: Permanecer pausado después del cierre (NO reanudar auto-scroll)
    }

    if (btnCerrar) {
      btnCerrar.addEventListener('click', function (e) {
        e.preventDefault();
        cerrarModal();
      });
    }

    if (btnCerrarPie) {
      btnCerrarPie.addEventListener('click', function (e) {
        e.preventDefault();
        cerrarModal();
      });
    }

    modal.addEventListener('click', function (e) {
      if (e.target === modal) {
        cerrarModal();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) {
        if (modal.style.display === 'flex') {
          if (modalEditor && modalEditor.style.display === 'block') {
            // Cancelar edición sin perder versión anterior
            activarModoVista();
            if (estadoActual && estadoActual.data) {
              mostrarDiagramaEnModal(estadoActual.data, estadoActual.contexto, false);
            }
          } else {
            cerrarModal();
          }
        } else if (typeof ocultarHoverPopover === 'function') {
          ocultarHoverPopover();
        }
      }
    });

    function generarSvgPreviewLocal(nombre, trastes, baseFret, notacion, cejilla) {
      var vbW = 160;
      var vbH = 200;
      var topY = 52;
      var fretHeight = 28;
      var numFrets = 4;
      var bottomY = topY + (numFrets * fretHeight);
      var marginX = 30;
      var stringSpacing = 20;
      var nombreEsc = escapeXml(nombre || 'Acorde');
      var notac = notacion || 'american';

      var partes = [];
      partes.push(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH +
        '" width="150" height="184" role="img" class="diagrama-acorde-svg" aria-label="Vista previa ' +
        nombreEsc + '"><title>Vista previa ' + nombreEsc + '</title>'
      );
      partes.push(
        '<text x="' + (vbW / 2) + '" y="32" text-anchor="middle" fill="#ff9800" ' +
        'font-family="monospace, monospace" font-size="22" font-weight="700">' + nombreEsc + '</text>'
      );

      if (baseFret > 1) {
        partes.push(
          '<text x="' + (marginX - 10) + '" y="' + (topY + (fretHeight / 2) + 5) +
          '" text-anchor="end" fill="#ffb74d" font-family="sans-serif" font-size="12" font-weight="bold">' +
          baseFret + 'fr</text>'
        );
      }

      var markerY = topY - 12;
      var i;
      for (i = 0; i < 6; i++) {
        var mx = marginX + (i * stringSpacing);
        var tr = trastes[i];
        if (tr === -1) {
          var d = 4.5;
          partes.push(
            '<line x1="' + (mx - d) + '" y1="' + (markerY - d) + '" x2="' + (mx + d) + '" y2="' + (markerY + d) +
            '" stroke="#888888" stroke-width="2" stroke-linecap="round" />'
          );
          partes.push(
            '<line x1="' + (mx - d) + '" y1="' + (markerY + d) + '" x2="' + (mx + d) + '" y2="' + (markerY - d) +
            '" stroke="#888888" stroke-width="2" stroke-linecap="round" />'
          );
        } else if (tr === 0) {
          partes.push(
            '<circle cx="' + mx + '" cy="' + markerY + '" r="4.5" fill="none" stroke="#cccccc" stroke-width="1.8" />'
          );
        }
      }

      if (baseFret === 1) {
        partes.push(
          '<line x1="' + (marginX - 1) + '" y1="' + topY + '" x2="' + (marginX + (5 * stringSpacing) + 1) +
          '" y2="' + topY + '" stroke="#e0e0e0" stroke-width="4.5" stroke-linecap="square" />'
        );
      } else {
        partes.push(
          '<line x1="' + marginX + '" y1="' + topY + '" x2="' + (marginX + (5 * stringSpacing)) +
          '" y2="' + topY + '" stroke="#666666" stroke-width="1.8" />'
        );
      }

      var fIdx;
      for (fIdx = 1; fIdx <= numFrets; fIdx++) {
        var fy = topY + (fIdx * fretHeight);
        partes.push(
          '<line x1="' + marginX + '" y1="' + fy + '" x2="' + (marginX + (5 * stringSpacing)) +
          '" y2="' + fy + '" stroke="#444444" stroke-width="1.2" />'
        );
      }

      for (i = 0; i < 6; i++) {
        var cx = marginX + (i * stringSpacing);
        var sw = i < 2 ? 1.6 : (i < 4 ? 1.3 : 1.0);
        partes.push(
          '<line x1="' + cx + '" y1="' + topY + '" x2="' + cx + '" y2="' + bottomY +
          '" stroke="#555555" stroke-width="' + sw + '" />'
        );
      }

      // Cejilla (Barre) en vista previa
      if (cejilla && cejilla.length === 3) {
        var cTraste = cejilla[0];
        var cDesde = cejilla[1];
        var cHasta = cejilla[2];
        var relCej = cTraste - baseFret + 1;
        if (relCej >= 1 && relCej <= numFrets) {
          var barreY = topY + ((relCej - 1) * fretHeight) + (fretHeight / 2);
          var bx1 = marginX + ((6 - cDesde) * stringSpacing);
          var bx2 = marginX + ((6 - cHasta) * stringSpacing);
          var xMin = Math.min(bx1, bx2) - 4;
          var barreW = Math.abs(bx2 - bx1) + 8;
          partes.push(
            '<rect x="' + xMin + '" y="' + (barreY - 5.5) + '" width="' + barreW + '" height="11" ' +
            'rx="5.5" ry="5.5" fill="#ff9800" opacity="0.9" />'
          );
        }
      }

      for (i = 0; i < 6; i++) {
        var tVal = trastes[i];
        if (tVal > 0) {
          var rel = tVal - baseFret + 1;
          if (rel >= 1 && rel <= numFrets) {
            var dotX = marginX + (i * stringSpacing);
            var dotY = topY + ((rel - 1) * fretHeight) + (fretHeight / 2);
            var notaDot = notaDesdePitch((CUERDAS_PITCH[i] + tVal) % 12, notac);
            var fSz = '9.5';
            var yOff = 3.4;
            if (notaDot.length === 2) {
              fSz = '7.6';
              yOff = 2.8;
            } else if (notaDot.length === 3) {
              fSz = '6.2';
              yOff = 2.3;
            } else if (notaDot.length >= 4) {
              fSz = '5.4';
              yOff = 2.0;
            }
            partes.push(
              '<circle cx="' + dotX + '" cy="' + dotY + '" r="8" fill="#ffffff" stroke="#ff9800" stroke-width="2" />'
            );
            partes.push(
              '<text x="' + dotX + '" y="' + (dotY + yOff).toFixed(1) + '" text-anchor="middle" fill="#000000" ' +
              'font-family="sans-serif" font-size="' + fSz + '" font-weight="bold">' + escapeXml(notaDot) + '</text>'
            );
          }
        }
      }

      partes.push('</svg>');
      return partes.join('');
    }

    function obtenerNotacionActivaEditor() {
      return (estadoActual && estadoActual.contexto && estadoActual.contexto.notacion)
        ? estadoActual.contexto.notacion
        : 'american';
    }

    function renderizarEditorGrid() {
      if (!gridEl) {
        return;
      }
      if (lblTrasteValor) {
        lblTrasteValor.textContent = String(editorEstado.baseFret);
      }

      var notac = obtenerNotacionActivaEditor();
      gridEl.innerHTML = '';

      // Fila 0: encabezados de cuerda
      var emptyCorner = document.createElement('div');
      emptyCorner.className = 'editor-string-hdr';
      emptyCorner.textContent = '';
      gridEl.appendChild(emptyCorner);

      var s;
      for (s = 0; s < 6; s++) {
        var hdr = document.createElement('div');
        hdr.className = 'editor-string-hdr';
        hdr.textContent = NOMBRES_CUERDAS[s];
        gridEl.appendChild(hdr);
      }

      // Fila 1: controles X / 0 por cuerda
      var topLabel = document.createElement('div');
      topLabel.className = 'editor-fret-num';
      topLabel.textContent = '0/X';
      gridEl.appendChild(topLabel);

      for (s = 0; s < 6; s++) {
        var topBtn = document.createElement('button');
        topBtn.type = 'button';
        topBtn.setAttribute('data-string-idx', String(s));
        topBtn.setAttribute('data-action', 'toggle-open');

        var valTop = editorEstado.trastes[s];
        var notaAbierta = notaDesdePitch(CUERDAS_PITCH[s], notac);
        if (valTop === 0) {
          topBtn.className = 'editor-top-btn is-open';
          topBtn.textContent = '0';
          topBtn.title = 'Al aire (' + notaAbierta + ') — tocar para silenciar';
          topBtn.setAttribute('aria-label', 'Cuerda ' + (6 - s) + ' abierta (' + notaAbierta + '), tocar para silenciar');
        } else if (valTop === -1) {
          topBtn.className = 'editor-top-btn is-muted';
          topBtn.textContent = 'X';
          topBtn.title = 'Silenciada — tocar para dejar al aire (' + notaAbierta + ')';
          topBtn.setAttribute('aria-label', 'Cuerda ' + (6 - s) + ' silenciada, tocar para dejar abierta');
        } else {
          topBtn.className = 'editor-top-btn is-fretted';
          topBtn.textContent = '·';
          topBtn.title = 'Pisada en traste ' + valTop + ' — tocar para dejar al aire (' + notaAbierta + ')';
          topBtn.setAttribute('aria-label', 'Cuerda ' + (6 - s) + ' pisada en traste ' + valTop + ', tocar para dejar abierta');
        }
        gridEl.appendChild(topBtn);
      }

      // Filas 2..5: los 4 trastes visibles
      var r;
      for (r = 0; r < 4; r++) {
        var fretNum = editorEstado.baseFret + r;
        var fLbl = document.createElement('div');
        fLbl.className = 'editor-fret-num';
        fLbl.textContent = String(fretNum);
        gridEl.appendChild(fLbl);

        for (s = 0; s < 6; s++) {
          var cellBtn = document.createElement('button');
          cellBtn.type = 'button';
          var clasesCelda = 'editor-fret-cell';
          if (editorEstado.cejilla && editorEstado.cejilla.length === 3) {
            var cejF = editorEstado.cejilla[0];
            var cejDesdeIdx = 6 - editorEstado.cejilla[1];
            var cejHastaIdx = 6 - editorEstado.cejilla[2];
            if (fretNum === cejF && s >= cejDesdeIdx && s <= cejHastaIdx) {
              clasesCelda += ' is-cejilla-cell';
            }
          }
          if (editorEstado.trastes[s] === fretNum) {
            clasesCelda += ' has-dot';
          }
          cellBtn.className = clasesCelda;
          cellBtn.setAttribute('data-string-idx', String(s));
          cellBtn.setAttribute('data-fret-num', String(fretNum));
          cellBtn.setAttribute('data-action', 'toggle-fret');
          var notaCelda = notaDesdePitch((CUERDAS_PITCH[s] + fretNum) % 12, notac);
          cellBtn.title = 'Cuerda ' + (6 - s) + 'ª, traste ' + fretNum + ' (' + notaCelda + ')';
          cellBtn.setAttribute('aria-label', 'Cuerda ' + (6 - s) + ', traste ' + fretNum + ', nota ' + notaCelda);

          if (editorEstado.trastes[s] === fretNum) {
            var dot = document.createElement('span');
            dot.className = 'editor-fret-dot' + (notaCelda.length >= 3 ? ' is-nota-larga' : '');
            dot.textContent = notaCelda;
            cellBtn.appendChild(dot);
          }

          gridEl.appendChild(cellBtn);
        }
      }

      // Actualizar controles de cejilla, sugerencias armónicas y vista previa
      renderizarControlesCejilla();
      actualizarSugerenciasYPreview();
    }

    function renderizarControlesCejilla() {
      var desdeActivo = (editorEstado.cejilla && editorEstado.cejilla.length === 3)
        ? editorEstado.cejilla[1]
        : 0;
      if (cejillaPillsWrap) {
        var btns = cejillaPillsWrap.querySelectorAll('[data-cejilla]');
        for (var i = 0; i < btns.length; i++) {
          var v = parseInt(btns[i].getAttribute('data-cejilla'), 10);
          if (v === desdeActivo) {
            btns[i].classList.add('active');
          } else {
            btns[i].classList.remove('active');
          }
        }
      }
      if (cejillaTrasteWrap && cejillaTrastesEl) {
        if (desdeActivo > 0 && editorEstado.cejilla) {
          cejillaTrasteWrap.style.display = 'inline-flex';
          cejillaTrastesEl.innerHTML = '';
          for (var r = 0; r < 4; r++) {
            var fn = editorEstado.baseFret + r;
            var fb = document.createElement('button');
            fb.type = 'button';
            fb.className = 'editor-dedo-pill' + (editorEstado.cejilla[0] === fn ? ' active' : '');
            fb.setAttribute('data-cejilla-fret', String(fn));
            fb.textContent = String(fn);
            cejillaTrastesEl.appendChild(fb);
          }
        } else {
          cejillaTrasteWrap.style.display = 'none';
        }
      }
    }

    function obtenerTrasteBaseCuerdaCejilla(sIdx) {
      if (editorEstado.cejilla && editorEstado.cejilla.length === 3) {
        var cF = editorEstado.cejilla[0];
        var cDesdeIdx = 6 - editorEstado.cejilla[1];
        var cHastaIdx = 6 - editorEstado.cejilla[2];
        if (sIdx >= cDesdeIdx && sIdx <= cHastaIdx) {
          return cF;
        }
      }
      return -1;
    }

    function aplicarCejilla(desdeCuerda, trasteCejilla) {
      if (desdeCuerda <= 0) {
        editorEstado.cejilla = null;
        renderizarEditorGrid();
        return;
      }
      var prevF = (editorEstado.cejilla && editorEstado.cejilla.length === 3)
        ? editorEstado.cejilla[0]
        : null;
      var f = (trasteCejilla !== null && trasteCejilla !== undefined)
        ? trasteCejilla
        : editorEstado.baseFret;
      if (f < editorEstado.baseFret) {
        f = editorEstado.baseFret;
      } else if (f > editorEstado.baseFret + 3) {
        f = editorEstado.baseFret + 3;
      }
      editorEstado.cejilla = [f, desdeCuerda, 1];

      var desdeIdx = 6 - desdeCuerda;
      for (var s = desdeIdx; s <= 5; s++) {
        if (editorEstado.trastes[s] <= 0 || editorEstado.trastes[s] < f || (prevF !== null && editorEstado.trastes[s] === prevF)) {
          editorEstado.trastes[s] = f;
        }
      }
      ocultarMensajesEditor();
      renderizarEditorGrid();
    }

    function obtenerNombrePreviewEditor() {
      if (editorEstado.renombrarActivo && editorEstado.nuevoNombre && editorEstado.nuevoNombre.trim()) {
        return editorEstado.nuevoNombre.trim();
      }
      return (estadoActual && estadoActual.data && estadoActual.data.nombre) ? estadoActual.data.nombre : 'Acorde';
    }

    function actualizarSugerenciasYPreview() {
      var notac = (estadoActual && estadoActual.contexto && estadoActual.contexto.notacion)
        ? estadoActual.contexto.notacion
        : 'american';
      var prefRoot = (estadoActual && estadoActual.data && estadoActual.data.root !== undefined)
        ? estadoActual.data.root
        : null;

      if (sugerenciasPillsEl) {
        var sugs = identificarAcordeLocal(editorEstado.trastes, notac, prefRoot);
        sugerenciasPillsEl.innerHTML = '';
        if (sugs.length === 0) {
          var vacio = document.createElement('span');
          vacio.className = 'editor-sugerencia-vacio';
          vacio.textContent = 'Posición libre (marca al menos 2 notas para identificar)';
          sugerenciasPillsEl.appendChild(vacio);
        } else {
          for (var i = 0; i < sugs.length; i++) {
            var pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'editor-sugerencia-pill';
            if (editorEstado.renombrarActivo && editorEstado.nuevoNombre === sugs[i].nombre) {
              pill.className += ' active';
            }
            pill.setAttribute('data-sug-nombre', sugs[i].nombre);
            pill.title = 'Usar «' + sugs[i].nombre + '» como nuevo nombre del acorde';
            pill.textContent = sugs[i].nombre;
            sugerenciasPillsEl.appendChild(pill);
          }
        }
      }

      if (previewEl && estadoActual && estadoActual.data) {
        previewEl.innerHTML = generarSvgPreviewLocal(
          obtenerNombrePreviewEditor(),
          editorEstado.trastes,
          editorEstado.baseFret,
          notac,
          editorEstado.cejilla
        );
      }
    }

    function abrirEditorFigura() {
      if (!estadoActual || !estadoActual.data || !estadoActual.data.puede_editar) {
        return;
      }
      var data = estadoActual.data;
      var dig = data.digitacion || {
        trastes: [-1, -1, -1, -1, -1, -1],
        base_fret: 1,
        dedos: [0, 0, 0, 0, 0, 0],
        cejilla: null
      };

      editorEstado.trastes = dig.trastes ? dig.trastes.slice(0, 6) : [-1, -1, -1, -1, -1, -1];
      editorEstado.dedos = (dig.dedos && dig.dedos.length === 6) ? dig.dedos.slice(0, 6) : [0, 0, 0, 0, 0, 0];
      editorEstado.baseFret = dig.base_fret && dig.base_fret >= 1 ? parseInt(dig.base_fret, 10) : 1;
      editorEstado.cejilla = (dig.cejilla && dig.cejilla.length === 3) ? dig.cejilla.slice(0, 3) : null;
      editorEstado.renombrarActivo = false;
      editorEstado.nuevoNombre = '';

      if (checkRenombrar) {
        checkRenombrar.checked = false;
      }
      if (inputRenombrar) {
        inputRenombrar.value = '';
        inputRenombrar.style.display = 'none';
      }

      if (modalTitulo) {
        var accionLbl = data.disponible ? 'Editar figura: ' : 'Crear figura: ';
        modalTitulo.textContent = accionLbl + (data.nombre || 'Acorde');
      }
      if (modalBadgeCustom) {
        modalBadgeCustom.style.display = 'none';
      }
      if (btnRestaurarFigura) {
        if (data.es_personalizada) {
          btnRestaurarFigura.textContent = data.tiene_predeterminada
            ? 'Restaurar figura general'
            : 'Quitar figura personalizada';
          btnRestaurarFigura.style.display = 'inline-flex';
        } else {
          btnRestaurarFigura.style.display = 'none';
        }
      }

      ocultarMensajesEditor();
      if (modalBox) {
        modalBox.classList.add('modo-editor');
      }
      if (modalVista) {
        modalVista.style.display = 'none';
      }
      if (modalEditor) {
        modalEditor.style.display = 'block';
      }

      renderizarEditorGrid();
    }

    if (gridEl) {
      var dragOrigen = null;
      var dragArrastro = false;
      var dragTargetCell = null;
      var ignorarClickTrasDrag = false;

      function encontrarCeldaFret(el) {
        var cur = el;
        while (cur && cur !== gridEl) {
          if (cur.getAttribute && cur.getAttribute('data-action') === 'toggle-fret') {
            return cur;
          }
          cur = cur.parentElement;
        }
        return null;
      }

      function limpiarResaltadoDrop() {
        if (dragTargetCell) {
          dragTargetCell.classList.remove('is-drop-target');
          dragTargetCell = null;
        }
        var dragDots = gridEl.querySelectorAll('.editor-fret-dot.is-dragging');
        for (var i = 0; i < dragDots.length; i++) {
          dragDots[i].classList.remove('is-dragging');
        }
      }

      function iniciarDragDesdeCelda(celda) {
        if (!celda) {
          return;
        }
        var sIdx = parseInt(celda.getAttribute('data-string-idx'), 10);
        var fNum = parseInt(celda.getAttribute('data-fret-num'), 10);
        if (isNaN(sIdx) || isNaN(fNum)) {
          return;
        }
        if (editorEstado.trastes[sIdx] === fNum) {
          dragOrigen = { sIdx: sIdx, fNum: fNum };
          dragArrastro = false;
          var dot = celda.querySelector('.editor-fret-dot');
          if (dot) {
            dot.classList.add('is-dragging');
          }
        }
      }

      function moverDragSobreCelda(celda) {
        if (!dragOrigen || !celda) {
          return;
        }
        if (dragTargetCell && dragTargetCell !== celda) {
          dragTargetCell.classList.remove('is-drop-target');
        }
        dragTargetCell = celda;
        var sIdx = parseInt(celda.getAttribute('data-string-idx'), 10);
        var fNum = parseInt(celda.getAttribute('data-fret-num'), 10);
        if (sIdx !== dragOrigen.sIdx || fNum !== dragOrigen.fNum) {
          dragArrastro = true;
          celda.classList.add('is-drop-target');
        }
      }

      function finalizarDragEnCelda(celda) {
        if (!dragOrigen) {
          return;
        }
        var origen = dragOrigen;
        var huboArrastre = dragArrastro;
        dragOrigen = null;
        dragArrastro = false;
        limpiarResaltadoDrop();

        if (!huboArrastre || !celda) {
          return;
        }
        var destS = parseInt(celda.getAttribute('data-string-idx'), 10);
        var destF = parseInt(celda.getAttribute('data-fret-num'), 10);
        if (isNaN(destS) || isNaN(destF)) {
          return;
        }
        if (destS !== origen.sIdx || destF !== origen.fNum) {
          if (destS !== origen.sIdx) {
            var cejOrigen = obtenerTrasteBaseCuerdaCejilla(origen.sIdx);
            editorEstado.trastes[origen.sIdx] = (cejOrigen > 0 && origen.fNum > cejOrigen) ? cejOrigen : -1;
            editorEstado.dedos[origen.sIdx] = 0;
          }
          editorEstado.trastes[destS] = destF;
          editorEstado.dedos[destS] = 0;
          ignorarClickTrasDrag = true;
          setTimeout(function () { ignorarClickTrasDrag = false; }, 120);
          ocultarMensajesEditor();
          renderizarEditorGrid();
        }
      }

      gridEl.addEventListener('mousedown', function (e) {
        iniciarDragDesdeCelda(encontrarCeldaFret(e.target));
      });

      gridEl.addEventListener('mousemove', function (e) {
        if (!dragOrigen) {
          return;
        }
        moverDragSobreCelda(encontrarCeldaFret(e.target));
      });

      document.addEventListener('mouseup', function (e) {
        if (!dragOrigen) {
          return;
        }
        finalizarDragEnCelda(encontrarCeldaFret(e.target));
      });

      gridEl.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches.length === 1) {
          iniciarDragDesdeCelda(encontrarCeldaFret(e.target));
        }
      }, { passive: true });

      gridEl.addEventListener('touchmove', function (e) {
        if (!dragOrigen || !e.touches || e.touches.length !== 1) {
          return;
        }
        var t = e.touches[0];
        var elBajoDedo = document.elementFromPoint(t.clientX, t.clientY);
        var celda = encontrarCeldaFret(elBajoDedo);
        if (celda) {
          e.preventDefault();
          moverDragSobreCelda(celda);
        }
      }, { passive: false });

      gridEl.addEventListener('touchend', function (e) {
        if (!dragOrigen) {
          return;
        }
        var celdaFinal = dragTargetCell;
        if (!celdaFinal && e.changedTouches && e.changedTouches.length === 1) {
          var t = e.changedTouches[0];
          celdaFinal = encontrarCeldaFret(document.elementFromPoint(t.clientX, t.clientY));
        }
        finalizarDragEnCelda(celdaFinal);
      });

      gridEl.addEventListener('click', function (e) {
        if (ignorarClickTrasDrag) {
          return;
        }
        var target = e.target;
        while (target && target !== gridEl && !target.getAttribute('data-action')) {
          target = target.parentElement;
        }
        if (!target || target === gridEl) {
          return;
        }
        var action = target.getAttribute('data-action');
        var sIdx = parseInt(target.getAttribute('data-string-idx'), 10);
        if (isNaN(sIdx) || sIdx < 0 || sIdx > 5) {
          return;
        }
        ocultarMensajesEditor();

        if (action === 'toggle-open') {
          if (editorEstado.trastes[sIdx] === 0) {
            editorEstado.trastes[sIdx] = -1;
          } else {
            editorEstado.trastes[sIdx] = 0;
          }
          editorEstado.dedos[sIdx] = 0;
          renderizarEditorGrid();
        } else if (action === 'toggle-fret') {
          var fNum = parseInt(target.getAttribute('data-fret-num'), 10);
          if (isNaN(fNum)) {
            return;
          }
          if (editorEstado.trastes[sIdx] === fNum) {
            var cejFallback = obtenerTrasteBaseCuerdaCejilla(sIdx);
            editorEstado.trastes[sIdx] = (cejFallback > 0 && fNum > cejFallback) ? cejFallback : -1;
            editorEstado.dedos[sIdx] = 0;
          } else {
            editorEstado.trastes[sIdx] = fNum;
            editorEstado.dedos[sIdx] = 0;
          }
          renderizarEditorGrid();
        }
      });
    }

    function cambiarTrasteInicial(delta) {
      var nuevoBase = editorEstado.baseFret + delta;
      if (nuevoBase < 1 || nuevoBase > 20) {
        return;
      }
      var diff = nuevoBase - editorEstado.baseFret;
      for (var i = 0; i < 6; i++) {
        if (editorEstado.trastes[i] > 0) {
          var desplazado = editorEstado.trastes[i] + diff;
          if (desplazado < nuevoBase) {
            desplazado = nuevoBase;
          } else if (desplazado > nuevoBase + 3) {
            desplazado = nuevoBase + 3;
          }
          editorEstado.trastes[i] = desplazado;
        }
      }
      if (editorEstado.cejilla && editorEstado.cejilla.length === 3) {
        var cejDesp = editorEstado.cejilla[0] + diff;
        if (cejDesp < nuevoBase) {
          cejDesp = nuevoBase;
        } else if (cejDesp > nuevoBase + 3) {
          cejDesp = nuevoBase + 3;
        }
        editorEstado.cejilla = [cejDesp, editorEstado.cejilla[1], editorEstado.cejilla[2]];
      }
      editorEstado.baseFret = nuevoBase;
      ocultarMensajesEditor();
      renderizarEditorGrid();
    }

    if (btnTrasteMenos) {
      btnTrasteMenos.addEventListener('click', function () {
        cambiarTrasteInicial(-1);
      });
    }

    if (btnTrasteMas) {
      btnTrasteMas.addEventListener('click', function () {
        cambiarTrasteInicial(1);
      });
    }

    if (btnLimpiar) {
      btnLimpiar.addEventListener('click', function () {
        editorEstado.trastes = [-1, -1, -1, -1, -1, -1];
        editorEstado.dedos = [0, 0, 0, 0, 0, 0];
        editorEstado.baseFret = 1;
        editorEstado.cejilla = null;
        ocultarMensajesEditor();
        renderizarEditorGrid();
      });
    }

    if (cejillaPillsWrap) {
      cejillaPillsWrap.addEventListener('click', function (e) {
        var btn = e.target;
        if (!btn || !btn.getAttribute('data-cejilla')) {
          return;
        }
        var desde = parseInt(btn.getAttribute('data-cejilla'), 10);
        if (isNaN(desde)) {
          return;
        }
        var trasteActualCej = (editorEstado.cejilla && editorEstado.cejilla.length === 3)
          ? editorEstado.cejilla[0]
          : editorEstado.baseFret;
        aplicarCejilla(desde, trasteActualCej);
      });
    }

    if (cejillaTrastesEl) {
      cejillaTrastesEl.addEventListener('click', function (e) {
        var btn = e.target;
        if (!btn || !btn.getAttribute('data-cejilla-fret')) {
          return;
        }
        var fSel = parseInt(btn.getAttribute('data-cejilla-fret'), 10);
        if (isNaN(fSel) || !editorEstado.cejilla) {
          return;
        }
        aplicarCejilla(editorEstado.cejilla[1], fSel);
      });
    }

    if (dedosPillsWrap) {
      dedosPillsWrap.addEventListener('click', function (e) {
        var btn = e.target;
        if (!btn || !btn.getAttribute('data-dedo')) {
          return;
        }
        var dVal = parseInt(btn.getAttribute('data-dedo'), 10);
        if (isNaN(dVal)) {
          return;
        }
        editorEstado.dedoActivo = dVal;
        var pills = dedosPillsWrap.querySelectorAll('.editor-dedo-pill');
        for (var i = 0; i < pills.length; i++) {
          if (pills[i] === btn) {
            pills[i].classList.add('active');
          } else {
            pills[i].classList.remove('active');
          }
        }
      });
    }

    if (sugerenciasPillsEl) {
      sugerenciasPillsEl.addEventListener('click', function (e) {
        var btn = e.target;
        if (!btn || !btn.getAttribute('data-sug-nombre')) {
          return;
        }
        var sugNom = btn.getAttribute('data-sug-nombre');
        ocultarMensajesEditor();

        if (editorEstado.renombrarActivo && editorEstado.nuevoNombre === sugNom) {
          editorEstado.renombrarActivo = false;
          editorEstado.nuevoNombre = '';
          if (checkRenombrar) {
            checkRenombrar.checked = false;
          }
          if (inputRenombrar) {
            inputRenombrar.value = '';
            inputRenombrar.style.display = 'none';
          }
        } else {
          editorEstado.renombrarActivo = true;
          editorEstado.nuevoNombre = sugNom;
          if (checkRenombrar) {
            checkRenombrar.checked = true;
          }
          if (inputRenombrar) {
            inputRenombrar.value = sugNom;
            inputRenombrar.style.display = 'inline-block';
          }
        }
        actualizarSugerenciasYPreview();
      });
    }

    if (checkRenombrar) {
      checkRenombrar.addEventListener('change', function () {
        editorEstado.renombrarActivo = !!checkRenombrar.checked;
        if (inputRenombrar) {
          if (editorEstado.renombrarActivo) {
            inputRenombrar.style.display = 'inline-block';
            if (!inputRenombrar.value.trim()) {
              var primeraPill = sugerenciasPillsEl ? sugerenciasPillsEl.querySelector('.editor-sugerencia-pill') : null;
              if (primeraPill && primeraPill.getAttribute('data-sug-nombre')) {
                inputRenombrar.value = primeraPill.getAttribute('data-sug-nombre');
              } else if (estadoActual && estadoActual.data && estadoActual.data.nombre) {
                inputRenombrar.value = estadoActual.data.nombre;
              }
            }
            editorEstado.nuevoNombre = inputRenombrar.value.trim();
            inputRenombrar.focus();
          } else {
            inputRenombrar.style.display = 'none';
            editorEstado.nuevoNombre = '';
          }
        }
        ocultarMensajesEditor();
        actualizarSugerenciasYPreview();
      });
    }

    if (inputRenombrar) {
      inputRenombrar.addEventListener('input', function () {
        editorEstado.nuevoNombre = inputRenombrar.value.trim();
        ocultarMensajesEditor();
        if (previewEl && estadoActual && estadoActual.data) {
          previewEl.innerHTML = generarSvgPreviewLocal(
            obtenerNombrePreviewEditor(),
            editorEstado.trastes,
            editorEstado.baseFret,
            obtenerNotacionActivaEditor(),
            editorEstado.cejilla
          );
        }
      });
    }

    if (btnAbrirEditor) {
      btnAbrirEditor.addEventListener('click', function (e) {
        e.preventDefault();
        abrirEditorFigura();
      });
    }

    if (btnCancelarEditor) {
      btnCancelarEditor.addEventListener('click', function (e) {
        e.preventDefault();
        activarModoVista();
        if (estadoActual && estadoActual.data) {
          mostrarDiagramaEnModal(estadoActual.data, estadoActual.contexto, false);
        }
      });
    }

    function invalidarCacheCancion(cancionId, root, modNorm, bass) {
      var prefijo = 'song|' + cancionId + '|';
      var keys = [];
      for (var k in songDiagramCache) {
        if (Object.prototype.hasOwnProperty.call(songDiagramCache, k)) {
          if (k.indexOf(prefijo) === 0) {
            keys.push(k);
          }
        }
      }
      for (var i = 0; i < keys.length; i++) {
        delete songDiagramCache[keys[i]];
      }
    }

    function actualizarChipsPagina(root, modNorm, bass, esPersonalizada, disponible) {
      var bassStr = (bass !== null && bass !== undefined) ? String(bass) : '';
      var chips = document.querySelectorAll('.acorde-chip-btn');
      for (var i = 0; i < chips.length; i++) {
        var ch = chips[i];
        var r = ch.getAttribute('data-root');
        var mn = ch.getAttribute('data-mod-norm');
        var b = ch.getAttribute('data-bass') || '';
        if (r === String(root) && mn === String(modNorm) && b === bassStr) {
          if (esPersonalizada) {
            ch.classList.add('es-personalizada');
            if (!ch.querySelector('.acorde-chip-dot')) {
              var dot = document.createElement('span');
              dot.className = 'acorde-chip-dot';
              dot.title = 'Figura personalizada para esta canción';
              ch.appendChild(dot);
            }
          } else {
            ch.classList.remove('es-personalizada');
            var oldDot = ch.querySelector('.acorde-chip-dot');
            if (oldDot && oldDot.parentNode) {
              oldDot.parentNode.removeChild(oldDot);
            }
          }
          var miss = ch.querySelector('.acorde-chip-missing');
          if (disponible && miss && miss.parentNode) {
            miss.parentNode.removeChild(miss);
          } else if (!disponible && !miss) {
            var spanMiss = document.createElement('span');
            spanMiss.className = 'acorde-chip-missing';
            spanMiss.textContent = '+';
            ch.appendChild(spanMiss);
          }
        }
      }
    }

    function guardarFiguraServidor() {
      if (!estadoActual || !estadoActual.contexto || !estadoActual.contexto.cancionId) {
        return;
      }
      if (navigator.onLine === false) {
        mostrarErrorEditor('Esta acción necesita conexión a internet para guardar la figura.');
        return;
      }

      var tieneSonido = false;
      for (var i = 0; i < 6; i++) {
        if (editorEstado.trastes[i] >= 0) {
          tieneSonido = true;
          break;
        }
      }
      if (!tieneSonido) {
        mostrarErrorEditor('Marca al menos una cuerda abierta (0) o un traste pisado.');
        return;
      }

      var ctx = estadoActual.contexto;
      var dataPrev = estadoActual.data;
      var nuevoNombreEnviar = '';
      if (editorEstado.renombrarActivo) {
        nuevoNombreEnviar = inputRenombrar ? inputRenombrar.value.trim() : (editorEstado.nuevoNombre || '').trim();
        if (!nuevoNombreEnviar) {
          mostrarErrorEditor('Escribe el nuevo nombre del acorde o desmarca la opción de renombrar.');
          return;
        }
      }

      var payload = {
        root: dataPrev.root,
        mod: dataPrev.mod || '',
        bass: (dataPrev.bass !== null && dataPrev.bass !== undefined) ? dataPrev.bass : null,
        notacion: ctx.notacion || 'american',
        base_fret: editorEstado.baseFret,
        trastes: editorEstado.trastes,
        dedos: editorEstado.dedos,
        cejilla: editorEstado.cejilla,
        nuevo_nombre_acorde: nuevoNombreEnviar
      };

      if (btnGuardarFigura) {
        btnGuardarFigura.disabled = true;
        btnGuardarFigura.textContent = 'Guardando...';
      }
      ocultarMensajesEditor();

      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/canciones/' + encodeURIComponent(ctx.cancionId) + '/figuras/guardar/', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('X-CSRFToken', obtenerCsrfToken());

      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (btnGuardarFigura) {
            btnGuardarFigura.disabled = false;
            btnGuardarFigura.textContent = 'Guardar figura';
          }
          try {
            var resp = JSON.parse(xhr.responseText);
            if (xhr.status === 200 && resp.ok) {
              invalidarCacheCancion(ctx.cancionId, resp.root, resp.mod, resp.bass);
              actualizarChipsPagina(resp.root, resp.mod, resp.bass, true, true);
              activarModoVista();
              mostrarDiagramaEnModal(resp, ctx, resp.mensaje || 'Figura guardada para esta canción.');
              var pagSvg = document.getElementById('pagina-diagrama-svg');
              if (pagSvg && resp.svg) {
                pagSvg.innerHTML = resp.svg;
              }
              if (resp.renombrado) {
                setTimeout(function () {
                  window.location.reload();
                }, 650);
              }
            } else {
              mostrarErrorEditor(resp.error || 'No pudimos guardar la figura. Revisa las posiciones.');
            }
          } catch (err) {
            mostrarErrorEditor('Ocurrió un error al guardar la figura. Intenta nuevamente.');
          }
        }
      };

      xhr.onerror = function () {
        if (btnGuardarFigura) {
          btnGuardarFigura.disabled = false;
          btnGuardarFigura.textContent = 'Guardar figura';
        }
        mostrarErrorEditor('Error de conexión al guardar la figura.');
      };

      xhr.send(JSON.stringify(payload));
    }

    function restaurarFiguraServidor() {
      if (!estadoActual || !estadoActual.contexto || !estadoActual.contexto.cancionId) {
        return;
      }
      if (navigator.onLine === false) {
        mostrarErrorEditor('Esta acción necesita conexión a internet.');
        return;
      }

      var ctx = estadoActual.contexto;
      var dataPrev = estadoActual.data;
      var payload = {
        root: dataPrev.root,
        mod: dataPrev.mod || '',
        bass: (dataPrev.bass !== null && dataPrev.bass !== undefined) ? dataPrev.bass : null,
        notacion: ctx.notacion || 'american'
      };

      if (btnRestaurarFigura) {
        btnRestaurarFigura.disabled = true;
      }
      ocultarMensajesEditor();

      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/canciones/' + encodeURIComponent(ctx.cancionId) + '/figuras/restaurar/', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('X-CSRFToken', obtenerCsrfToken());

      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (btnRestaurarFigura) {
            btnRestaurarFigura.disabled = false;
          }
          try {
            var resp = JSON.parse(xhr.responseText);
            if (xhr.status === 200 && resp.ok) {
              invalidarCacheCancion(ctx.cancionId, resp.root, resp.mod, resp.bass);
              actualizarChipsPagina(resp.root, resp.mod, resp.bass, false, resp.disponible);
              activarModoVista();
              var msgExito = resp.disponible
                ? 'Se restauró la figura general de Fogata.'
                : 'Se eliminó la figura personalizada.';
              mostrarDiagramaEnModal(resp, ctx, msgExito);
              var pagSvg = document.getElementById('pagina-diagrama-svg');
              if (pagSvg) {
                pagSvg.innerHTML = resp.svg || '';
              }
            } else {
              mostrarErrorEditor(resp.error || 'No se pudo restaurar la figura.');
            }
          } catch (err) {
            mostrarErrorEditor('Ocurrió un error al restaurar la figura.');
          }
        }
      };

      xhr.send(JSON.stringify(payload));
    }

    if (btnGuardarFigura) {
      btnGuardarFigura.addEventListener('click', function (e) {
        e.preventDefault();
        guardarFiguraServidor();
      });
    }

    if (btnRestaurarFigura) {
      btnRestaurarFigura.addEventListener('click', function (e) {
        e.preventDefault();
        restaurarFiguraServidor();
      });
    }

    function mostrarDiagramaEnModal(data, contexto, mensajeExito) {
      estadoActual = {
        data: data,
        contexto: contexto || {}
      };
      activarModoVista();

      if (modalTitulo) {
        modalTitulo.textContent = data.nombre || 'Diagrama';
      }

      if (modalBadgeCustom) {
        modalBadgeCustom.style.display = data.es_personalizada ? 'inline-block' : 'none';
      }

      if (data.advertencia_afinacion && modalAlerta) {
        modalAlerta.style.display = 'block';
      } else if (modalAlerta) {
        modalAlerta.style.display = 'none';
      }

      if (modalNotaTransp) {
        modalNotaTransp.style.display = data.es_transpuesto ? 'block' : 'none';
      }

      if (modalExito) {
        if (mensajeExito) {
          modalExito.textContent = mensajeExito;
          modalExito.style.display = 'block';
        } else {
          modalExito.style.display = 'none';
        }
      }

      if (data.disponible && data.svg && modalSvg) {
        modalSvg.innerHTML = data.svg;
        modalSvg.style.display = 'flex';
        if (modalMensaje) {
          modalMensaje.style.display = 'none';
        }
      } else {
        if (modalSvg) {
          modalSvg.innerHTML = '';
          modalSvg.style.display = 'none';
        }
        if (modalMensaje) {
          modalMensaje.textContent = data.mensaje || 'Diagrama aún no disponible para este acorde.';
          modalMensaje.style.display = 'block';
        }
      }

      if (btnAbrirEditor) {
        if (data.puede_editar && contexto && contexto.cancionId) {
          btnAbrirEditor.textContent = data.disponible ? '✏️ Editar figura' : '＋ Crear figura';
          btnAbrirEditor.style.display = 'inline-flex';
        } else {
          btnAbrirEditor.style.display = 'none';
        }
      }

      modal.style.display = 'flex';
    }

    function obtenerDatosDiagrama(effRoot, mod, effBass, notacion, cancionId, semitonos, shareToken, onSuccess) {
      var bassKey = (effBass !== null && effBass !== undefined) ? effBass.toString() : '';
      var semiVal = (semitonos !== null && semitonos !== undefined && !isNaN(semitonos)) ? parseInt(semitonos, 10) : 0;
      var tokVal = shareToken || '';
      var globalKey = effRoot + '|' + mod + '|' + bassKey + '|' + notacion;
      var songKey = 'song|' + (cancionId || '') + '|' + tokVal + '|' + semiVal + '|' + globalKey;
      var contexto = {
        cancionId: cancionId || '',
        notacion: notacion,
        semitonos: semiVal,
        shareToken: tokVal
      };

      if (cancionId && songDiagramCache[songKey]) {
        onSuccess(songDiagramCache[songKey], contexto);
        return;
      }

      if (!cancionId && diagramCache[globalKey]) {
        onSuccess(diagramCache[globalKey], contexto);
        return;
      }

      var url = '/canciones/diagrama/?root=' + encodeURIComponent(effRoot) +
                '&mod=' + encodeURIComponent(mod) +
                '&bass=' + encodeURIComponent(bassKey) +
                '&notacion=' + encodeURIComponent(notacion) +
                '&semitonos=' + encodeURIComponent(semiVal) +
                '&format=json';

      if (cancionId) {
        url += '&cancion_id=' + encodeURIComponent(cancionId);
      }
      if (tokVal) {
        url += '&token=' + encodeURIComponent(tokVal);
      }

      // XHR clásico compatible con ES5 (Criterio 8)
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (xhr.status === 200) {
            try {
              var resp = JSON.parse(xhr.responseText);
              if (resp.ok) {
                if (cancionId) {
                  songDiagramCache[songKey] = resp;
                } else {
                  diagramCache[globalKey] = resp;
                }
                onSuccess(resp, contexto);
              }
            } catch (err) {
              // Silencioso ante JSON inválido
            }
          } else if (xhr.status === 0 && diagramCache[globalKey]) {
            // Fallback offline al catálogo general precargado
            var offlineResp = {
              ok: true,
              disponible: diagramCache[globalKey].disponible,
              nombre: diagramCache[globalKey].nombre,
              svg: diagramCache[globalKey].svg,
              es_personalizada: false,
              tiene_predeterminada: true,
              es_transpuesto: semiVal !== 0,
              puede_editar: false
            };
            onSuccess(offlineResp, contexto);
          }
        }
      };

      xhr.send();
    }

    function solicitarDiagrama(effRoot, mod, effBass, notacion, cancionId, semitonos, shareToken, abrirDirectoEditor) {
      ocultarHoverPopover();
      obtenerDatosDiagrama(effRoot, mod, effBass, notacion, cancionId, semitonos, shareToken, function (resp, contexto) {
        mostrarDiagramaEnModal(resp, contexto, false);
        if (abrirDirectoEditor && resp.puede_editar) {
          abrirEditorFigura();
        }
      });
    }

    // -----------------------------------------------------------------------
    // Vista Rápida Flotante al Pasar el Mouse sobre un Acorde (Solo Escritorio)
    // -----------------------------------------------------------------------
    var hoverPopover = document.getElementById('acorde-hover-popover');
    var hoverBadgeEl = document.getElementById('acorde-hover-badge');
    var hoverSvgEl = document.getElementById('acorde-hover-svg');
    var hoverMsgEl = document.getElementById('acorde-hover-msg');
    var hoverHintEl = document.getElementById('acorde-hover-hint');
    var hoverShowTimer = null;
    var hoverHideTimer = null;
    var hoverVisible = false;
    var hoverAnchorEl = null;
    var hoverUltimoParams = null;
    var hoverRequestId = 0;
    var hoverEsEscritorio = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    var hoverSoportaPopoverApi = !!(hoverPopover && typeof hoverPopover.showPopover === 'function' && typeof hoverPopover.hidePopover === 'function');

    function ocultarHoverPopover() {
      if (hoverShowTimer) {
        clearTimeout(hoverShowTimer);
        hoverShowTimer = null;
      }
      if (hoverHideTimer) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = null;
      }
      hoverRequestId += 1;
      hoverAnchorEl = null;
      hoverUltimoParams = null;
      hoverVisible = false;
      if (!hoverPopover) {
        return;
      }
      hoverPopover.classList.remove('is-visible');
      hoverPopover.setAttribute('aria-hidden', 'true');
      if (hoverSoportaPopoverApi) {
        try {
          hoverPopover.hidePopover();
        } catch (err) {
          // Ya estaba cerrado
        }
      }
    }

    function posicionarHoverPopover(anchorEl) {
      if (!hoverPopover || !anchorEl || !document.body.contains(anchorEl)) {
        return;
      }
      var rect = anchorEl.getBoundingClientRect();
      var popW = hoverPopover.offsetWidth || 156;
      var popH = hoverPopover.offsetHeight || 204;
      var vwW = window.innerWidth || document.documentElement.clientWidth || 1024;
      var vwH = window.innerHeight || document.documentElement.clientHeight || 768;
      var margen = 10;

      // Preferir arriba del acorde; si no cabe, mostrar debajo
      var top = rect.top - popH - 8;
      if (top < margen) {
        top = rect.bottom + 8;
      }
      if (top + popH > vwH - margen) {
        top = Math.max(margen, vwH - popH - margen);
      }

      var left = rect.left + (rect.width / 2) - (popW / 2);
      if (left < margen) {
        left = margen;
      } else if (left + popW > vwW - margen) {
        left = Math.max(margen, vwW - popW - margen);
      }

      hoverPopover.style.left = Math.round(left) + 'px';
      hoverPopover.style.top = Math.round(top) + 'px';
    }

    function mostrarHoverConDatos(data, anchorEl) {
      if (!hoverPopover || modal.style.display === 'flex' || !anchorEl || !document.body.contains(anchorEl)) {
        ocultarHoverPopover();
        return;
      }

      if (hoverBadgeEl) {
        hoverBadgeEl.style.display = data.es_personalizada ? 'inline-block' : 'none';
      }

      if (data.disponible && data.svg) {
        if (hoverSvgEl) {
          hoverSvgEl.innerHTML = data.svg;
          hoverSvgEl.style.display = 'flex';
        }
        if (hoverMsgEl) {
          hoverMsgEl.style.display = 'none';
        }
      } else {
        if (hoverSvgEl) {
          hoverSvgEl.innerHTML = '';
          hoverSvgEl.style.display = 'none';
        }
        if (hoverMsgEl) {
          hoverMsgEl.textContent = data.nombre
            ? (data.nombre + ': sin figura aún')
            : 'Sin figura disponible';
          hoverMsgEl.style.display = 'block';
        }
      }

      if (hoverHintEl) {
        if (data.puede_editar) {
          hoverHintEl.textContent = data.disponible
            ? 'Clic para ampliar o editar'
            : 'Clic para crear figura';
        } else {
          hoverHintEl.textContent = 'Clic para ampliar';
        }
      }

      hoverPopover.classList.add('is-visible');
      hoverPopover.setAttribute('aria-hidden', 'false');
      if (hoverSoportaPopoverApi) {
        try {
          hoverPopover.showPopover();
        } catch (err) {
          // Ya estaba abierto en top-layer
        }
      }
      hoverVisible = true;
      posicionarHoverPopover(anchorEl);
    }

    function programarHoverMostrar(params) {
      if (!hoverPopover || !hoverEsEscritorio || !params || !params.anchorEl) {
        return;
      }
      if (modal.style.display === 'flex') {
        return;
      }
      if (hoverHideTimer) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = null;
      }
      if (hoverAnchorEl === params.anchorEl && hoverVisible) {
        return;
      }
      if (hoverShowTimer) {
        clearTimeout(hoverShowTimer);
        hoverShowTimer = null;
      }

      hoverAnchorEl = params.anchorEl;
      hoverUltimoParams = params;
      var delayMs = hoverVisible ? 0 : 180;

      function ejecutarCarga() {
        hoverShowTimer = null;
        if (modal.style.display === 'flex' || hoverAnchorEl !== params.anchorEl) {
          return;
        }
        var reqId = ++hoverRequestId;
        obtenerDatosDiagrama(
          params.effRoot,
          params.mod,
          params.effBass,
          params.notacion,
          params.cancionId,
          params.semitonos,
          params.shareToken,
          function (resp) {
            if (reqId !== hoverRequestId || hoverAnchorEl !== params.anchorEl) {
              return;
            }
            mostrarHoverConDatos(resp, params.anchorEl);
          }
        );
      }

      if (delayMs === 0) {
        ejecutarCarga();
      } else {
        hoverShowTimer = setTimeout(ejecutarCarga, delayMs);
      }
    }

    function programarHoverOcultar() {
      if (hoverShowTimer) {
        clearTimeout(hoverShowTimer);
        hoverShowTimer = null;
      }
      if (hoverHideTimer) {
        clearTimeout(hoverHideTimer);
      }
      hoverHideTimer = setTimeout(ocultarHoverPopover, 140);
    }

    if (hoverPopover && hoverEsEscritorio) {
      hoverPopover.addEventListener('mouseenter', function () {
        if (hoverHideTimer) {
          clearTimeout(hoverHideTimer);
          hoverHideTimer = null;
        }
      });

      hoverPopover.addEventListener('mouseleave', function () {
        programarHoverOcultar();
      });

      hoverPopover.addEventListener('click', function (e) {
        if (!hoverUltimoParams) {
          return;
        }
        e.preventDefault();
        var p = hoverUltimoParams;
        if (autoScrollCtrl && typeof autoScrollCtrl.pausarAutoScroll === 'function') {
          autoScrollCtrl.pausarAutoScroll();
        }
        solicitarDiagrama(
          p.effRoot,
          p.mod,
          p.effBass,
          p.notacion,
          p.cancionId,
          p.semitonos,
          p.shareToken,
          !!p.directEdit
        );
      });

      window.addEventListener('scroll', function () {
        if (hoverVisible || hoverShowTimer) {
          ocultarHoverPopover();
        }
      }, true);

      window.addEventListener('resize', function () {
        if (hoverVisible) {
          ocultarHoverPopover();
        }
      });
    }

    function extraerParametrosAcordeContenedor(contenedorEl, el) {
      var acordeSpan = null;
      if (el && el.className && typeof el.className === 'string' && el.className.indexOf('acorde') !== -1) {
        acordeSpan = el;
      } else if (el && el.parentElement && el.parentElement.className && typeof el.parentElement.className === 'string' && el.parentElement.className.indexOf('acorde') !== -1) {
        acordeSpan = el.parentElement;
      } else if (el && el.querySelector && el.querySelector('.acorde')) {
        acordeSpan = el.querySelector('.acorde');
      }

      if (!acordeSpan) {
        return null;
      }

      var rootAttr = acordeSpan.getAttribute('data-root');
      if (rootAttr === null || rootAttr === '') {
        return null;
      }

      var rootOrig = parseInt(rootAttr, 10);
      if (isNaN(rootOrig)) {
        return null;
      }

      var mod = acordeSpan.getAttribute('data-mod') || '';
      var bassAttr = acordeSpan.getAttribute('data-bass');
      var bassOrig = (bassAttr !== null && bassAttr !== '') ? parseInt(bassAttr, 10) : null;
      if (isNaN(bassOrig)) {
        bassOrig = null;
      }

      // Transposición y notación activa (Criterios 10 y 11)
      var semitonos = parseInt(contenedorEl.getAttribute('data-semitonos') || '0', 10);
      if (isNaN(semitonos)) {
        semitonos = 0;
      }

      var notacion = contenedorEl.getAttribute('data-notacion') || 'american';
      if (notacion === 'original') {
        var origText = acordeSpan.getAttribute('data-original') || '';
        notacion = /^(Do|Re|Mi|Fa|Sol|La|Si)/i.test(origText) ? 'latin' : 'american';
      }

      var cancionId = contenedorEl.getAttribute('data-cancion-id') || '';
      var shareToken = contenedorEl.getAttribute('data-share-token') || '';

      // Criterio 10: Pitch efectivo ya calculado
      var effRoot = ((rootOrig + semitonos) % 12 + 12) % 12;
      var effBass = (bassOrig !== null) ? (((bassOrig + semitonos) % 12 + 12) % 12) : null;

      var anchorEl = (acordeSpan.parentElement && acordeSpan.parentElement.className && typeof acordeSpan.parentElement.className === 'string' && acordeSpan.parentElement.className.indexOf('acorde-link') !== -1)
        ? acordeSpan.parentElement
        : acordeSpan;

      return {
        anchorEl: anchorEl,
        effRoot: effRoot,
        mod: mod,
        effBass: effBass,
        notacion: notacion,
        cancionId: cancionId,
        semitonos: semitonos,
        shareToken: shareToken
      };
    }

    function manejarSeleccionAcordeDesdeContenedor(contenedorEl, el, e) {
      var params = extraerParametrosAcordeContenedor(contenedorEl, el);
      if (!params) {
        return;
      }

      // Criterio 8.1: Pausar auto-scroll si estaba activo
      if (autoScrollCtrl && typeof autoScrollCtrl.pausarAutoScroll === 'function') {
        autoScrollCtrl.pausarAutoScroll();
      }

      // Criterio 8.2: Conservar window.pageYOffset (evitar salto nativo de link)
      if (e && e.preventDefault) {
        e.preventDefault();
      }

      solicitarDiagrama(
        params.effRoot,
        params.mod,
        params.effBass,
        params.notacion,
        params.cancionId,
        params.semitonos,
        params.shareToken,
        false
      );
    }

    function vincularHoverEnContenedor(contenedorEl) {
      if (!contenedorEl || !hoverPopover || !hoverEsEscritorio) {
        return;
      }
      contenedorEl.addEventListener('mouseover', function (e) {
        var params = extraerParametrosAcordeContenedor(contenedorEl, e.target);
        if (params) {
          programarHoverMostrar(params);
        }
      });

      contenedorEl.addEventListener('mouseout', function (e) {
        var params = extraerParametrosAcordeContenedor(contenedorEl, e.target);
        if (!params) {
          return;
        }
        var rel = e.relatedTarget;
        if (rel && (params.anchorEl.contains(rel) || (hoverPopover && hoverPopover.contains(rel)))) {
          return;
        }
        programarHoverOcultar();
      });
    }

    if (letraEl) {
      letraEl.addEventListener('click', function (e) {
        manejarSeleccionAcordeDesdeContenedor(letraEl, e.target, e);
      });

      letraEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
          manejarSeleccionAcordeDesdeContenedor(letraEl, e.target, e);
        }
      });

      vincularHoverEnContenedor(letraEl);
    }

    if (previewLetraEl) {
      previewLetraEl.addEventListener('click', function (e) {
        manejarSeleccionAcordeDesdeContenedor(previewLetraEl, e.target, e);
      });

      previewLetraEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
          manejarSeleccionAcordeDesdeContenedor(previewLetraEl, e.target, e);
        }
      });

      vincularHoverEnContenedor(previewLetraEl);
    }

    function encontrarChipTrigger(el) {
      var target = el;
      while (target && target !== document && (!target.getAttribute || target.getAttribute('data-acorde-trigger') !== '1')) {
        target = target.parentElement;
      }
      return (target && target !== document) ? target : null;
    }

    function extraerParametrosDesdeChip(target) {
      if (!target) {
        return null;
      }
      var r = parseInt(target.getAttribute('data-root'), 10);
      if (isNaN(r)) {
        return null;
      }
      var m = target.getAttribute('data-mod') || '';
      var bAttr = target.getAttribute('data-bass');
      var bVal = (bAttr !== null && bAttr !== '') ? parseInt(bAttr, 10) : null;
      if (isNaN(bVal)) {
        bVal = null;
      }
      return {
        anchorEl: target,
        effRoot: r,
        mod: m,
        effBass: bVal,
        notacion: target.getAttribute('data-notacion') || 'american',
        cancionId: target.getAttribute('data-cancion-id') || '',
        semitonos: 0,
        shareToken: target.getAttribute('data-share-token') || '',
        directEdit: target.getAttribute('data-direct-edit') === '1'
      };
    }

    if (hoverPopover && hoverEsEscritorio) {
      document.addEventListener('mouseover', function (e) {
        var chip = encontrarChipTrigger(e.target);
        if (!chip) {
          return;
        }
        var params = extraerParametrosDesdeChip(chip);
        if (params) {
          programarHoverMostrar(params);
        }
      });

      document.addEventListener('mouseout', function (e) {
        var chip = encontrarChipTrigger(e.target);
        if (!chip) {
          return;
        }
        var rel = e.relatedTarget;
        if (rel && (chip.contains(rel) || (hoverPopover && hoverPopover.contains(rel)))) {
          return;
        }
        programarHoverOcultar();
      });
    }

    // Delegación para chips de acordes en detalle, edición y sesiones compartidas
    document.addEventListener('click', function (e) {
      var target = encontrarChipTrigger(e.target);
      if (!target) {
        return;
      }
      e.preventDefault();
      var params = extraerParametrosDesdeChip(target);
      if (!params) {
        return;
      }
      solicitarDiagrama(
        params.effRoot,
        params.mod,
        params.effBass,
        params.notacion,
        params.cancionId,
        0,
        params.shareToken,
        params.directEdit
      );
    });
  }

  // =========================================================================
  // 9. PWA, Service Worker y Gestión Offline Deliberada (Fase 5)
  // =========================================================================

  function initServiceWorkerAndPWA() {
    // Registro progresivo del Service Worker (Legacy First)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
        // Fallback silencioso
      });
    }

    // Instalación PWA (beforeinstallprompt)
    var btnInstalar = document.getElementById('btn-instalar-pwa');
    var btnInstalarMobile = document.getElementById('btn-instalar-pwa-mobile');
    var deferredPrompt = null;

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      if (btnInstalar) {
        btnInstalar.style.display = 'inline-flex';
      }
      if (btnInstalarMobile) {
        btnInstalarMobile.style.display = 'flex';
      }
    });

    function manejarInstalacion() {
      if (!deferredPrompt) {
        return;
      }
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        if (btnInstalar) btnInstalar.style.display = 'none';
        if (btnInstalarMobile) btnInstalarMobile.style.display = 'none';
      }).catch(function () {
        if (btnInstalar) btnInstalar.style.display = 'none';
        if (btnInstalarMobile) btnInstalarMobile.style.display = 'none';
      });
    }

    if (btnInstalar) {
      btnInstalar.addEventListener('click', manejarInstalacion);
    }
    if (btnInstalarMobile) {
      btnInstalarMobile.addEventListener('click', manejarInstalacion);
    }
  }

  function initConectividadBanner() {
    var banner = document.getElementById('indicador-sin-conexion');
    if (!banner) {
      return;
    }

    function actualizar() {
      // Criterio 16: navigator.onLine únicamente para indicación visual
      if (navigator.onLine === false) {
        banner.style.display = 'block';
      } else {
        banner.style.display = 'none';
      }
    }

    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    actualizar();
  }

  function initRestriccionMutacionesOffline() {
    // Criterio 5: En modo offline, no permitir operaciones mutables hacia el servidor
    document.addEventListener('submit', function (e) {
      if (navigator.onLine === false) {
        var form = e.target;
        if (form && form.method && form.method.toUpperCase() === 'POST') {
          e.preventDefault();
          alert('Esta acción necesita conexión.');
        }
      }
    });
  }

  function initGestionFogatasOffline() {
    var panel = document.getElementById('panel-offline-fogata');
    if (!panel) {
      return;
    }

    var fogataId = parseInt(panel.getAttribute('data-fogata-id'), 10);
    if (isNaN(fogataId)) {
      return;
    }

    var fogataNombre = panel.getAttribute('data-fogata-nombre') || ('Fogata #' + fogataId);
    var totalCanciones = parseInt(panel.getAttribute('data-canciones-count') || '0', 10);

    var btnDescargar = document.getElementById('btn-descargar-offline');
    var btnEliminar = document.getElementById('btn-eliminar-offline');
    var badgeEstado = document.getElementById('badge-estado-offline');
    var textoEstado = document.getElementById('texto-estado-offline');
    var barraProgreso = document.getElementById('barra-progreso-offline');
    var progresoFill = document.getElementById('progreso-fill-offline');

    var STORAGE_KEY = 'fogata_offline_repertorios';

    function obtenerRepertorios() {
      try {
        var raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    function guardarRepertorios(lista) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
        }
      } catch (e) {
        // Fallback
      }
    }

    function encontrarRepertorio() {
      var lista = obtenerRepertorios();
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].id === fogataId) {
          return lista[i];
        }
      }
      return null;
    }

    function actualizarUI() {
      var rep = encontrarRepertorio();
      if (rep) {
        if (badgeEstado) {
          badgeEstado.className = 'offline-status-badge saved';
          badgeEstado.textContent = '✓ Guardada offline';
        }
        if (btnDescargar) {
          btnDescargar.textContent = '↻ Actualizar versión offline';
        }
        if (btnEliminar) {
          btnEliminar.style.display = 'inline-flex';
        }
        if (textoEstado) {
          var fechaStr = rep.guardado_en ? new Date(rep.guardado_en).toLocaleDateString() : '';
          textoEstado.textContent = 'Disponible en este dispositivo sin internet.' + (fechaStr ? ' (Guardada: ' + fechaStr + ')' : '');
        }
      } else {
        if (badgeEstado) {
          badgeEstado.className = 'offline-status-badge not-saved';
          badgeEstado.textContent = 'No descargada';
        }
        if (btnDescargar) {
          btnDescargar.textContent = '⬇ Disponible sin conexión';
        }
        if (btnEliminar) {
          btnEliminar.style.display = 'none';
        }
        if (textoEstado) {
          textoEstado.textContent = 'Descarga las páginas de este setlist y la biblioteca de diagramas para tocar en lugares sin señal.';
        }
      }
    }

    actualizarUI();

    if (btnDescargar) {
      btnDescargar.addEventListener('click', function (e) {
        e.preventDefault();

        if (!('caches' in window) || typeof fetch !== 'function') {
          alert('Tu dispositivo actual no soporta almacenamiento offline de PWA. Puedes usar Fogata online normalmente.');
          return;
        }

        var repAnterior = encontrarRepertorio();

        // Criterio 8: Construir lista estricta de URLs de la Fogata
        var urls = [
          '/fogatas/' + fogataId + '/',
          '/canciones/diagramas/batch/'
        ];

        for (var p = 1; p <= totalCanciones; p++) {
          urls.push('/fogatas/' + fogataId + '/tocar/?pos=' + p);
        }

        if (barraProgreso) {
          barraProgreso.style.display = 'block';
        }
        if (progresoFill) {
          progresoFill.style.width = '0%';
        }
        btnDescargar.disabled = true;
        btnDescargar.textContent = 'Preparando... (0/' + urls.length + ')';

        var respuestasExitosas = [];

        function descargarPaso(index) {
          if (index >= urls.length) {
            // Criterio 18: Todas las páginas respondieron 200 -> Almacenar atómicamente
            window.caches.open('fogata-offline').then(function (cache) {
              var promesasPut = respuestasExitosas.map(function (item) {
                return cache.put(item.url, item.response);
              });
              return Promise.all(promesasPut);
            }).then(function () {
              var lista = obtenerRepertorios();
              var idx = -1;
              for (var j = 0; j < lista.length; j++) {
                if (lista[j].id === fogataId) {
                  idx = j;
                  break;
                }
              }
              var reg = {
                id: fogataId,
                nombre: fogataNombre,
                canciones_count: totalCanciones,
                guardado_en: Date.now()
              };
              if (idx >= 0) {
                lista[idx] = reg;
              } else {
                lista.push(reg);
              }
              guardarRepertorios(lista);

              if (barraProgreso) {
                barraProgreso.style.display = 'none';
              }
              btnDescargar.disabled = false;
              actualizarUI();
              alert('✓ Fogata «' + fogataNombre + '» guardada con éxito para tocar sin conexión.');
            }).catch(function (err) {
              if (barraProgreso) {
                barraProgreso.style.display = 'none';
              }
              btnDescargar.disabled = false;
              actualizarUI();
              // Criterio 19: Manejo de cuota
              if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
                alert('No hay suficiente espacio para guardar esta Fogata sin conexión.');
              } else {
                alert('Ocurrió un error al almacenar la Fogata sin conexión.');
              }
            });
            return;
          }

          var targetUrl = urls[index];
          fetch(targetUrl, { cache: 'no-cache' }).then(function (res) {
            if (!res.ok || res.status !== 200) {
              // Criterio 17 y 18: Falló una petición -> abortar sin estados parciales
              if (barraProgreso) {
                barraProgreso.style.display = 'none';
              }
              btnDescargar.disabled = false;
              actualizarUI();
              if (repAnterior) {
                alert('No pudimos completar la descarga. Tu Fogata anterior no fue modificada.');
              } else {
                alert('No pudimos completar la descarga. Verifica tu conexión e intenta nuevamente.');
              }
              return;
            }

            respuestasExitosas.push({ url: targetUrl, response: res });
            var pct = Math.round(((index + 1) / urls.length) * 100);
            if (progresoFill) {
              progresoFill.style.width = pct + '%';
            }
            btnDescargar.textContent = 'Descargando... (' + (index + 1) + '/' + urls.length + ')';
            descargarPaso(index + 1);
          }).catch(function () {
            if (barraProgreso) {
              barraProgreso.style.display = 'none';
            }
            btnDescargar.disabled = false;
            actualizarUI();
            if (repAnterior) {
              alert('No pudimos completar la descarga. Tu Fogata anterior no fue modificada.');
            } else {
              alert('No pudimos completar la descarga. Verifica tu conexión e intenta nuevamente.');
            }
          });
        }

        descargarPaso(0);
      });
    }

    if (btnEliminar) {
      btnEliminar.addEventListener('click', function (e) {
        e.preventDefault();
        // Criterio 9: Eliminación deliberada de una Fogata offline
        if (!confirm('¿Quitar «' + fogataNombre + '» del almacenamiento sin conexión?')) {
          return;
        }

        if (!('caches' in window)) {
          return;
        }

        window.caches.open('fogata-offline').then(function (cache) {
          var aBorrar = ['/fogatas/' + fogataId + '/'];
          for (var p = 1; p <= totalCanciones; p++) {
            aBorrar.push('/fogatas/' + fogataId + '/tocar/?pos=' + p);
          }
          // NO eliminar batch de diagramas ni recursos técnicos compartidos
          var promesasDel = aBorrar.map(function (u) {
            return cache.delete(u);
          });
          return Promise.all(promesasDel);
        }).then(function () {
          var lista = obtenerRepertorios();
          var filtrada = [];
          for (var k = 0; k < lista.length; k++) {
            if (lista[k].id !== fogataId) {
              filtrada.push(lista[k]);
            }
          }
          guardarRepertorios(filtrada);
          actualizarUI();
          alert('Fogata quitada del almacenamiento sin conexión.');
        });
      });
    }
  }

  // Inicialización al cargar el DOM
  function inicializarTodo() {
    var autoScrollCtrl = initAutoScrollAndBloques();

    initZoomControl(function () {
      if (autoScrollCtrl && autoScrollCtrl.recalcularBloques) {
        setTimeout(autoScrollCtrl.recalcularBloques, 40);
      }
    });

    initWakeLock();
    initCopyLink();
    initTransposicionYNotacion();
    initEdicionAcordesRapida();
    initDiagramasAtril(autoScrollCtrl);

    // Módulos PWA y Offline
    initServiceWorkerAndPWA();
    initConectividadBanner();
    initRestriccionMutacionesOffline();
    initGestionFogatasOffline();
    initLogoutCleanup();
    initMenuSandwich();
  }

  function initMenuSandwich() {
    var btnSandwich = document.getElementById('btn-menu-sandwich');
    var menuPanel = document.getElementById('menu-desplegable-sandwich');

    if (!btnSandwich || !menuPanel) {
      return;
    }

    function toggleMenu(abrir) {
      var estaAbierto = btnSandwich.classList.contains('abierto');
      var nuevoEstado = (abrir !== undefined) ? abrir : !estaAbierto;

      if (nuevoEstado) {
        btnSandwich.classList.add('abierto');
        btnSandwich.setAttribute('aria-expanded', 'true');
        btnSandwich.setAttribute('aria-label', 'Cerrar menú');
        menuPanel.classList.add('abierto');
        menuPanel.style.display = 'block';
      } else {
        btnSandwich.classList.remove('abierto');
        btnSandwich.setAttribute('aria-expanded', 'false');
        btnSandwich.setAttribute('aria-label', 'Abrir menú');
        menuPanel.classList.remove('abierto');
        menuPanel.style.display = 'none';
      }
    }

    btnSandwich.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu();
    });

    // Cerrar al hacer clic fuera de la cabecera
    document.addEventListener('click', function (e) {
      if (btnSandwich.classList.contains('abierto')) {
        var header = document.querySelector('.site-header');
        if (header && !header.contains(e.target)) {
          toggleMenu(false);
        }
      }
    });

    // Cerrar con tecla Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) {
        if (btnSandwich.classList.contains('abierto')) {
          toggleMenu(false);
          btnSandwich.focus();
        }
      }
    });

    // Cerrar al hacer clic en un enlace del menú
    var links = menuPanel.querySelectorAll('a, button[type="submit"]');
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener('click', function () {
        toggleMenu(false);
      });
    }
  }

  function initLogoutCleanup() {
    var btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
      var form = btnLogout.closest('form');
      if (form) {
        form.addEventListener('submit', function () {
          try {
            if ('caches' in window) {
              caches.delete('fogata-offline');
            }
            if (window.localStorage) {
              window.localStorage.removeItem('fogata_offline_repertorios');
            }
          } catch (e) {}
        });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarTodo);
  } else {
    inicializarTodo();
  }
})();

