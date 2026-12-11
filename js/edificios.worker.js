importScripts('https://cdn.jsdelivr.net/npm/earcut@2.2.4/dist/earcut.min.js');

const cancelados = new Set();
const ALTURA_PISO = 3;
const color = (paleta, pisos) => paleta[Math.min(Math.max(pisos, 1), paleta.length) - 1];
const azar = n => (Math.imul(n | 0, 2654435761) >>> 24) / 255;
const tono = (c, j, variacion) => { const f = 1 + (j - 0.5) * variacion; return [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)]; };

function buscarResalte(dv, inicios, A, B, punto) {
  const ancho = B.x - A.x, alto = B.n - A.n, px = punto.x, pz = -punto.n;
  let mejor = -1, mejorD = 25 * 25;
  for (const p of inicios) {
    const nv = dv.getUint8(p + 1), xs = new Float64Array(nv), zs = new Float64Array(nv);
    let cx = 0, cz = 0;
    for (let i = 0; i < nv; i++) {
      xs[i] = A.x + (dv.getUint16(p + 2 + 4 * i, true) / 32767.5 - 0.5) * ancho;
      zs[i] = -(A.n + (dv.getUint16(p + 4 + 4 * i, true) / 32767.5 - 0.5) * alto);
      cx += xs[i]; cz += zs[i];
    }
    let dentro = false;
    for (let i = 0, j = nv - 1; i < nv; j = i++) if ((zs[i] > pz) !== (zs[j] > pz) && px < (xs[j] - xs[i]) * (pz - zs[i]) / (zs[j] - zs[i]) + xs[i]) dentro = !dentro;
    if (dentro) return p;
    const d = (cx / nv - px) ** 2 + (cz / nv - pz) ** 2;
    if (d < mejorD) { mejorD = d; mejor = p; }
  }
  return mejor;
}

function armarLote(dv, offsets, desde, hasta, A, B, col, azul, variacion, resalte) {
  let nVert = 0, nIdx = 0;
  for (let k = desde; k < hasta; k++) {
    const nv = dv.getUint8(offsets[k] + 1);
    nVert += 2 * nv;
    nIdx += 3 * Math.max(0, nv - 2) + 6 * nv;
  }
  const pos = new Float32Array(nVert * 3), cl = new Uint8Array(nVert * 3), idx = new Uint32Array(nIdx);
  const ancho = B.x - A.x, alto = B.n - A.n, plano = [];
  let v = 0, ni = 0;

  for (let k = desde; k < hasta; k++) {
    const p = offsets[k], b0 = dv.getUint8(p), pisos = b0 & 127, nv = dv.getUint8(p + 1);
    const h = pisos * ALTURA_PISO, c = resalte && p === resalte.offset ? resalte.color : tono(color(b0 & 128 ? col : azul, pisos), azar(p), variacion);
    plano.length = 2 * nv;
    for (let i = 0; i < nv; i++) {
      const X = A.x + (dv.getUint16(p + 2 + 4 * i, true) / 32767.5 - 0.5) * ancho;
      const Z = -(A.n + (dv.getUint16(p + 4 + 4 * i, true) / 32767.5 - 0.5) * alto);
      const abajo = (v + i) * 3, arriba = (v + nv + i) * 3;
      pos[abajo] = X; pos[abajo + 1] = 0; pos[abajo + 2] = Z;
      pos[arriba] = X; pos[arriba + 1] = h; pos[arriba + 2] = Z;
      cl[abajo] = cl[arriba] = c[0]; cl[abajo + 1] = cl[arriba + 1] = c[1]; cl[abajo + 2] = cl[arriba + 2] = c[2];
      plano[2 * i] = X; plano[2 * i + 1] = Z;
    }
    const techo = earcut(plano);
    for (let q = 0; q < techo.length; q++) idx[ni++] = v + nv + techo[q];
    for (let i = 0; i < nv; i++) {
      const j = i + 1 === nv ? 0 : i + 1;
      idx[ni++] = v + i; idx[ni++] = v + j; idx[ni++] = v + nv + j;
      idx[ni++] = v + i; idx[ni++] = v + nv + j; idx[ni++] = v + nv + i;
    }
    v += 2 * nv;
  }
  return { pos, cl, idx: idx.slice(0, ni) };
}

const CARAS = [4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];

function armarSimples(dv, offsets, desde, hasta, A, B, col, azul, variacion, areaMinima, resalte) {
  const n = hasta - desde, pos = new Float32Array(n * 24), cl = new Uint8Array(n * 24), idx = new Uint32Array(n * 30);
  const ancho = B.x - A.x, alto = B.n - A.n;
  let cajas = 0;
  for (let k = desde; k < hasta; k++) {
    const p = offsets[k], b0 = dv.getUint8(p), nv = dv.getUint8(p + 1);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < nv; i++) {
      const X = A.x + (dv.getUint16(p + 2 + 4 * i, true) / 32767.5 - 0.5) * ancho;
      const Z = -(A.n + (dv.getUint16(p + 4 + 4 * i, true) / 32767.5 - 0.5) * alto);
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z;
    }
    const esResalte = resalte && p === resalte.offset;
    if (!esResalte && (x1 - x0) * (z1 - z0) < areaMinima) continue;
    const pisos = b0 & 127, h = pisos * ALTURA_PISO, c = esResalte ? resalte.color : tono(color(b0 & 128 ? col : azul, pisos), azar(p), variacion), v = cajas * 8;
    [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([X, Z], i) => {
      pos.set([X, 0, Z], (v + i) * 3); pos.set([X, h, Z], (v + 4 + i) * 3);
      cl.set(c, (v + i) * 3); cl.set(c, (v + 4 + i) * 3);
    });
    for (let i = 0; i < 30; i++) idx[cajas * 30 + i] = v + CARAS[i];
    cajas++;
  }
  return { pos: pos.slice(0, cajas * 24), cl: cl.slice(0, cajas * 24), idx: idx.slice(0, cajas * 30) };
}

function armarCajas(bytes, A, B, G, paso, col, azul, variacion) {
  let celdas = bytes;
  if (paso > 1) {
    const juntas = new Map();
    for (let p = 0; p < bytes.length; p += 4) {
      const clave = (bytes[p] / paso | 0) * 256 + (bytes[p + 1] / paso | 0), ocupa = bytes[p + 3] / 255;
      const e = juntas.get(clave) || [0, 0, 0];
      e[0] += ocupa; e[1] += ocupa * (bytes[p + 2] & 127); e[2] += bytes[p + 2] & 128 ? ocupa : 0;
      juntas.set(clave, e);
    }
    celdas = new Uint8Array(juntas.size * 4);
    let p = 0;
    for (const [clave, [ocupa, ocupaPisos, ocupaQ]] of juntas) {
      celdas[p++] = clave >> 8;
      celdas[p++] = clave & 255;
      celdas[p++] = Math.max(1, Math.round(ocupaPisos / ocupa)) | (ocupaQ > ocupa / 2 ? 128 : 0);
      celdas[p++] = Math.min(255, Math.round(ocupa / (paso * paso) * 255));
    }
  }

  const n = celdas.length / 4, pos = new Float32Array(n * 24), cl = new Uint8Array(n * 24), idx = new Uint32Array(n * 30);
  const celdasPorLado = G / paso, anchoCelda = (B.x - A.x) / celdasPorLado, altoCelda = (B.n - A.n) / celdasPorLado;
  let cajas = 0;
  for (let p = 0; p < celdas.length; p += 4) {
    const ocupacion = celdas[p + 3] / 255;
    if (ocupacion < 0.12) continue;
    const lado = Math.min(1, Math.sqrt(ocupacion) * 1.05) * 0.5;
    const X = A.x + (celdas[p] + 0.5) * anchoCelda, Z = -(A.n + (celdas[p + 1] + 0.5) * altoCelda);
    const hx = Math.abs(anchoCelda) * lado, hz = Math.abs(altoCelda) * lado;
    const pisos = celdas[p + 2] & 127, h = pisos * ALTURA_PISO, c = tono(color(celdas[p + 2] & 128 ? col : azul, pisos), azar(celdas[p] * 256 + celdas[p + 1]), variacion), v = cajas * 8;
    [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].forEach(([dx, dz], i) => {
      pos.set([X + dx, 0, Z + dz], (v + i) * 3); pos.set([X + dx, h, Z + dz], (v + 4 + i) * 3);
      cl.set(c, (v + i) * 3); cl.set(c, (v + 4 + i) * 3);
    });
    for (let i = 0; i < 30; i++) idx[cajas * 30 + i] = v + CARAS[i];
    cajas++;
  }
  return { pos: pos.slice(0, cajas * 24), cl: cl.slice(0, cajas * 24), idx: idx.slice(0, cajas * 30) };
}

async function traer(url) {
  const pedir = async () => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r; };
  try {
    const cache = await caches.open('edif-v1');
    let r = await cache.match(url);
    if (!r) { r = await pedir(); cache.put(url, r.clone()).catch(() => {}); }
    return await r.arrayBuffer();
  } catch {
    return (await pedir()).arrayBuffer();
  }
}

const descomprimir = buf => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const esperar = () => new Promise(r => setTimeout(r, 0));
const enviar = (id, r) => self.postMessage({ id, ...r }, [r.pos.buffer, r.cl.buffer, r.idx.buffer]);

self.onmessage = async ev => {
  const { id, url, A, B, col, azul, fx, fn, cancel, lejos, lote, variacion = 0, simple = 0, resalte: punto } = ev.data;
  if (cancel) { cancelados.add(id); return; }
  try {
    let buf = await traer(url);
    const cabecera = new Uint8Array(buf, 0, 2);
    if (cabecera[0] === 0x1f && cabecera[1] === 0x8b) buf = await descomprimir(buf);

    if (lejos) {
      enviar(id, armarCajas(new Uint8Array(buf), A, B, lejos.G, lejos.paso, col, azul, variacion));
      self.postMessage({ id, last: true });
      return;
    }

    const dv = new DataView(buf), ancho = B.x - A.x, alto = B.n - A.n, inicios = [], distancias = [];
    for (let p = 0; p < dv.byteLength;) {
      const nv = dv.getUint8(p + 1);
      inicios.push(p);
      const X = A.x + (dv.getUint16(p + 2, true) / 32767.5 - 0.5) * ancho, N = A.n + (dv.getUint16(p + 4, true) / 32767.5 - 0.5) * alto;
      distancias.push((X - fx) ** 2 + (N - fn) ** 2);
      p += 2 + 4 * nv;
    }
    const resalte = punto ? { offset: buscarResalte(dv, inicios, A, B, punto), color: punto.color } : null;
    const orden = Int32Array.from(inicios.keys()).sort((a, b) => distancias[a] - distancias[b]);
    const offsets = Int32Array.from(orden, i => inicios[i]);
    for (let desde = 0; desde < offsets.length; desde += lote) {
      if (cancelados.has(id)) { cancelados.delete(id); break; }
      const hasta = Math.min(offsets.length, desde + lote);
      enviar(id, simple ? armarSimples(dv, offsets, desde, hasta, A, B, col, azul, variacion, simple, resalte) : armarLote(dv, offsets, desde, hasta, A, B, col, azul, variacion, resalte));
      await esperar();
    }
    cancelados.delete(id);
    self.postMessage({ id, last: true });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
