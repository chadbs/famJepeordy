# Christmas Showdown — Boys vs. Girls Edition

Needs Node.js 16 or newer. Nothing else to install.

## Start it
1. On the laptop, join the house Wi-Fi.
2. Windows: double-click `start-windows.bat`. Mac: double-click `start-mac.command` (or run `node server.js` in this folder).
3. If Windows asks about the firewall, allow it on private and public networks so phones can connect.
4. The TV screen opens in your browser. Click once for sound, then press **F** for full screen.

## Put it on the TV
- Best: HDMI cable from the laptop.
- No cable: on Fire TV / Smart TV, open the browser and go to the `/tv` address shown in the laptop window.

## Joining & QR Codes
- **Players:** Scan the QR code on the TV lobby screen and pick your character under **The Boys** or **The Girls** (or join as a guest).
- **Host phone:** Press **H** (or click **Host QR**) on the TV lobby to flip to a scannable `/host` QR code! Default PIN: **1225**.
- **Late joiners mid-game:** Press **Q** on the TV—or tap **TV QR** on the host phone—to pop up the Join QR code anytime without interrupting the game.
- **Wrong network IP?** Press **N** on the TV to cycle through the laptop's network addresses.

## Host Controls
Tap a clue and read it out loud. Buzzers open automatically after 2 seconds (or tap **Open Buzzers Now** early). Tap **Right** or **Wrong** to score, and **Undo** fixes any mistake.

## If phones can't connect on Wi-Fi
Some Wi-Fi networks isolate devices from talking to each other. Close the game and run `node server.js --online` for a public link (needs internet).

## Customize questions, teams, or characters
Open `/edit` on the laptop (same PIN: `1225`). Everything saves to `data/game.json`.
If the laptop restarts mid-game, start it again and the game picks up right where it left off.
