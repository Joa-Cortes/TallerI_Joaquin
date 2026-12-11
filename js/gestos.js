import { V, zoomAt, panBy } from './vista.js';
import { clamp } from './util.js';

const TOQUE_MS = 280, DOBLE_MS = 320, TOQUE_PX = 10, DOBLE_PX = 48, ARRASTRE_PX = 8;
const GIRO_MIN = 0.12;
const INCLINA_MIN = 18;
const ALINEA_NORTE = 0.12;
const FRENADO = 3.2;
const FRENADO_ZOOM = 5;

const dedos = new Map();
let previo = null;
let ultimoToque = null;
let uno = null;
let dos = null;
let vel = { x: 0, y: 0, t: 0 };
let inercia = null;
let zoomObjetivo = 0, zoomVel = 0;
let punto = { x: 0, y: 0 };
let pinza = { v: 0, t: 0 };

const ahora = () => performance.now();
const zoom = (f, x, y) => { if (V.ar) V.ar.zT = clamp(V.ar.zT * f, 0.01, 100); else zoomAt(f, x, y); };
const norte = yaw => { const vuelta = 2 * Math.PI, k = Math.round(yaw / vuelta); return Math.abs(yaw - k * vuelta) < ALINEA_NORTE ? k * vuelta : null; };

export function iniciarGestos() {
  addEventListener('pointerdown', e => {
    if (e.target.closest('button, a, .hoja, #lupa, #anuncio, #rotulo')) return;
    V.fly = null; V.yawObjetivo = null; V.inclinaObjetivo = null; inercia = null; zoomObjetivo = 0; zoomVel = 0;
    const t = e.timeStamp;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, x0: e.clientX, y0: e.clientY, t0: t, px: e.clientX, py: e.clientY, pt: t });
    previo = null;
    if (dedos.size === 1) {
      const doble = !!ultimoToque && t - ultimoToque.t < DOBLE_MS && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < DOBLE_PX;
      uno = { x0: e.clientX, y0: e.clientY, t0: t, doble, zoomando: false };
      vel = { x: 0, y: 0, t: 0 };
    } else if (dedos.size === 2) {
      uno = null; ultimoToque = null;
      dos = { giro: 0, giraActivo: false, incl: 0, inclActivo: false };
    }
  });

  addEventListener('pointermove', e => {
    const d = dedos.get(e.pointerId);
    if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    const seg = (e.timeStamp - d.pt) / 1000;
    if (dedos.size === 1 && uno && !uno.doble && seg > 0.002) {
      vel.x += ((e.clientX - d.px) / seg - vel.x) * 0.4; vel.y += ((e.clientY - d.py) / seg - vel.y) * 0.4; vel.t = e.timeStamp;
    }
    d.px = e.clientX; d.py = e.clientY; d.pt = e.timeStamp;
  });

  const soltar = e => {
    const d = dedos.get(e.pointerId), t = e.timeStamp, eran = dedos.size;
    dedos.delete(e.pointerId);
    previo = null;
    dedos.forEach(f => { f.lx = f.x; f.ly = f.y; });
    if (!d) return;

    if (eran === 1 && uno) {
      const mov = Math.hypot(d.x - uno.x0, d.y - uno.y0), dur = t - uno.t0;
      if (uno.zoomando) {}
      else if (mov < TOQUE_PX && dur < TOQUE_MS) {
        if (uno.doble) { zoomObjetivo += Math.LN2; punto = { x: d.x, y: d.y }; ultimoToque = null; }
        else ultimoToque = { t, x: d.x, y: d.y };
      } else if (e.type === 'pointerup' && t - vel.t < 90 && Math.hypot(vel.x, vel.y) > 250) {
        const k = Math.min(1, 4000 / Math.hypot(vel.x, vel.y));
        inercia = { vx: vel.x * k, vy: vel.y * k };
      }
      uno = null;
    }

    if (eran === 2 && dos) {
      const otro = dedos.values().next().value;
      const quieto = f => Math.hypot(f.x - f.x0, f.y - f.y0) < TOQUE_PX * 1.4;
      if (otro && quieto(d) && quieto(otro) && t - Math.min(d.t0, otro.t0) < TOQUE_MS + 70 && !dos.giraActivo && !dos.inclActivo) {
        zoomObjetivo -= Math.LN2; punto = { x: (d.x0 + otro.x0) / 2, y: (d.y0 + otro.y0) / 2 };
      } else {
        if (t - pinza.t < 80 && Math.abs(pinza.v) > 0.4) zoomVel = clamp(pinza.v, -3, 3) * 0.6;
        if (dos.giraActivo && !V.ar) { const a = norte(V.yaw); if (a !== null) V.yawObjetivo = a; }
      }
      dos = null;
    }
  };
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);

  addEventListener('wheel', e => {
    V.fly = null; inercia = null; zoomObjetivo = 0; zoomVel = 0;
    if (V.ar) V.ar.zT = clamp(V.ar.zT * Math.exp(-e.deltaY * 0.0015), 0.01, 100);
    else if (e.shiftKey) V.pit = clamp(V.pit + e.deltaY * 0.002, 0.25, 1.45);
    else zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: true });
}

// Suelta cualquier gesto a medias (dedos que nunca se levantaron, inercia, zoom pendiente).
export function reiniciarGestos() {
  dedos.clear(); previo = null; ultimoToque = null; uno = null; dos = null;
  vel = { x: 0, y: 0, t: 0 }; inercia = null; zoomObjetivo = 0; zoomVel = 0; pinza = { v: 0, t: 0 };
}

export function aplicarGestos(dt = 1 / 60) {
  dt = clamp(dt, 0.001, 0.1);

  if (inercia && dedos.size === 0) {
    const k = Math.exp(-FRENADO * dt), cx = innerWidth / 2, cy = innerHeight / 2;
    inercia.vx *= k; inercia.vy *= k;
    panBy(cx, cy, cx + inercia.vx * dt, cy + inercia.vy * dt);
    if (Math.hypot(inercia.vx, inercia.vy) < 20) inercia = null;
  }
  if (Math.abs(zoomObjetivo) > 0.002) {
    const paso = zoomObjetivo * (1 - Math.exp(-dt * 12));
    zoomObjetivo -= paso;
    zoom(Math.exp(paso), punto.x, punto.y);
  } else zoomObjetivo = 0;
  if (dedos.size === 0 && Math.abs(zoomVel) > 0.05) {
    zoom(Math.exp(zoomVel * dt), punto.x, punto.y);
    zoomVel *= Math.exp(-FRENADO_ZOOM * dt);
  } else if (dedos.size) zoomVel = 0;

  if (dedos.size === 1) {
    const d = dedos.values().next().value;
    previo = null;
    if (uno?.doble) {
      if (!uno.zoomando && Math.hypot(d.x - uno.x0, d.y - uno.y0) > ARRASTRE_PX) { uno.zoomando = true; d.ly = d.y; punto = { x: uno.x0, y: uno.y0 }; }
      if (uno.zoomando) { zoom(Math.exp((d.y - d.ly) * 0.01), punto.x, punto.y); d.lx = d.x; d.ly = d.y; }
      return;
    }
    if (d.x !== d.lx || d.y !== d.ly) { panBy(d.lx, d.ly, d.x, d.y); d.lx = d.x; d.ly = d.y; }
    return;
  }
  if (dedos.size < 2) return;

  const it = dedos.values(), a = it.next().value, b = it.next().value;
  const dist = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (previo && dist > 1 && previo.dist > 1) {
    const f = dist / previo.dist;
    if (Math.abs(f - 1) > 1e-4) {
      zoom(f, mx, my);
      pinza = { v: pinza.v + (Math.log(f) / dt - pinza.v) * 0.3, t: ahora() };
      punto = { x: mx, y: my };
    }
    if (!V.ar) {
      let da = ang - previo.ang;
      da -= Math.round(da / 6.2832) * 6.2832;
      if (dos) {
        if (!dos.giraActivo) { dos.giro += da; if (Math.abs(dos.giro) > GIRO_MIN) dos.giraActivo = true; }
        else V.yaw += da;
        if (!dos.inclActivo) { dos.incl += my - previo.my; if (Math.abs(dos.incl) > INCLINA_MIN) dos.inclActivo = true; }
        else V.pit = clamp(V.pit + (my - previo.my) * 0.006, 0.25, 1.45);
      }
    }
  }
  previo = { dist, ang, my };
}
