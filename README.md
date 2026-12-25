# Disgaea 7 Wiki · Build Lab & Simulator

> **Live Deployment (GitHub Pages):** _Link will be updated immediately after GitHub Pages is enabled (e.g., `https://<your-username>.github.io/Disgaea-7-Wiki/`)_

A fast, mobile-first, dark-mode **Disgaea 7: Vows of the Virtueless** (+ Complete & Dec 2026 DLC) Wiki, Codex, Build Lab Damage Calculator, Character Reincarnation Simulator, and Item World Simulator — engineered for **tiny file sizes (~87 KB gzip total)**, **maximum offline client caching (Cache-First Service Worker)**, **one-handed thumb-zone bottom controls**, and **zero iOS Safari top-edge blur**.

---

## Features
- **Codex (Bottom Sub-Tabs + Bottom Search Bar):** Instantly search and filter **909 Evilities**, **1,154 Normal & Carnage Items**, **450 Item Properties** (with player-tested explanations), **166 Units** (Base Stats, Aptitudes, Jumbilities, Hell Modes), and **Core Formulas**.
- **Build Lab (with `vs Rakshasa Baal 20★`):** Equip any Unit, 4 Gear Slots (custom ATK & Item Properties), and Evilities (Unique 3/3 + Common 24 slots) to calculate exact **Estimated Damage Dealt**, **Displayed ATK (99,999,999 cap)**, **Attack Power (+2,000% cap)**, **Damage Dealt Bracket (21× cap)**, Buffs, Debuffs, Crit, Extra Hits, and automatic bottleneck diagnostics.
- **Character Reincarnation Simulator:** Click **`+1 Reinc`**, **`+10 Reinc`**, or **`Max 10M`** using the exact piecewise Genius Bonus Points formula, Subclass Mastery (+1,000 Base / +135% Apt), In-Stage (40–50%) vs Juice Bar (40%), Overlord's Guard (+100%), Extracts (10M), and Seal of Power (30M).
- **Item World & Item Reincarnation Simulator:** Simulate killing **`X` enemies** at **`Y★` Cheat Shop strength** (with Supercharged IW) and **Item Level `Z` (0–500)**, Boss Double-Kills (0–12), 8× 50k Innocents, exact Kill Bonus curve (`0–400`), and **`Reinc +1`** / **`Compound ×10`** LP inheritance (730 LP w/ Mao).

## Ultra-Compact Bundle & Caching
| Asset | Raw | Gzip |
|---|---:|---:|
| App Shell (`index.html` + `app.css` + `app.js` + `sw.js`) | 54.8 KB | **16.7 KB** |
| Full Database (`e.json` + `i.json` + `p.json` + `u.json`) | 310.8 KB | **70.9 KB** |
| **Total Site Payload** | **364.5 KB** | **87.4 KB** |

## Local Development
```bash
python3 scripts/compile_data.py   # Rebuild compact JSON from Phase 1 data
python3 scripts/build.py          # Minify HTML/CSS/JS into dist/
python3 -m http.server 8080 -d dist
```
