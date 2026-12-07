# 🐊 Croc Bridge Heist — Police Chase & Living River Crossing

An action-packed HTML5 Canvas arcade escape game where a thief flees pursuing police officers and must cross a river over a living bridge of crocodiles!

## 🎮 Gameplay & Win/Loss Rules
- **Land on Crocodile Back (Safe):** Jump onto floating crocodiles to cross the river.
- **Drop into Water (Lose):** Miss a crocodile or step where a diving crocodile has submerged.
- **Eaten by Crocodile (Lose):** Avoid snapping jaws (`⚠️ CHOMP!`)—don't linger or land on open jaws.
- **Caught by Police (Lose):** Three police officers chase behind you—stumbling on road obstacles or slowing down lets them catch up.
- **Win the Match:** Reach the getaway car on the far riverbank to escape and unlock the next level!

## 📱 Controls (Desktop & Mobile)
| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| **Jump** | `Space` / `↑` / `W` / Click | `⬆ JUMP` button or tap screen |
| **Sprint** | `→` / `D` | Hold `SPRINT ▶` button |
| **Slow** | `←` / `A` | Hold `◀ SLOW` button |

## 🚀 Run Locally
Serve the folder with any static HTTP server:
```bash
python -m http.server 8765 --bind 0.0.0.0
```
Then open `http://localhost:8765` (or `http://<your-pc-ip>:8765` from a phone on the same Wi-Fi).
