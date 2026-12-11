export const Q = { lat: 4.7094, lon: -74.1028 };
export const M_POR_GRADO_LON = 111320 * Math.cos(Q.lat * Math.PI / 180);
export const M_POR_GRADO_LAT = 110574;

export const aMetros = (lat, lon) => ({ x: (lon - Q.lon) * M_POR_GRADO_LON, n: (lat - Q.lat) * M_POR_GRADO_LAT });
export const aLonLat = (x, n) => ({ lon: Q.lon + x / M_POR_GRADO_LON, lat: Q.lat + n / M_POR_GRADO_LAT });

export const colDeLon = (lon, z) => (lon + 180) / 360 * 2 ** z;
export const filaDeLat = (lat, z) => {
  const r = lat * Math.PI / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z;
};
export const lonDeCol = (x, z) => x / 2 ** z * 360 - 180;
export const latDeFila = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;

export const cajaDeMosaico = (x, y, z) => [aMetros(latDeFila(y, z), lonDeCol(x, z)), aMetros(latDeFila(y + 1, z), lonDeCol(x + 1, z))];

export function enAnillo(x, y, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

export const poligonos = g => g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
