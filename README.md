# Kunterbunt

Ein farbenfrohes Ablege-Kartenspiel für den Browser: in 3D auf einer Waldlichtung in der Dämmerung, allein gegen Fuchs, Eule und Bär oder online mit Freunden.

**Spielen:** https://whestone.github.io/kunterbunt/

## Online mit Freunden

1. „Neues Spiel“ → „Online mit Freunden“, Namen eingeben, „Tisch eröffnen“.
2. Den Code oder den Einladungslink an Freunde schicken (bis zu 4 Personen, freie Plätze spielt der Computer).
3. Wenn alle da sind: „Spiel starten“.

Die Browser verbinden sich direkt miteinander (WebRTC über [PeerJS](https://peerjs.com/)); das Spiel läuft im Browser des Gastgebers. Es gibt keinen eigenen Server.

## Grafik

Über „Grafik“ lässt sich zwischen drei 3D-Stufen und der flachen 2D-Ansicht wechseln. Ohne WebGL startet das Spiel von selbst in 2D.

| Datei | Inhalt |
|---|---|
| `index.html` | Spielregeln, Bedienung, Online-Modus, 2D-Ansicht |
| `scene.js` | Kamera, Kartenflüge, Effekte |
| `world.js` | Wald, Himmel, Tisch, Licht |
| `animals.js` | die Mitspieler |
| `cards3d.js` | Kartenbilder und Kartenform |

Zum Ausprobieren auf dem eigenen Rechner braucht es einen kleinen Webserver; direkt als Datei geöffnet zeigt das Spiel die 2D-Ansicht.

## Credits

3D-Darstellung: [Three.js](https://threejs.org/) (MIT-Lizenz).

Kartengeräusche: „Taking playing card – 2“ und „Placing playing card“ von OxidVideos auf Pixabay (Pixabay-Lizenz).
