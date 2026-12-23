# Ein Spiel für den Exit-Game-Rahmen bauen

*Exit-Game – created with claude.ai by page437*

> **Kurzfassung für einfache Spiele ohne eigenes Programm.** Eigene Mini-Spiele mit Neigen, Mikrofon, Wischen und so weiter, Aufteilen in Gruppen, eigene Regeln und Verzweigungen: [SPIELE-IDEEN.md](SPIELE-IDEEN.md). Gutes Rätselhandwerk mit Quellen: [EXIT-GAME-WISSEN.md](EXIT-GAME-WISSEN.md). Die Zahlen unten sind Vorgaben, die jedes Spiel mit `rules` ändern kann.

Diese Anleitung ist für Menschen und für KIs. Wer sie befolgt, muss am Programm nichts ändern:
**Ein Spiel ist nur ein Ordner mit einer Datei `game.json`** und, wenn gewünscht, Bildern und Musik.

## Auftrag zum Kopieren (für eine KI)

> Baue ein Spiel für den Exit-Game-Rahmen. Halte dich genau an die Anleitung unten (`SPIEL-BAUEN.md`).
> Thema: … · Personen: 4 bis 6 · Dauer: etwa … Minuten · Schwierigkeit: leicht / mittel / knackig · Alter: …
> Gib mir den vollständigen Ordner `games/<id>/` mit gültiger `game.json`.
> Ich spiele selbst mit: Verrate mir im Gespräch keine Rätsel und keine Lösungen.
> Wenn du Befehle ausführen kannst, prüfe das Spiel mit `node tools/check-game.js games/<id>`, bis es „OK“ meldet.

## So läuft ein Spiel ab

- Der **Fernseher** zeigt Geschichte, Bilder, Uhr und Punkte. Alle sehen ihn.
- Jedes **Handy** zeigt eigene Karten und Bedienteile. Das sieht nur diese Person.
- Der Rahmen verteilt Karten, Räder und Knöpfe von selbst gleichmäßig, egal wie viele mitspielen. Fällt ein Handy länger als 45 Sekunden aus, bekommen die anderen seine Teile. **Man kann nicht festlegen, wer welche Karte bekommt**, also nie „der Spieler mit der roten Karte ist Nummer 1“ voraussetzen.
- Eine einzelne Person kann mehrere oder alle Karten haben. Kein Rätsel darf davon abhängen, dass zwei Karten bei verschiedenen Leuten sind.
- Punkte, Tipps, Abstimmung, Uhr, Pausen und Spielstand macht der Rahmen: 500 Punkte je Rätsel, Tipps kosten 50, 100 und 200, Auflösen gibt 0 Punkte, dazu bis zu 1000 Punkte Zeitbonus. **Läuft die Zeit ab, geht das Spiel weiter.** Die Geschichte darf also nicht behaupten, dass dann alles verloren ist.

## Ordner

```
games/mein-spiel/
  game.json        Pflicht
  karte.svg        Bilder: .svg .png .jpg .webp
  musik.mp3        Musik: .mp3 .ogg
```

Der Ordner heißt genauso wie die `id`. Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche.
`game.json` ist normales JSON in UTF-8, ohne Kommentare und ohne Komma nach dem letzten Eintrag.

## Aufbau von `game.json`

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | wie der Ordner |
| `title`, `subtitle` | ja / nein | Name und Untertitel im Menü |
| `minutes` | nein | Spielzeit für die Uhr, ohne Angabe kein Zeitlimit. Sie läuft nur während der Rätsel |
| `minPlayers`, `maxPlayers` | nein | Standard 1 und 8, mehr mit `rules.maxPlayers`. `maxPlayers` wird nur angezeigt und geprüft |
| `theme` | nein | `accent`, `bg1`, `bg2` als Farben wie `"#ffd166"`; dunkler Hintergrund, helle Schrift. `music`: Datei, läuft in Schleife |
| `ranks` | nein | vier Ränge, vom schlechtesten zum besten |
| `steps` | ja | die Schritte in ihrer Reihenfolge, siehe unten |
| `finale` | ja | `title`, `text`, optional `"effect": "fireworks"` |

### Schritt „story“: Geschichte erzählen

```json
{ "type": "story", "title": "Der Anruf", "art": "telefon.svg",
  "pages": ["Erste Seite, höchstens drei kurze Sätze.", "Zweite Seite."] }
```

### Schritt „break“: Pause, die Uhr steht

```json
{ "type": "break", "title": "Durchatmen", "text": "Holt euch etwas zu trinken!" }
```

### Schritt „puzzle“: ein Rätsel

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `title` | ja | Name des Rätsels, darf nichts verraten |
| `chapter` | nein | Kapitel, steht oben links |
| `tv` | ja | was alle sehen: `text`, `art`, `"wide": true` für breite Bilder, `beat` (siehe Takt). Darf `{}` sein |
| `task` | nein | kurze Aufgabe, steht auf jedem Handy |
| `cards` | nein | Liste geheimer Karten mit `title`, `text`, `art`; mindestens `text` oder `art` |
| `lock` | ja | das Schloss, eine der fünf Arten unten. Optional mit `prompt`, dem Text über der Eingabe |
| `hints` | nein | beliebig viele Tipps, bewährt sind **3**: kleiner Schubs, richtiger Weg, fast die Lösung |
| `solution` | ja | die vollständige Auflösung **mit Erklärung**, sie erscheint nur beim Auflösen |
| `success` | nein | ein bis zwei Sätze, wie die Geschichte danach weitergeht |

## Die fünf Schlösser

**1. Code: Wort oder Zahl eintippen**
```json
"lock": { "type": "code", "digits": true, "length": 4, "answer": "1907",
          "prompt": "Vierstelliger Code:", "replies": { "7091": "Fast! Andersherum." } }
```
`answer` darf eine Liste sein, wenn mehrere Schreibweisen gelten. Groß- und Kleinschreibung, Leerzeichen und Satzzeichen sind egal, „Ä“ gilt wie „AE“. `digits` zeigt die Zifferntastatur. `replies` sind eigene Antworten auf naheliegende Irrtümer. Zahlen immer in Anführungszeichen schreiben.

**2. Räder: jeder dreht ein anderes Rad**
```json
"lock": { "type": "dials", "answer": ["Gelb", "Rot"], "dials": [
  { "label": "Links",  "values": ["Blau", "Rot", "Gelb"], "start": 0, "links": [{ "dial": 1, "by": 1 }] },
  { "label": "Rechts", "values": ["Blau", "Rot", "Gelb"], "start": 0 } ] }
```
`start` ist die Anfangsstellung (0 = erster Wert). `links` heißt: Dreht sich dieses Rad, dreht sich das andere mit. Verbindungen nur in eine Richtung setzen, nie im Kreis, sonst ist das Schloss vielleicht unlösbar. Alle sehen die Räder am Fernseher und ziehen dann gemeinsam den Hebel.

**3. Reihenfolge: jeder hat andere Knöpfe**
```json
"lock": { "type": "sequence", "answer": [2, 0, 1],
          "buttons": [{ "label": "Mond" }, { "label": "Sonne" }, { "label": "Stern" }] }
```
`answer` nennt die Knöpfe nach ihrer Nummer, gezählt ab 0 (hier: Stern, Mond, Sonne). Ein Knopf darf mehrmals vorkommen. Knöpfe können statt `label` auch `art` haben. Ein Fehler setzt alles zurück.

**4. Takt: jeder muss ihn einmal nachklopfen**
```json
"tv": { "text": "Hört genau hin!", "beat": [1, 1, 0.5, 0.5] },
"lock": { "type": "rhythm", "answer": [1, 1, 0.5, 0.5] }
```
Die Zahlen sind die Abstände zwischen den Schlägen, vier Abstände sind also fünf Schläge. Das Tempo ist egal, nur das Verhältnis zählt. Mit `beat` spielt der Fernseher den Takt vor. Ohne `beat` muss er sich aus den Karten ergeben. Nur 1 und 0.5 verwenden, höchstens 8 Schläge.

**5. Zusammen drücken: alle halten gleichzeitig**
```json
"lock": { "type": "hold", "ms": 3000 }
```
Das ist kein Rätsel, sondern ein Höhepunkt. Höchstens ein- oder zweimal verwenden.

## Bilder

- Am besten SVG: entweder als Datei oder direkt im JSON als Text, der mit `<svg` beginnt. Anführungszeichen darin als `\"` schreiben oder einfache `'` benutzen.
- Immer eine `viewBox` angeben. Fernseher: 900 × 520, mit `"wide": true` 1600 × 600. Karten: Breite 600, Höhe nach Bedarf.
- Karten haben hellen Hintergrund (`#f4ead2`), der Fernseher dunklen.
- Keine Skripte, keine Internet-Adressen, keine fremden Schriften (nur `serif`, `sans-serif`, `monospace`).
- Dateinamen dürfen nichts verraten. Nur eigene oder frei nutzbare Bilder und Musik verwenden.
- Farben nie als einziges Merkmal: zusätzlich Form oder Wort, falls jemand Farben schlecht unterscheidet.

## Regeln für gute Rätsel

1. **Eindeutig:** Es gibt genau eine Lösung, und sie lässt sich aus Fernseher und Karten herleiten. Jedes Rätsel nach dem Schreiben selbst noch einmal nur aus diesen Angaben lösen und alle anderen Lösungen ausschließen.
2. **Reden müssen:** Die Hinweise auf Karten verteilen, sodass niemand allein weiterkommt. Bei 4 bis 6 Personen mindestens 6 Teile (Karten, Räder oder Knöpfe) je Rätsel, sonst haben manche nichts zu tun.
3. **Kein Fachwissen:** Alles Nötige steht im Spiel, z. B. eine Tabelle für Morsezeichen. Kein Internet nötig.
4. **Kein Ausprobieren:** Mindestens 3 Ziffern oder 4 Buchstaben. Nach einer falschen Antwort ist 4 Sekunden gesperrt.
5. **Nichts außerhalb:** Nichts ausdrucken, nichts in der Wohnung verstecken. Zettel und Stift sind erlaubt.
6. **Abwechslung:** Nie zweimal hintereinander dieselbe Schlossart mit demselben Trick. Leicht anfangen, gegen Ende steigern.
7. **Ehrliche Tipps:** Tipp 3 muss auch eine müde Runde ins Ziel bringen.
8. **Kurze Texte:** Am Fernseher höchstens etwa 250 Zeichen, auf Karten höchstens etwa 300.

Faustregel: ein knackiges Rätsel dauert 6 bis 10 Minuten. Für 90 Minuten also etwa 10 bis 12 Rätsel in vier Kapiteln, dazwischen je eine Pause.

## Kleinstes vollständiges Spiel

```json
{
  "id": "mein-spiel", "title": "Mein Spiel", "subtitle": "Ein Beispiel", "minutes": 10,
  "minPlayers": 2, "maxPlayers": 6,
  "theme": { "accent": "#ffd166", "bg1": "#1d2a52", "bg2": "#0a0c1a" },
  "steps": [
    { "type": "story", "title": "Der Koffer", "pages": ["Vor euch steht ein verschlossener Koffer."] },
    { "type": "puzzle", "title": "Das Kofferschloss", "chapter": "Bahnhof",
      "tv": { "text": "Drei Ziffern fehlen." },
      "task": "Findet den Code.",
      "cards": [
        { "title": "Fahrkarte", "text": "Die erste Ziffer ist doppelt so groß wie die zweite." },
        { "title": "Gepäckschein", "text": "Die zweite Ziffer ist eine Vier." },
        { "title": "Quittung", "text": "Alle drei Ziffern ergeben zusammen 15." }
      ],
      "lock": { "type": "code", "digits": true, "length": 3, "answer": "843" },
      "hints": ["Lest euch alle Karten vor.", "Fangt mit der zweiten Ziffer an.", "Die ersten beiden sind 8 und 4. Was fehlt bis 15?"],
      "solution": "Zweite Ziffer 4, erste doppelt so groß: 8, und 15 − 8 − 4 = 3. Also 843.",
      "success": "Der Koffer springt auf." }
  ],
  "finale": { "title": "Geschafft!", "text": "Der Koffer ist offen.", "effect": "fireworks" }
}
```

Ein größeres Beispiel mit allen fünf Schlössern liegt in `games/probe/game.json`.

## Prüfen und auf den Fernseher bringen

```sh
node tools/check-game.js games/mein-spiel               # spielt es mit jeder Personenzahl durch
npm run dev                                             # im Browser am Computer ausprobieren
sh tools/install-game.sh games/mein-spiel <TV-Adresse>  # auf den Fernseher, ohne Neuinstallation
```

Das Prüfprogramm kennt die Lösungen. Es findet technische Fehler, aber **nicht**, ob ein Rätsel für Menschen logisch und eindeutig ist. Das muss, wer das Spiel schreibt, selbst nachrechnen.

## Was der Rahmen nicht kann

Kamera, Mikrofon, Standort und Neigung der Handys, Videos, verzweigte Geschichten, Zufall und feste Rollen. Solche Ideen bitte mit den fünf Schlössern umsetzen oder weglassen.
