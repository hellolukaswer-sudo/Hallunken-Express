# Hallunken-Express

Paketbotenspiel im Johannesviertel, Halle (Saale). Läuft im Browser, am Handy im Querformat.

## Am Mac starten

Im Terminal in diesen Ordner wechseln und den Server starten:

    cd ~/Documents/Hallunken-Express
    python3 -m http.server 8377

Dann `http://localhost:8377` öffnen. Ein Doppelklick auf `index.html` reicht nicht, der Browser lädt dann die Spieldateien nicht.

## Am Handy über das eigene WLAN

Der Mac muss laufen, der Server wie oben gestartet sein, beide im selben WLAN.
IP-Adresse des Macs: `ipconfig getifaddr en0`. Am Handy dann `http://<IP-Adresse>:8377` öffnen.
Solange der Server läuft, können alle Geräte im selben WLAN diesen Ordner lesen. Beenden mit Strg+C.

## Steuerung

- Steuerkreuz: fahren und laufen
- Rechts wischen: umsehen
- Gelber Knopf: aussteigen, klingeln, Laderaum öffnen, übergeben
- Computer: Pfeiltasten oder WASD, Leertaste, Umschalt, H

Ruckelt es: Pause, dann „Grafik“ umschalten.

## Aufbau

- `js/` Spiel, `data/` Karte und Texte, `lib/` three.js (MIT)
- `tools/build_map.py` baut die Karte aus OpenStreetMap-Daten, `tools/testfahrer.js` fährt Touren automatisch

Kartendaten © OpenStreetMap-Mitwirkende (ODbL). Straßen und Gebäude beruhen auf der Karte, Bewohner und Namen sind erfunden.
