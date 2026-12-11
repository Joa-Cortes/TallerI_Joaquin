import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { world } from './escena.js';
import { aMetros } from './geo.js';
import { lerp, aleatorio } from './util.js';
import { RUTAS } from './rutas.js';
import { PALETA } from './config.js';

function crearRecorrido(puntos, cerrado) {
  if (cerrado) puntos = [...puntos, puntos[0]];
  const acumulado = [0];
  for (let i = 1; i < puntos.length; i++) acumulado.push(acumulado[i - 1] + Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].n - puntos[i - 1].n));
  return { puntos, acumulado, largo: acumulado[acumulado.length - 1], cerrado };
}

function posicionEn(r, d) {
  d = r.cerrado ? ((d % r.largo) + r.largo) % r.largo : (m => m > r.largo ? 2 * r.largo - m : m)(((d % (2 * r.largo)) + 2 * r.largo) % (2 * r.largo));
  let i = 1;
  while (i < r.acumulado.length - 1 && r.acumulado[i] < d) i++;
  const a = r.puntos[i - 1], b = r.puntos[i], t = (d - r.acumulado[i - 1]) / ((r.acumulado[i] - r.acumulado[i - 1]) || 1);
  return { x: lerp(a.x, b.x, t), n: lerp(a.n, b.n, t) };
}

const auxiliar = new THREE.Object3D();
function colocar(instancias, i, recorrido, d, sentido, escala) {
  const a = posicionEn(recorrido, d), b = posicionEn(recorrido, d + sentido * 4);
  auxiliar.position.set(a.x, 0, -a.n);
  auxiliar.rotation.set(0, Math.atan2(b.x - a.x, -(b.n - a.n)), 0);
  auxiliar.scale.setScalar(escala);
  auxiliar.updateMatrix();
  instancias.setMatrixAt(i, auxiliar.matrix);
}

const BUSES_POR_RUTA = 7;
const recorridosBuses = RUTAS.map(r => crearRecorrido(r.map(([lat, lon]) => aMetros(lat, lon)), false));
const buses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 2.4).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: PALETA.bus }), recorridosBuses.length * BUSES_POR_RUTA);
buses.frustumCulled = false; buses.renderOrder = 12; world.add(buses);
const distanciaBus = Array.from({ length: buses.count }, (_, i) => aleatorio(0, 2 * recorridosBuses[Math.floor(i / BUSES_POR_RUTA)].largo));

const N_PERSONAS = 80;
const personas = new THREE.InstancedMesh(
  mergeGeometries([new THREE.CylinderGeometry(0.25, 0.35, 1.1, 6).translate(0, 0.55, 0), new THREE.SphereGeometry(0.22, 6, 5).translate(0, 1.3, 0)]),
  new THREE.MeshLambertMaterial(), N_PERSONAS);
personas.frustumCulled = false; personas.renderOrder = 12; world.add(personas);
const ROPA = [PALETA.naranja, PALETA.azul, PALETA.papel, '#F5C99F', '#CCAE84', PALETA.tinta].map(c => new THREE.Color(c));
for (let i = 0; i < N_PERSONAS; i++) personas.setColorAt(i, ROPA[i % ROPA.length]);
personas.instanceColor.needsUpdate = true;

let recorridosPersonas = [], estadoPersonas = [];

export function iniciarPersonas(anillo) {
  const R = anillo.map(([lon, lat]) => { const m = aMetros(lat, lon); return { x: m.x, n: m.n }; }), N = R.length;
  recorridosPersonas = [crearRecorrido(R, true), ...[0.1, 0.3, 0.55, 0.8].map(f => crearRecorrido([R[Math.floor(N * f)], R[(Math.floor(N * f) + Math.floor(N / 2)) % N]], false))];
  estadoPersonas = Array.from({ length: N_PERSONAS }, () => ({
    recorrido: Math.random() < 0.5 ? 0 : 1 + Math.floor(Math.random() * 4),
    d: aleatorio(0, 4000),
    sentido: Math.random() < 0.5 ? 1 : -1
  }));
}

export function actualizarTrafico(dt, S) {
  const lejos = S < 1 / 3500, tamPersona = Math.min(0.0075 / S, 40), tamBus = 0.004 / S, velBus = 0.03 / S;
  for (let i = 0; i < distanciaBus.length; i++) {
    distanciaBus[i] += velBus * dt;
    colocar(buses, i, recorridosBuses[Math.floor(i / BUSES_POR_RUTA)], distanciaBus[i], 1, tamBus);
  }
  buses.instanceMatrix.needsUpdate = true;
  if (!estadoPersonas.length) return;
  for (let i = 0; i < N_PERSONAS; i++) {
    const p = estadoPersonas[i];
    p.d += p.sentido * 0.004 / S * dt * (1 + (i % 5) * 0.15);
    colocar(personas, i, recorridosPersonas[p.recorrido], p.d, p.sentido, lejos ? 0 : tamPersona);
  }
  personas.instanceMatrix.needsUpdate = true;
}
