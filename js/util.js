export const $ = selector => document.querySelector(selector);
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const aleatorio = (min, max) => min + Math.random() * (max - min);
export function encogerAUnaLinea(el, maximo, minimo) {
  el.style.fontSize = '';
  const cabe = () => {
    const r = document.createRange(); r.selectNodeContents(el);
    const cs = getComputedStyle(el), ancho = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return r.getBoundingClientRect().width <= ancho;
  };
  for (let t = maximo; !cabe() && t > minimo; t -= 0.5) el.style.fontSize = t - 0.5 + 'px';
}
