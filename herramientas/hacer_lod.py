#!/usr/bin/env python3
import argparse
import gzip
import json
import math
import os
import struct
import time

CELDAS = 256
LADO_Z15 = 40075016.686 * math.cos(math.radians(4.65)) / 2 ** 15
LADO_CELDA = LADO_Z15 * 4 / CELDAS
RAIZ_DATOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')


def leer_mosaico(ruta):
    with open(ruta, 'rb') as f:
        datos = f.read()
    return gzip.decompress(datos) if datos[:2] == b'\x1f\x8b' else datos


def edificios(datos, X, Y):
    p = 0
    while p < len(datos):
        pisos, nv = datos[p], datos[p + 1]
        q = struct.unpack_from(f'<{2 * nv}H', datos, p + 2)
        p += 2 + 4 * nv
        yield pisos, [X + v / 32767.5 - .5 for v in q[0::2]], [Y + v / 32767.5 - .5 for v in q[1::2]]


def area_m2(xs, ys):
    n = len(xs)
    doble = sum(xs[i] * ys[(i + 1) % n] - xs[(i + 1) % n] * ys[i] for i in range(n))
    return abs(doble) / 2 * LADO_Z15 ** 2


def resumir(raiz):
    indice = json.load(open(os.path.join(raiz, 'edif', 'index.json')))['tiles']
    acumulado, total, t0 = {}, 0, time.time()
    for k, clave in enumerate(indice):
        X, Y = map(int, clave.split('/'))
        for pisos, xs, ys in edificios(leer_mosaico(os.path.join(raiz, 'edif', str(X), f'{Y}.bin.gz')), X, Y):
            area = area_m2(xs, ys)
            if area <= 0:
                continue
            gx, gy = sum(xs) / len(xs) / 4, sum(ys) / len(ys) / 4
            tx, ty = int(gx), int(gy)
            celda = (min(CELDAS - 1, int((gx - tx) * CELDAS)), min(CELDAS - 1, int((gy - ty) * CELDAS)))
            c = acumulado.setdefault((tx, ty), {}).setdefault(celda, [0.0, 0.0, 0.0])
            c[0] += area
            c[1] += area * (pisos & 127)
            c[2] += area if pisos & 128 else 0
            total += 1
        if k % 50 == 0:
            print(f'{k}/{len(indice)} mosaicos, {total} edificios, {time.time() - t0:.0f} s', flush=True)
    return acumulado, total


def escribir(raiz, acumulado):
    salida, lista = os.path.join(raiz, 'edif_lod'), []
    for (tx, ty), celdas in acumulado.items():
        buf = bytearray()
        for (i, j), (area, area_pisos, area_q) in celdas.items():
            pisos = max(1, min(60, round(area_pisos / area))) | (128 if area_q > area / 2 else 0)
            buf += bytes((i, j, pisos, max(1, min(255, round(area / LADO_CELDA ** 2 * 255)))))
        os.makedirs(os.path.join(salida, str(tx)), exist_ok=True)
        with open(os.path.join(salida, str(tx), f'{ty}.bin.gz'), 'wb') as f:
            f.write(gzip.compress(bytes(buf), 9))
        lista.append(f'{tx}/{ty}')
    with open(os.path.join(salida, 'index.json'), 'w') as f:
        json.dump({'tiles': sorted(lista), 'G': CELDAS}, f)
    return len(lista)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--datos', default=RAIZ_DATOS, help='carpeta data/ (por defecto la del repositorio)')
    args = ap.parse_args()
    acumulado, total = resumir(args.datos)
    print(f'listo: {escribir(args.datos, acumulado)} mosaicos en {args.datos}/edif_lod, {total} edificios')
