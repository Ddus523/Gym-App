#!/usr/bin/env python3
"""
Alza la versione della cache nel service worker.

Va eseguito prima di ogni pubblicazione che tocca i file del sito: se la
versione non cambia, il browser non si accorge che c'e' qualcosa di nuovo e
il banner di aggiornamento non compare mai.

Uso:  python3 tools/bump_version.py [nuova_versione]
"""

import os
import re
import sys

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SW = os.path.join(RADICE, "sw.js")


def main():
    with open(SW, encoding="utf-8") as fh:
        testo = fh.read()

    trovato = re.search(r"const VERSIONE = '([^']+)';", testo)
    if not trovato:
        print("errore: non trovo la riga della versione in sw.js", file=sys.stderr)
        sys.exit(1)

    attuale = trovato.group(1)

    if len(sys.argv) > 1:
        nuova = sys.argv[1]
    else:
        numero = re.match(r"v(\d+)$", attuale)
        if not numero:
            print(f"errore: versione '{attuale}' non incrementabile da sola; "
                  f"passala come argomento", file=sys.stderr)
            sys.exit(1)
        nuova = f"v{int(numero.group(1)) + 1}"

    with open(SW, "w", encoding="utf-8") as fh:
        fh.write(testo.replace(f"const VERSIONE = '{attuale}';",
                               f"const VERSIONE = '{nuova}';", 1))

    print(f"versione della cache: {attuale} -> {nuova}")
    print("ora committa e pubblica: al prossimo accesso comparira' il banner.")


if __name__ == "__main__":
    main()
