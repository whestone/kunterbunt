# Kunterbunt

Ein farbenfrohes Ablege-Kartenspiel für den Browser: in 3D auf einer Waldlichtung in der Dämmerung, allein gegen sieben Plüschtiere, in zwölf Leveln oder online mit Freunden.

**Spielen:** https://whestone.github.io/kunterbunt/

## Online mit Freunden

1. „Online mit Freunden“, Namen eingeben, Figur wählen, „Tisch eröffnen“.
2. Den Code oder den Einladungslink an Freunde schicken (bis zu 4 Personen, freie Plätze spielt der Computer).
3. Jede Figur gibt es am Tisch nur einmal. Die Regeln stellt der Gastgeber ein, alle anderen sehen sie in der Lobby.
4. Wenn alle da sind: „Spiel starten“.

Die Browser verbinden sich direkt miteinander (WebRTC über [PeerJS](https://peerjs.com/)); das Spiel läuft im Browser des Gastgebers. Es gibt keinen eigenen Server.

## Regeln

Drei fertige Mischungen (Kunterbunt, Klassisch, Wild) oder jede Regel einzeln: Startkarten, Punkteziel, erste Karte wirkt, ziehen bis etwas passt, gezogene Karte gleich legen, Legezwang, Stapeln, +4 auf +2, +4 anzweifeln, Sieben tauscht, Null wandert, Zwischenwerfen, Strafe für vergessenes „Letzte!“, Ende mit Aktionskarte, letzte +2/+4 zählt noch.

## Level

Zwölf Herausforderungen mit eigenen Gegnern und Regeln. Die Hauptaufgabe öffnet das nächste Level, zwei Zusatzaufgaben bringen weitere Sterne, und für Sterne gibt es neue Kartenrücken. Der Fortschritt liegt im Browser (localStorage).

## Optionen

Tempo der Gegner, Stimmung der Lichtung (Abend, Morgen, Herbst, Polarnacht, Winter) und Grafik: Es lässt sich zwischen drei 3D-Stufen und der flachen 2D-Ansicht wechseln. Ohne WebGL startet das Spiel von selbst in 2D.

| Datei | Inhalt |
|---|---|
| `index.html` | Spielregeln, Bedienung, Online-Modus, 2D-Ansicht |
| `scene.js` | Kamera, Kartenflüge, Effekte |
| `world.js` | Wald, Himmel, Tisch, Licht, Jahreszeiten |
| `animals.js` | die Mitspieler |
| `cards3d.js` | Kartenbilder und Kartenform |

Zum Ausprobieren auf dem eigenen Rechner braucht es einen kleinen Webserver; direkt als Datei geöffnet zeigt das Spiel die 2D-Ansicht.

## Credits

3D-Darstellung: [Three.js](https://threejs.org/) (MIT-Lizenz).

Kartengeräusche: „Taking playing card – 2“ und „Placing playing card“ von OxidVideos auf Pixabay (Pixabay-Lizenz).
