# Exit-Game für LG-Fernseher

Exit-Games auf dem Fernseher (webOS, Homebrew), gespielt mit den Handys: QR-Code scannen, Namen eingeben, losrätseln. Auf den Handys muss nichts installiert werden, alle brauchen nur dasselbe WLAN.

*created with [claude.ai](https://claude.ai) by page437*

- 1 bis 8 Personen, jedes Handy zeigt eigene Hinweise und Bedienteile
- fünf Schlossarten: Code, Räder, Reihenfolge, Takt, gemeinsam drücken
- drei gestufte Tipps mit Punktabzug und Abstimmung, notfalls Auflösen
- Pausen, Spielstand, Zeitbonus und Auswertung
- **neue Spiele als Ordner nachladen**, ohne die App zu ändern: [Anleitung, auch für andere KIs](docs/SPIEL-BAUEN.md)

> **Vorsicht, Spoiler:** In `games/` stehen die Lösungen. Wer mitspielen will, schaut dort nicht hinein.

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

Fernbedienung: Pfeile und OK zum Auswählen, OK für „Weiter“, Zurück für Pause.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Enthält [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) von Kazuhiko Arase (MIT).
