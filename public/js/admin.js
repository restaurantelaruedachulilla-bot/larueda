let token = sessionStorage.getItem('adminToken') || null;
let menuActual = null;
let configActual = null;

// Los 14 alergenos de declaracion obligatoria segun el Reglamento (UE) 1169/2011.
const ALERGENOS = [
  { clave: 'gluten', nombre: 'Gluten', icono: '🌾' },
  { clave: 'crustaceos', nombre: 'Crustáceos', icono: '🦐' },
  { clave: 'huevos', nombre: 'Huevos', icono: '🥚' },
  { clave: 'pescado', nombre: 'Pescado', icono: '🐟' },
  { clave: 'cacahuetes', nombre: 'Cacahuetes', icono: '🥜' },
  { clave: 'soja', nombre: 'Soja', icono: '🌱' },
  { clave: 'lacteos', nombre: 'Lácteos', icono: '🥛' },
  { clave: 'frutos-cascara', nombre: 'Frutos de cáscara', icono: '🌰' },
  { clave: 'apio', nombre: 'Apio', icono: '🥬' },
  { clave: 'mostaza', nombre: 'Mostaza', icono: '🟡' },
  { clave: 'sesamo', nombre: 'Sésamo', icono: '🟤' },
  { clave: 'sulfitos', nombre: 'Sulfitos', icono: '🍷' },
  { clave: 'altramuces', nombre: 'Altramuces', icono: '🫘' },
  { clave: 'moluscos', nombre: 'Moluscos', icono: '🐚' },
];

const pantallaLogin = document.getElementById('pantalla-login');
const panel = document.getElementById('panel');

async function login(password) {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error('Contraseña incorrecta');
  const data = await res.json();
  return data.token;
}

document.getElementById('btn-login').addEventListener('click', async () => {
  const password = document.getElementById('input-password').value;
  const errorEl = document.getElementById('login-error');
  errorEl.textContent = '';
  try {
    token = await login(password);
    sessionStorage.setItem('adminToken', token);
    mostrarPanel();
  } catch (err) {
    errorEl.textContent = 'Contraseña incorrecta. Inténtalo de nuevo.';
  }
});

document.getElementById('input-password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-login').click();
});

document.getElementById('btn-logout').addEventListener('click', () => {
  sessionStorage.removeItem('adminToken');
  token = null;
  panel.hidden = true;
  pantallaLogin.hidden = false;
});

// Tabs
// "cargaInicial" guarda la promesa de la primera carga de la carta (menuActual). Si el usuario
// pulsa una pestaña que depende de menuActual (Vinos, Menús) antes de que termine esa carga
// -tipico en conexiones lentas de movil-, sin esperarla el render fallaba en silencio (menuActual
// era todavia null) y la pestaña se quedaba vacia, sin ni siquiera el tirador para arrastrar.
let cargaInicial = null;

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => (p.hidden = true));
    btn.classList.add('active');
    const panelId = 'tab-' + btn.dataset.tab;
    document.getElementById(panelId).hidden = false;

    if (cargaInicial) await cargaInicial;

    if (btn.dataset.tab === 'reservas') {
      cargarReservas();
      cargarAforo();
    }
    if (btn.dataset.tab === 'menus') renderMenus();
    if (btn.dataset.tab === 'vinos') renderVinosCategorias();
    if (btn.dataset.tab === 'mesas') cargarConfigAdmin();
    if (btn.dataset.tab === 'mapa') iniciarMapaMesas();
  });
});

async function mostrarPanel() {
  pantallaLogin.hidden = true;
  panel.hidden = false;
  cargaInicial = cargarCartaAdmin();
  await cargaInicial;
}

async function guardarMenu(msgElId) {
  const msg = document.getElementById(msgElId);
  msg.textContent = 'Guardando...';
  try {
    const res = await fetch('/api/menu', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify(menuActual),
    });
    if (!res.ok) throw new Error('fallo');
    msg.textContent = '✅ Guardado. Ya se ve actualizado en la web.';
    setTimeout(() => (msg.textContent = ''), 4000);
  } catch (err) {
    msg.textContent = '❌ No se ha podido guardar. Comprueba tu conexión.';
  }
}

// ---------- Carta ----------
async function cargarCartaAdmin() {
  const res = await fetch('/api/menu?raw=1');
  menuActual = await res.json();
  if (!Array.isArray(menuActual.vinos)) menuActual.vinos = [];
  menuActual.carta.forEach((cat) => cat.platos.forEach((pl) => { if (!pl.id) pl.id = idNuevo(); }));
  renderCategorias();
}

// Categorias de la carta que estan desplegadas en el panel. Se guarda por objeto (no por indice)
// para que siga igual al reordenar o borrar, y fuera de menuActual para no guardarse en la carta.
const categoriasAbiertas = new WeakSet();

function aplicarEstadoCategoria(catEl, abierta) {
  catEl.classList.toggle('cat-abierta', abierta);
  catEl.querySelector('.cat-card-cuerpo').hidden = !abierta;
  const toggle = catEl.querySelector('.btn-toggle-cat');
  toggle.setAttribute('aria-expanded', String(abierta));
  toggle.title = abierta ? 'Cerrar sección' : 'Abrir sección';
  // Mientras estaban ocultos, los campos que crecen solos no han podido medir su altura.
  if (abierta) catEl.querySelectorAll('textarea.campo-auto').forEach(autoRedimensionar);
}

function actualizarContadorPlatos(ci) {
  const contador = document.querySelector(`#lista-categorias .cat-card[data-ci="${ci}"] .cat-contador`);
  if (!contador) return;
  const n = menuActual.carta[ci].platos.length;
  contador.textContent = n === 1 ? '1 plato' : `${n} platos`;
}

function renderCategorias() {
  const cont = document.getElementById('lista-categorias');
  cont.innerHTML = '';
  menuActual.carta.forEach((cat, ci) => {
    const catEl = document.createElement('div');
    catEl.className = 'cat-card';
    catEl.dataset.ci = ci;
    catEl.innerHTML = `
      <div class="cat-card-header">
        <span class="asa-arrastre-cat" title="Mantén pulsado y arrastra para reordenar">⠿</span>
        <button type="button" class="btn-toggle-cat" aria-expanded="false"><span class="cat-flecha">▸</span></button>
        <input type="text" value="${atributo(cat.categoria)}" data-cat="${ci}" class="input-categoria">
        <span class="cat-contador"></span>
        <button class="btn-icon btn-borrar-cat" data-cat="${ci}" title="Eliminar categoría">🗑️</button>
      </div>
      <div class="cat-card-cuerpo" hidden>
        <input type="text" placeholder="Nota de la categoría (opcional, ej. condiciones)" value="${atributo(cat.nota)}" data-cat="${ci}" class="input-categoria-nota">
        <div class="platos-lista" data-cat="${ci}"></div>
        <button class="btn-add-plato" data-cat="${ci}">+ Añadir plato</button>
      </div>
    `;
    cont.appendChild(catEl);
    renderPlatos(ci);
    aplicarEstadoCategoria(catEl, categoriasAbiertas.has(cat));

    catEl.querySelector('.cat-card-header').addEventListener('click', (e) => {
      if (e.target.closest('.asa-arrastre-cat, .btn-borrar-cat')) return;
      const abierta = categoriasAbiertas.has(cat);
      // Con la sección cerrada, pinchar en cualquier parte (incluido el nombre) la abre.
      // Con ella abierta, el nombre se puede editar y solo se cierra con la flecha o el hueco libre.
      if (abierta && e.target.closest('.input-categoria')) return;
      if (abierta) categoriasAbiertas.delete(cat); else categoriasAbiertas.add(cat);
      aplicarEstadoCategoria(catEl, !abierta);
    });
  });

  cont.querySelectorAll('.input-categoria').forEach((input) => {
    input.addEventListener('input', (e) => {
      menuActual.carta[e.target.dataset.cat].categoria = e.target.value;
    });
  });
  cont.querySelectorAll('.input-categoria-nota').forEach((input) => {
    input.addEventListener('input', (e) => {
      menuActual.carta[e.target.dataset.cat].nota = e.target.value;
    });
  });
  activarArrastre(cont, '.cat-card', '.asa-arrastre-cat', (origen, destino) => {
    const [cat] = menuActual.carta.splice(origen, 1);
    menuActual.carta.splice(destino, 0, cat);
    renderCategorias();
  });
  cont.querySelectorAll('.btn-borrar-cat').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (confirm('¿Eliminar esta categoría entera?')) {
        menuActual.carta.splice(Number(e.target.dataset.cat), 1);
        renderCategorias();
      }
    });
  });
  cont.querySelectorAll('.btn-add-plato').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const ci = Number(e.target.dataset.cat);
      menuActual.carta[ci].platos.push({ id: idNuevo(), nombre: '', descripcion: '', precio: '', alergenos: [], visible: true });
      renderPlatos(ci);
    });
  });
}

// Arrastrar para reordenar (raton en ordenador, mantener pulsado y arrastrar en movil), usando
// Pointer Events para no tener que distinguir raton/tactil. "seleccionAgarre" es el tirador
// dentro de cada tarjeta; "seleccionItem" es la tarjeta arrastrable entera; alSoltar(origen,
// destino) se llama con los indices dentro del contenedor cuando el orden cambia de verdad.
function activarArrastre(contenedor, seleccionItem, seleccionAgarre, alSoltar) {
  let arrastrando = null;
  let indiceOrigen = -1;

  function itemsOrdenados() {
    return Array.from(contenedor.querySelectorAll(seleccionItem));
  }

  function alMover(e) {
    if (!arrastrando) return;
    const y = e.clientY;
    const destino = itemsOrdenados().find((el) => {
      if (el === arrastrando) return false;
      const r = el.getBoundingClientRect();
      return y >= r.top && y <= r.bottom;
    });
    if (destino) {
      const r = destino.getBoundingClientRect();
      const antes = y < r.top + r.height / 2;
      contenedor.insertBefore(arrastrando, antes ? destino : destino.nextSibling);
    }
  }

  function alLevantar() {
    if (!arrastrando) return;
    arrastrando.classList.remove('arrastrando');
    const indiceDestino = itemsOrdenados().indexOf(arrastrando);
    const elemento = arrastrando;
    arrastrando = null;
    document.removeEventListener('pointermove', alMover);
    document.removeEventListener('pointerup', alLevantar);
    if (indiceDestino !== -1 && indiceDestino !== indiceOrigen) alSoltar(indiceOrigen, indiceDestino);
    elemento.classList.remove('arrastrando');
  }

  contenedor.querySelectorAll(seleccionAgarre).forEach((agarre) => {
    agarre.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      arrastrando = agarre.closest(seleccionItem);
      if (!arrastrando) return;
      indiceOrigen = itemsOrdenados().indexOf(arrastrando);
      arrastrando.classList.add('arrastrando');
      document.addEventListener('pointermove', alMover);
      document.addEventListener('pointerup', alLevantar);
    });
  });
}

function renderPlatos(ci) {
  const cont = document.querySelector(`.platos-lista[data-cat="${ci}"]`);
  const cat = menuActual.carta[ci];
  cont.innerHTML = cat.platos.map((p, pi) => `
    <div class="plato-card ${p.visible === false ? 'plato-oculto' : ''}">
      <div class="plato-card-row">
        <span class="asa-arrastre" title="Mantén pulsado y arrastra para reordenar">⠿</span>
        <textarea rows="1" class="campo-auto" placeholder="Nombre del plato" data-ci="${ci}" data-pi="${pi}" data-campo="nombre">${atributo(p.nombre)}</textarea>
        <input type="text" placeholder="Precio" value="${atributo(p.precio)}" data-ci="${ci}" data-pi="${pi}" data-campo="precio" class="campo-precio">
      </div>
      <div class="plato-card-row">
        <textarea rows="1" class="campo-auto" placeholder="Descripción (opcional)" data-ci="${ci}" data-pi="${pi}" data-campo="descripcion">${atributo(p.descripcion)}</textarea>
        <button class="btn-icon btn-visible-toggle" data-ci="${ci}" data-pi="${pi}" title="${p.visible === false ? 'Oculto: pulsa para mostrar' : 'Visible: pulsa para ocultar'}">${p.visible === false ? '🙈' : '👁️'}</button>
        <button class="btn-icon btn-borrar-plato" data-ci="${ci}" data-pi="${pi}" title="Eliminar plato">🗑️</button>
      </div>
      <div class="alergenos-selector">
        ${ALERGENOS.map((a) => `
          <button type="button" class="chip-alergeno ${(p.alergenos || []).includes(a.clave) ? 'activo' : ''}" data-ci="${ci}" data-pi="${pi}" data-alergeno="${a.clave}" title="${a.nombre}">${a.icono}</button>
        `).join('')}
      </div>
    </div>
  `).join('');
  actualizarContadorPlatos(ci);

  cont.querySelectorAll('input, textarea').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { ci, pi, campo } = e.target.dataset;
      const plato = menuActual.carta[ci].platos[pi];
      plato[campo] = e.target.value;
      if (campo === 'nombre' && plato.id) {
        menuActual.menus.forEach((m) => m.secciones.forEach((sec) => sec.platos.forEach((linea) => {
          if (linea.ref === plato.id) linea.nombre = e.target.value;
        })));
      }
    });
  });
  cont.querySelectorAll('textarea.campo-auto').forEach((ta) => {
    autoRedimensionar(ta);
    ta.addEventListener('input', () => autoRedimensionar(ta));
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  });
  activarArrastre(cont, '.plato-card', '.asa-arrastre', (origen, destino) => {
    const [plato] = menuActual.carta[ci].platos.splice(origen, 1);
    menuActual.carta[ci].platos.splice(destino, 0, plato);
    renderPlatos(ci);
  });
  cont.querySelectorAll('.btn-visible-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, pi } = e.target.dataset;
      const plato = menuActual.carta[ci].platos[pi];
      plato.visible = plato.visible === false;
      renderPlatos(Number(ci));
    });
  });
  cont.querySelectorAll('.btn-borrar-plato').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, pi } = e.target.dataset;
      menuActual.carta[ci].platos.splice(Number(pi), 1);
      renderPlatos(Number(ci));
    });
  });
  cont.querySelectorAll('.chip-alergeno').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      const { ci, pi, alergeno } = e.target.dataset;
      const plato = menuActual.carta[ci].platos[pi];
      if (!Array.isArray(plato.alergenos)) plato.alergenos = [];
      const idx = plato.alergenos.indexOf(alergeno);
      if (idx >= 0) plato.alergenos.splice(idx, 1);
      else plato.alergenos.push(alergeno);
      e.target.classList.toggle('activo');
    });
  });
}

document.getElementById('btn-add-categoria').addEventListener('click', () => {
  const nueva = { categoria: 'Nueva categoría', platos: [] };
  menuActual.carta.push(nueva);
  categoriasAbiertas.add(nueva);
  renderCategorias();
});

document.getElementById('btn-guardar-carta').addEventListener('click', () => guardarMenu('guardar-mensaje-carta'));
document.getElementById('btn-guardar-menus').addEventListener('click', () => guardarMenu('guardar-mensaje-menus'));
document.getElementById('btn-guardar-vinos').addEventListener('click', () => guardarMenu('guardar-mensaje-vinos'));

// ---------- Vinos ----------
// Familias y denominaciones desplegadas en el panel. Se guardan por objeto (no por indice) para
// que sigan igual al reordenar o borrar, y fuera de menuActual para no guardarse en la carta.
const vinosCategoriasAbiertas = new WeakSet();
const vinosGruposAbiertos = new WeakSet();

function textoContadorVinos(n) {
  return n === 1 ? '1 vino' : `${n} vinos`;
}

function actualizarContadoresVinos(ci, gi) {
  const cat = menuActual.vinos[ci];
  if (!cat) return;
  const catEl = document.querySelector(`#lista-vinos-categorias .cat-card[data-ci="${ci}"]`);
  if (catEl) {
    const total = cat.grupos.reduce((s, g) => s + g.vinos.length, 0);
    catEl.querySelector(':scope > .cat-card-header > .cat-contador').textContent = textoContadorVinos(total);
  }
  if (gi !== undefined && cat.grupos[gi]) {
    const gEl = document.querySelector(`#lista-vinos-categorias .seccion-edit[data-ci="${ci}"][data-gi="${gi}"]`);
    if (gEl) gEl.querySelector('.seccion-edit-header .cat-contador').textContent = textoContadorVinos(cat.grupos[gi].vinos.length);
  }
}

function aplicarEstadoGrupoVinos(grupoEl, abierto) {
  grupoEl.classList.toggle('grupo-abierto', abierto);
  grupoEl.querySelector('.seccion-cuerpo').hidden = !abierto;
  const toggle = grupoEl.querySelector('.btn-toggle-cat');
  toggle.setAttribute('aria-expanded', String(abierto));
  toggle.title = abierto ? 'Cerrar denominación' : 'Abrir denominación';
}

// Pinchar en la cabecera abre lo que esta cerrado. Con lo abierto, el nombre se puede editar sin
// que se cierre; se cierra con la flecha o pinchando en un hueco libre de la cabecera.
function alPincharCabeceraDesplegable(e, abierto, ignorar, nombreInput) {
  if (e.target.closest(ignorar)) return null;
  if (abierto && e.target.closest(nombreInput)) return null;
  return !abierto;
}

function renderVinosCategorias() {
  const cont = document.getElementById('lista-vinos-categorias');
  cont.innerHTML = menuActual.vinos.map((cat, ci) => `
    <div class="cat-card" data-ci="${ci}">
      <div class="cat-card-header">
        <button type="button" class="btn-toggle-cat" aria-expanded="false"><span class="cat-flecha">▸</span></button>
        <input type="text" value="${atributo(cat.categoria)}" data-ci="${ci}" class="input-vinos-categoria">
        <span class="cat-contador"></span>
        <button class="btn-icon btn-borrar-vinos-cat" data-ci="${ci}" title="Eliminar apartado">🗑️</button>
      </div>
      <div class="cat-card-cuerpo" hidden>
        <div class="vinos-grupos-lista" data-ci="${ci}"></div>
        <button class="btn-add-linea btn-add-grupo" data-ci="${ci}">+ Añadir denominación de origen</button>
      </div>
    </div>
  `).join('');

  menuActual.vinos.forEach((cat, ci) => {
    renderVinosGrupos(ci);
    const catEl = cont.querySelector(`.cat-card[data-ci="${ci}"]`);
    aplicarEstadoCategoria(catEl, vinosCategoriasAbiertas.has(cat));
    catEl.querySelector(':scope > .cat-card-header').addEventListener('click', (e) => {
      const abierta = vinosCategoriasAbiertas.has(cat);
      const nuevo = alPincharCabeceraDesplegable(e, abierta, '.btn-borrar-vinos-cat', '.input-vinos-categoria');
      if (nuevo === null) return;
      if (nuevo) vinosCategoriasAbiertas.add(cat); else vinosCategoriasAbiertas.delete(cat);
      aplicarEstadoCategoria(catEl, nuevo);
    });
  });

  cont.querySelectorAll('.input-vinos-categoria').forEach((input) => {
    input.addEventListener('input', (e) => {
      menuActual.vinos[e.target.dataset.ci].categoria = e.target.value;
    });
  });
  cont.querySelectorAll('.btn-borrar-vinos-cat').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (confirm('¿Eliminar este apartado de vinos entero?')) {
        menuActual.vinos.splice(Number(e.target.dataset.ci), 1);
        renderVinosCategorias();
      }
    });
  });
  cont.querySelectorAll('.btn-add-grupo').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const ci = Number(e.target.dataset.ci);
      const nuevoGrupo = { denominacion: '', vinos: [{ nombre: '', precioCopa: '', precioBotella: '', descripcion: '', visible: true }] };
      menuActual.vinos[ci].grupos.push(nuevoGrupo);
      vinosGruposAbiertos.add(nuevoGrupo);
      renderVinosGrupos(ci);
    });
  });
}

function renderVinosGrupos(ci) {
  const cont = document.querySelector(`.vinos-grupos-lista[data-ci="${ci}"]`);
  const cat = menuActual.vinos[ci];
  cont.innerHTML = cat.grupos.map((g, gi) => `
    <div class="seccion-edit" data-ci="${ci}" data-gi="${gi}">
      <div class="seccion-edit-header">
        <span class="asa-arrastre-grupo" title="Mantén pulsado y arrastra para reordenar toda la denominación">⠿</span>
        <button type="button" class="btn-toggle-cat" aria-expanded="false"><span class="cat-flecha">▸</span></button>
        <input type="text" placeholder="Denominación de origen (ej. D.O. Rioja)" value="${atributo(g.denominacion)}" data-ci="${ci}" data-gi="${gi}" class="input-vinos-denominacion">
        <span class="cat-contador"></span>
        <button class="btn-icon btn-borrar-grupo" data-ci="${ci}" data-gi="${gi}" title="Eliminar denominación">🗑️</button>
      </div>
      <div class="seccion-cuerpo" hidden>
        <div class="vinos-lista" data-ci="${ci}" data-gi="${gi}"></div>
        <button class="btn-add-linea btn-add-vino" data-ci="${ci}" data-gi="${gi}">+ Añadir vino</button>
      </div>
    </div>
  `).join('');

  cat.grupos.forEach((g, gi) => {
    renderVinosLista(ci, gi);
    const grupoEl = cont.querySelector(`.seccion-edit[data-gi="${gi}"]`);
    aplicarEstadoGrupoVinos(grupoEl, vinosGruposAbiertos.has(g));
    grupoEl.querySelector('.seccion-edit-header').addEventListener('click', (e) => {
      const abierto = vinosGruposAbiertos.has(g);
      const nuevo = alPincharCabeceraDesplegable(e, abierto, '.asa-arrastre-grupo, .btn-borrar-grupo', '.input-vinos-denominacion');
      if (nuevo === null) return;
      if (nuevo) vinosGruposAbiertos.add(g); else vinosGruposAbiertos.delete(g);
      aplicarEstadoGrupoVinos(grupoEl, nuevo);
    });
  });
  actualizarContadoresVinos(ci);

  cont.querySelectorAll('.input-vinos-denominacion').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { ci, gi } = e.target.dataset;
      menuActual.vinos[ci].grupos[gi].denominacion = e.target.value;
    });
  });
  activarArrastre(cont, '.seccion-edit', '.asa-arrastre-grupo', (origen, destino) => {
    const [grupo] = menuActual.vinos[ci].grupos.splice(origen, 1);
    menuActual.vinos[ci].grupos.splice(destino, 0, grupo);
    renderVinosGrupos(ci);
  });
  cont.querySelectorAll('.btn-borrar-grupo').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, gi } = e.target.dataset;
      menuActual.vinos[ci].grupos.splice(Number(gi), 1);
      renderVinosGrupos(Number(ci));
    });
  });
  cont.querySelectorAll('.btn-add-vino').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, gi } = e.target.dataset;
      menuActual.vinos[ci].grupos[gi].vinos.push({ nombre: '', precioCopa: '', precioBotella: '', descripcion: '', visible: true });
      renderVinosLista(Number(ci), Number(gi));
    });
  });
}

function renderVinosLista(ci, gi) {
  const cont = document.querySelector(`.vinos-lista[data-ci="${ci}"][data-gi="${gi}"]`);
  const vinos = menuActual.vinos[ci].grupos[gi].vinos;
  cont.innerHTML = vinos.map((v, vi) => `
    <div class="plato-card ${v.visible === false ? 'plato-oculto' : ''}">
      <div class="plato-card-row">
        <span class="asa-arrastre" title="Mantén pulsado y arrastra para reordenar">⠿</span>
        <input type="text" placeholder="Nombre del vino" value="${atributo(v.nombre)}" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" data-campo="nombre">
      </div>
      <div class="plato-card-row">
        <input type="text" placeholder="Precio copa" value="${atributo(v.precioCopa)}" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" data-campo="precioCopa" class="campo-precio">
        <input type="text" placeholder="Precio botella" value="${atributo(v.precioBotella)}" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" data-campo="precioBotella" class="campo-precio">
      </div>
      <div class="plato-card-row">
        <input type="text" placeholder="Descripción (bodega, añada, uva...)" value="${atributo(v.descripcion)}" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" data-campo="descripcion">
        <button class="btn-icon btn-vino-visible-toggle" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" title="${v.visible === false ? 'Oculto: pulsa para mostrar' : 'Visible: pulsa para ocultar'}">${v.visible === false ? '🙈' : '👁️'}</button>
        <button class="btn-icon btn-borrar-vino" data-ci="${ci}" data-gi="${gi}" data-vi="${vi}" title="Eliminar vino">🗑️</button>
      </div>
    </div>
  `).join('');
  actualizarContadoresVinos(ci, gi);

  cont.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { ci, gi, vi, campo } = e.target.dataset;
      menuActual.vinos[ci].grupos[gi].vinos[vi][campo] = e.target.value;
    });
  });
  activarArrastre(cont, '.plato-card', '.asa-arrastre', (origen, destino) => {
    const [vino] = menuActual.vinos[ci].grupos[gi].vinos.splice(origen, 1);
    menuActual.vinos[ci].grupos[gi].vinos.splice(destino, 0, vino);
    renderVinosLista(ci, gi);
  });
  cont.querySelectorAll('.btn-vino-visible-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, gi, vi } = e.target.dataset;
      const vino = menuActual.vinos[ci].grupos[gi].vinos[vi];
      vino.visible = vino.visible === false;
      renderVinosLista(Number(ci), Number(gi));
    });
  });
  cont.querySelectorAll('.btn-borrar-vino').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { ci, gi, vi } = e.target.dataset;
      menuActual.vinos[ci].grupos[gi].vinos.splice(Number(vi), 1);
      renderVinosLista(Number(ci), Number(gi));
    });
  });
}

document.getElementById('btn-add-vinos-categoria').addEventListener('click', () => {
  const nueva = { categoria: 'Nuevo apartado', grupos: [] };
  menuActual.vinos.push(nueva);
  vinosCategoriasAbiertas.add(nueva);
  renderVinosCategorias();
});

// ---------- Menús cerrados (Menú Chulilla, Menú Brasa...) ----------
function renderMenus() {
  const cont = document.getElementById('lista-menus');
  const sueltas = menuActual.menus.reduce((n, m) => n + m.secciones.reduce((k, sec) => k + sec.platos.filter((l) => l.nombre.trim() && !platoDeCarta(l.ref)).length, 0), 0);
  const resumen = sueltas
    ? `<p class="admin-hint menus-resumen">✍ Hay <strong>${sueltas}</strong> ${sueltas === 1 ? 'plato' : 'platos'} de los menús escritos a mano que no están en la carta. Esos no se ocultan solos. Para enlazar uno, toca su nombre y elígelo de la lista de la carta.</p>`
    : '<p class="admin-hint menus-resumen">🔗 Todos los platos de los menús salen de la carta: si ocultas un plato en la carta, desaparece solo del menú.</p>';
  cont.innerHTML = resumen + menuActual.menus.map((menu, mi) => `
    <div class="menu-edit-card" data-menu="${mi}">
      <div class="menu-edit-header">
        <input type="text" value="${atributo(menu.nombre)}" data-mi="${mi}" data-campo="nombre" class="input-menu-campo">
        <button class="btn-icon btn-borrar-menu" data-mi="${mi}" title="Eliminar menú">🗑️</button>
      </div>
      <label>Precio</label>
      <input type="text" value="${atributo(menu.precio)}" data-mi="${mi}" data-campo="precio" class="input-menu-campo">
      <label>Condiciones (letra pequeña)</label>
      <input type="text" value="${atributo(menu.condiciones)}" data-mi="${mi}" data-campo="condiciones" class="input-menu-campo">
      <div class="secciones-lista" data-mi="${mi}"></div>
      <button class="btn-add-linea btn-add-seccion" data-mi="${mi}">+ Añadir apartado (ej. "Postres")</button>
    </div>
  `).join('');

  menuActual.menus.forEach((menu, mi) => renderSecciones(mi));

  cont.querySelectorAll('.input-menu-campo').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { mi, campo } = e.target.dataset;
      menuActual.menus[mi][campo] = e.target.value;
    });
  });
  cont.querySelectorAll('.btn-borrar-menu').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (confirm('¿Eliminar este menú entero?')) {
        menuActual.menus.splice(Number(e.target.dataset.mi), 1);
        renderMenus();
      }
    });
  });
  cont.querySelectorAll('.btn-add-seccion').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const mi = Number(e.target.dataset.mi);
      menuActual.menus[mi].secciones.push({ titulo: '', platos: [{ nombre: '', descripcion: '', visible: true }] });
      renderSecciones(mi);
    });
  });
}

function renderSecciones(mi) {
  const cont = document.querySelector(`.secciones-lista[data-mi="${mi}"]`);
  const menu = menuActual.menus[mi];
  cont.innerHTML = menu.secciones.map((sec, si) => `
    <div class="seccion-edit">
      <div class="seccion-edit-header">
        <input type="text" placeholder="Título del apartado" value="${atributo(sec.titulo)}" data-mi="${mi}" data-si="${si}" class="input-seccion-titulo">
        <button class="btn-icon btn-borrar-seccion" data-mi="${mi}" data-si="${si}" title="Eliminar apartado">🗑️</button>
      </div>
      <div class="platos-linea-lista" data-mi="${mi}" data-si="${si}"></div>
      <button class="btn-add-linea btn-add-plato-linea" data-mi="${mi}" data-si="${si}">+ Añadir línea</button>
    </div>
  `).join('');

  menu.secciones.forEach((sec, si) => renderPlatosLinea(mi, si));

  cont.querySelectorAll('.input-seccion-titulo').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { mi, si } = e.target.dataset;
      menuActual.menus[mi].secciones[si].titulo = e.target.value;
    });
  });
  cont.querySelectorAll('.btn-borrar-seccion').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { mi, si } = e.target.dataset;
      menuActual.menus[mi].secciones.splice(Number(si), 1);
      renderSecciones(Number(mi));
    });
  });
  cont.querySelectorAll('.btn-add-plato-linea').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { mi, si } = e.target.dataset;
      menuActual.menus[mi].secciones[si].platos.push({ nombre: '', descripcion: '', visible: true });
      renderPlatosLinea(Number(mi), Number(si));
      const entradas = document.querySelectorAll(`.platos-linea-lista[data-mi="${mi}"][data-si="${si}"] .input-nombre-linea`);
      if (entradas.length) entradas[entradas.length - 1].focus();
    });
  });
}

// ----- Platos de la carta como fuente de los menús -----
function normalizar(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function idNuevo() {
  return Array.from(crypto.getRandomValues(new Uint8Array(5))).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function platoDeCarta(id) {
  if (!id) return null;
  for (const cat of menuActual.carta) {
    const plato = cat.platos.find((x) => x.id === id);
    if (plato) return { plato, categoria: cat.categoria };
  }
  return null;
}

function platosDeLaCarta() {
  return menuActual.carta.flatMap((cat) => cat.platos
    .filter((plato) => plato.id && plato.nombre.trim())
    .map((plato) => ({ plato, categoria: cat.categoria, visible: plato.visible !== false })));
}

// Qué categorías de la carta se ofrecen primero según el apartado del menú. Para los principales
// (y cualquier otro apartado) se ofrece toda la carta.
function ambitoApartado(titulo) {
  const t = normalizar(titulo);
  if (/compartir|entrante|aperitivo/.test(t)) return /^(entrantes|con un par)/;
  if (/postre/.test(t)) return /postre/;
  return null;
}

function estadoLinea(linea) {
  if (!linea.nombre.trim()) return { clase: 'vacia', texto: '' };
  if (linea.ref) {
    const c = platoDeCarta(linea.ref);
    if (!c) return { clase: 'aviso', texto: '⚠ Ya no está en la carta: no aparece en el menú' };
    if (c.plato.visible === false) return { clase: 'aviso', texto: '⚠ Está oculto en la carta: no aparece en el menú hasta que lo actives' };
    return { clase: 'ok', texto: '🔗 De la carta · ' + c.categoria };
  }
  return { clase: 'suelta', texto: '✍ Escrito a mano · no está en la carta' };
}

function pintarEstadoLinea(lineaEl, linea) {
  const caja = lineaEl.querySelector('.linea-estado');
  const e = estadoLinea(linea);
  caja.className = 'linea-estado linea-estado-' + e.clase;
  caja.innerHTML = e.texto ? `<span>${atributo(e.texto)}</span>${linea.ref ? ' <button type="button" class="linea-desvincular">Desvincular</button>' : ''}` : '';
}

function renderPlatosLinea(mi, si) {
  const cont = document.querySelector(`.platos-linea-lista[data-mi="${mi}"][data-si="${si}"]`);
  const platos = menuActual.menus[mi].secciones[si].platos;
  cont.innerHTML = platos.map((p, pi) => `
    <div class="plato-linea ${p.visible === false ? 'plato-oculto' : ''}" data-pi="${pi}">
      <span class="asa-arrastre" title="Mantén pulsado y arrastra para reordenar">⠿</span>
      <div class="plato-linea-campos">
        <div class="linea-nombre-wrap">
          <input type="text" value="${atributo(p.nombre)}" data-mi="${mi}" data-si="${si}" data-pi="${pi}" data-campo="nombre" class="input-nombre-linea" placeholder="Escribe para buscar en la carta…" autocomplete="off">
          <div class="sugerencias" hidden></div>
        </div>
        <input type="text" value="${atributo(p.descripcion)}" data-mi="${mi}" data-si="${si}" data-pi="${pi}" data-campo="descripcion" placeholder="Descripción (opcional)" class="input-descripcion-linea">
        <div class="linea-estado"></div>
      </div>
      <button class="btn-icon btn-visible-toggle-linea" data-mi="${mi}" data-si="${si}" data-pi="${pi}" title="${p.visible === false ? 'Oculto: pulsa para mostrar' : 'Visible: pulsa para ocultar'}">${p.visible === false ? '🙈' : '👁️'}</button>
      <button class="btn-icon btn-borrar-linea" data-mi="${mi}" data-si="${si}" data-pi="${pi}">🗑️</button>
    </div>
  `).join('');

  cont.querySelectorAll('.plato-linea').forEach((lineaEl) => {
    const pi = Number(lineaEl.dataset.pi);
    const linea = platos[pi];
    pintarEstadoLinea(lineaEl, linea);

    const entradaDescripcion = lineaEl.querySelector('.input-descripcion-linea');
    entradaDescripcion.addEventListener('input', (e) => { linea.descripcion = e.target.value; });

    const entradaNombre = lineaEl.querySelector('.input-nombre-linea');
    activarBuscadorPlato(entradaNombre, lineaEl, linea, mi, si);

    lineaEl.querySelector('.linea-estado').addEventListener('click', (e) => {
      if (!e.target.classList.contains('linea-desvincular')) return;
      delete linea.ref;
      linea.sinEnlace = true;
      pintarEstadoLinea(lineaEl, linea);
    });
  });

  activarArrastre(cont, '.plato-linea', '.asa-arrastre', (origen, destino) => {
    const [plato] = menuActual.menus[mi].secciones[si].platos.splice(origen, 1);
    menuActual.menus[mi].secciones[si].platos.splice(destino, 0, plato);
    renderPlatosLinea(mi, si);
  });
  cont.querySelectorAll('.btn-visible-toggle-linea').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { mi, si, pi } = e.currentTarget.dataset;
      const plato = menuActual.menus[mi].secciones[si].platos[pi];
      plato.visible = plato.visible === false;
      renderPlatosLinea(Number(mi), Number(si));
    });
  });
  cont.querySelectorAll('.btn-borrar-linea').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const { mi, si, pi } = e.currentTarget.dataset;
      menuActual.menus[mi].secciones[si].platos.splice(Number(pi), 1);
      renderPlatosLinea(Number(mi), Number(si));
    });
  });
}

// Buscador de platos: al pulsar en el nombre salen los de la carta (primero los del apartado) y
// al escribir se busca en TODA la carta. Elegir uno enlaza la línea con ese plato.
function activarBuscadorPlato(entrada, lineaEl, linea, mi, si) {
  const caja = lineaEl.querySelector('.sugerencias');
  let opciones = [];
  let activa = -1;
  let escribiendo = false; // solo se filtra por el texto cuando la persona ha empezado a escribir

  function usadosEnEsteMenu() {
    const usados = new Set();
    menuActual.menus[mi].secciones.forEach((sec) => sec.platos.forEach((l) => { if (l.ref) usados.add(l.ref); }));
    return usados;
  }

  function calcular() {
    const titulo = menuActual.menus[mi].secciones[si].titulo;
    const ambito = ambitoApartado(titulo);
    const enAmbito = (x) => !ambito || ambito.test(normalizar(x.categoria));
    const palabras = normalizar(entrada.value).split(' ').filter(Boolean);
    let lista = platosDeLaCarta().filter((x) => x.visible);
    const buscando = escribiendo && palabras.length > 0;
    if (buscando) {
      lista = lista.filter((x) => palabras.every((w) => normalizar(x.plato.nombre).includes(w) || normalizar(x.categoria).includes(w)));
    } else if (ambito) {
      lista = lista.filter(enAmbito);
    }
    // En el apartado primero; el resto de la carta después
    const grupos = [];
    const poner = (titulo, items) => { if (items.length) grupos.push({ titulo, items }); };
    if (ambito && buscando) {
      poner('En este apartado', lista.filter(enAmbito));
      const resto = lista.filter((x) => !enAmbito(x));
      const porCat = new Map();
      resto.forEach((x) => { if (!porCat.has(x.categoria)) porCat.set(x.categoria, []); porCat.get(x.categoria).push(x); });
      porCat.forEach((items, cat) => poner('Más opciones · ' + cat, items));
    } else {
      const porCat = new Map();
      lista.forEach((x) => { if (!porCat.has(x.categoria)) porCat.set(x.categoria, []); porCat.get(x.categoria).push(x); });
      porCat.forEach((items, cat) => poner(cat, items));
    }
    opciones = grupos.flatMap((g) => g.items).slice(0, 60);
    return { grupos, buscando };
  }

  function pintar() {
    const { grupos, buscando } = calcular();
    const usados = usadosEnEsteMenu();
    if (!opciones.length) {
      caja.innerHTML = buscando
        ? '<div class="sug-vacio">No hay ningún plato así en la carta. Si lo dejas, se guarda escrito a mano.</div>'
        : '<div class="sug-vacio">No hay platos en la carta para este apartado.</div>';
      caja.hidden = false;
      return;
    }
    let indice = 0;
    caja.innerHTML = grupos.map((g) => `
      <div class="sug-grupo">${atributo(g.titulo)}</div>
      ${g.items.map((x) => {
        if (indice >= 60) return '';
        const html = `<button type="button" class="sug-item${indice === activa ? ' sug-activa' : ''}" data-i="${indice}">
          <span class="sug-nombre">${atributo(x.plato.nombre)}</span>
          <span class="sug-extra">${usados.has(x.plato.id) ? '✓ ya está en este menú' : atributo(x.plato.precio || '')}</span>
        </button>`;
        indice++;
        return html;
      }).join('')}
    `).join('');
    caja.hidden = false;
  }

  function cerrar() { caja.hidden = true; activa = -1; }

  function elegir(i) {
    const x = opciones[i];
    if (!x) return;
    linea.ref = x.plato.id;
    linea.nombre = x.plato.nombre;
    delete linea.sinEnlace;
    if (!linea.descripcion) linea.descripcion = x.plato.descripcion || '';
    renderPlatosLinea(mi, si);
  }

  entrada.addEventListener('focus', () => { escribiendo = false; activa = -1; pintar(); });
  entrada.addEventListener('input', () => {
    escribiendo = true;
    linea.nombre = entrada.value;
    // Si el texto ya no es el del plato enlazado, la línea pasa a ser a mano (o se enlaza sola
    // si el texto coincide exactamente con otro plato de la carta).
    const enlazado = linea.ref ? platoDeCarta(linea.ref) : null;
    if (enlazado && normalizar(enlazado.plato.nombre) !== normalizar(entrada.value)) delete linea.ref;
    if (!linea.ref && !linea.sinEnlace) {
      const igual = platosDeLaCarta().find((x) => normalizar(x.plato.nombre) === normalizar(entrada.value));
      if (igual) linea.ref = igual.plato.id;
    }
    pintarEstadoLinea(lineaEl, linea);
    activa = -1;
    pintar();
  });
  entrada.addEventListener('blur', () => setTimeout(cerrar, 180));
  entrada.addEventListener('keydown', (e) => {
    if (caja.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { pintar(); return; }
    if (e.key === 'Escape') { cerrar(); return; }
    if (!opciones.length || caja.hidden) return;
    if (e.key === 'ArrowDown') { activa = Math.min(activa + 1, opciones.length - 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { activa = Math.max(activa - 1, 0); e.preventDefault(); }
    else if (e.key === 'Enter' && activa >= 0) { e.preventDefault(); elegir(activa); return; }
    else return;
    pintar();
    const marcada = caja.querySelector('.sug-activa');
    if (marcada) marcada.scrollIntoView({ block: 'nearest' });
  });
  caja.addEventListener('mousedown', (e) => e.preventDefault());
  caja.addEventListener('click', (e) => {
    const boton = e.target.closest('.sug-item');
    if (boton) elegir(Number(boton.dataset.i));
  });
}

document.getElementById('btn-add-menu').addEventListener('click', () => {
  menuActual.menus.push({
    nombre: 'Nuevo menú',
    precio: '',
    condiciones: '',
    secciones: [{ titulo: 'Platos', platos: [{ nombre: '', descripcion: '', visible: true }] }],
  });
  renderMenus();
});

// ---------- Mesas y turnos ----------
async function cargarConfigAdmin() {
  const res = await fetch('/api/config', { headers: { 'x-admin-token': token } });
  configActual = await res.json();
  renderConfig();
}

function renderConfig() {
  document.getElementById('input-turno-minutos').value = configActual.turnoMinutos;
  renderMesas();
  renderFranjas();
}

document.getElementById('input-turno-minutos').addEventListener('input', (e) => {
  configActual.turnoMinutos = Number(e.target.value) || 0;
});

function renderMesas() {
  const cont = document.getElementById('lista-mesas');
  cont.innerHTML = configActual.mesas.map((mesa, mi) => `
    <div class="mesa-card">
      <div class="mesa-card-row">
        <input type="text" placeholder="Nombre" value="${atributo(mesa.nombre)}" data-mi="${mi}" data-campo="nombre" class="mesa-nombre">
        <input type="text" placeholder="Zona (Interior/Terraza)" value="${atributo(mesa.zona || '')}" data-mi="${mi}" data-campo="zona" class="mesa-zona">
        <button class="btn-icon btn-borrar-mesa" data-mi="${mi}" title="Eliminar mesa">🗑️</button>
      </div>
      <div class="mesa-card-row">
        <label class="mesa-campo-label">Plazas
          <input type="number" min="1" placeholder="Plazas" value="${atributo(mesa.capacidad)}" data-mi="${mi}" data-campo="capacidad" class="mesa-capacidad">
        </label>
        <label class="mesa-campo-label">Mínimo personas
          <input type="number" min="1" placeholder="Mínimo" value="${atributo(mesa.minimo ?? 1)}" data-mi="${mi}" data-campo="minimo" class="mesa-capacidad">
        </label>
      </div>
      <div class="mesa-card-row">
        <label class="mesa-campo-label mesa-campo-label-ancho">Grupo combinable (solo se juntan mesas del mismo grupo)
          <input type="text" placeholder="ej. int-estandar" value="${atributo(mesa.grupoCombinable || '')}" data-mi="${mi}" data-campo="grupoCombinable">
        </label>
      </div>
    </div>
  `).join('');

  cont.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { mi, campo } = e.target.dataset;
      const valor = campo === 'capacidad' || campo === 'minimo' ? Number(e.target.value) || 0 : e.target.value;
      configActual.mesas[mi][campo] = valor;
    });
  });
  cont.querySelectorAll('.btn-borrar-mesa').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (confirm('¿Eliminar esta mesa?')) {
        configActual.mesas.splice(Number(e.target.dataset.mi), 1);
        renderMesas();
      }
    });
  });
}

document.getElementById('btn-add-mesa').addEventListener('click', () => {
  configActual.mesas.push({ id: 'm' + Date.now(), nombre: 'Nueva mesa', zona: '', capacidad: 4, minimo: 1, grupoCombinable: '' });
  renderMesas();
});

const DIAS_SEMANA = [
  { valor: 1, letra: 'L' },
  { valor: 2, letra: 'M' },
  { valor: 3, letra: 'X' },
  { valor: 4, letra: 'J' },
  { valor: 5, letra: 'V' },
  { valor: 6, letra: 'S' },
  { valor: 7, letra: 'D' },
];

function renderFranjas() {
  const cont = document.getElementById('lista-franjas');
  cont.innerHTML = configActual.franjas.map((franja, fi) => {
    const dias = Array.isArray(franja.dias) ? franja.dias : [1, 2, 3, 4, 5, 6, 7];
    return `
    <div class="franja-card">
      <div class="franja-card-row">
        <input type="text" placeholder="Nombre (ej. Comida)" value="${atributo(franja.nombre)}" data-fi="${fi}" data-campo="nombre" class="franja-nombre">
        <button class="btn-icon btn-borrar-franja" data-fi="${fi}" title="Eliminar turno">🗑️</button>
      </div>
      <div class="franja-card-row">
        <input type="time" value="${atributo(franja.inicio)}" data-fi="${fi}" data-campo="inicio" class="franja-hora">
        <input type="time" value="${atributo(franja.fin)}" data-fi="${fi}" data-campo="fin" class="franja-hora">
        <input type="number" min="1" placeholder="Aforo máx." value="${atributo(franja.capacidadMaxima)}" data-fi="${fi}" data-campo="capacidadMaxima" class="franja-capacidad">
      </div>
      <div class="franja-dias-row">
        ${DIAS_SEMANA.map((d) => `
          <button type="button" class="dia-toggle ${dias.includes(d.valor) ? 'dia-activo' : ''}" data-fi="${fi}" data-dia="${d.valor}">${d.letra}</button>
        `).join('')}
      </div>
    </div>
  `;
  }).join('');

  cont.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const { fi, campo } = e.target.dataset;
      const valor = campo === 'capacidadMaxima' ? Number(e.target.value) || 0 : e.target.value;
      configActual.franjas[fi][campo] = valor;
    });
  });
  cont.querySelectorAll('.btn-borrar-franja').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (confirm('¿Eliminar este turno?')) {
        configActual.franjas.splice(Number(e.target.dataset.fi), 1);
        renderFranjas();
      }
    });
  });
  cont.querySelectorAll('.dia-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const fi = Number(e.target.dataset.fi);
      const dia = Number(e.target.dataset.dia);
      const franja = configActual.franjas[fi];
      const dias = Array.isArray(franja.dias) ? franja.dias : [1, 2, 3, 4, 5, 6, 7];
      franja.dias = dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort();
      renderFranjas();
    });
  });
}

document.getElementById('btn-add-franja').addEventListener('click', () => {
  configActual.franjas.push({
    id: 'f' + Date.now(),
    nombre: 'Nuevo turno',
    inicio: '13:00',
    fin: '14:00',
    capacidadMaxima: 8,
    dias: [1, 2, 3, 4, 5, 6, 7],
  });
  renderFranjas();
});

document.getElementById('btn-guardar-config').addEventListener('click', async () => {
  const msg = document.getElementById('guardar-mensaje-config');
  msg.textContent = 'Guardando...';
  try {
    const res = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify(configActual),
    });
    if (!res.ok) throw new Error('fallo');
    msg.textContent = '✅ Guardado. Los próximos turnos ya usan esta configuración.';
    setTimeout(() => (msg.textContent = ''), 4000);
  } catch (err) {
    msg.textContent = '❌ No se ha podido guardar. Comprueba tu conexión.';
  }
});

// ---------- Alta manual de reservas por teléfono ----------
const btnToggleNuevaReserva = document.getElementById('btn-toggle-nueva-reserva');
const formNuevaReserva = document.getElementById('form-nueva-reserva');
const adminRFecha = document.getElementById('admin-r-fecha');
const adminRTurno = document.getElementById('admin-r-turno');

btnToggleNuevaReserva.addEventListener('click', () => {
  formNuevaReserva.hidden = !formNuevaReserva.hidden;
  if (!formNuevaReserva.hidden && !adminRFecha.value) {
    adminRFecha.value = new Date().toISOString().slice(0, 10);
    cargarTurnosAdmin();
  }
});

adminRFecha.addEventListener('change', cargarTurnosAdmin);

async function cargarTurnosAdmin() {
  const fecha = adminRFecha.value;
  if (!fecha) {
    adminRTurno.innerHTML = '<option value="">Elige antes la fecha</option>';
    return;
  }
  adminRTurno.innerHTML = '<option value="">Cargando turnos...</option>';
  try {
    const res = await fetch(`/api/disponibilidad?fecha=${encodeURIComponent(fecha)}`);
    const data = await res.json();
    if (!data.franjas.length) {
      adminRTurno.innerHTML = '<option value="">Ese día no hay turnos configurados</option>';
      return;
    }
    adminRTurno.innerHTML =
      '<option value="">Elige un turno</option>' +
      data.franjas.map((f) => `<option value="${f.id}">${atributo(f.nombre)} · ${atributo(f.inicio)}–${atributo(f.fin)} (${f.ocupadas}/${f.capacidadMaxima} ocupadas)</option>`).join('');
  } catch (err) {
    adminRTurno.innerHTML = '<option value="">No se han podido cargar los turnos</option>';
  }
}

formNuevaReserva.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-guardar-nueva-reserva');
  const msg = document.getElementById('nueva-reserva-mensaje');
  btn.disabled = true;
  msg.textContent = '';
  msg.className = 'guardar-mensaje';

  const datos = {
    nombre: document.getElementById('admin-r-nombre').value,
    telefono: document.getElementById('admin-r-telefono').value,
    email: document.getElementById('admin-r-email').value,
    fecha: adminRFecha.value,
    franjaId: adminRTurno.value,
    personas: document.getElementById('admin-r-personas').value,
    zona: document.getElementById('admin-r-zona').value,
    comentarios: document.getElementById('admin-r-comentarios').value,
  };

  try {
    const res = await fetch('/api/admin/reservas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify(datos),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Error al guardar la reserva');

    msg.textContent = `✅ Reserva guardada (mesa: ${json.mesa}).`;
    msg.classList.add('ok');
    formNuevaReserva.reset();
    adminRTurno.innerHTML = '<option value="">Elige antes la fecha</option>';
    cargarReservas();
    cargarAforo();
  } catch (err) {
    msg.textContent = '❌ ' + (err.message || 'No se ha podido guardar.');
    msg.classList.add('error');
  } finally {
    btn.disabled = false;
  }
});

// ---------- Aforo por turno (solo admin) ----------
const inputAforoFecha = document.getElementById('input-aforo-fecha');
inputAforoFecha.value = new Date().toISOString().slice(0, 10);
inputAforoFecha.addEventListener('change', cargarAforo);

async function cargarAforo() {
  const cont = document.getElementById('aforo-resultado');
  const fecha = inputAforoFecha.value;
  if (!fecha) { cont.innerHTML = ''; return; }

  cont.innerHTML = '<p class="cargando">Cargando aforo...</p>';
  try {
    const res = await fetch(`/api/admin/turnos-dia?fecha=${encodeURIComponent(fecha)}`, {
      headers: { 'x-admin-token': token },
    });
    const data = await res.json();

    if (!data.turnos.length) {
      cont.innerHTML = '<p class="cargando">Todavía no habéis configurado ningún turno.</p>';
      return;
    }

    cont.innerHTML = data.turnos.map((f) => {
      let clase = '';
      let estado;
      let titulo;
      if (f.cerrada) {
        clase = 'aforo-cerrado';
        estado = 'Cerrado por el restaurante';
        titulo = 'Haz clic para reabrir este turno ese día';
      } else if (f.abiertaExtra) {
        clase = 'aforo-extra';
        estado = `Abierto excepcionalmente · ${f.ocupadas}/${f.capacidadMaxima} ocupadas`;
        titulo = 'Haz clic para quitar esta apertura excepcional';
      } else if (!f.aplicaNormalmente) {
        clase = 'aforo-inactivo';
        estado = 'Cerrado ese día de la semana';
        titulo = 'Haz clic para abrirlo excepcionalmente ese día';
      } else {
        clase = f.disponibles <= 0 ? 'aforo-lleno' : '';
        estado = `${f.ocupadas}/${f.capacidadMaxima} ocupadas`;
        titulo = 'Haz clic para cerrar este turno ese día';
      }
      return `
      <button type="button" class="aforo-item ${clase}" data-franja-id="${atributo(f.id)}" data-aplica="${f.aplicaNormalmente}" title="${titulo}">
        <strong>${atributo(f.nombre)} ${atributo(f.inicio)}</strong><br>
        ${estado}
      </button>
    `;
    }).join('');

    cont.querySelectorAll('.aforo-item').forEach((btn) => {
      btn.addEventListener('click', () => toggleTurno(btn.dataset.franjaId, btn.dataset.aplica === 'true'));
    });
  } catch (err) {
    cont.innerHTML = '<p class="cargando">No se ha podido cargar el aforo.</p>';
  }
}

async function toggleTurno(franjaId, aplicaNormalmente) {
  const fecha = inputAforoFecha.value;
  const endpoint = aplicaNormalmente ? '/api/admin/cierres/toggle' : '/api/admin/aperturas/toggle';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify({ fecha, franjaId }),
    });
    if (!res.ok) throw new Error();
    await cargarAforo();
  } catch (err) {
    alert('No se ha podido cambiar el estado de ese turno.');
  }
}

// ---------- Reservas ----------
let reservasActuales = [];

async function cargarReservas() {
  const res = await fetch('/api/reservas', { headers: { 'x-admin-token': token } });
  const todas = await res.json();

  // Las reservas de dias ya pasados se quedan guardadas (por si hace falta consultarlas),
  // pero no se muestran aqui para no llenar el panel de reservas que ya no estan por venir.
  const hoy = new Date().toLocaleDateString('sv-SE');
  const reservas = todas.filter((r) => r.fecha >= hoy);
  reservas.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  reservasActuales = reservas;

  renderCalendario();
  if (diaSeleccionadoDetalle) mostrarDetalleDia(diaSeleccionadoDetalle);
}

// Construye la tarjeta de una reserva (se reutiliza tanto en el detalle de un dia del
// calendario como en cualquier otro sitio que necesite listar reservas individuales).
function generarHtmlReservaCard(r) {
  return `
    <div class="reserva-card" data-id="${r.id}">
      <h4>${atributo(r.nombre)} · ${atributo(String(r.personas))}p ${r.creadaPorAdmin ? '📞' : ''}</h4>
      <div class="reserva-detalle">
        🕒 ${atributo(r.franjaNombre || '')} ${atributo(r.hora)}<br>
        🪑 ${atributo(r.mesaNombre || 'sin asignar')}${r.mesaZona ? ' (' + atributo(r.mesaZona) + ')' : ''}<br>
        📞 <a href="tel:${atributo(r.telefono)}">${atributo(r.telefono)}</a>
        ${r.email ? ` · ✉️ ${atributo(r.email)}` : ''}
        ${r.comentarios ? `<br>💬 ${atributo(r.comentarios)}` : ''}
      </div>
      <div class="reserva-acciones">
        <span class="badge badge-${r.estado}">${r.estado}</span>
        <select data-id="${r.id}" class="select-estado">
          <option value="pendiente" ${r.estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
          <option value="confirmada" ${r.estado === 'confirmada' ? 'selected' : ''}>Confirmada</option>
          <option value="cancelada" ${r.estado === 'cancelada' ? 'selected' : ''}>Cancelada</option>
        </select>
        <button class="btn-icon btn-editar-reserva" data-id="${r.id}" title="Editar reserva">✏️</button>
        <button class="btn-icon btn-borrar-reserva" data-id="${r.id}">🗑️</button>
      </div>
    </div>
  `;
}

// Engancha los botones/select de las tarjetas de reserva que haya dentro de "contenedor".
// Tras cualquier cambio se recarga todo (calendario + detalle del dia abierto).
function activarAccionesReservas(contenedor) {
  contenedor.querySelectorAll('.select-estado').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      await fetch(`/api/reservas/${e.target.dataset.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
        body: JSON.stringify({ estado: e.target.value }),
      });
      await cargarReservas();
      cargarAforo();
    });
  });
  contenedor.querySelectorAll('.btn-editar-reserva').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const reserva = reservasActuales.find((r) => r.id === e.target.dataset.id);
      if (reserva) mostrarFormularioEdicionReserva(reserva);
    });
  });
  contenedor.querySelectorAll('.btn-borrar-reserva').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      if (!confirm('¿Eliminar esta reserva?')) return;
      await fetch(`/api/reservas/${e.target.dataset.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-token': token },
      });
      await cargarReservas();
      cargarAforo();
    });
  });
}

async function cargarTurnosParaEdicion(select, fecha, franjaIdActual) {
  select.innerHTML = '<option value="">Cargando turnos...</option>';
  try {
    const res = await fetch(`/api/disponibilidad?fecha=${encodeURIComponent(fecha)}`);
    const data = await res.json();
    if (!data.franjas.length) {
      select.innerHTML = '<option value="">Ese día no hay turnos</option>';
      return;
    }
    select.innerHTML = data.franjas.map((f) => `
      <option value="${f.id}" ${f.id === franjaIdActual ? 'selected' : ''}>${atributo(f.nombre)} · ${atributo(f.inicio)}–${atributo(f.fin)}</option>
    `).join('');
  } catch (err) {
    select.innerHTML = '<option value="">No se han podido cargar los turnos</option>';
  }
}

function mostrarFormularioEdicionReserva(reserva) {
  const card = document.querySelector(`.reserva-card[data-id="${reserva.id}"]`);
  if (!card) return;

  card.innerHTML = `
    <form class="form-editar-reserva">
      <div class="form-row">
        <label>Nombre</label>
        <input type="text" name="nombre" value="${atributo(reserva.nombre)}" required>
      </div>
      <div class="form-row form-row-split">
        <div>
          <label>Teléfono</label>
          <input type="tel" name="telefono" value="${atributo(reserva.telefono)}" required>
        </div>
        <div>
          <label>Email</label>
          <input type="email" name="email" value="${atributo(reserva.email || '')}">
        </div>
      </div>
      <div class="form-row form-row-split">
        <div>
          <label>Fecha</label>
          <input type="date" name="fecha" value="${reserva.fecha}" required>
        </div>
        <div>
          <label>Personas</label>
          <input type="number" name="personas" min="1" value="${reserva.personas}" required>
        </div>
      </div>
      <div class="form-row">
        <label>Turno</label>
        <select name="franjaId" class="select-turno-editar" required></select>
      </div>
      <div class="form-row">
        <label>Zona preferida</label>
        <select name="zona">
          <option value="Cualquiera" ${!reserva.zonaPreferida ? 'selected' : ''}>Sin preferencia</option>
          <option value="Interior" ${reserva.zonaPreferida === 'Interior' ? 'selected' : ''}>Interior</option>
          <option value="Terraza" ${reserva.zonaPreferida === 'Terraza' ? 'selected' : ''}>Terraza</option>
        </select>
      </div>
      <div class="form-row">
        <label>Comentarios</label>
        <textarea name="comentarios" rows="2">${atributo(reserva.comentarios || '')}</textarea>
      </div>
      <div class="reserva-acciones">
        <button type="submit" class="btn btn-primary">Guardar cambios</button>
        <button type="button" class="btn-link btn-cancelar-edicion">Cancelar</button>
      </div>
      <p class="guardar-mensaje editar-mensaje"></p>
    </form>
  `;

  const form = card.querySelector('.form-editar-reserva');
  const selectTurnoEditar = form.querySelector('.select-turno-editar');
  const inputFechaEditar = form.querySelector('[name="fecha"]');

  cargarTurnosParaEdicion(selectTurnoEditar, reserva.fecha, reserva.franjaId);
  inputFechaEditar.addEventListener('change', () => {
    cargarTurnosParaEdicion(selectTurnoEditar, inputFechaEditar.value, null);
  });

  form.querySelector('.btn-cancelar-edicion').addEventListener('click', () => cargarReservas());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('.editar-mensaje');
    const btnGuardar = form.querySelector('button[type="submit"]');
    msg.textContent = 'Guardando...';
    btnGuardar.disabled = true;

    const datos = Object.fromEntries(new FormData(form).entries());
    try {
      const res = await fetch(`/api/reservas/${reserva.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
        body: JSON.stringify(datos),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se ha podido guardar');
      cargarReservas();
      cargarAforo();
    } catch (err) {
      msg.textContent = '❌ ' + (err.message || 'No se ha podido guardar.');
      btnGuardar.disabled = false;
    }
  });
}

// ---------- Mapa de mesas (solo admin) ----------
const mapaFecha = document.getElementById('mapa-fecha');
const mapaTurno = document.getElementById('mapa-turno');
const mapaResultado = document.getElementById('mapa-mesas-resultado');

function iniciarMapaMesas() {
  if (!mapaFecha.value) mapaFecha.value = new Date().toLocaleDateString('sv-SE');
  cargarTurnosMapa();
}

mapaFecha.addEventListener('change', cargarTurnosMapa);
mapaTurno.addEventListener('change', cargarMapaMesas);

function minutosAHora(min) {
  const h = Math.floor(min / 60).toString().padStart(2, '0');
  const m = (min % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

async function cargarTurnosMapa() {
  const fecha = mapaFecha.value;
  mapaResultado.innerHTML = '';
  if (!fecha) {
    mapaTurno.innerHTML = '<option value="">Elige antes la fecha</option>';
    return;
  }
  mapaTurno.innerHTML = '<option value="">Cargando turnos...</option>';
  try {
    const res = await fetch(`/api/admin/turnos-dia?fecha=${encodeURIComponent(fecha)}`, {
      headers: { 'x-admin-token': token },
    });
    const data = await res.json();
    const nombres = [...new Set(data.turnos.filter((f) => f.abierta).map((f) => f.nombre))];
    if (!nombres.length) {
      mapaTurno.innerHTML = '<option value="">Ese día no hay turnos abiertos</option>';
      return;
    }
    mapaTurno.innerHTML =
      '<option value="">Elige un turno</option>' +
      nombres.map((n) => `<option value="${atributo(n)}">${atributo(n)}</option>`).join('');
  } catch (err) {
    mapaTurno.innerHTML = '<option value="">No se han podido cargar los turnos</option>';
  }
}

// Dibuja una mesa vista desde arriba, con una silla por plaza repartida alrededor. Sirve para
// cualquier capacidad (2, 4, 6...), no hace falta un dibujo distinto para cada tamaño de mesa.
function iconoMesa(capacidad) {
  const sillas = Array.from({ length: capacidad }, (_, i) => {
    const angulo = (360 / capacidad) * i - 90;
    const rad = (angulo * Math.PI) / 180;
    const x = 50 + 40 * Math.cos(rad);
    const y = 50 + 40 * Math.sin(rad);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" class="silla" />`;
  }).join('');
  return `
    <svg viewBox="0 0 100 100" class="svg-mesa" aria-hidden="true">
      <rect x="26" y="26" width="48" height="48" rx="10" class="tablero" />
      ${sillas}
    </svg>
  `;
}

// Genera el HTML de las mesas agrupadas por zona (dibujo + reservas de cada una). Lo usan
// tanto la pestaña "Mapa de mesas" como el detalle de un dia en el calendario de Reservas.
function generarHtmlMesasPorZona(mesas, zonasBloqueadas) {
  const zonas = [];
  mesas.forEach((m) => {
    let zona = zonas.find((z) => z.nombre === (m.zona || 'Sin zona'));
    if (!zona) { zona = { nombre: m.zona || 'Sin zona', mesas: [] }; zonas.push(zona); }
    zona.mesas.push(m);
  });

  return zonas.map((zona) => {
    const bloqueada = (zonasBloqueadas || []).includes(zona.nombre);
    return `
      <div class="mapa-zona-header">
        <h3 class="config-subtitulo">${atributo(zona.nombre)}</h3>
        <button type="button" class="btn-bloquear-zona ${bloqueada ? 'zona-bloqueada' : ''}" data-zona="${atributo(zona.nombre)}">
          ${bloqueada ? '🚫 Zona bloqueada (clic para reabrir)' : '✅ Bloquear nuevas reservas online'}
        </button>
      </div>
      <div class="mapa-grid-visual">
        ${zona.mesas.map((m) => `
          <div class="mesa-visual-card ${m.ocupaciones.length ? '' : 'mesa-visual-libre-card'}">
            ${iconoMesa(m.capacidad)}
            <div class="mesa-visual-nombre">${atributo(m.nombre)}</div>
            <div class="mesa-visual-capacidad">${m.capacidad} plazas</div>
            <div class="mesa-visual-reservas">
              ${m.ocupaciones.length ? m.ocupaciones.map((o) => `
                <div class="mesa-visual-reserva-item" title="${atributo(o.reserva.telefono)}">
                  🕐 ${minutosAHora(o.inicio)}–${minutosAHora(o.fin)} · ${atributo(o.reserva.nombre)} (${o.reserva.personas}p)${o.reserva.creadaPorAdmin ? ' 📞' : ''}
                </div>
              `).join('') : '<div class="mesa-visual-libre-texto">Libre todo el turno</div>'}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');
}

// Engancha los botones "Bloquear zona" que haya dentro de "contenedor". alCambiar() se llama
// tras cada cambio para que quien pinto ese contenedor decida como refrescarse.
function activarBotonesBloqueoZona(contenedor, fecha, turno, alCambiar) {
  contenedor.querySelectorAll('.btn-bloquear-zona').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await fetch('/api/admin/bloqueos-zona/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
          body: JSON.stringify({ fecha, turno, zona: btn.dataset.zona }),
        });
        await alCambiar();
      } catch (err) {
        alert('No se ha podido cambiar el bloqueo de esa zona.');
        btn.disabled = false;
      }
    });
  });
}

async function cargarMapaMesas() {
  const fecha = mapaFecha.value;
  const turno = mapaTurno.value;
  if (!fecha || !turno) { mapaResultado.innerHTML = ''; return; }

  mapaResultado.innerHTML = '<p class="cargando">Cargando mapa...</p>';
  try {
    const res = await fetch(`/api/admin/mapa-mesas?fecha=${encodeURIComponent(fecha)}&turno=${encodeURIComponent(turno)}`, {
      headers: { 'x-admin-token': token },
    });
    const data = await res.json();
    if (!res.ok) {
      mapaResultado.innerHTML = `<p class="cargando">${atributo(data.error || 'No se ha podido cargar el mapa.')}</p>`;
      return;
    }
    mapaResultado.innerHTML = generarHtmlMesasPorZona(data.mesas, data.zonasBloqueadas);
    activarBotonesBloqueoZona(mapaResultado, fecha, turno, cargarMapaMesas);
  } catch (err) {
    mapaResultado.innerHTML = '<p class="cargando">No se ha podido cargar el mapa.</p>';
  }
}

// ---------- Calendario de reservas (vista principal de la pestaña Reservas) ----------
let mesCalendario = null; // { anio, mes } - mes es 0-indexado (0=enero)
let diaSeleccionadoDetalle = null;

function resumenComensalesPorFecha(fecha) {
  const resumen = {};
  reservasActuales.forEach((r) => {
    if (r.fecha !== fecha || r.estado === 'cancelada') return;
    const turno = r.franjaNombre || 'Otros';
    resumen[turno] = (resumen[turno] || 0) + Number(r.personas);
  });
  return resumen;
}

function renderCalendario() {
  if (!mesCalendario) {
    const hoy = new Date();
    mesCalendario = { anio: hoy.getFullYear(), mes: hoy.getMonth() };
  }
  const { anio, mes } = mesCalendario;
  const primerDia = new Date(anio, mes, 1);
  const diasEnMes = new Date(anio, mes + 1, 0).getDate();
  const offsetPrimerDia = (primerDia.getDay() + 6) % 7; // lunes=0 ... domingo=6

  const tituloMes = primerDia.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  document.getElementById('calendario-mes-titulo').textContent = tituloMes.charAt(0).toUpperCase() + tituloMes.slice(1);

  const hoyStr = new Date().toLocaleDateString('sv-SE');

  const celdasVacias = Array.from({ length: offsetPrimerDia }, () => '<div class="calendario-celda calendario-celda-vacia"></div>');
  const celdasDias = Array.from({ length: diasEnMes }, (_, i) => {
    const d = i + 1;
    const fecha = `${anio}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const resumen = resumenComensalesPorFecha(fecha);
    const totalComensales = Object.values(resumen).reduce((s, v) => s + v, 0);
    const clases = [
      'calendario-celda',
      fecha === hoyStr ? 'calendario-hoy' : '',
      fecha < hoyStr ? 'calendario-pasado' : '',
      fecha === diaSeleccionadoDetalle ? 'calendario-seleccionado' : '',
      totalComensales ? 'calendario-con-reservas' : '',
    ].filter(Boolean).join(' ');
    return `
      <button type="button" class="${clases}" data-fecha="${fecha}">
        <span class="calendario-dia-numero">${d}</span>
        ${resumen.Comida ? `<span class="calendario-cifra calendario-cifra-comida">🍽️ ${resumen.Comida}</span>` : ''}
        ${resumen.Cena ? `<span class="calendario-cifra calendario-cifra-cena">🌙 ${resumen.Cena}</span>` : ''}
      </button>
    `;
  });

  const grid = document.getElementById('calendario-grid');
  grid.innerHTML = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<div class="calendario-dow">${d}</div>`).join('')
    + celdasVacias.join('') + celdasDias.join('');

  grid.querySelectorAll('.calendario-celda[data-fecha]').forEach((btn) => {
    btn.addEventListener('click', () => {
      diaSeleccionadoDetalle = btn.dataset.fecha === diaSeleccionadoDetalle ? null : btn.dataset.fecha;
      renderCalendario();
      if (diaSeleccionadoDetalle) mostrarDetalleDia(diaSeleccionadoDetalle);
      else document.getElementById('detalle-dia-reservas').innerHTML = '';
    });
  });
}

document.getElementById('btn-mes-anterior').addEventListener('click', () => {
  if (!mesCalendario) return;
  mesCalendario.mes--;
  if (mesCalendario.mes < 0) { mesCalendario.mes = 11; mesCalendario.anio--; }
  renderCalendario();
});
document.getElementById('btn-mes-siguiente').addEventListener('click', () => {
  if (!mesCalendario) return;
  mesCalendario.mes++;
  if (mesCalendario.mes > 11) { mesCalendario.mes = 0; mesCalendario.anio++; }
  renderCalendario();
});

// Al tocar un dia del calendario: mesas visuales de cada turno de ese dia + tarjetas de
// cada reserva con sus acciones (editar/cambiar estado/borrar), todo en un mismo sitio.
async function mostrarDetalleDia(fecha) {
  const cont = document.getElementById('detalle-dia-reservas');
  const reservasDia = reservasActuales.filter((r) => r.fecha === fecha);
  const turnos = [...new Set(reservasDia.map((r) => r.franjaNombre).filter(Boolean))];

  if (!turnos.length) {
    cont.innerHTML = `<h3 class="reservas-dia-titulo">${formatearFechaLarga(fecha)}</h3><p class="cargando">No hay reservas ese día.</p>`;
    return;
  }

  cont.innerHTML = `<h3 class="reservas-dia-titulo">${formatearFechaLarga(fecha)}</h3><p class="cargando">Cargando mesas...</p>`;

  const mapas = {};
  await Promise.all(turnos.map(async (turno) => {
    try {
      const res = await fetch(`/api/admin/mapa-mesas?fecha=${encodeURIComponent(fecha)}&turno=${encodeURIComponent(turno)}`, {
        headers: { 'x-admin-token': token },
      });
      mapas[turno] = res.ok ? await res.json() : null;
    } catch (err) {
      mapas[turno] = null;
    }
  }));

  const reservasHtml = turnos.map((turno) => {
    const items = reservasDia.filter((r) => r.franjaNombre === turno);
    const totalComensales = items.filter((r) => r.estado !== 'cancelada').reduce((s, r) => s + Number(r.personas), 0);
    return `
      <div class="detalle-turno">
        <h4 class="detalle-turno-titulo">${atributo(turno)} · ${totalComensales} comensales</h4>
        <div class="detalle-turno-reservas" data-turno="${atributo(turno)}">
          ${items.map(generarHtmlReservaCard).join('')}
        </div>
      </div>
    `;
  }).join('');

  const mesasHtml = turnos.map((turno) => {
    const mapaData = mapas[turno];
    return `
      <div class="detalle-turno">
        <h4 class="detalle-turno-titulo">${atributo(turno)}</h4>
        <div class="detalle-turno-mesas" data-turno="${atributo(turno)}">
          ${mapaData ? generarHtmlMesasPorZona(mapaData.mesas, mapaData.zonasBloqueadas) : ''}
        </div>
      </div>
    `;
  }).join('');

  cont.innerHTML = `<h3 class="reservas-dia-titulo">${formatearFechaLarga(fecha)}</h3>${reservasHtml}<h3 class="reservas-dia-subtitulo">Mesas</h3>${mesasHtml}`;

  turnos.forEach((turno) => {
    if (!mapas[turno]) return;
    const contMesas = cont.querySelector(`.detalle-turno-mesas[data-turno="${CSS.escape(turno)}"]`);
    if (contMesas) activarBotonesBloqueoZona(contMesas, fecha, turno, () => mostrarDetalleDia(fecha));
  });
  activarAccionesReservas(cont);
}

function formatearFechaLarga(fechaISO) {
  const [y, m, d] = fechaISO.split('-').map(Number);
  const fecha = new Date(y, m - 1, d);
  const texto = fecha.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function autoRedimensionar(el) {
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

function atributo(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Si ya había sesión guardada, intentar entrar directo
if (token) {
  mostrarPanel().catch(() => {
    sessionStorage.removeItem('adminToken');
    token = null;
  });
}
