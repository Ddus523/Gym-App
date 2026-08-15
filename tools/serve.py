#!/usr/bin/env python3
"""
Server di sviluppo per provare il sito in locale.

Aprire index.html con un doppio clic non funziona: i moduli JavaScript e le
chiamate fetch() richiedono il protocollo http, non file://. Questo script
serve la cartella del sito e basta.

    python3 tools/serve.py [porta]     # default 8765
"""

import os
import sys

# Prima cosa: spostarsi nella cartella del sito, senza mai chiamare getcwd()
# (in ambienti sandboxati la directory di partenza puo' non essere leggibile
# e l'avvio fallirebbe prima ancora di iniziare).
RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RADICE)

from http.server import HTTPServer, SimpleHTTPRequestHandler  # noqa: E402


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=RADICE, **kw)

    def end_headers(self):
        # In sviluppo la cache del browser nasconde le modifiche appena fatte.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Silenzia il rumore: 1324 miniature riempirebbero il terminale.
        if args and isinstance(args[0], str) and " /videos/" in args[0]:
            return
        if args and isinstance(args[0], str) and " /images/" in args[0]:
            return
        super().log_message(fmt, *args)


def main():
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = HTTPServer(("127.0.0.1", porta), Handler)
    print(f"Sito servito su http://localhost:{porta}/")
    print("Ctrl+C per fermare.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nfermato.")


if __name__ == "__main__":
    main()
