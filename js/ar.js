import * as THREE from 'three';
import { renderer, scene, camera, anchor } from './escena.js';
import { V, arDist } from './vista.js';
import { textoFijar, modoAR, estadoCamara } from './interfaz.js';
import { $ } from './util.js';
import { MEDIAPIPE, MODELO_MANO } from './config.js';

const qTmp = new THREE.Quaternion(), vTmp = new THREE.Vector3();

function nuevoAR() {
  V.ar = { S0: V.S, zT: 1, d0: 1 };
  V.ar.d0 = Math.max(arDist(), 0.2);
}

function resetVista() {
  V.ar = null;
  anchor.matrixAutoUpdate = true; anchor.position.set(0, 0, 0); anchor.quaternion.identity(); anchor.scale.set(1, 1, 1); anchor.visible = true;
  reticula.visible = false;
  camera.fov = 45; camera.near = 0.01; camera.far = 400; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  modoAR(false); textoFijar('Fijar mapa');
  sincronizarCamara();
}

let pidiendoCamara = false;
const camaraEncendida = () => document.body.classList.contains('cam');
const sincronizarCamara = aviso => estadoCamara({ activa: camaraEncendida(), bloqueada: V.xr || V.palma, aviso });

export async function abrirCamara() {
  if (camaraEncendida()) return true;
  pidiendoCamara = true;
  try {
    $('#cam').srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    await $('#cam').play();
    document.body.classList.add('cam');
    return true;
  } catch (e) {
    const v = $('#cam');
    if (v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; }
    console.warn('sin cámara', e);
    sincronizarCamara('Sin permiso');
    return false;
  } finally { pidiendoCamara = false; sincronizarCamara(); }
}
function cerrarCamara() {
  const v = $('#cam');
  if (v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; }
  document.body.classList.remove('cam');
  sincronizarCamara();
}
export function alternarCamara() {
  if (V.xr || V.palma || pidiendoCamara) return;
  if (camaraEncendida()) cerrarCamara(); else abrirCamara();
}

const reticula = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
reticula.matrixAutoUpdate = false; reticula.visible = false; reticula.renderOrder = 99; scene.add(reticula);

const xr = { sesion: null, hitTest: null, sueloY: null };
const mPose = new THREE.Matrix4(), origen = new THREE.Vector3(), direccion = new THREE.Vector3(), escTmp = new THREE.Vector3();
export const soporteSuelo = navigator.xr ? navigator.xr.isSessionSupported('immersive-ar').catch(() => false) : Promise.resolve(false);

let camaraAntesDelSuelo = false;
export async function iniciarSuelo() {
  camaraAntesDelSuelo = camaraEncendida();
  cerrarCamara();
  let s;
  try { s = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: $('#ui') } }); }
  catch (e) { if (camaraAntesDelSuelo) abrirCamara(); throw e; }
  s.addEventListener('end', () => { V.xr = false; xr.sesion = null; xr.hitTest = null; resetVista(); if (camaraAntesDelSuelo) abrirCamara(); });
  s.addEventListener('select', colocar);
  try {
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(s);
    V.xr = true; xr.sesion = s; anchor.visible = false; xr.sueloY = null;
    const viewer = await s.requestReferenceSpace('viewer');
    try { xr.hitTest = await s.requestHitTestSource({ space: viewer, entityTypes: ['plane', 'point'] }); }
    catch { xr.hitTest = await s.requestHitTestSource({ space: viewer }); }
  } catch (e) {
    await s.end().catch(() => {});
    throw e;
  }
  modoAR(true); textoFijar('Salir'); sincronizarCamara();
}

export function pasoSuelo(frame) {
  const rs = renderer.xr.getReferenceSpace(), pose = frame.getViewerPose(rs);
  if (!pose) return;
  mPose.fromArray(pose.transform.matrix); origen.setFromMatrixPosition(mPose); direccion.set(0, 0, -1).transformDirection(mPose);
  if (xr.sueloY == null) xr.sueloY = origen.y - 1.25;
  const hits = xr.hitTest ? frame.getHitTestResults(xr.hitTest) : [], hit = hits.length && hits[0].getPose(rs);
  if (hit) { const y = hit.transform.position.y; if (y < origen.y - 0.3) xr.sueloY = y; }
  if (V.ar) {
    if (hit) { const p = hit.transform.position; if (Math.hypot(p.x - anchor.position.x, p.z - anchor.position.z) < 0.6) anchor.position.y += (p.y - anchor.position.y) * 0.15; }
    return;
  }
  if (hit) { reticula.matrix.fromArray(hit.transform.matrix); reticula.material.color.set(0x2ee87a); reticula.visible = true; return; }
  if (direccion.y < -0.12) {
    const k = (xr.sueloY - origen.y) / direccion.y;
    reticula.matrix.makeTranslation(origen.x + direccion.x * k, xr.sueloY, origen.z + direccion.z * k);
    reticula.material.color.set(0xffffff); reticula.visible = true;
  } else reticula.visible = false;
}

function colocar() {
  if (V.ar || !reticula.visible) return;
  reticula.matrix.decompose(anchor.position, qTmp, escTmp); anchor.scale.set(1, 1, 1);
  const dx = anchor.position.x - camera.position.x, dz = anchor.position.z - camera.position.z;
  anchor.quaternion.setFromAxisAngle(vTmp.set(0, 1, 0), Math.atan2(-dx, -dz));
  anchor.visible = true; reticula.visible = false; anchor.updateMatrixWorld(true);
  nuevoAR();
}

export const enSesionXR = () => !!xr.sesion;
export const terminarSuelo = () => xr.sesion?.end();

const mano = { detector: null, tVideo: -1, f: 0, pos: new THREE.Vector3(), q: new THREE.Quaternion(), visible: false, tVisto: 0, tProc: 0 };
const A_THREE = new THREE.Matrix4().makeScale(1, -1, -1);
const PALMA = [0, 1, 5, 9, 13, 17];

function ajustarCamaraAlVideo() {
  const v = $('#cam'), sc = Math.max(innerWidth / v.videoWidth, innerHeight / v.videoHeight);
  camera.position.set(0, 0, 0); camera.quaternion.identity(); camera.near = 0.01; camera.far = 50; camera.aspect = innerWidth / innerHeight;
  camera.fov = 2 * Math.atan(innerHeight / 2 / (mano.f * sc)) * 180 / Math.PI;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
export const ajustarPalmaAlRedimensionar = ajustarCamaraAlVideo;

let camaraAntesDeLaPalma = false;
export async function iniciarPalma() {
  camaraAntesDeLaPalma = camaraEncendida();
  try { await prepararPalma(); }
  catch (e) { if (!camaraAntesDeLaPalma) cerrarCamara(); throw e; }
}
async function prepararPalma() {
  if (!(await abrirCamara())) throw new Error('sin cámara');
  const v = $('#cam');
  if (!v.videoWidth) await new Promise((r, rej) => {
    const t = setTimeout(() => rej(new Error('la cámara no entregó video')), 8000);
    v.addEventListener('loadedmetadata', () => { clearTimeout(t); r(); }, { once: true });
  });
  if (!mano.detector) {
    const { FilesetResolver, HandLandmarker } = await import(MEDIAPIPE + '/vision_bundle.mjs');
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE + '/wasm');
    const opciones = delegado => ({ baseOptions: { modelAssetPath: MODELO_MANO, delegate: delegado }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { mano.detector = await HandLandmarker.createFromOptions(fileset, opciones('GPU')); }
    catch { mano.detector = await HandLandmarker.createFromOptions(fileset, opciones('CPU')); }
  }
  V.palma = true; sincronizarCamara(); mano.visible = false; mano.tVideo = -1; anchor.visible = false;
  mano.f = Math.max(v.videoWidth, v.videoHeight) / 2 / Math.tan(32.5 * Math.PI / 180);
  ajustarCamaraAlVideo();
  modoAR(true); textoFijar('Salir');
}

export const enModoPalma = () => V.palma;
export function terminarPalma() { V.palma = false; resetVista(); if (!camaraAntesDeLaPalma) cerrarCamara(); }

function ponerMapaEnMano(P, t, suavizado) {
  const pos = new THREE.Vector3(), q = new THREE.Quaternion();
  P.decompose(pos, q, escTmp);
  if (!mano.visible) { mano.pos.copy(pos); mano.q.copy(q); }
  else { const a = pos.distanceTo(mano.pos) > 0.05 ? Math.min(1, suavizado * 1.8) : suavizado; mano.pos.lerp(pos, a); mano.q.slerp(q, a); }
  anchor.position.copy(mano.pos); anchor.quaternion.copy(mano.q); anchor.scale.set(1, 1, 1); anchor.visible = true; anchor.updateMatrixWorld(true);
  ajustarCamaraAlVideo();
  mano.tVisto = t;
  mano.visible = true;
  if (!V.ar) { V.ar = { S0: V.S, zT: 1, d0: 1 }; V.ar.d0 = Math.max(arDist(), 0.1); }
}

function manoPerdida(t) {
  if (mano.visible && t - mano.tVisto > 500) { mano.visible = false; anchor.visible = false; }
}

export function pasoPalma(t) {
  const v = $('#cam');
  if (!mano.detector || !v.videoWidth || v.currentTime === mano.tVideo || t - mano.tProc < 30) return;
  mano.tVideo = v.currentTime; mano.tProc = t;
  const r = mano.detector.detectForVideo(v, t), L = r.landmarks?.[0], W = r.worldLandmarks?.[0];
  if (!L || !W) {
    manoPerdida(t);
    return;
  }

  const f = mano.f, cx = v.videoWidth / 2, cy = v.videoHeight / 2, AtA = new Array(9).fill(0), Atb = [0, 0, 0];
  for (const i of PALMA) {
    const u = L[i].x * v.videoWidth - cx, w = L[i].y * v.videoHeight - cy;
    const filas = [[[f, 0, -u], u * W[i].z - f * W[i].x], [[0, f, -w], w * W[i].z - f * W[i].y]];
    for (const [a, rhs] of filas) for (let j = 0; j < 3; j++) { for (let k = 0; k < 3; k++) AtA[j * 3 + k] += a[j] * a[k]; Atb[j] += a[j] * rhs; }
  }
  const traslacion = new THREE.Vector3(...Atb).applyMatrix3(new THREE.Matrix3().fromArray(AtA).invert());
  if (!(traslacion.z > 0.05)) return;

  const P = i => new THREE.Vector3(W[i].x, W[i].y, W[i].z), p0 = P(0), p5 = P(5), p9 = P(9), p17 = P(17);
  const arriba = new THREE.Vector3().crossVectors(p5.clone().sub(p0), p17.clone().sub(p0)).normalize();
  if (arriba.z > 0) arriba.negate();
  const norte = p9.clone().sub(p0); norte.addScaledVector(arriba, -norte.dot(arriba)).normalize();
  const sur = norte.clone().negate(), este = new THREE.Vector3().crossVectors(arriba, sur);
  const centro = p0.clone().add(p5).add(p9).add(p17).multiplyScalar(0.25).add(traslacion).addScaledVector(arriba, 0.015);
  ponerMapaEnMano(new THREE.Matrix4().makeBasis(este, arriba, sur).setPosition(centro).premultiply(A_THREE), t, 0.25);
}

export const enAR = () => V.xr || V.palma;
export const salirDeAR = () => { if (V.xr) terminarSuelo(); else if (V.palma) terminarPalma(); };
