# Writes the sample game. It shows every kind of lock once and gives away
# nothing about the real games.
import json, math, os
def star(x, y, r):
    pts = ' '.join('%.1f,%.1f' % (x + (r if i % 2 == 0 else r * .42) * math.sin(i * math.pi / 5), y - (r if i % 2 == 0 else r * .42) * math.cos(i * math.pi / 5)) for i in range(10))
    return '<polygon fill="#ffd166" points="%s"/>' % pts
def moon(x, y): return '<path fill="#cfd8ff" d="M%d %d a34 34 0 1 0 30 50 a27 27 0 1 1 -30 -50"/>' % (x, y - 30)
def ball(x, y, c): return '<path d="M%d %d q8 40 -4 80" stroke="#aaa" fill="none" stroke-width="3"/><ellipse cx="%d" cy="%d" rx="30" ry="38" fill="%s"/>' % (x, y + 38, x, y, c)
window = '<svg viewBox="0 0 900 520"><rect x="10" y="10" width="880" height="500" rx="24" fill="#10183c" stroke="#8a5a34" stroke-width="20"/>' + \
    ''.join(star(*s) for s in ((120, 110, 30), (300, 70, 22), (470, 130, 34), (640, 80, 24), (800, 140, 28), (210, 210, 24), (730, 240, 22))) + \
    ''.join(moon(*m) for m in ((390, 240), (580, 210), (100, 300))) + \
    ''.join(ball(*b) for b in ((250, 370, '#ff6b6b'), (400, 390, '#4dabf7'), (550, 360, '#51cf66'), (690, 390, '#cc5de8'), (810, 350, '#ff922b'))) + '</svg>'
door = '<svg viewBox="0 0 900 520"><rect width="900" height="520" rx="24" fill="#2b2f4d"/><rect x="310" y="40" width="280" height="480" rx="8" fill="#8a5a34"/><rect x="340" y="75" width="220" height="180" rx="6" fill="#744824"/><rect x="340" y="285" width="220" height="200" rx="6" fill="#744824"/><circle cx="558" cy="290" r="15" fill="#ffd166"/><path d="M550 312 h16 l6 40 h-28 z" fill="#1a1208"/><rect x="90" y="150" width="130" height="90" rx="8" fill="#ffd166"/><text x="155" y="208" text-anchor="middle" font-size="36" fill="#222" font-family="sans-serif">Hallo</text></svg>'
game = {
 "id": "probe", "title": "Der verlegte Schlüssel", "subtitle": "Kurzes Probespiel zum Ausprobieren", "minutes": 12, "minPlayers": 1, "maxPlayers": 8,
 "theme": {"accent": "#ffd166", "bg1": "#1d2a52", "bg2": "#0a0c1a"},
 "steps": [
  {"type": "story", "title": "Der verlegte Schlüssel", "art": door, "pages": ["Ihr wollt los, aber die Haustür ist zu und der Schlüssel ist weg.", "Irgendwo in der Wohnung hat ihn jemand sehr gründlich versteckt. Redet miteinander: Jedes Handy zeigt etwas anderes!"]},
  {"type": "puzzle", "title": "Das Fenster", "chapter": "Wohnzimmer", "tv": {"art": window}, "task": "Vor dem Fenster steht eine Kiste mit drei Ziffern.",
   "cards": [{"title": "Zettel, oben abgerissen", "text": "Die erste Ziffer funkelt."}, {"title": "Zettel, Mitte", "text": "Die zweite Ziffer schwebt an Schnüren."}, {"title": "Zettel, unten", "text": "Die dritte Ziffer leuchtet nur nachts und nimmt manchmal ab."}],
   "lock": {"type": "code", "digits": True, "length": 3, "answer": "753", "prompt": "Dreistelliger Code:", "replies": {"735": "Fast! Schaut noch einmal auf die Reihenfolge."}},
   "hints": ["Zählt, was ihr am Fenster seht.", "Es geht um Sterne, Luftballons und Monde, in dieser Reihenfolge.", "Es sind 7 Sterne und 5 Luftballons. Jetzt noch die Monde zählen."],
   "solution": "7 Sterne, 5 Luftballons, 3 Monde: 753.", "success": "In der Kiste liegt ein Farbschloss."},
  {"type": "puzzle", "title": "Das Farbschloss", "chapter": "Wohnzimmer", "tv": {"text": "Drei Räder, vier Farben. Manche Räder hängen zusammen."}, "task": "Dreht die Räder in die richtige Stellung.",
   "cards": [{"title": "Links", "text": "So gelb wie eine reife Banane."}, {"title": "Mitte", "text": "Mischt die Farbe links mit Blau."}, {"title": "Rechts", "text": "Wie eine Ampel, wenn man stehen bleiben muss."}],
   "lock": {"type": "dials", "dials": [{"label": n, "values": ["Blau", "Rot", "Grün", "Gelb"], "start": 0, **({"links": [{"dial": 2, "by": 1}]} if i == 0 else {})} for i, n in enumerate(("Links", "Mitte", "Rechts"))], "answer": ["Gelb", "Grün", "Rot"]},
   "hints": ["Jeder Zettel gehört zu einem Rad.", "Dreht zuerst das linke Rad, denn es nimmt das rechte mit.", "Links Gelb, in der Mitte Grün. Rechts bleibt die Farbe zum Anhalten."],
   "solution": "Gelb, Grün, Rot.", "success": "Dahinter führt ein Gang in den Flur."},
  {"type": "break", "title": "Kurze Pause", "text": "Die Uhr steht. Holt euch etwas zu trinken!"},
  {"type": "puzzle", "title": "Richtig anziehen", "chapter": "Flur", "tv": {"text": "Der Garderobenschrank öffnet sich nur, wenn man sich in der richtigen Reihenfolge anzieht."}, "task": "Drückt gemeinsam in der richtigen Reihenfolge.",
   "cards": [{"text": "Die Socken kommen als Allererstes."}, {"text": "Direkt nach den Socken kommen die Schuhe."}, {"text": "Die Jacke kommt vor der Mütze."}, {"text": "Die Tür kommt ganz zum Schluss."}],
   "lock": {"type": "sequence", "buttons": [{"label": x} for x in ("Mütze", "Schuhe", "Tür", "Socken", "Jacke")], "answer": [3, 1, 4, 0, 2]},
   "hints": ["Lest euch alle Zettel laut vor.", "Es beginnt mit Socken und Schuhen.", "Socken, Schuhe, Jacke … und die Tür zuletzt."],
   "solution": "Socken, Schuhe, Jacke, Mütze, Tür.", "success": "Hinter den Mänteln klopft es."},
  {"type": "puzzle", "title": "Das Klopfzeichen", "chapter": "Flur", "tv": {"text": "Hört genau hin und klopft es nach. Jeder muss es einmal schaffen.", "beat": [1, 1, .5, .5]}, "task": "Klopft den Takt vom Fernseher nach.",
   "lock": {"type": "rhythm", "answer": [1, 1, .5, .5]},
   "hints": ["Zählt zuerst, wie viele Schläge es sind.", "Es sind fünf Schläge, die letzten kommen schneller.", "Lang, lang, kurz-kurz: Bamm … Bamm … Bamm-Ba-Bamm."],
   "solution": "Zwei lange Abstände, dann zwei kurze.", "success": "Der Schlüssel fällt aus einem Mantel!"},
  {"type": "puzzle", "title": "Die schwere Tür", "chapter": "Haustür", "tv": {"art": door, "text": "Der Schlüssel passt, aber die Tür klemmt."}, "task": "Drückt alle gleichzeitig dagegen!",
   "lock": {"type": "hold", "ms": 3000}, "hints": ["Allein schafft es keiner.", "Alle müssen den Knopf gleichzeitig gedrückt halten.", "Zählt bis drei, drückt zusammen und haltet drei Sekunden durch."],
   "solution": "Alle halten gleichzeitig drei Sekunden lang.", "success": "Die Tür springt auf."}],
 "finale": {"title": "Geschafft!", "text": "Ihr steht draußen. Und wer hat jetzt den Müll mitgenommen?", "effect": "fireworks"}}
out = os.path.join(os.path.dirname(__file__), '..', 'games', 'probe', 'game.json')
json.dump(game, open(out, 'w'), ensure_ascii=False, indent=1)
