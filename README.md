# Exit-Game für LG-Fernseher

Exit-Games auf dem Fernseher (webOS, Homebrew), gespielt mit den Handys: QR-Code scannen, Namen eingeben, losrätseln. Auf den Handys muss nichts installiert werden, alle brauchen nur dasselbe WLAN.

*created by page437 with [claude.ai](https://claude.ai)*

- jedes Handy zeigt eigene Hinweise und Bedienteile, vorgesehen sind 1 bis 8 Personen, ein Spiel kann mehr erlauben
- Handys als Werkzeug: neigen, schütteln, pusten, wischen, Ton, Vibration, Foto
- fertige Schlösser (Code, Räder, Reihenfolge, Takt, gemeinsam drücken) und völlig freie eigene Rätsel
- das Team kann sich aufteilen und kommt für das nächste Rätsel wieder zusammen
- drei gestufte Tipps mit Punktabzug und Abstimmung, notfalls Auflösen
- Pause, Spielstand, Wiedereinstieg, **Notfall-Knopf für festgefahrene Rätsel**, Auswertung
- Radio im Hintergrund, mit oder ohne Webradio-App
- **neue Spiele als Ordner nachladen**, ohne die App zu ändern: [einfache Spiele](docs/SPIEL-BAUEN.md), [alles, was geht](docs/SPIELE-IDEEN.md), [was ein gutes Exit-Game ausmacht](docs/EXIT-GAME-WISSEN.md)

> **Vorsicht, Spoiler:** In `games/` stehen die Lösungen. Wer mitspielen will, schaut dort nicht hinein.

## So wird gespielt

1. Am Fernseher **Exit-Game** öffnen und ein Spiel auswählen.
2. Alle sind im selben WLAN und scannen den QR-Code.
3. Auf „Zur sicheren Seite“ tippen. Einmal kommt eine Warnung, weil der Fernseher seinen Ausweis selbst gemacht hat. Android: „Erweitert“, dann „Weiter zu …“. iPhone: „Details einblenden“, dann „diese Website besuchen“. Alles bleibt im eigenen WLAN, auch ohne Internet.
4. Namen eingeben, „Ton und Sensoren einschalten“ und Bewegung und Mikrofon erlauben. Es wird nichts aufgenommen.
5. Mit OK starten. Der Fernseher zeigt Geschichte, Uhr und Punkte, jedes Handy eigene Hinweise. Weiter kommt ihr nur, wenn ihr miteinander redet.
6. Hängt ihr fest, holt einen Tipp. Er kostet Punkte. Läuft die Zeit ab, geht das Spiel trotzdem weiter.

**Vor einem Spieleabend:** einmal den **Schnelltest** spielen, er prüft in wenigen Minuten alle Funktionen der Handys. Fernseher nach Möglichkeit per Netzwerkkabel anschließen, Handys laden, Ladekabel bereitlegen, Bildschirmsperre auf ein paar Minuten stellen, am iPhone den Stummschalter ausschalten.

## Fernbedienung

| Taste | Wirkung |
|---|---|
| Pfeile, OK | auswählen; im Spiel ist OK „Weiter“ |
| **Pause** oder **Rot** | Spiel anhalten, die Uhr steht. Dort gibt es den QR-Code zum Wiedereinsteigen, den Notfall-Knopf und das Beenden. |
| **Play** (oder nochmal Rot) | weiterspielen |
| **Grün** | Radio an oder aus |
| **Links / Rechts** | in der Pause und bei „Radio einstellen“: nur das Radio leiser oder lauter. Der Fernseher merkt es sich. |
| **Gelb** | im Menü, beim Anmelden und in der Pause: Radio einstellen |
| Zurück | unterbricht im Spiel nichts, zeigt nur einen Hinweis |

## Wenn etwas schiefgeht

- **Handy aus, Browser zu, Akku leer:** Seite wieder öffnen, der Platz ist noch da. Mit einem anderen Handy: Pause drücken, QR-Code scannen, auf den eigenen Namen tippen. Ton und Sensoren danach neu einschalten. Fehlt jemand länger, bekommen die anderen dessen Teile.
- **Kurze WLAN-Aussetzer** überbrücken die Handys selbst.
- **Rätsel kaputt oder unlösbar:** Pause drücken, dann **„Notfall: Rätsel überspringen“**. Der Fernseher zeigt die Lösung, es gibt 0 Punkte, und das Spiel geht weiter. Haben sich die Gruppen aufgeteilt, wählt man das Rätsel aus. Stürzt ein Rätsel ab, läuft der Rest weiter.
- **Aus dem Spiel gehen:** Home drücken und eine andere App öffnen. Der Fernseher schließt das Spiel dann, der Spielstand bleibt. Beim nächsten Öffnen „Weiterspielen“ wählen (OK), es geht an derselben Stelle weiter. Die Handys warten so lange und sind von selbst wieder dabei. Es gibt einen Spielstand, ein neu begonnenes Spiel überschreibt ihn.

## Radio im Hintergrund (freiwillig)

Das Spiel kann einen Radiosender leise mitlaufen lassen: bei Spieltönen noch leiser, bei Rätseln zum Hören oder Pusten gar nicht. **Grün** schaltet ihn an und aus. In der Pause machen **Links** und **Rechts** nur das Radio leiser oder lauter, die Spieltöne bleiben, wie sie sind. Die Lautstärketasten der Fernbedienung ändern wie immer alles zusammen. Ist kein Sender hinterlegt oder nicht erreichbar, startet und läuft das Spiel ganz normal ohne Radio.

**Eigenen Stream eintragen, am einfachsten im Spiel:** im Startmenü die **gelbe Taste** drücken, oder in der Pause „Radio einstellen“ wählen. Dort steht eine Zeile für die Adresse. Kennt das Spiel schon einen Sender aus dem Webradio, ist sie vorausgefüllt. „Speichern und abspielen“ probiert den Sender sofort aus, „Eigenen Sender löschen“ kehrt zum Webradio zurück. Das Webradio braucht man dafür nicht.

**Oder als Datei:** Lange Adressen tippen sich am Computer leichter. Lege dazu auf dem Fernseher diese Textdatei an:

```text
/media/internal/exitgame-radio.txt
```

Hinein kommen der Name (darf fehlen) und die Adresse des Streams:

```text
Mein Lieblingssender
https://example.com/live.mp3
```

Zum Beispiel per SSH:

```sh
ssh root@<IP-des-Fernsehers>
printf 'Mein Lieblingssender\nhttps://example.com/live.mp3\n' > /media/internal/exitgame-radio.txt
```

Oder die Datei am Computer schreiben und mit dem [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) in den Ordner `/media/internal` kopieren. Es muss die direkte Adresse des Streams sein (meist MP3 oder AAC, `http://` oder `https://`), nicht die Webseite des Senders und keine `.m3u`- oder `.pls`-Liste. Beim nächsten Start der App spielt das Spiel ihn von selbst. Zum Abschalten die Datei löschen.

**Mit dem [Webradio](https://github.com/page437/webos-webradio)** (ab 1.5.0) ist nichts einzutragen: Das Exit-Game übernimmt den zuletzt gehörten Sender aus `/media/internal/webradio-sender.json`. Sender wechseln: Home, im Webradio umschalten, zurück ins Exit-Game und dort „Weiterspielen“. War das Radio angehalten oder beendet, bleibt es aus, bis man Grün drückt.

Gibt es beides, gilt die eigene Datei `exitgame-radio.txt`.

Dabei sind der **Schnelltest** für alle Handy-Funktionen und ein kurzes Probespiel: „Der verlegte Schlüssel“, fünf leichte Rätsel, eins für jede Schlossart.

## Installation

Voraussetzung ist ein LG-Fernseher mit webOS und [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel).

**Über den Homebrew Channel:** dort in den Einstellungen „Add repository“ wählen und diese Adresse eintragen. Danach steht Exit-Game in der App-Liste, Updates kommen auf demselben Weg.

```text
https://raw.githubusercontent.com/page437/webos-apps/main/repo.json
```

**Von Hand:** die `.ipk` aus dem [neuesten Release](https://github.com/page437/webos-exit-game/releases/latest) mit dem [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) installieren.

**Selbst bauen** (Node.js und Python 3): `npm run package`.

Geprüft auf einem Fernseher mit webOS 6 und zwei Handys. Kann ein Fernseher keinen eigenen Schlüssel für die sichere Seite erzeugen, läuft das Spiel ohne Sensoren.

Finden die Handys die Seite nicht: Sind sie im selben WLAN wie der Fernseher? Gastnetze sperren die Verbindung oft.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `app/` | Oberfläche auf dem Fernseher |
| `service/` | kleiner Dienst auf dem Fernseher (Spielregeln, Server für die Handys); läuft nur, solange die App offen ist |
| `service/phone/` | Seite für die Handys |
| `games/` | die Spiele |
| `tools/` | Bauen, Prüfen, Ausprobieren |

## Befehle

```sh
npm test            # Regeln und Server prüfen, alle Spiele durchspielen
npm run dev         # im Browser am Computer ausprobieren
npm run package     # dist/io.github.page437.exitgame_<version>_all.ipk bauen
PUBLIC=1 npm run package   # Paket zum Weitergeben: ohne Schlüssel und ohne Spiele, die nicht in Git sind
```

## Lizenz

MIT, siehe [LICENSE](LICENSE). Enthält [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) von Kazuhiko Arase (MIT).
