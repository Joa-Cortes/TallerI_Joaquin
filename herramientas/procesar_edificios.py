#!/usr/bin/env python3
import argparse
import gzip
import json
import os
import shutil
import tempfile
import time

import numpy as np
import shapely
from pyogrio import set_gdal_config_options
from pyogrio.raw import read
from shapely.geometry import shape

Z = 15
N = 2 ** Z
MAX_VERTICES = 255
RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))


def col_de_lon(lon):
    return (lon + 180) / 360 * N


def fila_de_lat(lat):
    r = np.radians(lat)
    return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * N


def simplificar(poligonos):
    poly = shapely.polygons(shapely.get_exterior_ring(poligonos))
    s = shapely.simplify(poly, 1.5e-6, preserve_topology=False)
    malos = (shapely.get_type_id(s) != 3) | shapely.is_empty(s)
    s = np.where(malos, poly, s)
    pesados = shapely.get_num_coordinates(s) > 256
    if pesados.any():
        s[pesados] = shapely.simplify(s[pesados], 2e-5, preserve_topology=False)
    validos = (shapely.get_type_id(s) == 3) & ~shapely.is_empty(s)
    return s, validos


def procesar_bloque(wkb, pisos_col, quirigua, destino):
    partes, origen = shapely.get_parts(shapely.from_wkb(wkb), return_index=True)
    pisos = pisos_col[origen]
    es_poligono = shapely.get_type_id(partes) == 3
    partes, pisos = partes[es_poligono], pisos[es_poligono]

    s, validos = simplificar(partes)
    s, pisos = s[validos], pisos[validos]

    coords, idx = shapely.get_coordinates(shapely.get_exterior_ring(s), return_index=True)
    cuenta = np.bincount(idx, minlength=len(s))
    inicio = np.concatenate([[0], np.cumsum(cuenta)[:-1]])
    lon_medio = np.bincount(idx, weights=coords[:, 0]) / cuenta
    lat_medio = np.bincount(idx, weights=coords[:, 1]) / cuenta
    en_quirigua = shapely.contains_xy(quirigua, lon_medio, lat_medio)

    X = np.floor(col_de_lon(lon_medio)).astype(np.int64)
    Y = np.floor(fila_de_lat(lat_medio)).astype(np.int64)
    fx = col_de_lon(coords[:, 0]) - X[idx]
    fy = fila_de_lat(coords[:, 1]) - Y[idx]
    q = np.stack([np.clip(np.round((fx + .5) * 32767.5), 0, 65535), np.clip(np.round((fy + .5) * 32767.5), 0, 65535)], 1).astype('<u2')

    por_mosaico, escritos = {}, 0
    for i in range(len(s)):
        nv = int(cuenta[i]) - 1
        if nv < 3 or nv > MAX_VERTICES:
            continue
        cabecera = bytes([int(min(max(pisos[i], 1), 60)) | (128 if en_quirigua[i] else 0), nv])
        por_mosaico.setdefault((int(X[i]), int(Y[i])), []).append(cabecera + q[inicio[i]:inicio[i] + nv].tobytes())
        escritos += 1
    for (x, y), lista in por_mosaico.items():
        os.makedirs(os.path.join(destino, str(x)), exist_ok=True)
        with open(os.path.join(destino, str(x), f'{y}.bin'), 'ab') as f:
            f.write(b''.join(lista))
    return escritos


def comprimir(temporal, salida):
    mosaicos = []
    for x in sorted(os.listdir(temporal)):
        os.makedirs(os.path.join(salida, x), exist_ok=True)
        for archivo in sorted(os.listdir(os.path.join(temporal, x))):
            y = archivo[:-len('.bin')]
            with open(os.path.join(temporal, x, archivo), 'rb') as f:
                datos = f.read()
            with open(os.path.join(salida, x, f'{y}.bin.gz'), 'wb') as f:
                f.write(gzip.compress(datos, 9))
            mosaicos.append(f'{x}/{y}')
    with open(os.path.join(salida, 'index.json'), 'w') as f:
        json.dump({'tiles': mosaicos}, f)
    return len(mosaicos)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('shp', help='ruta a CONST.shp')
    ap.add_argument('--salida', default=os.path.join(RAIZ, 'data', 'edif'), help='carpeta de salida (por defecto data/edif)')
    ap.add_argument('--quirigua', default=os.path.join(RAIZ, 'data', 'quirigua_cluster_oficial.geojson'), help='contorno de Quirigua')
    ap.add_argument('--bloque', type=int, default=100000, help='edificios leídos por vez')
    args = ap.parse_args()

    set_gdal_config_options({'SHAPE_RESTORE_SHX': 'YES'})
    with open(args.quirigua) as f:
        quirigua = shape(json.load(f)['features'][0]['geometry'])

    temporal = tempfile.mkdtemp(prefix='edif_')
    t0, total, bloque = time.time(), 0, 0
    try:
        while True:
            _, _, wkb, campos = read(args.shp, columns=['CONNPISOS'], skip_features=bloque * args.bloque, max_features=args.bloque)
            if len(wkb) == 0:
                break
            total += procesar_bloque(wkb, campos[0], quirigua, temporal)
            print(f'bloque {bloque}: {total} edificios, {time.time() - t0:.0f} s', flush=True)
            bloque += 1
        n = comprimir(temporal, args.salida)
    finally:
        shutil.rmtree(temporal, ignore_errors=True)
    print(f'listo: {total} edificios en {n} mosaicos → {args.salida}')


if __name__ == '__main__':
    main()
