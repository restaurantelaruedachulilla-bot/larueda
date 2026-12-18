// Comportamiento visual de la web pública: cabecera transparente sobre la portada,
// barra móvil de reserva y animaciones de aparición. Nada de esto toca datos ni reservas:
// si este archivo fallara, la web seguiría funcionando igual.
(function () {
  var cabecera = document.getElementById('cabecera');
  var hero = document.getElementById('inicio');
  var barra = document.getElementById('barra-movil');
  var reservas = document.getElementById('reservas');
  if (!cabecera || !hero) return;

  var reservasVisible = false;

  function actualizar() {
    var y = window.scrollY || window.pageYOffset;
    cabecera.classList.toggle('sobre-hero', y < 40);
    if (barra) {
      var pasoPortada = y > hero.offsetHeight * 0.55;
      barra.classList.toggle('visible', pasoPortada && !reservasVisible);
    }
  }

  var pendiente = false;
  window.addEventListener('scroll', function () {
    if (pendiente) return;
    pendiente = true;
    window.requestAnimationFrame(function () { pendiente = false; actualizar(); });
  }, { passive: true });
  window.addEventListener('resize', actualizar);
  actualizar();

  if (!('IntersectionObserver' in window)) return;

  // La barra se esconde mientras se está viendo el formulario de reservas.
  if (reservas) {
    new IntersectionObserver(function (entradas) {
      reservasVisible = entradas[0].isIntersecting;
      actualizar();
    }, { threshold: 0.12 }).observe(reservas);
  }

  // Aparición suave al hacer scroll. Se usa un margen en vez de un porcentaje para que
  // los bloques muy largos (carta, vinos) aparezcan igualmente en pantallas pequeñas.
  var animar = Array.prototype.slice.call(document.querySelectorAll(
    '.section .container > *, .info-item, .banda-foto blockquote, .footer-grid > *'
  ));
  var visor = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add('visto');
        visor.unobserve(e.target);
      }
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });

  animar.forEach(function (el, i) {
    el.classList.add('reveal');
    el.style.transitionDelay = (i % 4) * 60 + 'ms';
    visor.observe(el);
  });
})();
