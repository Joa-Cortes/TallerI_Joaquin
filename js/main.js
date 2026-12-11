import * as THREE from 'three';
import { renderer, scene, camera } from './escena.js';
import { V, conSilueta, applyView, avanzarVista, actualizarBrujula, siguienteLugar, irAlSiguienteLugar, irAVistaInicial } from './vista.js';
import { iniciarGestos, aplicarGestos, reiniciarGestos } from './gestos.js';
import { iniciarCiudad, cargarQuirigua, cargarDetalle, actualizarMundo, aplicarSilueta } from './ciudad.js';
import { actualizarEdificios, pasoEdificios, estadisticas } from './edificios.js';
import { iniciarPersonas, actualizarTrafico } from './trafico.js';
import * as ui from './interfaz.js';
import * as ar from './ar.js';
import { $ } from './util.js';
import { RESOLUCION } from './config.js';
import './pwa.js';

iniciarGestos();
iniciarCiudad().catch(e => console.error('no cargó la silueta de Bogotá', e));
cargarQuirigua().then(iniciarPersonas).catch(e => console.warn('sin contorno de Quirigua', e));

$('#bCam').onclick = ar.alternarCamara;
$('#bGo').onclick = irAlSiguienteLugar;
// Panel con el nombre: vuelve a la vista inicial y suelta lo que haya quedado trabado
// (gestos a medias, vuelos, giros). No toca los edificios ni el dibujo.
const rotulo = $('#rotulo');
function alRotulo() {
  reiniciarGestos();
  irAVistaInicial();
  msPromedio = 16; ultimoCambio = performance.now();
}
rotulo.onclick = alRotulo;
rotulo.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alRotulo(); } };
$('#bN').onclick = () => { if (!V.ar) V.yawObjetivo = 0; };
$('#bFix').onclick = async () => { if (ar.enAR()) ar.salirDeAR(); else ui.mostrarModos(await ar.soporteSuelo); };

const elegir = iniciar => async () => {
  ui.ocultarModos();
  try { await iniciar(); }
  catch (e) {
    console.warn('no se pudo fijar el mapa', e);
    ar.salirDeAR();
    ui.textoFijar('No se pudo');
    setTimeout(() => { if (!ar.enAR()) ui.textoFijar('Fijar mapa'); }, 2500);
  }
};
$('#mSuelo').onclick = elegir(ar.iniciarSuelo);
$('#mPalma').onclick = elegir(ar.iniciarPalma);
$('#mNo').onclick = ui.ocultarModos;
$('#ui').addEventListener('beforexrselect', e => { if (e.target.closest('button, a, .hoja, #lupa, #anuncio, #rotulo')) e.preventDefault(); });

addEventListener('resize', () => {
  if (V.xr) return;
  renderer.setSize(innerWidth, innerHeight);
  if (V.palma) ar.ajustarPalmaAlRedimensionar();
  else { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
});

if (location.search.includes('debug')) window.__mapa = { V, camera, estadisticas };

let nivelRes = RESOLUCION.niveles.findIndex(r => r <= devicePixelRatio);
if (nivelRes < 0) nivelRes = RESOLUCION.niveles.length - 1;
let msPromedio = 16, desde = 0, ultimoCambio = 0;
const resolucionFija = location.search.includes('res=fija');
function ajustarResolucion(dt, ahora) {
  if (resolucionFija || V.xr || V.palma || document.hidden) return;
  msPromedio += (dt * 1000 - msPromedio) * 0.06;
  if (ahora - ultimoCambio < 2500) return;
  const baja = msPromedio > RESOLUCION.bajarSobreMs && nivelRes < RESOLUCION.niveles.length - 1;
  const sube = msPromedio < RESOLUCION.subirBajoMs && nivelRes > 0 && ahora - ultimoCambio > 12000;
  if (!baja && !sube) return;
  nivelRes += baja ? 1 : -1; ultimoCambio = ahora; msPromedio = 16;
  renderer.setPixelRatio(Math.min(devicePixelRatio, RESOLUCION.niveles[nivelRes]));
  renderer.setSize(innerWidth, innerHeight);
}

const reloj = new THREE.Clock();
let tRapido = 0, tLento = 0;

renderer.setAnimationLoop((_, frame) => {
  if (V.palma) ar.pasoPalma(performance.now());
  if (V.xr && frame) ar.pasoSuelo(frame);

  const dt = Math.min(reloj.getDelta(), 0.1);
  ajustarResolucion(dt, performance.now());
  avanzarVista(dt);
  aplicarGestos(dt);
  pasoEdificios();
  applyView();
  actualizarBrujula();
  aplicarSilueta(conSilueta());
  ui.girarAguja(V.yaw);
  ui.textoIr('Ir a ' + siguienteLugar().nombre);

  tRapido += dt;
  if (tRapido > 0.12) { tRapido = 0; actualizarEdificios(V.foc); }
  tLento += dt;
  if (tLento > 0.4) {
    tLento = 0;
    actualizarMundo(V.foc);
    if (V.S > 1 / 20000) cargarDetalle(V.foc);
  }

  actualizarTrafico(dt, V.S);
  ui.colocarMarcadores();
  renderer.render(scene, camera);
});
