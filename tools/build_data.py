#!/usr/bin/env python3
"""
Genera i file dati del sito a partire da exercises-dataset-main.

Produce due file, deliberatamente separati:
  data/index.json    ~300 KB  indice leggero: alimenta griglia, ricerca e filtri.
                              Caricato subito all'avvio.
  data/details.json  ~1.7 MB  istruzioni passo-passo in italiano + muscoli
                              secondari. Caricato in background dopo il render.

Le chiavi sono abbreviate: su 1324 record i nomi lunghi costano ~120 KB inutili.

Uso:  python3 tools/build_data.py [--dataset PATH] [--no-media]
"""

import argparse
import json
import os
import shutil
import sys

# --- Tassonomia inglese -> italiano ------------------------------------------
# Sono insiemi chiusi e piccoli (10 / 28 / 19 voci), quindi la traduzione a mano
# e' affidabile. I NOMI degli esercizi restano in inglese: sono 1324 e in
# palestra la terminologia inglese e' quella corrente ("bench press", "curl").

BODY_PART_IT = {
    "back": "Schiena",
    "cardio": "Cardio",
    "chest": "Petto",
    "lower arms": "Avambracci",
    "lower legs": "Polpacci",
    "neck": "Collo",
    "shoulders": "Spalle",
    "upper arms": "Braccia",
    "upper legs": "Gambe",
    "waist": "Core",
}

EQUIPMENT_IT = {
    "assisted": "Assistito",
    "band": "Elastico",
    "barbell": "Bilanciere",
    "body weight": "Corpo libero",
    "bosu ball": "Bosu",
    "cable": "Cavi",
    "dumbbell": "Manubri",
    "elliptical machine": "Ellittica",
    "ez barbell": "Bilanciere EZ",
    "hammer": "Hammer",
    "kettlebell": "Kettlebell",
    "leverage machine": "Macchina a leve",
    "medicine ball": "Palla medica",
    "olympic barbell": "Bilanciere olimpico",
    "resistance band": "Banda elastica",
    "roller": "Roller",
    "rope": "Corda",
    "skierg machine": "SkiErg",
    "sled machine": "Pressa a slitta",
    "smith machine": "Multipower",
    "stability ball": "Fitball",
    "stationary bike": "Cyclette",
    "stepmill machine": "Stepper",
    "tire": "Pneumatico",
    "trap bar": "Trap bar",
    "upper body ergometer": "Ergometro braccia",
    "weighted": "Con sovraccarico",
    "wheel roller": "Ruota addominali",
}

TARGET_IT = {
    "abductors": "Abduttori",
    "abs": "Addominali",
    "adductors": "Adduttori",
    "biceps": "Bicipiti",
    "calves": "Polpacci",
    "cardiovascular system": "Sistema cardiovascolare",
    "delts": "Deltoidi",
    "forearms": "Avambracci",
    "glutes": "Glutei",
    "hamstrings": "Femorali",
    "lats": "Dorsali",
    "levator scapulae": "Elevatore della scapola",
    "pectorals": "Pettorali",
    "quads": "Quadricipiti",
    "serratus anterior": "Dentato anteriore",
    "spine": "Erettori spinali",
    "traps": "Trapezi",
    "triceps": "Tricipiti",
    "upper back": "Alto schiena",
}

MUSCLE_IT = {
    "abdominals": "Addominali",
    "ankle stabilizers": "Stabilizzatori caviglia",
    "ankles": "Caviglie",
    "biceps": "Bicipiti",
    "calves": "Polpacci",
    "chest": "Petto",
    "core": "Core",
    "deltoids": "Deltoidi",
    "forearms": "Avambracci",
    "glutes": "Glutei",
    "hamstrings": "Femorali",
    "hands": "Mani",
    "hip flexors": "Flessori dell'anca",
    "latissimus dorsi": "Gran dorsale",
    "lats": "Dorsali",
    "lower back": "Bassa schiena",
    "obliques": "Obliqui",
    "quadriceps": "Quadricipiti",
    "rhomboids": "Romboidi",
    "rotator cuff": "Cuffia dei rotatori",
    "shoulders": "Spalle",
    "soleus": "Soleo",
    "trapezius": "Trapezio",
    "traps": "Trapezi",
    "triceps": "Tricipiti",
    "upper back": "Alto schiena",
    "wrist extensors": "Estensori del polso",
    "wrist flexors": "Flessori del polso",
    "wrists": "Polsi",
}

ATTRIBUTION = "© Gym visual — https://gymvisual.com/"


def die(msg):
    print(f"errore: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--dataset",
        default=os.path.join(os.path.dirname(here), "exercises-dataset-main"),
        help="cartella exercises-dataset-main",
    )
    ap.add_argument("--no-media", action="store_true", help="salta la copia di immagini e gif")
    args = ap.parse_args()

    src = os.path.abspath(args.dataset)
    src_json = os.path.join(src, "data", "exercises.json")
    if not os.path.exists(src_json):
        die(f"non trovo {src_json}")

    with open(src_json, encoding="utf-8") as fh:
        raw = json.load(fh)
    print(f"letti {len(raw)} esercizi da {os.path.relpath(src_json, here)}")

    # --- controllo copertura tassonomia --------------------------------------
    # Se il dataset venisse aggiornato con nuove voci, meglio accorgersene qui
    # che vedere etichette vuote nell'interfaccia.
    for field, table, label in (
        ("body_part", BODY_PART_IT, "body_part"),
        ("equipment", EQUIPMENT_IT, "equipment"),
        ("target", TARGET_IT, "target"),
    ):
        unknown = sorted({e[field] for e in raw} - set(table))
        if unknown:
            die(f"valori {label} senza traduzione: {unknown}")

    index, details = [], {}
    missing_media = []

    for e in raw:
        eid = e["id"]

        if not os.path.exists(os.path.join(src, e["image"])):
            missing_media.append(e["image"])
        if not os.path.exists(os.path.join(src, e["gif_url"])):
            missing_media.append(e["gif_url"])

        # Il nome del file media e' "<id>-<media_id>.<ext>": ricostruibile dal
        # client, quindi nell'indice salviamo solo media_id invece del path.
        index.append(
            {
                "i": eid,
                "n": e["name"],
                "b": e["body_part"],
                "e": e["equipment"],
                "t": e["target"],
                "m": e["media_id"],
            }
        )

        steps = e["instruction_steps"].get("it") or e["instruction_steps"].get("en") or []
        details[eid] = {
            "s": steps,
            "g": e["muscle_group"],
            "x": e["secondary_muscles"],
        }

    if missing_media:
        print(f"  attenzione: {len(missing_media)} file media mancanti nel dataset")

    out_data = os.path.join(here, "data")
    os.makedirs(out_data, exist_ok=True)

    payload_index = {
        "version": 1,
        "count": len(index),
        "attribution": ATTRIBUTION,
        "taxonomy": {
            "bodyPart": BODY_PART_IT,
            "equipment": EQUIPMENT_IT,
            "target": TARGET_IT,
            "muscle": MUSCLE_IT,
        },
        "exercises": index,
    }

    def write(name, obj):
        path = os.path.join(out_data, name)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
        kb = os.path.getsize(path) / 1024
        print(f"  scritto data/{name}  {kb:,.0f} KB")

    write("index.json", payload_index)
    write("details.json", {"version": 1, "details": details})

    if args.no_media:
        print("media saltati (--no-media)")
        return

    for folder in ("images", "videos"):
        dst = os.path.join(here, folder)
        os.makedirs(dst, exist_ok=True)
        copied = 0
        for name in os.listdir(os.path.join(src, folder)):
            if name.startswith("."):
                continue
            target = os.path.join(dst, name)
            if not os.path.exists(target):
                shutil.copy2(os.path.join(src, folder, name), target)
            copied += 1
        mb = sum(
            os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst)
        ) / 1e6
        print(f"  {folder}/  {copied} file  {mb:,.1f} MB")

    print("fatto.")


if __name__ == "__main__":
    main()
