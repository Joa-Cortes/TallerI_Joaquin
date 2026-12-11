import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { world, renderer } from './escena.js';
import { V, conSilueta } from './vista.js';
import { aMetros, aLonLat, colDeLon, filaDeLat, lonDeCol, latDeFila, enAnillo, poligonos } from './geo.js';
import { SATELITE, SAT_ZOOM_CIUDAD, SAT_ZOOM_DETALLE, SAT_NIVELES_MUNDO, PALETA, TERRENO, TERRENO_COLOR_REAL, FUERA_URBANO, LOCALIDADES } from './config.js';

const datos = { perimetro: [], localidades: [], quirigua: null };

export const stencilIgual = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp };
const recortables = new Set();
export const registrarSilueta = mat => { recortables.add(mat); return mat; };
let veloFuera = null, siluetaActiva = true;
export function aplicarSilueta(activa) {
  if (activa === siluetaActiva) return;
  siluetaActiva = activa;
  for (const m of recortables) m.stencilWrite = activa;
  if (veloFuera) veloFuera.visible = !activa;
}

const rampa = { uRampa: { value: TERRENO.map(h => new THREE.Color(h)) }, uReal: { value: TERRENO_COLOR_REAL } };
function tonosDeTerreno(shader) {
  Object.assign(shader.uniforms, rampa);
  const n = TERRENO.length;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform vec3 uRampa[${n}]; uniform float uReal;`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float f = clamp((luma - 0.02) / 0.46, 0.0, 1.0) * ${(n - 1).toFixed(1)};
      int i0 = int(min(floor(f), ${(n - 2).toFixed(1)}));
      diffuseColor.rgb = mix(mix(uRampa[i0], uRampa[i0 + 1], f - float(i0)), diffuseColor.rgb, uReal);`);
}
const cargadorTextura = new THREE.TextureLoader().setCrossOrigin('anonymous');
const mosaicos = new Set();
const finos = new Map();
const fallidos = new Map();
const MAX_FINOS = 70, FINOS_TRAS_LIMPIAR = 50;

const anisotropia = () => Math.min(8, renderer.capabilities.getMaxAnisotropy());

function agregarMosaico(z, x, y, orden, { div = 1, padre = world } = {}) {
  const clave = `${z}/${x}/${y}`;
  if (mosaicos.has(clave) || (fallidos.get(clave) || 0) > performance.now()) return null;
  mosaicos.add(clave);

  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= div; j++) for (let i = 0; i <= div; i++) {
    const m = aMetros(latDeFila(y + j / div, z), lonDeCol(x + i / div, z));
    pos.push(m.x, 0, -m.n); uv.push(i / div, 1 - j / div);
  }
  for (let j = 0; j < div; j++) for (let i = 0; i < div; i++) {
    const a = j * (div + 1) + i, b = a + 1, c = a + div + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = registrarSilueta(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, ...stencilIgual, stencilWrite: siluetaActiva }));
  mat.onBeforeCompile = tonosDeTerreno;
  const malla = new THREE.Mesh(geo, mat);
  malla.visible = false; malla.renderOrder = orden;
  padre.add(malla);
  const ent = { malla, mat, padre, clave, z, tam: Math.abs(aMetros(0, lonDeCol(x + 1, z)).x - aMetros(0, lonDeCol(x, z)).x), centro: aMetros(latDeFila(y + 0.5, z), lonDeCol(x + 0.5, z)) };
  if (z === SAT_ZOOM_DETALLE) finos.set(clave, ent);

  cargadorTextura.load(`${SATELITE}/${z}/${y}/${x}`, textura => {
    if (malla.userData.descartada) { textura.dispose(); return; }
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = anisotropia();
    mat.map = textura; mat.needsUpdate = true; malla.visible = true;
  }, undefined, () => {
    if (malla.userData.descartada) return;
    fallidos.set(clave, performance.now() + 15000);
    const registro = z === SAT_ZOOM_DETALLE ? finos : padre === grupoMundo ? mundo : null;
    if (registro) descartarMosaico(ent, registro);
    else setTimeout(() => { if (!malla.userData.descartada) cargadorTextura.load(`${SATELITE}/${z}/${y}/${x}`, textura => { textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = anisotropia(); mat.map = textura; mat.needsUpdate = true; malla.visible = true; }); }, 5000);
  });
  return ent;
}

function descartarMosaico(ent, registro) {
  ent.malla.userData.descartada = true;
  ent.padre.remove(ent.malla);
  ent.malla.geometry.dispose();
  ent.mat.map?.dispose();
  ent.mat.dispose();
  recortables.delete(ent.mat);
  registro?.delete(ent.clave);
  mosaicos.delete(ent.clave);
}

const grupoMundo = new THREE.Group(); world.add(grupoMundo);
const mundo = new Map();
const MAX_MUNDO = 260;
export function actualizarMundo(foc) {
  grupoMundo.visible = !conSilueta();
  if (!grupoMundo.visible) return;
  const { lon, lat } = aLonLat(foc.x, foc.n);
  const necesario = Math.log2(1.3e8 * V.S);
  SAT_NIVELES_MUNDO.forEach((z, k) => {
    if (k > 0 && z > necesario + 1.2) return;
    const n = 2 ** z, cx = Math.floor(colDeLon(lon, z)), cy = Math.floor(filaDeLat(lat, z));
    const radio = k === 0 ? n : (z >= 12 ? 3 : 2), pedidos = [];
    for (let x = Math.max(0, cx - radio); x <= Math.min(n - 1, cx + radio); x++) for (let y = Math.max(0, cy - radio); y <= Math.min(n - 1, cy + radio); y++) pedidos.push([x, y, Math.hypot(x - cx, y - cy)]);
    pedidos.sort((p, q) => p[2] - q[2]);
    for (const [x, y] of pedidos) {
      const ent = agregarMosaico(z, x, y, -2.8 + k * 0.1, { div: z <= 9 ? 12 : 2, padre: grupoMundo });
      if (ent) mundo.set(ent.clave, ent);
    }
  });
  if (mundo.size <= MAX_MUNDO) return;
  const porLejania = [...mundo.values()].filter(e => e.z !== SAT_NIVELES_MUNDO[0]).map(e => [e, Math.hypot(e.centro.x - foc.x, e.centro.n - foc.n) / e.tam]).sort((p, q) => q[1] - p[1]);
  for (const [e] of porLejania.slice(0, mundo.size - MAX_MUNDO + 30)) descartarMosaico(e, mundo);
}

export function cargarDetalle(foc) {
  const { lon, lat } = aLonLat(foc.x, foc.n);
  const cx = Math.floor(colDeLon(lon, SAT_ZOOM_DETALLE)), cy = Math.floor(filaDeLat(lat, SAT_ZOOM_DETALLE));
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) agregarMosaico(SAT_ZOOM_DETALLE, cx + a, cy + b, 1);
  if (finos.size <= MAX_FINOS) return;
  const porLejania = [...finos.values()].map(f => [f, Math.hypot(f.centro.x - foc.x, f.centro.n - foc.n)]).sort((a, b) => b[1] - a[1]);
  for (const [f] of porLejania.slice(0, finos.size - FINOS_TRAS_LIMPIAR)) descartarMosaico(f, finos);
}

{
  const a = aMetros(-85, -180), b = aMetros(85, 180);
  const geo = new THREE.PlaneGeometry(b.x - a.x, b.n - a.n).rotateX(-Math.PI / 2).translate((a.x + b.x) / 2, 0, -(a.n + b.n) / 2);
  veloFuera = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: FUERA_URBANO.color, opacity: FUERA_URBANO.opacidad, blending: THREE.CustomBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp
  }));
  veloFuera.frustumCulled = false; veloFuera.renderOrder = 2; veloFuera.visible = false;
  world.add(veloFuera);
}

const translucido = opacidad => (opacidad < 1 ? { opacity: opacidad, blending: THREE.CustomBlending } : {});
const materialLinea = (color, opacidad, recortar, ajustable = true) => { const m = new THREE.LineBasicMaterial({ color, depthTest: false, ...translucido(opacidad), ...(recortar ? stencilIgual : {}) }); return recortar && ajustable ? registrarSilueta(m) : m; };

function agregarLineas(anillos, material, orden) {
  const p = [];
  for (const r of anillos) for (let i = 1; i < r.length; i++) {
    const a = aMetros(r[i - 1][1], r[i - 1][0]), b = aMetros(r[i][1], r[i][0]);
    p.push(a.x, 0, -a.n, b.x, 0, -b.n);
  }
  const lineas = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), material);
  lineas.frustumCulled = false; lineas.renderOrder = orden;
  world.add(lineas);
  return lineas;
}

const leerJSON = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); };

async function cargarCiudad(conPerimetroUrbano) {
  const urbano = conPerimetroUrbano ? await leerJSON('data/bogota_urbano.geojson').catch(() => null) : null;
  const silueta = urbano ? null : await leerJSON('data/bogota_silueta.geojson');
  const localidades = await leerJSON('data/bogota_localidades.geojson').catch(() => null);

  const poligonosCiudad = (urbano ? (urbano.features || [urbano]).flatMap(f => poligonos(f.geometry || f)) : poligonos(silueta.features[0].geometry)).filter(p => p[0] && p[0].length >= 4);
  if (!poligonosCiudad.length) throw new Error('el perímetro no tiene polígonos válidos');
  const exteriores = poligonosCiudad.map(p => p[0]);

  const aVector = anillo => anillo.map(([lon, lat]) => { const m = aMetros(lat, lon); return new THREE.Vector2(m.x, m.n); });
  const geometrias = poligonosCiudad.map(poly => {
    const forma = new THREE.Shape(aVector(poly[0]));
    poly.slice(1).forEach(hueco => forma.holes.push(new THREE.Path(aVector(hueco))));
    return new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2);
  });
  const geometria = mergeGeometries(geometrias);
  if (!geometria) throw new Error('no se pudo armar la máscara');
  const mascara = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp
  }));
  mascara.frustumCulled = false; mascara.renderOrder = -3;
  world.add(mascara);

  let lon0 = Infinity, lon1 = -Infinity, lat0 = Infinity, lat1 = -Infinity;
  for (const r of exteriores) for (const [lon, lat] of r) { lon0 = Math.min(lon0, lon); lon1 = Math.max(lon1, lon); lat0 = Math.min(lat0, lat); lat1 = Math.max(lat1, lat); }
  const sw = aMetros(lat0, lon0), ne = aMetros(lat1, lon1);
  V.limites = { x0: sw.x, x1: ne.x, n0: sw.n, n1: ne.n };

  const z = SAT_ZOOM_CIUDAD;
  for (let x = Math.floor(colDeLon(lon0, z)); x <= Math.floor(colDeLon(lon1, z)); x++) {
    for (let y = Math.floor(filaDeLat(lat1, z)); y <= Math.floor(filaDeLat(lat0, z)); y++) {
      let toca = false;
      for (let i = 0; i <= 4 && !toca; i++) for (let j = 0; j <= 4 && !toca; j++) {
        const lo = lonDeCol(x + i / 4, z), la = latDeFila(y + j / 4, z);
        toca = exteriores.some(r => enAnillo(lo, la, r));
      }
      if (toca) agregarMosaico(z, x, y, 0);
    }
  }

  datos.perimetro = exteriores;
  datos.localidades = localidades ? localidades.features.flatMap(f => poligonos(f.geometry).map(p => p[0])) : [];
  agregarLineas(datos.localidades, materialLinea(LOCALIDADES.color, LOCALIDADES.opacidad, true, false), 6);
  agregarLineas(exteriores, materialLinea(PALETA.naranja, 1, false), 7);
}

export function iniciarCiudad() {
  return cargarCiudad(true).catch(e => { console.warn('perímetro urbano falló, uso la silueta completa', e); return cargarCiudad(false); });
}

function resaltarQuirigua(anillo) {
  const forma = new THREE.Shape(anillo.map(([lon, lat]) => { const m = aMetros(lat, lon); return new THREE.Vector2(m.x, m.n); }));
  const relleno = new THREE.Mesh(
    new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETA.naranja, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...translucido(0.4) }));
  relleno.frustumCulled = false; relleno.renderOrder = 4;
  world.add(relleno);
  agregarLineas([anillo], materialLinea(PALETA.naranja, 1, false), 8);
}

export async function cargarQuirigua() {
  const geo = await leerJSON('data/quirigua_cluster_oficial.geojson');
  const g = geo.features ? geo.features[0].geometry : geo;
  datos.quirigua = poligonos(g)[0][0];
  resaltarQuirigua(datos.quirigua);
  return datos.quirigua;
}
