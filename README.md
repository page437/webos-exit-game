# Exit-Game für LG-Fernseher

Exit-Games auf dem Fernseher (webOS, Homebrew), gespielt mit den Handys: QR-Code scannen, Namen eingeben, losrätseln. Auf den Handys muss nichts installiert werden, alle brauchen nur dasselbe WLAN.

*created with [claude.ai](https://claude.ai) by page437*

- 1 bis 8 Personen, jedes Handy zeigt eigene Hinweise und Bedienteile
- fünf Schlossarten: Code, Räder, Reihenfolge, Takt, gemeinsam drücken
- drei gestufte Tipps mit Punktabzug und Abstimmung, notfalls Auflösen
- Pausen, Spielstand, Zeitbonus und Auswertung
- **neue Spiele als Ordner nachladen**, ohne die App zu ändern: [Anleitung, auch für andere KIs](docs/SPIEL-BAUEN.md)

> **Vorsicht, Spoiler:** In `games/` stehen die Lösungen. Wer mitspielen will, schaut dort nicht hinein.

## So wird gespielt

1. Am Fernseher **Exit-Game** öffnen und ein Spiel auswählen.
2. Alle scannen den QR-Code mit dem Handy und geben ihren Namen ein.
3. Mit OK starten. Der Fernseher zeigt Geschichte, Uhr und Punkte, jedes Handy zeigt eigene Hinweise. Weiter kommt ihr nur, wenn ihr miteinander redet.
4. Hängt ihr fest, holt einen Tipp. Er kostet Punkte: 50, 100 oder 200. Läuft die Zeit ab, geht das Spiel trotzdem weiter.

Fällt ein Handy länger als 45 Sekunden aus, bekommen die anderen dessen Teile.
Fernbedienung: Pfeile und OK zum Auswählen, OK für „Weiter“, Zurück für Pause.

Dabei ist ein kurzes Probespiel: „Der verlegte Schlüssel“, fünf leichte Rätsel, eins für jede Schlossart.

## Installation

Voraussetzung ist ein LG-Fernseher mit webOS und [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel). Eine fertige `.ipk` gibt es hier noch nicht, also selbst bauen (Node.js und Python 3) und mit dem [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) installieren:

```sh
npm run package     # erzeugt dist/de.drs.exitgame_<version>_all.ipk
```

**Stand:** frühe Version (0.1.0). Der Dienst ist auf einem Fernseher mit webOS 6 geprüft, der Praxistest mit echten Handys steht noch aus.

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
npm run package     # dist/de.drs.exitgame_<version>_all.ipk bauen
```

## Lizenz

MIT, siehe [LICENSE](LICENSE). Enthält [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) von Kazuhiko Arase (MIT).
