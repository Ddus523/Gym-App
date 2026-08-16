# Palestra

Sito statico per allenarsi: catalogo di **1.324 esercizi** con animazione e
istruzioni in italiano, costruttore di schede, registrazione degli allenamenti,
statistiche. Nessun account, nessun server, nessuna build.

Su iPhone e Android si può aggiungere alla schermata Home e si comporta come
un'app a tutto schermo.

---

## Com'è fatto

Vanilla JavaScript con moduli ES nativi, nessuna dipendenza e nessun passaggio
di compilazione: quello che c'è nel repository è esattamente quello che viene
servito. Si pubblica copiando i file.

```
index.html              guscio dell'applicazione
assets/css/app.css      tema scuro
assets/js/
  app.js                router a hash e avvio
  data.js               caricamento dataset, ricerca, filtri
  store.js              dati utente in localStorage, import/export
  ui.js                 helper DOM, modali, notifiche, formattazione
  views/                una vista per sezione
data/
  index.json    ~140 KB indice per griglia, ricerca e filtri
  details.json  ~730 KB istruzioni passo-passo in italiano
images/         ~9 MB   1324 miniature 180×180
videos/         ~129 MB 1324 GIF animate
tools/                  script di generazione (non serviti al browser)
```

### Perché i dati sono divisi in due file

Il dataset originale è un unico JSON da 17,4 MB con le istruzioni in 10 lingue.
Caricarlo tutto prima di mostrare qualcosa rende l'avvio lento sulla rete
mobile. Qui è separato:

- `index.json` contiene solo ciò che serve per disegnare la griglia e far
  funzionare ricerca e filtri. Pesa 140 KB e viene caricato subito.
- `details.json` contiene le istruzioni, tenute solo in italiano. Pesa 730 KB e
  viene scaricato in sottofondo quando il browser è inattivo, oppure al primo
  esercizio aperto.

Le miniature si caricano solo quando entrano nello schermo; le GIF solo
all'apertura del dettaglio.

### Dove finiscono i tuoi dati

Schede e allenamenti stanno in `localStorage`, cioè solo dentro il browser che
stai usando. Non c'è nessun server e niente esce dal dispositivo.

Il rovescio della medaglia è che svuotare i dati di navigazione, o cambiare
telefono, cancella tutto. Per questo **Impostazioni → Esporta backup** scarica
un file JSON con tutto, e l'importazione lo rimette. L'importazione in modalità
"unisci" confronta gli identificativi, quindi reimportare due volte lo stesso
file non crea doppioni.

Se il download del file non parte (capita su iPhone quando il sito è aperto
dalla schermata Home), sotto i due pulsanti c'è la voce *"Il download non
parte? Usa testo"*: copia il backup negli appunti e lo reincolla.

---

## Provarlo in locale

Aprire `index.html` con un doppio clic **non funziona**: i moduli ES e le
chiamate `fetch()` richiedono il protocollo `http`. Serve un server locale:

```bash
python3 tools/serve.py
```

Poi apri <http://localhost:8765/>.

---

## Rigenerare i dati

I file in `data/`, `images/` e `videos/` sono generati dal dataset originale.
Per rifarli, con `exercises-dataset-main` nella cartella accanto:

```bash
python3 tools/build_data.py
```

Opzioni: `--dataset PERCORSO` per indicare il dataset altrove, `--no-media` per
rigenerare solo i JSON.

Lo script si ferma con un errore se il dataset contiene valori di `body_part`,
`equipment` o `target` privi di traduzione italiana, così un aggiornamento del
dataset non introduce silenziosamente etichette vuote nell'interfaccia.

Le icone si rigenerano con:

```bash
python3 tools/make_icons.py
```

---

## Pubblicare su GitHub Pages

Il sito è statico e non richiede build, quindi Pages lo serve così com'è.

1. Crea un repository su GitHub.
2. Dalla cartella del sito:

```bash
git remote add origin https://github.com/TUO-UTENTE/TUO-REPO.git
git branch -M main
git push -u origin main
```

3. Su GitHub: **Settings → Pages → Source: Deploy from a branch**, ramo `main`,
   cartella `/ (root)`.

Il file `.nojekyll` serve a impedire che GitHub passi i file attraverso Jekyll.

Il primo push carica circa 140 MB (quasi tutti GIF) e può richiedere qualche
minuto.

---

## Note

**Nomi degli esercizi.** Tradotti in italiano da palestra: si traduce tutto
tranne i termini che in sala si usano davvero in inglese (squat, curl, panca
piana, lat machine, leg press). *barbell bench press* diventa «Panca piana con
bilanciere», *cable seated row* diventa «Pulley ai cavi».

La traduzione è compositiva, non parola per parola: l'attrezzo viene staccato
dal nome, si riconosce il movimento col match più lungo possibile, il resto
sono modificatori, e si ricompone nell'ordine italiano — movimento, distretto,
posizione, presa, esecuzione, attrezzo. Copre il 98,6% del catalogo; i 18 nomi
rimasti in inglese sono nomi propri della ginnastica (planche, maltese, skin
the cat) che in italiano si chiamano allo stesso modo.

Il nome originale resta visibile sotto il titolo nella scheda dell'esercizio, e
la ricerca funziona in entrambe le lingue: «panca» e «bench» trovano le stesse
cose. Per rigenerare la traduzione:

```bash
python3 tools/translate_names.py
```

Il glossario è in `tools/glossario.py`; lo script stampa la copertura e le
parole non riconosciute, così si può ampliare a colpo sicuro.

**Aggiornamenti.** Quando esce una versione nuova il service worker la
installa ma non prende il controllo da solo: compare un banner in alto con
l'invito a esportare un backup e il pulsante «Aggiorna ora». Subentrare di
nascosto cambierebbe i file sotto i piedi a chi sta registrando una serie.

Se il sito resta bloccato su una versione vecchia, «Problemi con
l'aggiornamento?» (anche in Impostazioni → Informazioni) apre una pulizia
forzata che svuota cache e service worker **senza toccare i dati salvati**,
più le istruzioni per svuotare la cache a mano dal browser.

Alla pubblicazione va alzata la versione della cache, altrimenti il browser
non si accorge di niente e il banner non compare mai:

```bash
python3 tools/bump_version.py
```

**Funzionamento offline.** C'è un service worker che tiene in cache
l'applicazione e i media già visti. Le GIF non vengono precaricate: sono 129 MB
e scaricarle tutte all'avvio sarebbe inaccettabile.

---

## Licenza e crediti

Il **codice** di questo sito è rilasciato sotto licenza MIT.

I **dati** degli esercizi (nomi, categorie, attrezzi, muscoli, istruzioni
multilingua) provengono da
[exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), licenza
MIT.

Le **immagini e le animazioni** sono di
[**© Gym visual**](https://gymvisual.com/) e restano di loro proprietà. Il
dataset di origine le include in forza di un permesso scritto ottenuto dai
titolari, alle seguenti condizioni: distribuzione **solo a 180×180** e
**attribuzione sempre visibile** (nel sito è in fondo a ogni pagina).

Quel permesso riguarda il dataset di origine e **non si estende
automaticamente a chi lo clona**. Se pubblichi questo sito e vuoi essere in
regola, leggi i
[termini di Gym visual](https://gymvisual.com/content/3-terms-and-conditions-of-use)
e, se serve, richiedi una licenza tua. In alternativa, tieni il repository
privato e usa il sito solo per te.
