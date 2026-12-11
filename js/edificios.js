import * as THREE from 'three';
import { world } from './escena.js';
import { V, groundAt, AQUI } from './vista.js';
import { Q, aMetros, aLonLat, colDeLon, filaDeLat, lonDeCol, latDeFila, cajaDeMosaico } from './geo.js';
import { PISOS, PISOS_FUERA, PISOS_MAX, VARIACION_TONO, EXAGERACION_V, DETALLE, LEJOS, PALETA } from './config.js';
import { clamp } from './util.js';
import { stencilIgual, registrarSilueta } from './ciudad.js';

function tablaDeColores(rampa) {
  const puntos = rampa.map(([pisos, hex]) => [pisos, new THREE.Color(hex)]), tmp = new THREE.Color();
  return Array.from({ length: PISOS_MAX }, (_, i) => {
    const p = i + 1;
    let k = 0;
    while (k < puntos.length - 2 && p > puntos[k + 1][0]) k++;
    const [p0, c0] = puntos[k], [p1, c1] = puntos[k + 1];
    tmp.copy(c0).lerp(c1, Math.min(1, Math.max(0, (p - p0) / (p1 - p0))));
    return [tmp.r, tmp.g, tmp.b].map(v => Math.round(v * 255));
  });
}
const COL_QUIRIGUA = tablaDeColores(PISOS), COL_FUERA = tablaDeColores(PISOS_FUERA);
const COLOR_AQUI = new THREE.Color(PALETA.verde).toArray().map(v => Math.round(v * 255));

const grupo = new THREE.Group(); grupo.scale.y = EXAGERACION_V; world.add(grupo);
const grupoLejos = new THREE.Group(), grupoDetalle = new THREE.Group(); grupo.add(grupoLejos, grupoDetalle);

const matDetalle = registrarSilueta(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, ...stencilIgual }));
const matLejos = registrarSilueta(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, ...stencilIgual }));
const VENTANA = 64, MITAD = VENTANA / 2;
const colQ = Math.floor(colDeLon(Q.lon, DETALLE.z)), filaQ = Math.floor(filaDeLat(Q.lat, DETALLE.z));
const [esquinaA, esquinaB] = cajaDeMosaico(colQ, filaQ, DETALLE.z);
const datosHuecos = new Uint8Array(VENTANA * VENTANA);
const texHuecos = new THREE.DataTexture(datosHuecos, VENTANA, VENTANA, THREE.RedFormat, THREE.UnsignedByteType);
texHuecos.minFilter = texHuecos.magFilter = THREE.NearestFilter; texHuecos.generateMipmaps = false; texHuecos.needsUpdate = true;
const uHuecos = { value: texHuecos }, uVentana = { value: new THREE.Vector4(esquinaA.x, esquinaA.n, esquinaB.x - esquinaA.x, esquinaA.n - esquinaB.n) };
matLejos.onBeforeCompile = sh => {
  sh.uniforms.uHuecos = uHuecos; sh.uniforms.uVentana = uVentana;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vLoc;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position.xz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vLoc; uniform sampler2D uHuecos; uniform vec4 uVentana;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 mosaico = floor(vec2((vLoc.x - uVentana.x) / uVentana.z, (uVentana.y + vLoc.y) / uVentana.w)) + ${MITAD.toFixed(1)};
      if (mosaico.x >= 0.0 && mosaico.y >= 0.0 && mosaico.x < ${VENTANA.toFixed(1)} && mosaico.y < ${VENTANA.toFixed(1)} && texelFetch(uHuecos, ivec2(mosaico), 0).r > 0.5) discard;`);
};
let huecosCambiaron = false;

let workers = null, siguienteWorker = 0, siguienteId = 0;
const esperando = new Map();
try {
  const n = clamp((navigator.hardwareConcurrency || 4) - 1, 2, 4);
  workers = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./edificios.worker.js', import.meta.url));
    w.onmessage = ev => {
      const m = ev.data, q = esperando.get(m.id);
      if (!q) return;
      if (m.error) { esperando.delete(m.id); q.rej(new Error(m.error)); }
      else if (m.last) { esperando.delete(m.id); q.res(); }
      else q.lote(m);
    };
    w.onerror = () => { workers = null; esperando.forEach(q => q.rej(new Error('worker'))); esperando.clear(); };
    return w;
  });
} catch (e) { console.warn('sin workers: no se dibujan edificios', e); workers = null; }

function pedirAlWorker(mensaje, alLlegar) {
  if (!workers) return { id: 0, worker: null, promesa: Promise.reject(new Error('sin workers')) };
  const id = ++siguienteId, worker = workers[siguienteWorker++ % workers.length];
  const promesa = new Promise((res, rej) => { esperando.set(id, { res, rej, lote: alLlegar }); });
  worker.postMessage({ id, ...mensaje });
  return { id, worker, promesa };
}

const mallaDe = (pos, cl, idx, material, orden) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cl, 3, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, material); m.renderOrder = orden;
  return m;
};

const cola = [];
const encolar = fn => cola.push(fn);
export function pasoEdificios() {
  for (let n = cola.length > 8 ? 2 : 1; n > 0 && cola.length; n--) cola.shift()();
}

const mosaicosDetalle = new Map();
let indiceDetalle = null, cargandoDetalle = 0;
fetch('data/edif/index.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => { indiceDetalle = new Set(j.tiles); }).catch(() => console.warn('sin edificios'));

const soltarMallas = e => { e.mallas.forEach(m => { grupoDetalle.remove(m); m.geometry.dispose(); }); e.mallas = []; };

async function cargarDetalle(x, y, centro, calidad) {
  const clave = `${x}/${y}`, anterior = mosaicosDetalle.get(clave);
  const ent = { x, y, calidad, mallas: [], nuevas: [], anterior, id: 0, worker: null, listo: false };
  const reemplaza = !!anterior;
  mosaicosDetalle.set(clave, ent); cargandoDetalle++;
  try {
    const url = new URL(`data/edif/${x}/${y}.bin.gz`, location.href).href;
    const [A, B] = cajaDeMosaico(x, y, DETALLE.z), medio = calidad === 'medio';
    const aqui = AQUI.x >= A.x && AQUI.x <= B.x && AQUI.n <= A.n && AQUI.n >= B.n;
    const { id, worker, promesa } = pedirAlWorker({
      url, A, B, col: COL_QUIRIGUA, azul: COL_FUERA, variacion: VARIACION_TONO, fx: centro.x, fn: centro.n,
      lote: medio ? DETALLE.edificiosPorLoteCaja : DETALLE.edificiosPorLote, simple: medio ? DETALLE.areaMinimaCaja : 0,
      resalte: aqui ? { x: AQUI.x, n: AQUI.n, color: COLOR_AQUI } : undefined
    }, m => {
      const malla = mallaDe(m.pos, m.cl, m.idx, matDetalle, 10);
      if (reemplaza) { ent.nuevas.push(malla); return; }
      encolar(() => {
        if (mosaicosDetalle.get(clave) === ent) { ent.mallas.push(malla); grupoDetalle.add(malla); } else malla.geometry.dispose();
      });
    });
    ent.id = id; ent.worker = worker;
    await promesa;
    encolar(() => {
      if (mosaicosDetalle.get(clave) !== ent) { ent.nuevas.forEach(m => m.geometry.dispose()); return; }
      if (ent.anterior) { soltarMallas(ent.anterior); ent.anterior = null; }
      ent.nuevas.forEach(m => { ent.mallas.push(m); grupoDetalle.add(m); });
      ent.nuevas = []; ent.listo = true;
    });
  } catch (err) {
    console.warn(err);
    ent.nuevas.forEach(m => m.geometry.dispose());
    if (mosaicosDetalle.get(clave) === ent) { if (ent.anterior) soltarMallas(ent.anterior); mosaicosDetalle.delete(clave); }
  } finally { cargandoDetalle--; }
}

function quitarDetalle(clave) {
  const e = mosaicosDetalle.get(clave);
  if (!e) return;
  if (e.id && e.worker && !e.listo) e.worker.postMessage({ id: e.id, cancel: true });
  soltarMallas(e);
  if (e.anterior) soltarMallas(e.anterior);
  e.nuevas.forEach(m => m.geometry.dispose());
  mosaicosDetalle.delete(clave);
}

const mosaicosLejos = new Map();
let indiceLejos = null, celdasPorLado = 256, cargandoLejos = 0;
fetch('data/edif_lod/index.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { indiceLejos = new Set(j.tiles); celdasPorLado = j.G || 256; } }).catch(() => {});

async function cargarLejos(x, y, paso) {
  const clave = `${x}/${y}`, anterior = mosaicosLejos.get(clave), ent = { x, y, paso, mallas: [], nuevas: [], cargando: true };
  mosaicosLejos.set(clave, ent); cargandoLejos++;
  try {
    if (!workers) throw new Error('sin workers');
    const [A, B] = cajaDeMosaico(x, y, LEJOS.z), url = new URL(`data/edif_lod/${x}/${y}.bin.gz`, location.href).href;
    await pedirAlWorker({ url, A, B, col: COL_QUIRIGUA, azul: COL_FUERA, variacion: VARIACION_TONO, lejos: { G: celdasPorLado, paso } }, m => {
      if (mosaicosLejos.get(clave) !== ent) return;
      const malla = mallaDe(m.pos, m.cl, m.idx, matLejos, 9);
      if (anterior) ent.nuevas.push(malla);
      else encolar(() => { if (mosaicosLejos.get(clave) === ent) { ent.mallas.push(malla); grupoLejos.add(malla); } else malla.geometry.dispose(); });
    }).promesa;
  } catch (err) { console.warn(err); }
  finally {
    ent.cargando = false; cargandoLejos--;
    encolar(() => {
      const sigue = mosaicosLejos.get(clave) === ent;
      if (anterior) anterior.mallas.forEach(m => { grupoLejos.remove(m); m.geometry.dispose(); });
      ent.nuevas.forEach(m => { if (sigue) { ent.mallas.push(m); grupoLejos.add(m); } else m.geometry.dispose(); });
      ent.nuevas = [];
    });
  }
}

const PUNTOS_PANTALLA = [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [0.5, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]];
function areaVista(centro, alcance, margen) {
  let x0 = Infinity, x1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const [u, v] of PUNTOS_PANTALLA) {
    const g = groundAt(u * innerWidth, v * innerHeight);
    if (!g) continue;
    const dx = g.x - centro.x, dn = g.n - centro.n, d = Math.hypot(dx, dn), k = d > alcance ? alcance / d : 1;
    x0 = Math.min(x0, centro.x + dx * k); x1 = Math.max(x1, centro.x + dx * k);
    n0 = Math.min(n0, centro.n + dn * k); n1 = Math.max(n1, centro.n + dn * k);
  }
  if (x0 > x1) { x0 = centro.x - alcance / 3; x1 = centro.x + alcance / 3; n0 = centro.n - alcance / 3; n1 = centro.n + alcance / 3; }
  return [x0 - margen, x1 + margen, n0 - margen, n1 + margen];
}

function mosaicosNecesarios(indice, z, area, centro) {
  const [x0m, x1m, n0m, n1m] = area;
  const a = aLonLat(x0m, n0m), b = aLonLat(x1m, n1m);
  const necesarios = [];
  for (let x = Math.floor(colDeLon(a.lon, z)); x <= Math.floor(colDeLon(b.lon, z)); x++) {
    for (let y = Math.floor(filaDeLat(b.lat, z)); y <= Math.floor(filaDeLat(a.lat, z)); y++) {
      const clave = `${x}/${y}`;
      if (!indice.has(clave)) continue;
      const c = aMetros(latDeFila(y + 0.5, z), lonDeCol(x + 0.5, z));
      necesarios.push({ clave, x, y, d: Math.hypot(c.x - centro.x, c.n - centro.n) });
    }
  }
  return necesarios.sort((p, q) => p.d - q.d);
}

function pasoElegido(actual, distancia) {
  const [a, b] = cajaDeMosaico(colQ13, filaQ13, LEJOS.z), celda = Math.abs(b.x - a.x) / celdasPorLado;
  const dist = (V.xr || V.palma) ? 0.6 : V.dist, enPantalla = innerHeight * V.S / (2 * Math.tan(Math.PI / 8) * dist);
  const perspectiva = (dist / V.S) / (dist / V.S + 0.7 * distancia);
  const ideal = LEJOS.pxMinimoCaja / (celda * enPantalla * perspectiva);
  if (actual && ideal / 1.7 <= actual && actual <= ideal * 1.7) return actual;
  return clamp(2 ** Math.round(Math.log2(Math.max(ideal, 1))), 1, 32);
}
const colQ13 = Math.floor(colDeLon(Q.lon, LEJOS.z)), filaQ13 = Math.floor(filaDeLat(Q.lat, LEJOS.z));

function actualizarLejos(centro) {
  grupoLejos.visible = !!indiceLejos && V.S > LEJOS.escalaVisible && !!workers;
  if (!grupoLejos.visible) return;
  const necesarios = mosaicosNecesarios(indiceLejos, LEJOS.z, areaVista(centro, LEJOS.alcance, 600), centro);
  const querer = new Set(necesarios.slice(0, LEJOS.maxMosaicos).map(n => n.clave));
  for (const n of necesarios) {
    if (cargandoLejos >= 3) break;
    const e = mosaicosLejos.get(n.clave);
    if (!querer.has(n.clave) || (e && e.cargando)) continue;
    const paso = pasoElegido(e?.paso, n.d);
    if (!e || e.paso !== paso) cargarLejos(n.x, n.y, paso);
  }
  for (const [k, e] of mosaicosLejos) {
    if (!querer.has(k) && !e.cargando && mosaicosLejos.size > LEJOS.maxMosaicos) {
      e.mallas.forEach(m => { grupoLejos.remove(m); m.geometry.dispose(); });
      mosaicosLejos.delete(k);
    }
  }
}

export function actualizarEdificios(centro) {
  actualizarLejos(centro);
  grupoDetalle.visible = V.S > (indiceLejos ? DETALLE.escalaConLejos : DETALLE.escalaVisible) && !!workers;
  const nuevos = new Uint8Array(VENTANA * VENTANA);
  if (grupoDetalle.visible) for (const e of mosaicosDetalle.values()) {
    const c = e.x - colQ + MITAD, f = e.y - filaQ + MITAD;
    if ((e.listo || e.anterior) && c >= 0 && f >= 0 && c < VENTANA && f < VENTANA) nuevos[f * VENTANA + c] = 255;
  }
  for (let i = 0; i < nuevos.length; i++) if (datosHuecos[i] !== nuevos[i]) { datosHuecos.set(nuevos); huecosCambiaron = true; break; }
  if (huecosCambiaron) { texHuecos.needsUpdate = true; huecosCambiaron = false; }
  if (!indiceDetalle || !grupoDetalle.visible) return;

  const limite = indiceLejos ? DETALLE.alcanceFino : DETALLE.alcance;
  const candidatos = mosaicosNecesarios(indiceDetalle, DETALLE.z, areaVista(centro, limite, 250), centro).filter(n => n.d <= limite + 600);
  const querer = new Map();
  let finos = 0, medios = 0;
  for (const n of candidatos) {
    const actual = mosaicosDetalle.get(n.clave);
    let calidad = (V.S > DETALLE.escalaFino && n.d < DETALLE.alcanceFino) || actual?.calidad === 'fino' ? 'fino' : 'medio';
    if (calidad === 'fino' && finos >= DETALLE.maxFinos) calidad = 'medio';
    if (calidad === 'fino') finos++; else if (medios < DETALLE.maxMedios) medios++; else continue;
    querer.set(n.clave, calidad);
  }
  for (const n of candidatos) {
    if (cargandoDetalle >= DETALLE.descargasSimultaneas) break;
    const calidad = querer.get(n.clave), actual = mosaicosDetalle.get(n.clave);
    if (!calidad) continue;
    if (!actual || (calidad === 'fino' && actual.calidad === 'medio' && actual.listo)) cargarDetalle(n.x, n.y, centro, calidad);
  }
  while (mosaicosDetalle.size > DETALLE.maxFinos + DETALLE.maxMedios) {
    let lejano = null, mayor = -1;
    for (const [k, e] of mosaicosDetalle) {
      const c = aMetros(latDeFila(e.y + 0.5, DETALLE.z), lonDeCol(e.x + 0.5, DETALLE.z));
      const d = Math.hypot(c.x - centro.x, c.n - centro.n) + (querer.has(k) ? 0 : 1e6);
      if (d > mayor) { mayor = d; lejano = k; }
    }
    quitarDetalle(lejano);
  }
}

export const estadisticas = () => {
  const c = { fino: 0, medio: 0, listos: 0, cola: cola.length, lejos: mosaicosLejos.size };
  for (const e of mosaicosDetalle.values()) { c[e.calidad]++; if (e.listo) c.listos++; }
  return c;
};
