#!/usr/bin/env python3
"""
Genera le icone PWA senza dipendenze esterne.

Disegna un manubrio stilizzato e scrive i PNG a mano (zlib + struct): evita
di dover installare Pillow solo per quattro immagini geometriche. Il disegno
avviene a 4x e viene poi ridotto mediando i pixel, cosi' i bordi risultano
smussati invece che scalettati.

Uso:  python3 tools/make_icons.py
"""

import os
import struct
import zlib

SFONDO = (204, 255, 51)    # --accent
GLIFO = (16, 20, 0)        # --accent-ink
SS = 4                     # fattore di supersampling

# Rettangoli del manubrio, in coordinate normalizzate 0..1 (x0, y0, x1, y1).
BARRE = [
    (0.180, 0.455, 0.820, 0.545),   # barra centrale
    (0.235, 0.315, 0.335, 0.685),   # piastra interna sinistra
    (0.665, 0.315, 0.765, 0.685),   # piastra interna destra
    (0.135, 0.380, 0.235, 0.620),   # piastra esterna sinistra
    (0.765, 0.380, 0.865, 0.620),   # piastra esterna destra
]


def disegna(lato):
    """Restituisce una bitmap RGB come lista di righe di tuple."""
    grande = lato * SS
    # Parto da tutto sfondo, poi annerisco i rettangoli del glifo.
    px = [[SFONDO] * grande for _ in range(grande)]

    for x0, y0, x1, y1 in BARRE:
        ax, ay = int(x0 * grande), int(y0 * grande)
        bx, by = int(x1 * grande), int(y1 * grande)
        for y in range(ay, by):
            riga = px[y]
            for x in range(ax, bx):
                riga[x] = GLIFO

    # Riduzione con media: e' l'antialiasing.
    out = []
    for y in range(lato):
        riga = []
        for x in range(lato):
            r = g = b = 0
            for dy in range(SS):
                sorgente = px[y * SS + dy]
                for dx in range(SS):
                    c = sorgente[x * SS + dx]
                    r += c[0]; g += c[1]; b += c[2]
            n = SS * SS
            riga.append((r // n, g // n, b // n))
        out.append(riga)
    return out


def scrivi_png(percorso, bitmap):
    lato = len(bitmap)
    grezzo = b"".join(
        b"\x00" + b"".join(struct.pack("3B", *p) for p in riga) for riga in bitmap
    )

    def blocco(tipo, dati):
        c = struct.pack(">I", len(dati)) + tipo + dati
        return c + struct.pack(">I", zlib.crc32(tipo + dati) & 0xFFFFFFFF)

    png = (
        b"\x89PNG\r\n\x1a\n"
        + blocco(b"IHDR", struct.pack(">IIBBBBB", lato, lato, 8, 2, 0, 0, 0))
        + blocco(b"IDAT", zlib.compress(grezzo, 9))
        + blocco(b"IEND", b"")
    )
    with open(percorso, "wb") as fh:
        fh.write(png)
    return len(png)


def main():
    radice = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cartella = os.path.join(radice, "icons")
    os.makedirs(cartella, exist_ok=True)

    for lato in (180, 192, 512):
        percorso = os.path.join(cartella, f"icon-{lato}.png")
        byte = scrivi_png(percorso, disegna(lato))
        print(f"  icons/icon-{lato}.png  {byte / 1024:.1f} KB")


if __name__ == "__main__":
    main()
