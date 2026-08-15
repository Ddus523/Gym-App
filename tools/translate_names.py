#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Traduce in italiano i nomi degli esercizi e li scrive in data/index.json.

Come funziona
-------------
I nomi inglesi sono formulaici: [attrezzo] [modificatori] [movimento].
In italiano l'ordine e' diverso — il movimento davanti e l'attrezzo in coda
("distensioni su panca con bilanciere", non "bilanciere panca distensioni")
— quindi non basta tradurre parola per parola: bisogna smontare il nome e
rimontarlo.

  1. si toglie dal nome l'attrezzo, che verra' rimesso in fondo con la
     preposizione giusta;
  2. si cerca il MOVIMENTO con match piu' lungo possibile ("bench press"
     prima di "press");
  3. quel che resta sono MODIFICATORI, tradotti e messi dopo il movimento;
  4. si ricompone.

Se anche un solo pezzo resta non tradotto, il nome inglese viene lasciato
com'e': un nome mezzo italiano e mezzo inglese e' peggio dell'originale.

Uso:  python3 tools/translate_names.py [--dry] [--limite N]
"""

import argparse
import json
import os
import re
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glossario import (  # noqa: E402
    MOVIMENTI, DISTRETTI, POSIZIONI, PRESE, ESECUZIONE, ATTREZZI_MINORI,
    ATTREZZI_CODA,
)

# L'ordine di questa lista e' l'ordine in cui i modificatori compaiono nel
# nome finale, ed e' quello naturale in italiano.
CATEGORIE = [
    ("distretto", DISTRETTI),
    ("posizione", POSIZIONI),
    ("presa", PRESE),
    ("esecuzione", ESECUZIONE),
    ("attrezzo_minore", ATTREZZI_MINORI),
]

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Parole che non aggiungono nulla e si possono lasciar cadere senza che il
# nome perda senso.
IGNORABILI = {"the", "a", "an", "exercise", "version", "v", "vs", "reps", "pov"}

# Quante parole sconosciute tollerare quando il movimento e' gia' chiaro.
MAX_IGNOTE = 2


def normalizza(nome):
    """Minuscole, parentesi appiattite, numeri di variante isolati."""
    n = nome.lower().strip()
    # Il dataset d'origine ha qualche "45в°" al posto di "45°": e' un
    # doppio passaggio di codifica sbagliato, lo raddrizzo qui.
    n = n.replace("в°", "°").replace("Ã‚Â°", "°")
    n = n.replace("(", " ").replace(")", " ")
    n = re.sub(r"\s+", " ", n)
    return n.strip()


def token(nome):
    return [t for t in nome.split(" ") if t]


def cerca_frase(tokens, i, tabella, max_parole=4):
    """Match piu' lungo possibile a partire da `i`. Ritorna (valore, quante)."""
    for lunghezza in range(min(max_parole, len(tokens) - i), 0, -1):
        frase = " ".join(tokens[i:i + lunghezza])
        if frase in tabella:
            return tabella[frase], lunghezza
    return None, 0


def traduci(nome, equipment):
    """
    Ritorna (nome_italiano, mancanti). `mancanti` elenca i token non
    tradotti: se non e' vuoto, il chiamante scarta la traduzione.
    """
    n = normalizza(nome)
    tokens = token(n)

    # 1. via l'attrezzo dalla testa del nome: torna in coda alla fine.
    eq = equipment.lower()
    eq_tokens = token(eq)
    if tokens[:len(eq_tokens)] == eq_tokens:
        tokens = tokens[len(eq_tokens):]

    # 2. il movimento (match piu' lungo) e i modificatori, classificati.
    movimento = None
    per_categoria = {nome: [] for nome, _ in CATEGORIE}
    variante = None
    i = 0
    mancanti = []

    while i < len(tokens):
        t = tokens[i]

        # "v. 2" e simili: numero di variante, va in fondo.
        if t in ("v.", "v") and i + 1 < len(tokens) and re.fullmatch(r"\d+", tokens[i + 1]):
            variante = f"variante {tokens[i + 1]}"
            i += 2
            continue

        if movimento is None:
            val, quante = cerca_frase(tokens, i, MOVIMENTI)
            if val:
                movimento = val
                i += quante
                continue

        trovato = False
        for nome, tabella in CATEGORIE:
            val, quante = cerca_frase(tokens, i, tabella)
            if val is not None:
                if val:
                    per_categoria[nome].append(val)
                i += quante
                trovato = True
                break
        if trovato:
            continue

        # Un secondo movimento dentro il nome ("push-up to row") non e' la
        # testa ma resta informazione utile: lo tratto da modificatore.
        val, quante = cerca_frase(tokens, i, MOVIMENTI)
        if val:
            per_categoria["esecuzione"].append(val)
            i += quante
            continue

        if t in IGNORABILI or re.fullmatch(r"[\d./°%-]+", t):
            # I gradi sono informativi ("leg press 45°") e vanno tenuti anche
            # quando compaiono prima del movimento, come in "sled 45° leg press".
            if re.fullmatch(r"\d+°", t):
                per_categoria["esecuzione"].append(t)
            i += 1
            continue

        mancanti.append(t)
        i += 1

    # Senza una testa riconosciuta non si compone niente: meglio l'inglese.
    if movimento is None:
        return None, mancanti + ["<movimento>"]

    # Con il movimento chiaro, una o due parole ignote sono quasi sempre nomi
    # propri ("Pendlay row", "Jefferson squat"): lasciarle passare com'erano
    # da' "Rematore Pendlay con bilanciere", molto meglio che rinunciare al
    # nome intero. Oltre due parole ignote invece il senso si perde davvero.
    if len(mancanti) > MAX_IGNOTE:
        return None, mancanti
    for parola in mancanti:
        per_categoria["esecuzione"].append(parola.capitalize())

    # "prone lying" e "supine lying" dicono due volte la stessa cosa: in
    # italiano "da prono da sdraiato" suona come un errore.
    pos = per_categoria["posizione"]
    if "da sdraiato" in pos and ("da prono" in pos or "da supino" in pos):
        pos.remove("da sdraiato")
    # "incline bench" produce sia "su panca inclinata" sia "su panca":
    # la seconda e' implicita nella prima.
    if "su panca" in pos and any(
        p in pos for p in ("su panca inclinata", "su panca declinata", "su panca piana")
    ):
        pos.remove("su panca")

    # 3. ricomposizione nell'ordine italiano, senza ripetizioni.
    parti = [movimento]
    for nome, _ in CATEGORIE:
        for p in per_categoria[nome]:
            if p not in parti:
                parti.append(p)

    coda = ATTREZZI_CODA.get(eq, "")
    # Se l'attrezzo e' gia' comparso come modificatore non lo ripeto.
    if coda and coda not in parti:
        parti.append(coda)
    if variante:
        parti.append(variante)

    testo = re.sub(r"\s+", " ", " ".join(p for p in parti if p)).strip()
    return testo[:1].upper() + testo[1:], []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="non scrive, mostra solo il rapporto")
    ap.add_argument("--limite", type=int, default=30, help="quanti esempi mostrare")
    args = ap.parse_args()

    percorso = os.path.join(RADICE, "data", "index.json")
    with open(percorso, encoding="utf-8") as fh:
        indice = json.load(fh)

    esercizi = indice["exercises"]
    tradotti, falliti = 0, []
    ignoti = Counter()
    esempi = []

    for e in esercizi:
        it, mancanti = traduci(e["n"], e["e"])
        if it:
            e["it"] = it
            tradotti += 1
            if len(esempi) < args.limite:
                esempi.append((e["n"], it))
        else:
            e.pop("it", None)
            falliti.append(e["n"])
            for m in mancanti:
                ignoti[m] += 1

    tot = len(esercizi)
    print(f"tradotti {tradotti}/{tot}  ({tradotti / tot * 100:.1f}%)")
    print(f"lasciati in inglese: {len(falliti)}")

    print(f"\n--- esempi ({len(esempi)}) ---")
    for en, it in esempi:
        print(f"  {en:52s} -> {it}")

    if ignoti:
        print(f"\n--- token non tradotti, per frequenza (primi 40) ---")
        for parola, quante in ignoti.most_common(40):
            print(f"  {parola:26s} {quante:4d}")

    if args.dry:
        print("\n(--dry: nessuna scrittura)")
        return

    with open(percorso, "w", encoding="utf-8") as fh:
        json.dump(indice, fh, ensure_ascii=False, separators=(",", ":"))
    kb = os.path.getsize(percorso) / 1024
    print(f"\nscritto data/index.json  {kb:,.0f} KB")


if __name__ == "__main__":
    main()
