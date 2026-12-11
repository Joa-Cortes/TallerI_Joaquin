export const PALETA = { papel: '#F5F1D5', azul: '#22416B', naranja: '#EC8037', verde: '#2E9E57', tinta: '#121D2E', bus: '#D62828', sombraMapa: '#CFC297', luzMapa: '#F5F1D5' };

export const PISOS = [[1, '#F8E3BA'], [2, '#F5CE90'], [3, '#F2BC72'], [4, '#EE9F52'], [5, '#EC8037'], [6, '#D4702A'], [8, '#B0551F'], [11, '#8A3F18'], [16, '#6A2F14'], [25, '#4A200E'], [40, '#321608']];
export const PISOS_FUERA = [[1, '#C9D6E2'], [2, '#B3C4D4'], [3, '#9CB2C7'], [4, '#86A0BA'], [5, '#7894AE'], [6, '#5F809F'], [8, '#486C8F'], [11, '#335A80'], [16, '#264A6D'], [25, '#1C3856'], [40, '#121D2E']];
export const PISOS_MAX = 40;
export const VARIACION_TONO = 0.2;

export const TERRENO = ['#9F9C87', '#B7AB80', '#CFC297', '#DDD2A5', '#ECE2B8', '#F5F1D5', '#FAF7E6'];

export const EXAGERACION_V = 3;

export const ESCALA_MIN = 1 / 60000;
export const ESCALA_BOGOTA = ESCALA_MIN * 1.3 * 1.3;
export const ESCALA_MIN_MUNDO = 1 / 25000000;
export const ESCALA_MAX = 1 / 1000;

export const DETALLE = {
  z: 15,
  escalaVisible: 1 / 32000,
  escalaConLejos: 1 / 20000,
  escalaFino: 1 / 12000,
  alcance: 6400,
  alcanceFino: 3200,
  maxFinos: 24,
  maxMedios: 80,
  areaMinimaCaja: 50,
  descargasSimultaneas: 8,
  edificiosPorLote: 2500,
  edificiosPorLoteCaja: 6000
};

export const LEJOS = {
  z: 13,
  escalaVisible: 1 / 600000,
  maxMosaicos: 40,
  alcance: 45000,
  pxMinimoCaja: 1.5
};

export const FUERA_URBANO = { color: '#C9A06A', opacidad: 0.28 };
export const LOCALIDADES = { color: '#22416B', opacidad: 0.4 };

export const SATELITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
export const SAT_ZOOM_CIUDAD = 13;
export const SAT_ZOOM_DETALLE = 16;
export const SAT_NIVELES_MUNDO = [3, 6, 9, 12, 15];
export const TERRENO_COLOR_REAL = 0;

export const AR_EXPONENTE = 2.5;
export const AR_DIST_MIN = 0.05;

export const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
export const MODELO_MANO = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const RESOLUCION = { niveles: [1.5, 1.25, 1], bajarSobreMs: 30, subirBajoMs: 18 };
