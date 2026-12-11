import { $, encogerAUnaLinea } from './util.js';

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('sin service worker', e)));
}

const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANUNCIOS = [
  { clave: 'vagos-anuncio-10s', ms: 10000, texto: 'Instala Los «Vagos»' },
  { clave: 'vagos-anuncio-60s', ms: 60000, texto: 'Instala Los «Vagos»' }
];
const textoIOS = 'Toca Compartir y «Añadir a inicio».';

const memoria = new Set();
const yaSalio = clave => { try { return localStorage.getItem(clave) === '1'; } catch { return memoria.has(clave); } };
const anotar = clave => { memoria.add(clave); try { localStorage.setItem(clave, '1'); } catch {} };

let oferta = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); oferta = e; });
addEventListener('appinstalled', () => { oferta = null; ANUNCIOS.forEach(a => anotar(a.clave)); ocultar(); });

const caja = $('#anuncio'), texto = $('#anuncioTxt'), si = $('#anuncioOk');
let reloj = 0;
function ocultar() { clearTimeout(reloj); caja.hidden = true; }
function ajustarTexto() {
  if (!caja.hidden) encogerAUnaLinea(texto, 19, 13);
}
addEventListener('resize', ajustarTexto);
function mostrar(a) {
  anotar(a.clave);
  texto.textContent = oferta ? a.texto : textoIOS;
  si.hidden = !oferta;
  caja.hidden = false;
  ajustarTexto();
  reloj = setTimeout(ocultar, 10000);
}
$('#anuncioX').onclick = ocultar;
si.onclick = async () => {
  const o = oferta; ocultar(); if (!o) return;
  oferta = null; o.prompt(); await o.userChoice.catch(() => {});
};

for (const a of ANUNCIOS) {
  if (yaSalio(a.clave)) continue;
  let intentos = 0;
  setTimeout(function intentar() {
    if (instalada() || yaSalio(a.clave) || ++intentos > 300) return;
    const puede = (oferta || esIOS) && $('#tuto').hidden && caja.hidden;
    if (puede) mostrar(a); else setTimeout(intentar, 1000);
  }, a.ms);
}
