#!/usr/bin/env python3
"""
Genera un backup finto da importare in Palestra, per vedere come si comporta
l'app con dati veri invece che con tre righe inserite a mano.

Due mesi di allenamenti su una divisione a tre, pesate quasi tutti i giorni,
pliche una volta a settimana. I numeri non sono realistici nel senso di
"appartengono a qualcuno": sono realistici nel senso che *si muovono come si
muoverebbero davvero*, ed e' quello che serve per far emergere i problemi.

Ci sono dentro apposta alcuni casi scomodi, perche' quelli sono i punti dove
le interfacce si rompono:

  - uno stallo su un esercizio, che fa scattare lo scarico automatico
  - una settimana di scarico programmata
  - una superserie e un circuito, per le tecniche di intensita'
  - un esercizio a tempo, uno a corpo libero, uno unilaterale
  - un esercizio personalizzato, che non esiste nel catalogo
  - una scheda archiviata e una scheda fuori da ogni gruppo
  - qualche giorno saltato, perche' nessuno si allena come un orologio
  - una pesata mancante ogni tanto, e un rimbalzo di peso a meta' percorso

Uso:
    python3 tools/dati_prova.py                  -> scrive palestra-prova.json
    python3 tools/dati_prova.py mio.json         -> scrive dove dici tu
    python3 tools/dati_prova.py --semi 7         -> un'altra serie di numeri
    python3 tools/dati_prova.py --programmazione -> un mesociclo da allenatore

Poi: Impostazioni -> Importa. L'app riconosce da sola che file e'.
"""

import json
import math
import os
import random
import sys
from datetime import date, datetime, timedelta, timezone

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMA = 9

# Quanto indietro parte la storia. Due mesi: abbastanza da vedere una
# progressione, un blocco di scarico e una tendenza nel peso.
GIORNI = 60


# --------------------------------------------------------------------------
# Utilita'

def iso(d, ora=18, minuto=30):
    """Un istante ISO con fuso, come quelli che scrive l'app."""
    return datetime(d.year, d.month, d.day, ora, minuto, tzinfo=timezone.utc).isoformat()


def ident(prefisso, n):
    return f"{prefisso}{n:04d}"


def arrotonda(peso, passo):
    """Al disco caricabile piu' vicino: in palestra 61,5 kg non esistono."""
    return round(round(peso / passo) * passo, 2)


# --------------------------------------------------------------------------
# Il catalogo: servono id veri, altrimenti nomi e immagini non si risolvono

def catalogo():
    with open(os.path.join(RADICE, "data", "index.json"), encoding="utf-8") as fh:
        return {e["i"]: e for e in json.load(fh)["exercises"]}


# id -> (nome, attrezzo, passo di carico)
ESERCIZI = {
    "0025": ("Panca piana con bilanciere", "barbell", 2.5),
    "0308": ("Croci con manubri", "dumbbell", 2.0),
    "0814": ("Dip per tricipiti", "body weight", 2.5),
    "0061": ("Estensioni per tricipiti da sdraiato", "barbell", 2.5),
    "0652": ("Trazioni", "body weight", 2.5),
    "0027": ("Rematore con bilanciere", "barbell", 2.5),
    "2330": ("Lat machine", "cable", 2.5),
    "0031": ("Curl con bilanciere", "barbell", 2.5),
    "0292": ("Rematore a un braccio con manubrio", "dumbbell", 2.0),
    "0043": ("Squat completo con bilanciere", "barbell", 2.5),
    "0032": ("Stacco con bilanciere", "barbell", 2.5),
    "0739": ("Leg press 45 gradi", "sled machine", 5.0),
    "0336": ("Affondi con manubri", "dumbbell", 2.0),
    "1372": ("Calf raise in piedi con bilanciere", "barbell", 2.5),
    "0464": ("Plank frontale con torsioni", "body weight", 0),
    "0267": ("Crunch a braccia alte", "body weight", 0),
}

# Un esercizio che nel catalogo non c'e': serve a provare che nomi e
# miniature reggano anche senza scheda dietro.
CUSTOM_ID = "u-prova-sled"


def voce(ex_id, nome, mode, serie, reps, riposo, tempo=None, tecnica=None,
         per_lato=False, riposo_dopo=None):
    return {
        "exId": ex_id,
        "name": nome,
        "mediaId": None,
        "mode": mode,
        "technique": tecnica,
        "progression": None,
        "perLato": per_lato,
        "sets": serie,
        "reps": reps,
        "time": tempo if tempo is not None else 45,
        "rest": riposo,
        "restNext": riposo_dopo if riposo_dopo is not None else riposo + 30,
    }


def blocco(n, tipo, voci, giri=3, dentro=0, dopo=120):
    return {
        "id": ident("blk", n),
        "type": tipo,
        "rounds": giri,
        "restInside": dentro,
        "restAfter": dopo,
        "items": voci,
    }


def costruisci_schede(inizio):
    """Tre schede in rotazione, piu' una archiviata e una senza gruppo."""
    creata = iso(inizio, 9, 0)
    n = [0]

    def b(tipo, voci, **kw):
        n[0] += 1
        return blocco(n[0], tipo, voci, **kw)

    spinta = {
        "id": "rt-spinta", "name": "A — Spinta", "groupId": "gr-autunno",
        "archived": False, "createdAt": creata,
        "blocks": [
            b("single", [voce("0025", ESERCIZI["0025"][0], "weight_reps", 4, "5-8", 150)]),
            b("single", [voce("0308", ESERCIZI["0308"][0], "weight_reps", 3, "10-12", 75)]),
            # Superserie: due esercizi di fila, riposo solo a fine giro.
            b("superset", [
                voce("0814", ESERCIZI["0814"][0], "reps", 3, "8-12", 0),
                voce("0061", ESERCIZI["0061"][0], "weight_reps", 3, "10-12", 0),
            ], giri=3, dentro=15, dopo=120),
            b("single", [voce("0464", ESERCIZI["0464"][0], "time", 3, "", 60, tempo=45)]),
        ],
    }

    tirata = {
        "id": "rt-tirata", "name": "B — Tirata", "groupId": "gr-autunno",
        "archived": False, "createdAt": creata,
        "blocks": [
            b("single", [voce("0652", ESERCIZI["0652"][0], "reps", 4, "6-10", 150)]),
            b("single", [voce("0027", ESERCIZI["0027"][0], "weight_reps", 4, "6-10", 120)]),
            b("single", [voce("2330", ESERCIZI["2330"][0], "weight_reps", 3, "10-12", 90)]),
            # Unilaterale: le ripetizioni si contano sul totale, l'app scrive
            # quante sono per lato.
            b("single", [voce("0292", ESERCIZI["0292"][0], "weight_reps", 3, "16-20", 90,
                              per_lato=True)]),
            b("single", [voce("0031", ESERCIZI["0031"][0], "weight_reps", 3, "10-12", 75,
                              tecnica={"kind": "dropset", "drops": 1, "dropPct": 20})]),
        ],
    }

    gambe = {
        "id": "rt-gambe", "name": "C — Gambe", "groupId": "gr-autunno",
        "archived": False, "createdAt": creata,
        "blocks": [
            b("single", [voce("0043", ESERCIZI["0043"][0], "weight_reps", 4, "5-8", 180)]),
            b("single", [voce("0032", ESERCIZI["0032"][0], "weight_reps", 3, "5-6", 180)]),
            b("single", [voce("0739", ESERCIZI["0739"][0], "weight_reps", 3, "10-12", 120)]),
            # Circuito a tre: si registra giro per giro.
            b("circuit", [
                voce("0336", ESERCIZI["0336"][0], "weight_reps", 3, "20-24", 0, per_lato=True),
                voce("1372", ESERCIZI["1372"][0], "weight_reps", 3, "12-15", 0),
                voce("0267", ESERCIZI["0267"][0], "reps", 3, "15-20", 0),
            ], giri=3, dentro=20, dopo=150),
        ],
    }

    # Una scheda archiviata: il mesociclo precedente.
    vecchia = {
        "id": "rt-vecchia", "name": "Full body (mesociclo estivo)", "groupId": None,
        "archived": True, "createdAt": iso(inizio - timedelta(days=90), 9, 0),
        "blocks": [
            b("single", [voce("0043", ESERCIZI["0043"][0], "weight_reps", 3, "8-10", 120)]),
            b("single", [voce("0025", ESERCIZI["0025"][0], "weight_reps", 3, "8-10", 120)]),
        ],
    }

    # Una scheda fuori da ogni gruppo, con dentro l'esercizio personalizzato.
    extra = {
        "id": "rt-extra", "name": "Richiamo braccia", "groupId": None,
        "archived": False, "createdAt": iso(inizio + timedelta(days=20), 9, 0),
        "blocks": [
            b("single", [voce("0031", ESERCIZI["0031"][0], "weight_reps", 4, "12-15", 60)]),
            b("single", [voce(CUSTOM_ID, "Spinte sulla slitta", "time", 4, "", 90, tempo=30)]),
        ],
    }

    return [spinta, tirata, gambe, extra, vecchia]


# --------------------------------------------------------------------------
# Gli allenamenti

def carico_del_giorno(base, settimana, passo, rng, stallo=False, scarico=False):
    """
    Come si muove un carico nel tempo.

    Sale piano, si ferma quando deve fermarsi, e cala nella settimana di
    scarico. Il rumore serve a non avere una scala perfetta, che in un
    grafico si riconosce subito come finta.
    """
    if passo == 0:
        return 0
    cresciuto = base + passo * min(settimana, 6) * (0.5 if stallo else 1.0)
    if scarico:
        cresciuto *= 0.85
    cresciuto += rng.choice([0, 0, 0, passo, -passo]) * 0.5
    return max(passo, arrotonda(cresciuto, passo))


def serie_svolte(item, settimana, rng, stallo=False, scarico=False, con_rpe=False):
    """Le serie registrate per un esercizio in un dato allenamento."""
    nome, attrezzo, passo = ESERCIZI.get(item["exId"], (item["name"], "", 2.5))
    quante = item["sets"]
    if scarico:
        quante = max(1, round(quante * 0.5))

    # L'obiettivo scritto in scheda: "5-8" -> minimo 5, massimo 8.
    parti = [int(x) for x in item["reps"].replace("–", "-").split("-") if x.strip().isdigit()]
    minimo = parti[0] if parti else 10
    massimo = parti[-1] if len(parti) > 1 else minimo

    base = {"barbell": 40, "dumbbell": 12, "cable": 30, "sled machine": 100,
            "body weight": 0, "band": 0}.get(attrezzo, 20)
    if item["exId"] == "0043":
        base = 70
    if item["exId"] == "0032":
        base = 80
    if item["exId"] == "0025":
        base = 50

    peso = carico_del_giorno(base, settimana, passo, rng, stallo, scarico)

    fuori = []
    for k in range(quante):
        if item["mode"] == "time":
            secondi = int(item["time"] * rng.uniform(0.8, 1.05))
            fuori.append({"weight": 0, "reps": 0, "seconds": secondi})
            continue

        # Le ultime serie calano un po': e' quello che succede davvero.
        cedimento = 0 if k < quante - 2 else rng.choice([0, 1, 1, 2])
        reps = max(1, (massimo if not stallo else minimo - 1) - cedimento)
        if item.get("perLato") and reps % 2:
            reps += 1

        s = {
            "weight": peso if item["mode"] == "weight_reps" else 0,
            "reps": reps,
            "seconds": 0,
        }
        # Drop set: la sotto-serie fa parte della serie e conta nel volume.
        if item.get("technique", {}) and item["technique"].get("kind") == "dropset" and k == quante - 1:
            s["extra"] = [{"weight": arrotonda(peso * 0.8, passo), "reps": reps + 3}]
        if con_rpe and k == quante - 1:
            s["rpe"] = rng.choice([7, 7.5, 8, 8.5, 9])
            s["scalaSforzo"] = "rpe"
        fuori.append(s)
    return fuori


def costruisci_sessioni(schede, inizio, rng, con_rpe):
    """Due mesi di allenamenti, con qualche giorno saltato."""
    rotazione = [s for s in schede if s["groupId"] == "gr-autunno"]
    per_id = {s["id"]: s for s in schede}

    sessioni = []
    n = 0
    giro = 0

    for giorno in range(GIORNI + 1):
        d = inizio + timedelta(days=giorno)
        # Lunedi', mercoledi', venerdi', piu' ogni tanto il sabato.
        feriale = d.weekday()
        allena = feriale in (0, 2, 4) or (feriale == 5 and rng.random() < 0.35)
        if not allena:
            continue
        # Ogni tanto si salta: influenza, lavoro, pigrizia.
        if rng.random() < 0.12:
            continue

        settimana = giorno // 7
        scarico = (settimana + 1) % 5 == 0     # la 5a settimana e' di scarico

        # Ogni tanto un richiamo braccia fuori programma.
        if rng.random() < 0.08:
            scheda = per_id["rt-extra"]
        else:
            scheda = rotazione[giro % len(rotazione)]
            giro += 1

        n += 1
        blocchi = []
        for b in scheda["blocks"]:
            voci = []
            for item in b["items"]:
                # La panca si blocca fra la quarta e la quinta settimana:
                # serve a far scattare lo scarico automatico.
                stallo = item["exId"] == "0025" and settimana in (4, 5)
                voci.append({
                    "exId": item["exId"],
                    "name": item["name"],
                    "mediaId": None,
                    "mode": item["mode"],
                    "technique": item["technique"],
                    "perLato": item.get("perLato", False),
                    "targetReps": item["reps"],
                    "targetTime": item["time"],
                    "restSec": item["rest"],
                    "restNextSec": item["restNext"],
                    "progression": None,
                    "tutteInCima": False,
                    "sets": serie_svolte(item, settimana, rng, stallo, scarico, con_rpe),
                })
            blocchi.append({
                "id": ident("sb", len(blocchi) + n * 10),
                "type": b["type"], "rounds": b["rounds"],
                "restInside": b["restInside"], "restAfter": b["restAfter"],
                "entries": voci,
            })

        ora = rng.choice([7, 12, 18, 19, 20])
        durata = rng.randint(45, 85)
        sessioni.append({
            "id": ident("ses", n),
            "routineId": scheda["id"],
            "groupId": scheda["groupId"],
            "name": scheda["name"],
            "startedAt": iso(d, ora, 0),
            "endedAt": iso(d, ora + durata // 60, durata % 60),
            "settimana": settimana,
            "scarico": scarico,
            "blocks": blocchi,
        })

    # L'app tiene le sessioni dalla piu' recente.
    sessioni.reverse()
    return sessioni


# --------------------------------------------------------------------------
# Peso e pliche

def costruisci_misure(inizio, rng):
    """
    Pesata quasi ogni giorno, pliche una volta a settimana.

    Il peso scende, ma non in linea retta: c'e' il rumore giornaliero da uno
    o due chili che rende il grafico realistico, e un rimbalzo a meta'
    percorso, perche' le diete vanno cosi'.
    """
    misure = []
    partenza = 84.0
    n = 0

    for giorno in range(GIORNI + 1):
        d = inizio + timedelta(days=giorno)
        # Qualche giorno la pesata salta.
        if rng.random() < 0.18:
            continue
        n += 1

        # Tendenza di fondo: circa mezzo chilo a settimana, con un rimbalzo
        # fra il ventesimo e il trentesimo giorno.
        tendenza = -0.5 * (giorno / 7.0)
        if 20 <= giorno <= 32:
            tendenza += 0.9 * math.sin((giorno - 20) / 12.0 * math.pi)
        rumore = rng.gauss(0, 0.45)
        peso = round(partenza + tendenza + rumore, 1)

        voce_m = {
            "id": ident("mis", n),
            "data": d.isoformat(),
            "peso": peso,
            "pliche": {},
            "circonferenze": {},
            "note": "",
        }

        # Le pliche il lunedi': una volta a settimana, come si fa.
        if d.weekday() == 0:
            k = giorno / 7.0
            def p(base, calo):
                return max(3.0, round(base - calo * k + rng.uniform(-0.6, 0.6), 1))
            voce_m["pliche"] = {
                "petto": p(9, 0.25),
                "addome": p(19, 0.9),
                "tricipite": p(12, 0.2),
                "bicipite": p(6, 0.15),
                "ascellare": p(14, 0.5),
                "sottoscapolare": p(18, 0.55),
                "soprailiaca": p(15, 0.6),
                "coscia": p(13, 0.3),
            }
            voce_m["circonferenze"] = {
                "vita": round(89 - 0.55 * k + rng.uniform(-0.4, 0.4), 1),
                "fianchi": round(96 - 0.25 * k + rng.uniform(-0.3, 0.3), 1),
                "torace": round(105 - 0.15 * k + rng.uniform(-0.3, 0.3), 1),
                "braccio": round(33 + 0.05 * k + rng.uniform(-0.3, 0.3), 1),
                "braccioContratto": round(37 + 0.06 * k + rng.uniform(-0.3, 0.3), 1),
                "coscia": round(58 - 0.1 * k + rng.uniform(-0.4, 0.4), 1),
            }
            if giorno == 0:
                voce_m["note"] = "Inizio del mesociclo."

        misure.append(voce_m)

    misure.reverse()   # dalla piu' recente, come le tiene l'app
    return misure


# --------------------------------------------------------------------------

def genera(semi=42, con_rpe=True):
    rng = random.Random(semi)
    oggi = date.today()
    inizio = oggi - timedelta(days=GIORNI)

    schede = costruisci_schede(inizio)
    sessioni = costruisci_sessioni(schede, inizio, rng, con_rpe)
    misure = costruisci_misure(inizio, rng)

    gruppo = {
        "id": "gr-autunno",
        "name": "Mesociclo autunnale",
        "createdAt": iso(inizio, 9, 0),
        "order": ["rt-spinta", "rt-tirata", "rt-gambe"],
        "progression": {
            "model": "double",
            "everyWeeks": 2,
            "percent": 2.5,
            "deloadEveryWeeks": 5,
            "deloadVolumePct": 50,
            "deloadLoadPct": 10,
            "startedAt": iso(inizio, 9, 0),
            "autoDeload": True,
            "stalloDopo": 2,
            "stalloTaglioPct": 10,
            "repsMax": 15,
            "serieMax": 5,
        },
    }

    return {
        "app": "palestra",
        "schema": SCHEMA,
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "generatoDa": "tools/dati_prova.py — dati finti, per collaudo",
        "data": {
            "settings": {
                "unit": "kg",
                "restDefault": 90,
                "sound": True,
                "countdown": 10,
                "schermoAcceso": True,
                "sforzo": "rpe" if con_rpe else "off",
                "profilo": {
                    "sesso": "M",
                    "dataNascita": "1990-04-12",
                    "altezza": 178,
                    "attivita": 1.55,
                },
                "protocolloPliche": "jp7",
                "ricordaPesoOgni": 7,
                "ultimoPromemoriaPeso": None,
                "allineatoV7": True,
            },
            "groups": [gruppo],
            "customExercises": [{
                "i": CUSTOM_ID,
                "n": "Sled push",
                "it": "Spinte sulla slitta",
                "b": "upper legs",
                "e": "sled machine",
                "t": "quads",
                "custom": True,
                "note": "Esercizio creato a mano, non presente nel catalogo.",
            }],
            "routines": schede,
            "sessions": sessioni,
            "misure": misure,
        },
    }


def programmazione():
    """
    Un mesociclo come lo manderebbe un allenatore.

    Formato diverso dal backup, e volutamente povero: contiene le schede, la
    progressione e le misure prese dall'allenatore, e NIENTE dello storico
    dell'atleta. E' quella poverta' a rendere impossibile fargli perdere
    allenamenti.
    """
    oggi = date.today()

    def sch(i, nome, ex_id, reps, serie, riposo):
        nome_ex, attrezzo, _ = ESERCIZI[ex_id]
        return {
            "id": i, "name": nome, "groupId": "gr-forza", "archived": False,
            "blocks": [blocco(1, "single", [
                voce(ex_id, nome_ex, "weight_reps", serie, reps, riposo)
            ], dopo=riposo)],
        }

    return {
        "app": "palestra",
        "tipo": "programmazione",
        "schema": SCHEMA,
        "creatoIl": datetime.now(timezone.utc).isoformat(),
        "pacchetto": "pkg-prova-forza",
        "da": {"nome": "Ludovico"},
        "per": {"codice": "atl-prova", "nome": "Marco Rossi", "alias": "Marco R."},
        "gruppo": {
            "id": "gr-forza",
            "name": "Blocco forza \u2014 novembre",
            "order": ["pf-a", "pf-b", "pf-c"],
            "progression": {
                "model": "greyskull",
                "everyWeeks": 1,
                "percent": 2.5,
                "deloadEveryWeeks": 4,
                "deloadVolumePct": 40,
                "deloadLoadPct": 10,
                "startedAt": iso(oggi, 9, 0),
                "autoDeload": True,
                "stalloDopo": 2,
                "stalloTaglioPct": 10,
                "repsMax": 15,
                "serieMax": 5,
            },
        },
        "schede": [
            sch("pf-a", "1 \u2014 Forza A", "0043", "5", 5, 180),
            sch("pf-b", "2 \u2014 Forza B", "0025", "5", 5, 180),
            sch("pf-c", "3 \u2014 Forza C", "0032", "5", 3, 210),
        ],
        # Le misure che l'allenatore ha preso di persona: si aggiungono a
        # quelle dell'atleta, non le sostituiscono.
        "misure": [{
            "data": (oggi - timedelta(days=1)).isoformat(),
            "peso": 0,
            "pliche": {"petto": 8, "addome": 12, "tricipite": 11, "ascellare": 10,
                       "sottoscapolare": 14, "soprailiaca": 11, "coscia": 12, "bicipite": 5},
            "circonferenze": {"vita": 84, "fianchi": 95, "torace": 104,
                              "braccio": 33.5, "braccioContratto": 37.5, "coscia": 58},
            "note": "Rilevazione fatta in studio.",
        }],
    }


def main():
    argomenti = sys.argv[1:]
    soloProgrammazione = "--programmazione" in argomenti
    if soloProgrammazione:
        argomenti.remove("--programmazione")
    semi = 42
    if "--semi" in argomenti:
        i = argomenti.index("--semi")
        semi = int(argomenti[i + 1])
        del argomenti[i:i + 2]
    predefinito = "palestra-programmazione.json" if soloProgrammazione else "palestra-prova.json"
    destinazione = argomenti[0] if argomenti else os.path.join(RADICE, predefinito)

    if soloProgrammazione:
        p = programmazione()
        with open(destinazione, "w", encoding="utf-8") as fh:
            json.dump(p, fh, ensure_ascii=False, indent=1)
        print(f"scritto {destinazione}")
        print(f"  mesociclo \"{p['gruppo']['name']}\" con {len(p['schede'])} schede")
        print(f"  {len(p['misure'])} rilevazione presa dall'allenatore")
        print("  NON contiene nessun allenamento dell'atleta, ed e' il punto")
        print("importalo da Impostazioni -> Importa")
        return

    # Controllo che gli id esistano davvero: un id sbagliato darebbe un
    # esercizio senza nome ne' immagine, e sembrerebbe un baco dell'app.
    indice = catalogo()
    mancanti = [i for i in ESERCIZI if i not in indice]
    if mancanti:
        print(f"attenzione: id non presenti nel catalogo: {mancanti}", file=sys.stderr)

    backup = genera(semi)
    with open(destinazione, "w", encoding="utf-8") as fh:
        json.dump(backup, fh, ensure_ascii=False, indent=1)

    d = backup["data"]
    serie = sum(len(e["sets"]) for s in d["sessions"] for b in s["blocks"] for e in b["entries"])
    pesate = sum(1 for m in d["misure"] if m["peso"])
    pliche = sum(1 for m in d["misure"] if m["pliche"])
    peso_file = os.path.getsize(destinazione) / 1024

    print(f"scritto {destinazione}  ({peso_file:.0f} KB)")
    print(f"  {len(d['routines'])} schede (1 archiviata, 1 fuori gruppo)")
    print(f"  {len(d['sessions'])} allenamenti su {GIORNI} giorni, {serie} serie")
    print(f"  {pesate} pesate, {pliche} rilevazioni di pliche")
    print("importalo da Impostazioni -> Importa")


if __name__ == "__main__":
    main()
