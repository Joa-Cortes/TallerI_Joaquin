import * as THREE from 'three';
import { camera, world, anchor } from './escena.js';
import { V, AQUI, irALugar } from './vista.js';
import { $, encogerAUnaLinea } from './util.js';
import { PUNTOS } from './contenido.js';

const el = {
  aguja: $('#aguja'), irTxt: $('#bGoTxt'), fijarTxt: $('#bFixTxt'),
  card: $('#card'), tuto: $('#tuto')
};

export const textoIr = texto => { if (el.irTxt.textContent !== texto) el.irTxt.textContent = texto; };
export const textoFijar = texto => { el.fijarTxt.textContent = texto; };
export const modoAR = activo => document.body.classList.toggle('ar', activo);

let avisoCamara = 0;
export function estadoCamara({ activa, bloqueada, aviso }) {
  const b = $('#bCam');
  b.setAttribute('aria-pressed', String(activa));
  b.disabled = bloqueada;
  b.querySelector('use').setAttribute('href', activa ? '#i-camara-no' : '#i-camara');
  const texto = $('#bCamTxt');
  clearTimeout(avisoCamara);
  texto.textContent = aviso || (activa ? 'Apagar' : 'Cámara');
  if (aviso) avisoCamara = setTimeout(() => { texto.textContent = b.getAttribute('aria-pressed') === 'true' ? 'Apagar' : 'Cámara'; }, 2500);
}

let anguloAguja = null;
export function girarAguja(rad) {
  const r = Math.round(rad * 1000) / 1000;
  if (r !== anguloAguja) { anguloAguja = r; el.aguja.style.transform = `rotate(${r}rad)`; }
}

const ICONO = { pdf: 'i-doc', foto: 'i-foto', otro: 'i-enlace' };
const NS = 'http://www.w3.org/2000/svg';
let abierto = null;
let limpiezaFicha = null;

const pines = PUNTOS.map(p => {
  const b = document.createElement('button');
  b.className = 'pin'; b.hidden = true; b.setAttribute('aria-label', p.titulo);
  b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'card');
  const svg = document.createElementNS(NS, 'svg'), uso = document.createElementNS(NS, 'use');
  uso.setAttribute('href', '#' + ICONO[p.tipo]); svg.append(uso); b.append(svg);
  b.onclick = () => abrirFicha(p, b);
  $('#pines').append(b);
  return { punto: p, boton: b, visible: false };
});

const lupa = { el: $('#lupa'), marco: $('#lupa .marco'), img: $('#lupa img'), origen: null, s: 1, x: 0, y: 0, w: 0, h: 0 };
const MAX_ZOOM = 10;
function colocarLupa() {
  const { img, marco } = lupa, nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw) return;
  const f = Math.min(innerWidth * 0.85 / nw, innerHeight * 0.85 / nh);
  lupa.w = Math.round(nw * f); lupa.h = Math.round(nh * f);
  marco.style.width = lupa.w + 'px'; marco.style.height = lupa.h + 'px';
  img.style.width = lupa.w + 'px'; img.style.height = lupa.h + 'px';
  aplicarLupa();
}
function aplicarLupa() {
  const L = lupa;
  L.s = Math.max(1, Math.min(MAX_ZOOM, L.s));
  L.x = Math.min(0, Math.max(L.w - L.w * L.s, L.x)); L.y = Math.min(0, Math.max(L.h - L.h * L.s, L.y));
  L.img.style.transform = `translate(${L.x}px,${L.y}px) scale(${L.s})`;
}
function zoomLupa(factor, px = lupa.w / 2, py = lupa.h / 2) {
  const L = lupa, s2 = Math.max(1, Math.min(MAX_ZOOM, L.s * factor)), k = s2 / L.s;
  L.x = px - (px - L.x) * k; L.y = py - (py - L.y) * k; L.s = s2; aplicarLupa();
}
function ampliar(src, alt, origen, respaldo) {
  lupa.origen = origen; lupa.s = 1; lupa.x = lupa.y = 0;
  lupa.marco.style.width = lupa.marco.style.height = '';
  lupa.img.style.transform = ''; lupa.img.style.width = lupa.img.style.height = '';
  lupa.img.alt = alt; lupa.img.onload = colocarLupa;
  lupa.img.onerror = () => { if (respaldo && !lupa.img.src.endsWith(respaldo)) lupa.img.src = respaldo; else cerrarLupa(); };
  lupa.img.src = src;
  lupa.el.hidden = false; if (lupa.img.complete) colocarLupa();
  $('#lx').focus({ preventScroll: true });
}
function cerrarLupa() {
  if (lupa.el.hidden) return;
  lupa.el.hidden = true; lupa.img.onerror = null; lupa.img.removeAttribute('src'); lupa.origen?.focus({ preventScroll: true }); lupa.origen = null;
}
{
  const dedos = new Map(); let ultimoToque = null, tap = null;
  const L = lupa, raiz = L.el;
  const marco = () => L.marco.getBoundingClientRect();
  const centro = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  let previo = null;
  raiz.addEventListener('pointerdown', e => {
    e.stopPropagation();
    if (e.target.closest('button')) return;
    raiz.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 1) tap = { x: e.clientX, y: e.clientY, t: e.timeStamp, fondo: !L.marco.contains(e.target) && e.target !== L.img };
    else { tap = null; previo = centro(); }
  });
  raiz.addEventListener('pointermove', e => {
    const d = dedos.get(e.pointerId); if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
    if (dedos.size === 1) { L.x += dx; L.y += dy; aplicarLupa(); }
    else if (dedos.size === 2 && previo) {
      const c = centro(), r = marco();
      L.x += c.x - previo.x; L.y += c.y - previo.y;
      zoomLupa(c.d / previo.d, c.x - r.left, c.y - r.top);
      previo = c;
    }
  });
  const soltar = e => {
    const habia = dedos.delete(e.pointerId);
    if (dedos.size === 1) previo = null;
    if (!habia || dedos.size) return;
    if (tap && e.type === 'pointerup') {
      if (tap.fondo) { cerrarLupa(); return; }
      if (ultimoToque && e.timeStamp - ultimoToque.t < 300 && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < 30) {
        ultimoToque = null;
        if (L.s > 1.05) { L.s = 1; L.x = L.y = 0; aplicarLupa(); } else { const r = marco(); zoomLupa(3, e.clientX - r.left, e.clientY - r.top); }
      } else ultimoToque = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    }
    tap = null;
  };
  raiz.addEventListener('pointerup', soltar); raiz.addEventListener('pointercancel', soltar);
  raiz.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); const r = marco(); zoomLupa(Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $('#lx').onclick = cerrarLupa;
  addEventListener('resize', () => { if (!lupa.el.hidden) colocarLupa(); });
}

function carrusel(p, senal) {
  const fotos = (p.fotos || []).map(f => typeof f === 'string' ? { src: f } : f), n = fotos.length;
  const caja = document.createElement('div'); caja.className = 'carrusel';
  const vista = document.createElement('div'); vista.className = 'vista'; vista.tabIndex = 0;
  vista.setAttribute('role', 'group'); vista.setAttribute('aria-roledescription', 'carrusel'); vista.setAttribute('aria-label', p.titulo);
  const pista = document.createElement('div'); pista.className = 'pista';
  for (const f of fotos) {
    const li = document.createElement('div'); li.className = 'lamina';
    const img = new Image(); img.src = f.src; img.alt = f.pie || p.titulo; img.draggable = false; img.decoding = 'async'; img.onload = () => ajustar();
    li.append(img); pista.append(li);
  }
  vista.append(pista);
  const anterior = document.createElement('button'), siguiente = document.createElement('button');
  anterior.className = 'flecha ant'; siguiente.className = 'flecha sig';
  anterior.setAttribute('aria-label', 'Figura anterior'); siguiente.setAttribute('aria-label', 'Figura siguiente');
  anterior.textContent = '‹'; siguiente.textContent = '›';
  const pie = document.createElement('div'); pie.className = 'carrusel-pie';
  const puntos = fotos.map((_, i) => {
    const d = document.createElement('button'); d.className = 'punto'; d.setAttribute('aria-label', `Figura ${i + 1} de ${n}`);
    d.onclick = () => ir(i); return d;
  });
  const grande = document.createElement('button'); grande.className = 'grande'; grande.textContent = 'Ver en grande';
  grande.onclick = () => ampliar(fotos[i].grande || fotos[i].src, fotos[i].pie || p.titulo, grande, fotos[i].src);
  pie.append(...puntos, grande);
  caja.append(vista, anterior, siguiente, pie);

  let i = 0, arrastre = null;
  const ancho = () => vista.clientWidth;
  function ajustar() {
    const h = pista.children[i]?.firstChild.offsetHeight;
    if (h) { vista.style.height = h + 'px'; caja.style.setProperty('--h', h + 'px'); }
  }
  function ajustarPie() {
    encogerAUnaLinea($('#cp'), 15, 10);
  }
  addEventListener('resize', () => { ajustar(); ajustarPie(); }, { signal: senal });
  function ir(k) {
    i = Math.max(0, Math.min(n - 1, k));
    pista.style.transition = ''; pista.style.transform = `translateX(${-i * 100}%)`;
    anterior.hidden = i === 0; siguiente.hidden = i === n - 1;
    puntos.forEach((d, j) => { d.classList.toggle('activo', j === i); d.setAttribute('aria-current', String(j === i)); });
    pista.querySelectorAll('.lamina').forEach((l, j) => { l.inert = j !== i; });
    $('#cp').textContent = fotos[i].pie || ''; ajustar(); requestAnimationFrame(ajustarPie);
  }
  anterior.onclick = () => ir(i - 1); siguiente.onclick = () => ir(i + 1);
  vista.onkeydown = e => { if (e.key === 'ArrowLeft') { ir(i - 1); e.preventDefault(); } else if (e.key === 'ArrowRight') { ir(i + 1); e.preventDefault(); } };
  vista.addEventListener('pointerdown', e => {
    if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    arrastre = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, activo: false, t0: e.timeStamp };
  });
  vista.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const dx = e.clientX - arrastre.x0, dy = e.clientY - arrastre.y0;
    if (!arrastre.activo) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { arrastre = null; return; }
      if (Math.abs(dx) < 8) return;
      arrastre.activo = true; vista.setPointerCapture(e.pointerId); pista.style.transition = 'none';
    }
    const tope = (i === 0 && dx > 0) || (i === n - 1 && dx < 0) ? 0.3 : 1;
    arrastre.dx = dx * tope;
    pista.style.transform = `translateX(${-i * ancho() + arrastre.dx}px)`;
  });
  const soltar = e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const { dx, activo, t0 } = arrastre; arrastre = null;
    if (!activo) return;
    const rapido = e.timeStamp - t0 < 300 && Math.abs(dx) > 30;
    ir(i + (dx < -ancho() / 4 || (rapido && dx < 0) ? 1 : dx > ancho() / 4 || (rapido && dx > 0) ? -1 : 0));
  };
  vista.addEventListener('pointerup', soltar); vista.addEventListener('pointercancel', soltar);
  ir(0);
  return caja;
}

function abrirFicha(p, boton) {
  limpiezaFicha?.abort(); limpiezaFicha = new AbortController();
  $('#cp').style.fontSize = '';
  abierto?.classList.remove('activo'); abierto?.setAttribute('aria-expanded', 'false');
  abierto = boton; boton.classList.add('activo'); boton.setAttribute('aria-expanded', 'true');
  el.card.classList.toggle('galeria', p.tipo === 'foto');
  $('#ct').textContent = p.titulo;
  $('#cp').textContent = p.texto || '';
  const contenido = $('#cc'); contenido.replaceChildren();
  if (p.tipo === 'foto') {
    contenido.append(carrusel(p, limpiezaFicha.signal));
  } else if (p.drive) {
    const f = document.createElement('iframe');
    f.className = 'visor'; f.title = p.titulo; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer';
    const enlace = 'https://drive.google.com/file/d/' + p.drive + '/view';
    const aviso = document.createElement('p'); aviso.className = 'aviso-visor';
    aviso.append('¿No se ve? ');
    const otra = document.createElement('a'); otra.href = enlace; otra.target = '_blank'; otra.rel = 'noopener'; otra.textContent = 'Abrir en otra pestaña';
    aviso.append(otra);
    const falla = () => {
      if (!f.isConnected) return;
      f.hidden = true; aviso.className = 'aviso-visor falla';
      aviso.replaceChildren('No se pudo cargar el documento.');
      const b = document.createElement('a'); b.className = 'accion'; b.href = enlace; b.target = '_blank'; b.rel = 'noopener'; b.textContent = 'Abrir en otra pestaña';
      aviso.append(b);
    };
    const t = setTimeout(falla, 12000);
    limpiezaFicha.signal.addEventListener('abort', () => clearTimeout(t));
    f.onload = () => clearTimeout(t); f.onerror = () => { clearTimeout(t); falla(); };
    f.src = 'https://drive.google.com/file/d/' + p.drive + '/preview';
    contenido.append(f, aviso);
  } else {
    const a = document.createElement('a');
    a.className = 'accion'; a.target = '_blank'; a.rel = 'noopener'; a.href = p.archivo || p.enlace;
    a.textContent = p.tipo === 'pdf' ? 'Abrir PDF' : (p.etiqueta || 'Abrir');
    contenido.append(a);
  }
  el.card.hidden = false;
  $('#cx').focus({ preventScroll: true });
}
function cerrarFicha() {
  $('#cp').style.fontSize = '';
  limpiezaFicha?.abort(); limpiezaFicha = null;
  el.card.hidden = true;
  $('#cc').replaceChildren();
  abierto?.classList.remove('activo'); abierto?.setAttribute('aria-expanded', 'false'); abierto?.focus({ preventScroll: true }); abierto = null;
}
$('#cx').onclick = cerrarFicha;

const CLAVE_TUTO = 'quirigua-tutorial-visto';
const recordar = () => { try { localStorage.setItem(CLAVE_TUTO, '1'); } catch {} };
const yaVisto = () => { try { return localStorage.getItem(CLAVE_TUTO) === '1'; } catch { return false; } };
export function abrirTutorial() { el.tuto.hidden = false; $('#tok').focus({ preventScroll: true }); }
export function cerrarTutorial() { if (el.tuto.hidden) return; el.tuto.hidden = true; recordar(); }
if (!yaVisto()) abrirTutorial();
$('#tok').onclick = cerrarTutorial;
$('#bHelp').onclick = abrirTutorial;
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!lupa.el.hidden) cerrarLupa(); else if (!el.tuto.hidden) cerrarTutorial(); else if (!el.card.hidden) cerrarFicha();
});

export const mostrarModos = conSuelo => { $('#mSuelo').hidden = !conSuelo; $('#modo').hidden = false; };
export const ocultarModos = () => { $('#modo').hidden = true; };

const punto = new THREE.Vector3();
function proyectar(x, n) {
  punto.set(x, 0, -n).applyMatrix4(world.matrixWorld).project(camera);
  return [(punto.x + 1) / 2 * innerWidth, (1 - punto.y) / 2 * innerHeight, punto.x, punto.y];
}
const marcas = [{ el: $('#marcaQuirigua'), x: 0, n: 0, visible: false }, { el: $('#marcaAqui'), x: AQUI.x, n: AQUI.n, visible: false }];
marcas.forEach(m => { m.el.style.display = 'none'; });
// Un toque en la marca va al lugar; doble toque (o doble clic) lleva a la vista de Bogotá.
const DOBLE_MARCA_MS = 300;
function alTocarMarca(boton, lugar) {
  let espera = null;
  boton.onclick = () => {
    if (espera) { clearTimeout(espera); espera = null; irALugar('Bogotá'); return; }
    espera = setTimeout(() => { espera = null; irALugar(lugar); }, DOBLE_MARCA_MS);
  };
}
alTocarMarca($('#marcaQuirigua'), 'Quirigua');
alTocarMarca($('#marcaAqui'), 'Aquí');
export function colocarMarcadores() {
  const lejos = V.S < 1 / 3500, visibleAnchor = anchor.visible;
  for (const p of pines) {
    const [X, Y, nx, ny] = proyectar(p.punto.dx, p.punto.dn), ok = visibleAnchor && !lejos && Math.abs(nx) < 1.05 && Math.abs(ny) < 1.05;
    if (ok !== p.visible) { p.visible = ok; p.boton.hidden = !ok; }
    if (ok) p.boton.style.transform = `translate(${X}px,${Y}px)`;
  }
  for (const m of marcas) {
    const [X, Y, nx, ny] = proyectar(m.x, m.n), ok = visibleAnchor && Math.abs(nx) < 1.1 && Math.abs(ny) < 1.1;
    if (ok !== m.visible) { m.visible = ok; m.el.style.display = ok ? 'block' : 'none'; }
    if (ok) m.el.style.transform = `translate(${X}px,${Y}px)`;
  }
}
