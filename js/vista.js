import * as THREE from 'three';
import { camera, anchor, world } from './escena.js';
import { aMetros } from './geo.js';
import { clamp } from './util.js';
import { ESCALA_MIN, ESCALA_BOGOTA, ESCALA_MIN_MUNDO, ESCALA_MAX, AR_EXPONENTE, AR_DIST_MIN } from './config.js';

export const CENTRO_BOGOTA = aMetros(4.61, -74.12);
export const QUIRIGUA = { x: 0, n: 0 };
export const AQUI = aMetros(4 + 38 / 60 + 2.539 / 3600, -(74 + 5 / 60 + 11.964 / 3600));

export const LUGARES = [
  { nombre: 'Bogotá', x: CENTRO_BOGOTA.x, n: CENTRO_BOGOTA.n, escala: ESCALA_BOGOTA },
  { nombre: 'Quirigua', x: QUIRIGUA.x, n: QUIRIGUA.n, escala: ESCALA_MAX },
  { nombre: 'Aquí', x: AQUI.x, n: AQUI.n, escala: ESCALA_MAX }
];
let lugarActual = 0;
const yaEstaEn = l => Math.hypot(V.foc.x - l.x, V.foc.n - l.n) < 250 && V.S / l.escala < 1.6 && V.S / l.escala > 1 / 1.6;
export function siguienteLugar() {
  let i = (lugarActual + 1) % LUGARES.length;
  if (yaEstaEn(LUGARES[i])) i = (i + 1) % LUGARES.length;
  return { i, ...LUGARES[i] };
}
export function irAlSiguienteLugar() {
  const l = siguienteLugar();
  lugarActual = l.i;
  flyTo(l.x, l.n, l.escala);
}

const PIT_INICIAL = 0.85, DIST_INICIAL = 1.7;
export function irAVistaInicial() {
  lugarActual = 0;
  V.fly = null;
  if (V.ar) { flyTo(CENTRO_BOGOTA.x, CENTRO_BOGOTA.n, ESCALA_BOGOTA); return; }
  V.fly = { x: CENTRO_BOGOTA.x, n: CENTRO_BOGOTA.n, ls: Math.log(clamp(ESCALA_BOGOTA, escalaMinima(), ESCALA_MAX)) };
  V.yawObjetivo = 0;
  V.inclinaObjetivo = { pit: PIT_INICIAL, dist: DIST_INICIAL };
}

export function irALugar(nombre) {
  const i = LUGARES.findIndex(l => l.nombre === nombre);
  if (i < 0) return;
  lugarActual = i;
  flyTo(LUGARES[i].x, LUGARES[i].n, LUGARES[i].escala);
}

export const V = {
  S: ESCALA_BOGOTA,
  foc: { x: CENTRO_BOGOTA.x, n: CENTRO_BOGOTA.n },
  yaw: 0, pit: 0.85, dist: 1.7,
  fly: null, yawObjetivo: null, inclinaObjetivo: null,
  limites: { x0: -1e5, x1: 1e5, n0: -1e5, n1: 1e5 },
  ar: null, xr: false, palma: false
};

export const conSilueta = () => V.xr || V.palma || document.body.classList.contains('cam');
const LIMITES_MUNDO = (() => { const a = aMetros(-85, -180), b = aMetros(85, 180); return { x0: a.x, x1: b.x, n0: a.n, n1: b.n }; })();
export const escalaMinima = () => conSilueta() ? ESCALA_MIN : ESCALA_MIN_MUNDO;

const rayo = new THREE.Raycaster(), planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const punto = new THREE.Vector3(), ndc = new THREE.Vector2(), aInversa = new THREE.Matrix4();
const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), esc = new THREE.Vector3(), tmp = new THREE.Vector3();

export const clampFoc = () => {
  const L = conSilueta() ? V.limites : LIMITES_MUNDO;
  V.foc.x = clamp(V.foc.x, L.x0, L.x1);
  V.foc.n = clamp(V.foc.n, L.n0, L.n1);
};

export function applyView() {
  const { S, foc } = V;
  world.scale.setScalar(S);
  world.position.set(-foc.x * S, 0, foc.n * S);
  if (!(V.xr || V.palma)) {
    camera.position.set(V.dist * Math.cos(V.pit) * Math.sin(V.yaw), V.dist * Math.sin(V.pit), V.dist * Math.cos(V.pit) * Math.cos(V.yaw));
    camera.lookAt(0, 0, 0);
  }
  camera.updateMatrixWorld();
  anchor.updateMatrixWorld(true);
}

export function groundAt(sx, sy) {
  ndc.set(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2);
  rayo.setFromCamera(ndc, camera);
  rayo.ray.applyMatrix4(aInversa.copy(anchor.matrixWorld).invert());
  return rayo.ray.intersectPlane(planoSuelo, punto) ? { x: punto.x / V.S + V.foc.x, n: V.foc.n - punto.z / V.S } : null;
}

export function zoomAt(factor, sx, sy) {
  const antes = groundAt(sx, sy);
  V.S = clamp(V.S * factor, escalaMinima(), ESCALA_MAX);
  applyView();
  const despues = groundAt(sx, sy);
  if (antes && despues) {
    V.foc.x += antes.x - despues.x;
    V.foc.n += antes.n - despues.n;
    clampFoc();
    applyView();
  }
}

export function panBy(x0, y0, x1, y1) {
  const a = groundAt(x0, y0), b = groundAt(x1, y1);
  if (a && b) {
    V.foc.x += a.x - b.x;
    V.foc.n += a.n - b.n;
    clampFoc();
    applyView();
  }
}

export function arDist() {
  anchor.matrixWorld.decompose(pos, rot, esc);
  return pos.distanceTo(camera.position) / esc.x;
}

const zoomObjetivoAR = () => V.ar.S0 * V.ar.zT * Math.pow(V.ar.d0 / Math.max(arDist(), AR_DIST_MIN), AR_EXPONENTE);

export function flyTo(x, n, escala) {
  if (!V.ar) { V.fly = { x, n, ls: Math.log(clamp(escala, escalaMinima(), ESCALA_MAX)) }; return; }
  V.foc.x = x; V.foc.n = n; clampFoc();
  V.ar.zT = clamp(escala / (V.ar.S0 * Math.pow(V.ar.d0 / Math.max(arDist(), AR_DIST_MIN), AR_EXPONENTE)), 0.01, 100);
}

export function avanzarVista(dt) {
  if (conSilueta() && !V.ar) {
    if (V.S < ESCALA_MIN) V.S = Math.min(ESCALA_MIN, V.S * Math.exp(dt * 4));
    clampFoc();
  }
  if (V.fly) {
    const q = Math.min(1, dt * 3.5);
    V.foc.x += (V.fly.x - V.foc.x) * q;
    V.foc.n += (V.fly.n - V.foc.n) * q;
    V.S = Math.exp(Math.log(V.S) + (V.fly.ls - Math.log(V.S)) * q);
    if (Math.hypot(V.fly.x - V.foc.x, V.fly.n - V.foc.n) < 2 && Math.abs(V.fly.ls - Math.log(V.S)) < 0.01) V.fly = null;
  }
  if (V.inclinaObjetivo) {
    const q = Math.min(1, dt * 5), o = V.inclinaObjetivo;
    V.pit += (o.pit - V.pit) * q; V.dist += (o.dist - V.dist) * q;
    if (Math.abs(o.pit - V.pit) < 0.002 && Math.abs(o.dist - V.dist) < 0.002) { V.pit = o.pit; V.dist = o.dist; V.inclinaObjetivo = null; }
  }
  if (V.yawObjetivo !== null) {
    let da = V.yawObjetivo - V.yaw;
    da -= Math.round(da / 6.2832) * 6.2832;
    V.yaw += da * Math.min(1, dt * 7);
    if (Math.abs(da) < 0.003) { V.yaw = V.yawObjetivo; V.yawObjetivo = null; }
  }
  if (V.ar) {
    const objetivo = clamp(zoomObjetivoAR(), ESCALA_MIN, ESCALA_MAX);
    V.S = Math.exp(Math.log(V.S) + (Math.log(objetivo) - Math.log(V.S)) * Math.min(1, dt * 10));
  }
}

export function actualizarBrujula() {
  if (!V.ar) return;
  tmp.set(0, 0, -1).applyQuaternion(camera.quaternion);
  if (Math.hypot(tmp.x, tmp.z) <= 0.2) tmp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  if (Math.hypot(tmp.x, tmp.z) > 0.05) V.yaw = Math.atan2(-tmp.x, -tmp.z);
}
