# Was ein Handy-Spiel am Fernseher alles kann

*created with claude.ai by page437 · Stand 23.12.2026*

Ideensammlung und Bauvorgabe für neue Spiele: Der LG-Fernseher ist die Bühne, die Handys sind Controller, Geheimfach und Werkzeug.
**Jedes Spiel wird von Grund auf neu erfunden**, mit eigener Geschichte, eigenem Aussehen und eigenen Mini-Spielen. Es gibt kein festes Schema und keine Liste von Schlossarten, an die man sich halten muss.

**Wie man daraus ein gutes Spiel macht** (Aufbau, Spannungsbogen, Prüfliste, Fehler, Quellen), steht in [EXIT-GAME-WISSEN.md](EXIT-GAME-WISSEN.md). Immer beide Dateien lesen.

> Diese Datei enthält nur allgemeine Ideen, keine Rätsel und keine Lösungen. Wer mitspielt, darf sie lesen.

## 1. So fragst du ein Spiel an

> Baue ein neues Spiel für den Fernseher nach `docs/SPIELE-IDEEN.md`.
> Personen: … · Dauer: … · Schwierigkeit: … · Thema: … (oder: überrasch mich)
> Zusammen oder in Teams gegeneinander? · Handys: … iPhones, … Android
> Das soll unbedingt vorkommen: … · Das bitte nicht: …
> Ich spiele selbst mit: keine Rätsel und keine Lösungen im Chat.

Fehlt eine Angabe, wird sinnvoll ergänzt. Vorgabe für Silvester 2026: 4 bis 6 Erwachsene, ein Team, etwa 90 Minuten in vier Kapiteln, knackig, nichts ausdrucken und nichts verstecken.

## 2. Was auf dem Handy geht

**Wichtig:** Browser geben manche Sensoren nur auf verschlüsselten Seiten (`https`) frei. Der Fernseher liefert die Seite im WLAN ohne Verschlüsselung aus (`http`). Geprüft am 23.12.2026 mit Chromium über eine WLAN-Adresse und in der MDN-Dokumentation. Auf echten Handys noch nicht getestet.

### Geht immer (`http`, direkt vom Fernseher)

| Fähigkeit | Wofür | Achtung |
| --- | --- | --- |
| Tippen, Halten, Wischen, Ziehen, mehrere Finger | Knöpfe, Schieber, Drehscheiben, Schlösser knacken, Drähte verbinden | |
| Zeichnen mit dem Finger | Symbole malen, Spuren folgen, Zeichnung erscheint am Fernseher | |
| Freirubbeln, Lupe, Taschenlampen-Effekt | Verstecktes im dunklen Bild suchen | |
| Animationen, 2D und 3D | Gegenstände drehen und von allen Seiten untersuchen | ältere Handys nicht überfordern |
| Töne erzeugen und abspielen | Funkgerät, Geheimbotschaft am Ohr, jedes Handy ein Instrument | Erst nach dem ersten Tippen. iPhone kann durch den Stummschalter leise bleiben |
| Vibration | Morsezeichen fühlen, Safe knacken | **Nur Android.** iPhone braucht immer Ersatz (Bild oder Ton) |
| Foto aufnehmen über den Kamera-Knopf | Gruppenfoto als Beweis, Fahndungsplakat, Farbe suchen | Öffnet die Kamera-App, kein Live-Bild. Bilder nur im WLAN halten und nach dem Spiel löschen |
| Sprache vorlesen lassen | Roboterstimme, Durchsage | Stimme je Handy verschieden |
| Alle Handys im Takt | gemeinsam drücken, Lichtwelle von Handy zu Handy, Bild über mehrere Handys verteilt | Zeit vorher abgleichen |
| Bildschirm anlassen | kein Ausgehen mitten im Rätsel | Trick mit kleinem laufendem Video, wie bei DRS live. Im Stromsparmodus gehen manche iPhones trotzdem aus |

### Geht nur mit `https`

| Fähigkeit | Wofür |
| --- | --- |
| Neigen und Drehen | Kugel durchs Labyrinth, Wasserwaage, Schiff steuern, Tresorrad drehen |
| Schütteln und Bewegen | Trank mischen, Bombe ruhig halten, Zauberstab schwingen |
| Kompassrichtung | in eine bestimmte Richtung schauen. Im Haus ungenau, nur grob verwenden |
| Mikrofon | Kerze auspusten, leise sein, im Takt klatschen, gemeinsam zählen |
| Live-Kamera | QR-Code oder Farbe suchen, sich selbst als Hologramm |

iPhones fragen für Bewegung, Mikrofon und Kamera erst um Erlaubnis. Das geht nur nach einem Tippen, also zu Beginn einen Knopf „Sensoren einschalten“ zeigen.

### Geht nicht oder lohnt nicht

- Taschenlampe gezielt schalten: auf iPhones unzuverlässig. Besser den Bildschirm weiß aufleuchten lassen.
- NFC, Bluetooth, Lichtsensor: auf iPhones im Browser nicht nutzbar.
- Abstand zwischen Handys messen: zu ungenau.
- Spracherkennung: läuft oft über fremde Server und klappt nicht überall.

## 3. Der Weg zu `https`: direkt am Fernseher, ohne Internet

Der Fernseher stellt sich seinen Ausweis (Zertifikat) selbst aus und bietet neben der normalen Seite (Port 8437) eine verschlüsselte an (Port 8438). **Alles bleibt im WLAN, Internet ist nicht nötig.** Der Haken: Jedes Handy zeigt beim ersten Mal eine Warnung, weil keine offizielle Stelle den Ausweis geprüft hat.

- Android: „Erweitert“, dann „Weiter zu …“
- iPhone: „Details einblenden“, dann „diese Website besuchen“

Die Handy-Seite erklärt das vorher. Wer nicht will, spielt „ohne Sensoren“ mit dem Finger mit. In Chromium geprüft (23.12.2026): Bewegung, Mikrofon, Kamera und wacher Bildschirm sind danach frei. **Auf echten iPhones und Androids noch testen.**

**Regel:** Kein Spiel darf an einem Sensor scheitern. Jede Sensor-Aufgabe hat eine Bedienung per Finger.

Das Zertifikat entsteht beim ersten Bauen in `service/tls` und wird nie hochgeladen. Es steckt aber in der fertigen `.ipk`-Datei: diese deshalb nicht veröffentlichen, ohne es vorher zu entfernen.

Nicht nötig geworden: Cloudflare-Tunnel (braucht Internet) und eine eigene Internet-Adresse (kostet, FritzBox blockt).

## 4. Baukasten: Spielideen

**Geheimwissen: reden müssen**
- Einer sieht die Bombe, die anderen haben die Anleitung.
- Jedes Handy zeigt ein anderes Stück: Karte, Foto, Tagebuchseite, Tonspur.
- Alle sehen fast dasselbe Bild. Findet die Unterschiede, ohne die Handys zu zeigen.
- Einer beschreibt, die anderen zeichnen nach.
- Zeugen mit widersprüchlichen Aussagen: Wer irrt sich?

**Gemeinsam steuern**
- **Alle drücken gleichzeitig den richtigen Punkt**, dann geht ein Schloss auf. Welcher Punkt richtig ist, wissen nur die anderen.
- Jeder bedient nur eine Richtung oder ein Bauteil eines Fahrzeugs auf dem Fernseher.
- Raumschiff-Chaos: Dein Handy sagt, was zu tun ist, den Hebel hat aber jemand anderes.
- Eine Maschine am Laufen halten, während andere gleichzeitig rätseln.

**Handys zusammenlegen**
- Alle Handys nebeneinander ergeben ein großes Bild oder eine Karte.
- Eine Kugel, ein Funke oder ein Tier läuft von Handy zu Handy.
- Handy an den Fernseher halten: Eine Schablone ergibt mit dem Bild dort die Lösung.

**Geschick**
- **Labyrinth und Wischen (Wunsch des Nutzers, an Silvester einbauen):** Kugel durch Neigen oder Figur durch Wischen durch ein Labyrinth führen. Am besten gemeinsam: Einer steuert, die anderen sehen Wände oder Fallen und sagen an; oder jeder steuert nur eine Richtung; oder die Kugel rollt von einem Handy aufs nächste. Kurz halten, bei Fehlern nur ein Stück zurück, immer auch ohne Neigen spielbar (Wischen oder Pfeile).
- Ruhige Hand, Safe nach Gehör, Schloss mit Dietrich öffnen.
- Laserstrahlen mit Spiegeln lenken, Rohre verbinden, Stromkreis schließen.
- Rhythmus: Jeder spielt ein Instrument, zusammen ergibt es das Lied.

**Kopf**
- Geheimschriften mit Schlüssel im Spiel, Logik-Rätsel, Zeitlinien, Wörter aus Bildern.
- Morsezeichen als Licht, Ton oder Vibration.
- Ermitteln: Verdächtige, Alibis, Chatverläufe, Anrufbeantworter, gefälschte Webseiten.
- **Meta-Rätsel:** Ergebnisse früherer Kapitel ergeben am Schluss zusammen die letzte Lösung.

**Überraschungen**
- Ein Handy „klingelt“: Eine Figur ruft an.
- Ein Handy wird „gehackt“ oder „eingefroren“, die anderen müssen es befreien.
- Einer bekommt einen geheimen Auftrag oder ist kurz der Verräter.
- Der Fernseher geht scheinbar aus oder zeigt eine Störung.
- Etwas scheinbar Unwichtiges bekommt später eine Bedeutung (keine falschen Fährten, die nur Zeit kosten).
- Gruppenfoto taucht im Finale wieder auf.

**Auflockerung**
- Schnelle Runden zwischen den Kapiteln: Schätzen, Reaktion, Wer-kennt-wen.
- Entscheidungen, die den Verlauf ändern, und mehrere Enden.
- Zu Silvester: Countdown, der ins Spiel eingebaut ist, Feuerwerk mit den Namen aller Mitspieler.

## 5. Pflicht für jedes Spiel

1. **Mischung:** mindestens acht verschiedene Mechaniken, davon mindestens zwei aus „Handys zusammenlegen“ oder „Gemeinsam steuern“, zwei Überraschungen und ein Meta-Rätsel. Nie zweimal hintereinander dasselbe Prinzip.
2. **Niemand wartet:** Jede Person hat in jedem Rätsel etwas zu tun.
3. **Eindeutig und fair:** genau eine Lösung, alles Nötige steht im Spiel, kein Fachwissen. Jede Lösung einmal nur aus den gezeigten Hinweisen nachrechnen.
4. **Tipps:** drei Stufen und notfalls Auflösen. Vorgabe: −50, −100, −200 Punkte, Auflösen gibt 0. Läuft die Zeit ab, geht es trotzdem weiter.
5. **Ausfälle:** Handy leer, Seite neu geladen, jemand geht: Das Spiel läuft weiter und verteilt die Teile neu. Spielstand sichern.
6. **iPhone und Android gleich behandeln:** keine Aufgabe nur mit Vibration, Farbe oder Ton lösbar.
7. **Aussehen:** eigener Stil, eigene Klänge und eine spürbare Stimmung je Spiel. Große Schrift am Fernseher, kurze Texte.
8. **Keine Spoiler:** weder im Chat noch in Commit-Nachrichten oder Screenshots. Das Projekt ist öffentlich: Ein Spiel erst nach dem Spieleabend hochladen.
9. **Testen:** automatisch mit jeder Personenzahl durchspielen, danach eine Probe am Fernseher mit mindestens einem iPhone und einem Android, ohne die Rätsel zu verraten.

## 6. Was bleibt und was jedes Mal neu ist

**Bleibt (unsichtbare Technik, geprüft):** QR-Beitritt, Verbindung und Wiederverbinden, `https`, Sensoren, Teile an die Handys verteilen, Uhr, Tipps, Punkte, Spielstand, Foto, Fernbedienung.

**Jedes Mal neu:** Geschichte, Ablauf, alle Rätsel und Mini-Spiele, Aussehen, Klänge. Passt etwas an der Technik nicht zur Idee, wird die Technik geändert, nicht die Idee.

Ein Spiel ist ein Ordner `games/<name>/`:

| Datei | Inhalt |
| --- | --- |
| `game.json` | Geschichte, Karten, Tipps, Lösungen, Farben |
| `logic.js` | Regeln der Mini-Spiele, läuft am Fernseher, kommt nie aufs Handy |
| `phone.js` | was auf dem Handy zu sehen und zu tun ist |
| `tv.js` | was am Fernseher zu sehen ist |

Ein Rätsel bekommt `"lock": {"type": "custom", "module": "…"}`. Vorbild ohne Spoiler: `games/schnelltest`. Jedes Modul bringt mit `demo` einen Test mit, der es löst.

**Aufteilen und wieder zusammenkommen** (`"type": "split"`): Das Team löst kurz an mehreren Orten gleichzeitig etwas, danach braucht ein gemeinsames Rätsel alle Ergebnisse. Es bleibt ein Spiel und eine Geschichte, nie komplett getrennte Spiele (Wunsch des Nutzers).

- `text` (vorher), `joined` (wieder zusammen), `branches`: 2 oder 3 Gruppen mit `place`, `steps` (Rätsel mit `code` oder `custom`) und nach Wunsch `card`: ein Zettel, der für die **andere** Gruppe wichtig ist.
- Die Gruppen werden jedes Mal neu gemischt. Wer fertig ist, wechselt als Verstärkung zur anderen Gruppe und sieht dort `help` des Rätsels.
- `note` ist das Ergebnis fürs Notizbuch, `noteSteps: 1` lässt es nach dem gemeinsamen Rätsel verschwinden.
- Wer allein spielt, kann hinübergehen. Vorlage ohne Spoiler: `games/schnelltest`.

`games/schnelltest` prüft alle Handy-Funktionen in wenigen Minuten, `tools/browser-quick.js` spielt ihn im Browser durch.

Prüfen: `node tools/check-game.js games/<name>` (alle Personenzahlen), `tools/browser-play.js` (echter Browser mit Fernseher und drei Handys), `tools/build.sh` (Paket bauen).

Grenzen des Fernsehers: webOS 6, Browser etwa Chrome 79, Dienst mit Node 8, 1920 × 1080. Moderne Sprachfunktionen dort vermeiden, auf den Handys ist mehr erlaubt.

## 7. Quellen

- MDN: [nur mit https nutzbare Funktionen](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts/features_restricted_to_secure_contexts), [Bewegungssensor](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicemotion_event), [Vibration](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API), [Kamera-Knopf](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture)
- Cloudflare: [Quick Tunnels und ihre Grenzen](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)
- Handys als eine Fläche: [Google Racer](https://web.dev/case-studies/racer.md.txt), [Handys zu einem Bildschirm verbinden](https://www.freecodecamp.org/news/what-if-all-your-mobile-devices-formed-a-single-screen-9c6ff01ed0c3/)
- Rätsel: [Meta-Rätsel](https://roomescapeartist.com/2025/08/28/what-escape-rooms-can-learn-from-puzzle-hunts/), [Rätselarten in Escape Rooms](https://basementescaperoom.com/blog/the-most-common-escape-room-puzzle-ideas/)

## Verbindung und Wiedereinstieg (seit 0.3.1, macht der Rahmen von allein)

- Kurze WLAN-Aussetzer überbrückt das Handy, der rote Balken kommt erst nach 5 Sekunden.
- Browser geschlossen: Seite im selben Handy wieder öffnen, der Platz ist noch da.
- Akku leer oder anderes Handy: Pause-Taste oder Rot auf der Fernbedienung hält das Spiel an und zeigt den QR-Code, am Handy auf den eigenen Namen tippen. Platz, Farbe und Gruppe bleiben.
- Ein stummes Handy gilt nach gut 16 Sekunden als weg, nach weiteren 45 Sekunden bekommen die anderen seine Teile. Eigene Rätsel (`logic.js`) müssen deshalb mit wechselnden Personen klarkommen.

## Radio im Hintergrund (seit 0.4.0)

- Das Webradio legt den letzten Sender in `/media/internal/webradio-sender.json` ab (Felder: README vom Webradio). Das Exit-Game spielt ihn selbst weiter, leise und bei Spieltönen noch leiser. Grün schaltet das Radio an und aus. Auch andere Apps können die Datei nutzen. Ein fester eigener Stream steht in `/media/internal/exitgame-radio.txt` und geht vor (siehe README). Eintragen kann man ihn auch im Spiel: gelbe Taste oder Pause, „Radio einstellen“. Fehlt beides, läuft das Spiel ohne Radio.
- `"radio": false` an einem Schritt macht das Radio dort still, danach kommt es wieder. **Pflicht bei allen Rätseln mit Hören, Pusten oder Mikrofon**, sinnvoll bei spannender Geschichte, Finale und Countdown. Dort läuft dann die Musik oder Stimmung des Spiels. Rhythmus-Schlösser sind von selbst still.
- Lobby, normale Rätsel und Pausen mit Radio lassen. Kein Rätsel darf vom Radio abhängen, es braucht Internet.
- Wer das Spiel verlässt, um den Sender zu wechseln, wählt beim Zurückkommen „Weiterspielen“ (webOS beendet die App beim Wechseln); der neue Sender gilt sofort, die Handys warten und sind von selbst wieder da. `ctx.m` muss deshalb reines JSON sein.

## Notfall: das Spiel muss immer zu Ende gehen (seit 0.4.1, Pflicht)

- Pause-Taste, dann „Notfall: Rätsel überspringen“: zeigt `solution` und `note`, 0 Punkte, weiter. Bei aufgeteilten Gruppen einzeln wählbar. Deshalb braucht **jedes Rätsel eine verständliche `solution`**, und alles, was spätere Rätsel brauchen, muss in `note` stehen, nie nur im Zustand von `logic.js`.
- Fehler in `logic.js`, `tv.js` oder `phone.js` eines Spiels werden abgefangen; Fernseher und Handys weisen dann auf den Notfall-Knopf hin.
- `npm test` überspringt jedes Spiel einmal ganz und lässt jedes Rätsel absichtlich abstürzen. Beides muss bis zum Ende kommen.
- Vor dem Spieleabend zusätzlich alle Rätsel mit `tools/check-game.js` und im Browser wirklich lösen.

## Was der Rahmen übernimmt und was frei ist (seit 0.4.3)

**Grundsatz (Wunsch des Nutzers): Der Rahmen nimmt Arbeit ab, schreibt aber nichts vor.** Alles unten ist nur Vorgabe. Fehlt für eine Idee etwas, den Rahmen erweitern statt die Idee kürzen.

**Kommt von allein, in keinem Spiel neu bauen:** Beitreten und Wiedereinstieg, Pause, Notfall-Knopf, Spielstand, Radio, Ton und Sensoren der Handys, Aufteilen in Gruppen, Tipps mit Abstimmung, Uhr, Punkte, Foto, Schluss. Das Radio schweigt von selbst, sobald ein Handy `api.tone` oder `api.loud` benutzt. `"radio": false` erzwingt Stille (zum Beispiel bei Ton nur am Fernseher), `"radio": true` lässt es immer laufen.

**Änderbar in `game.json`:**

| Feld | Wirkung |
|---|---|
| `rules.points`, `hintCost`, `timeBonus` | Punkte je Rätsel (500), Preise der Tipps ([50,100,200], der letzte gilt weiter), Zeitbonus (1000) |
| `rules.score: false` | ganz ohne Punkte und Rang |
| `rules.maxPlayers` | mehr als 8 Personen |
| `rules.lockoutMs`, `offerMs`, `voteMs`, `awayMs` | Sperre nach Fehlern, Tipp anbieten, Abstimmung, Handy gilt als weg |
| `minutes` weglassen | kein Zeitlimit, die Uhr zählt hoch |
| `hints` | beliebig viele oder keine. Für Silvester sind 3 gewünscht. |
| `points` an einem Rätsel | eigener Wert, zum Beispiel für Bonusrätsel |
| `id` und `next` an einem Schritt | andere Reihenfolge, Abzweigung, `"next": "end"` für einen eigenen Schluss |
| `branches` | zwei oder mehr Gruppen |

**In `logic.js`:** `ctx.go('id')` führt je nach Entscheidung des Teams woanders weiter. `ctx.shared` ist ein Gedächtnis für das ganze Spiel, damit spätere Rätsel auf früheren aufbauen (nur JSON). Mit `lock.type: "custom"` zeichnet das Spiel Fernseher und Handys völlig frei.

**Fest bleibt nur, was den Abend rettet:** `solution` an jedem Rätsel (für den Notfall-Knopf) und dass Lösungen nie auf die Handys geschickt werden.
