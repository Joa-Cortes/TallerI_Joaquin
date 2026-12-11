# Los «vagos»

Página para abrir desde un QR: https://joa-cortes.github.io/TallerI_Joaquin/

Muestra el perímetro urbano de Bogotá en un satelital de varios tonos (de ocre oscuro a crema, como la carta del póster) con los edificios en 3D: azules en toda la ciudad y naranjas en Quirigua, cada altura con su propio tono. Los edificios aparecen desde unos 16 km de vista (antes había que acercarse mucho más). Se puede fijar el mapa en el suelo, en una mesa o en la palma de la mano, con la cámara de fondo.

## Cómo se usa
- Arrastrar mueve el mapa. Pellizcar hace zoom, desde toda Bogotá hasta una cuadra. Dos dedos hacia arriba o abajo inclinan el mapa; girándolos, lo giran.
- La mira amarilla marca el centro de Quirigua. El botón del centro lleva hasta allí («Ir a Quirigua») y vuelve a la ciudad completa («Ver Bogotá»).
- Sin cámara (mapa virtual) el mapa no tiene bordes: alrededor de Bogotá se ve el satélite del mundo y se puede alejar hasta ver el planeta. Lo que no es Bogotá urbana lleva un velo naranja grisáceo (`FUERA_URBANO` en `js/config.js`) y el perímetro urbano siempre tiene su contorno naranja. Con la cámara encendida, o con el mapa fijado en el espacio, solo se ve el perímetro urbano.
- Gestos al estilo Google Maps: arrastrar mueve el mapa y al soltar sigue deslizándose (inercia); doble toque acerca; doble toque y arrastrar hacia abajo acerca (hacia arriba aleja); un toque con dos dedos aleja; pellizcar hace zoom; dos dedos girando giran el mapa solo si el giro es intencional (casi al norte se alinea); dos dedos subiendo o bajando inclinan. Los umbrales están al comienzo de `js/gestos.js`.
- Edificios: con forma exacta hasta 3,2 km del centro y a partir de la escala 1:12.000; más lejos, hasta 6,4 km, una caja por edificio (sin las construcciones de menos de 50 m²); y toda la ciudad con `data/edif_lod`, si existe, cuyo detalle de cada mosaico se elige por píxeles (celdas de 1 a 32 × ~19 m, nunca más pequeñas que `LEJOS.pxMinimoCaja` px) hasta una vista de unos 800 km. Si existe `edif_lod`, el detalle exacto aparece desde 1:20.000 (`DETALLE.escalaConLejos`). Lo que queda fuera de pantalla no se dibuja.
- Velocidad: la resolución del lienzo se ajusta sola según los fotogramas por segundo (`RESOLUCION` en `js/config.js`; con `?res=fija` en la URL se desactiva).
- Tres lugares: **Bogotá**, **Quirigua** y **Aquí** (edificio Rogelio Salmona de la Universidad Nacional, en verde, 4°38'2,539" N 74°5'11,964" O). El botón del medio los recorre en ese orden y su rótulo dice a cuál va («Ir a …»); si ya estás en el siguiente, lo salta. Las coordenadas de «Aquí» están en `js/vista.js` (`AQUI`).
- El panel azul de arriba a la izquierda (el nombre) devuelve el mapa a la vista inicial de Bogotá (norte arriba, inclinación de partida) y suelta gestos o vuelos que hayan quedado trabados. No recarga ni cambia los edificios. Código: `alRotulo` en `js/main.js`.
- Las marcas **Quirigua** y **Aquí** del mapa: un toque lleva al lugar y un doble toque (o doble clic) lleva a la vista de Bogotá. El tiempo entre toques está en `DOBLE_MARCA_MS` de `js/interfaz.js`.
- El botón «Cámara» enciende y apaga la cámara de fondo; encendida se ve naranja y dice «Apagar». Con el mapa fijado en la palma o el suelo queda bloqueado, y al salir la cámara vuelve a como estaba.
- La brújula devuelve el mapa al norte. El «?» abre el tutorial, que también aparece la primera vez que se entra.
- «Fijar mapa» pone el mapa en un sitio real (ver abajo). Acercarte hace zoom hasta Quirigua y alejarte vuelve a Bogotá; el pellizco afina el zoom.

## Fijar el mapa en un sitio real
- **Suelo o mesa**. El círculo blanco es un suelo estimado (1,25 m bajo el teléfono); el verde, una superficie que ARCore ya detectó. Para una mesa, espera al verde. Toca la pantalla para poner el mapa.
- **Palma de la mano**. Abre la mano frente a la cámara, a unos 30 cm. El norte queda hacia los dedos. Usa MediaPipe Hand Landmarker y descarga unos 10 MB la primera vez.

«Salir» devuelve el mapa a los dedos.

## Estructura
```
index.html              página principal (solo marcado y símbolos SVG)
favicon.svg             ícono de la pestaña del navegador (contorno de Quirigua); las copias en PNG para Android y iOS están en icons/
css/estilos.css         diseño y colores (variables al inicio)
js/main.js              arranque, botones y ciclo de dibujo
js/config.js            ajustes: colores por pisos, escalas, alcances, direcciones externas
js/contenido.js         íconos del mapa (puntos con PDF, fotos o enlaces)
js/rutas.js             rutas de los buses
js/vista.js             cámara, zoom y vuelos
js/gestos.js            arrastre, pellizco y rueda
js/ciudad.js            satélite, silueta urbana y localidades de Bogotá
js/edificios.js         edificios en 3D (detalle y de lejos)
js/edificios.worker.js  descarga y triangula los edificios sin congelar la pantalla
js/trafico.js           buses y personas
js/interfaz.js          rótulo, brújula, íconos, fichas y tutorial
js/ar.js                suelo (WebXR) y palma (MediaPipe)
mapa.html               versión 2D con MapLibre
herramientas/           scripts de Python para generar los datos
```

## Agregar o cambiar íconos
En `js/contenido.js`, arreglo `PUNTOS`. Cada punto tiene:
- `tipo`: `pdf`, `foto` u `otro`
- `dx`, `dn`: metros al este y al norte del centro de Quirigua
- `titulo`, `texto`
- `archivo` (PDF), `drive` (id de un archivo de Google Drive, se ve incrustado), `fotos` (lista de `{ src, pie }`) o `enlace` y `etiqueta` (otro)
- Las `fotos` se ven de a una y se pasan con las flechas, los puntos o deslizando de lado; el `pie` se muestra arriba, en el recuadro de texto

Sube los archivos a `contenido/` (PDF) y `contenido/fotos/` (imágenes) y escribe su ruta.

## App instalable (PWA)
- `manifest.webmanifest` (nombre «Los «Vagos»», colores y íconos), `sw.js` (service worker) y `js/pwa.js` (anuncio). Funciona en GitHub Pages (HTTPS) y en `localhost`.
- **Anuncio de instalación**: sale a los 15 s y al minuto de estar en la app, y cada uno una sola vez (queda anotado en el aparato). No sale si la app ya está instalada, ni mientras está abierto el tutorial. Se oculta solo a los 10 s. Los textos y tiempos están al inicio de `js/pwa.js` (`ANUNCIOS`). Para volver a verlo al probar, borra los datos del sitio o las claves `vagos-anuncio-15s` y `vagos-anuncio-60s` del almacenamiento local.
- En iPhone no hay botón de instalar: el anuncio indica «Compartir › Añadir a inicio».
- Si cambias archivos del proyecto, sube `VERSION` en `sw.js` para que los aparatos descarguen la versión nueva.

## Ajustes
- Colores por pisos (`PISOS`, `PISOS_FUERA`: puntos de una rampa que se mezclan entre sí), variación de tono entre edificios (`VARIACION_TONO`), colores del terreno (`TERRENO`), escalas de zoom, desde qué zoom y hasta qué distancia se ven los edificios (`DETALLE`, `LEJOS`) y exageración de altura (`EXAGERACION_V`, hoy 3): `js/config.js`.
- Colores y tamaños de la interfaz: variables al inicio de `css/estilos.css`. Son los del póster (papel `#F8F3E1`, azul `#1D4972`, naranja `#EC9042`, tinta `#14253B`) y la tipografía es EB Garamond. Los mismos colores del mapa 3D están en `PALETA` de `js/config.js`.
- Los buses siguen las troncales de TransMilenio uniendo sus estaciones en orden, en línea recta entre una y otra. Las personas caminan por el contorno del barrio y algunas diagonales, no por las calles reales.

## Datos
- `data/edif/`: edificios de toda Bogotá (CONST.shp) en mosaicos binarios comprimidos. Altura = CONNPISOS × 3 m. Solo Quirigua lleva color por pisos; el resto va en azul tenue. Se generan con:
  `python3 herramientas/procesar_edificios.py ruta/a/CONST.shp` (requiere `pip install pyogrio shapely numpy`).
- `data/edif_lod/` (opcional): versión «de lejos», una caja por celda de ~19 m. Se ve desde la ciudad casi completa y carga casi al instante. Se genera con `python3 herramientas/hacer_lod.py` después del paso anterior. Si no existe, solo se muestra el detalle.
- `data/bogota_urbano.geojson`: perímetro urbano, que es la silueta del mapa. El satélite, los edificios y el contorno se recortan a esa área (si el archivo no carga, se usa la silueta completa). Las localidades se dibujan con un contorno fino dentro de esa área.
- `data/`: silueta de Bogotá (de respaldo), localidades y contorno de Quirigua, en GeoJSON. `quirigua_construcciones.geojson` solo lo usa `mapa.html` (la versión 2D, que no está enlazada desde `index.html`).

## Probar en local
Los módulos JS no abren con doble clic; hace falta un servidor: `python3 -m http.server` en esta carpeta y abrir http://localhost:8000. Con `?debug` en la dirección, la consola expone `window.__mapa` para inspeccionar la vista.
