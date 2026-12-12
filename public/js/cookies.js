// Aviso de cookies + medición de reservas de Google Ads.
// Hasta que el cliente pulsa "Aceptar" no se carga nada de Google ni se guarda ninguna cookie
// de publicidad. Si rechaza, la web funciona igual y no se mide nada.
(function () {
  var ID_GOOGLE = 'AW-16825852457';
  var CONVERSION_RESERVA = 'AW-16825852457/W9QeCOrO6ModEKnEmNc-';
  var CLAVE = 'cookies-consentimiento';

  var cargado = false;

  function leerDecision() {
    try { return localStorage.getItem(CLAVE); } catch (e) { return null; }
  }

  function guardarDecision(valor) {
    try { localStorage.setItem(CLAVE, valor); } catch (e) { /* sin almacenamiento: se vuelve a preguntar */ }
  }

  function cargarGoogle() {
    if (cargado) return;
    cargado = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ID_GOOGLE);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID_GOOGLE;
    document.head.appendChild(s);
  }

  // main.js la llama cuando una reserva se ha enviado bien.
  window.conversionReservaGoogle = function () {
    if (cargado && window.gtag) window.gtag('event', 'conversion', { send_to: CONVERSION_RESERVA });
  };

  var aviso = document.getElementById('aviso-cookies');

  function mostrarAviso() { if (aviso) aviso.hidden = false; }
  function ocultarAviso() { if (aviso) aviso.hidden = true; }

  function decidir(aceptar) {
    guardarDecision(aceptar ? 'aceptadas' : 'rechazadas');
    ocultarAviso();
    if (aceptar) cargarGoogle();
  }

  var btnAceptar = document.getElementById('cookies-aceptar');
  var btnRechazar = document.getElementById('cookies-rechazar');
  var btnConfig = document.getElementById('cookies-config');
  if (btnAceptar) btnAceptar.addEventListener('click', function () { decidir(true); });
  if (btnRechazar) btnRechazar.addEventListener('click', function () { decidir(false); });
  if (btnConfig) btnConfig.addEventListener('click', mostrarAviso);

  var decision = leerDecision();
  if (decision === 'aceptadas') cargarGoogle();
  else if (decision !== 'rechazadas') mostrarAviso();
})();
