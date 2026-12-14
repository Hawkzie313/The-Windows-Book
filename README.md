<div align="center">

# 📖 The Windows Book

**Your PC, bound in gold.**

An all-in-one Windows companion: monitor, tune, clean and enjoy your PC from one beautiful leather-and-gold book.

[**⬇ Download the latest version**](https://github.com/Hawkzie313/The-Windows-Book/releases/latest)

Windows 10 / 11 (64-bit) · Free · No account · No tracking

</div>

<div align="center">

### 🎬 Trailer

[![The Windows Book — trailer (click to watch the full video)](docs/trailer-preview.gif)](docs/trailer.mp4)

*A quick tour at double speed — [**watch the full trailer (1:47)**](docs/trailer.mp4): every chapter, the book's own programs and the themes in the ⚙ gear.*

</div>

---

## What is it?

The Windows Book is a free desktop app made by Hawkzy that puts the things you normally need ten different programs for into one place. It opens like a real book, and each chapter is a tool: a clock and planner, a full hardware monitor, your PC in 3D with upgrade advice, Windows settings and optimisation, gaming tools, remote play, AI chat and more.

Everything you type stays on your own PC. There are no accounts, no ads and no tracking.

## Chapters

| | Chapter | What it does |
|---|---|---|
| I | **Main** | Big clock and weather, calendar, events and to-do lists, plus a world clock for 80+ cities, a UTC/GMT time converter and reminders with an alarm |
| II | **Settings** | The Windows settings you actually use, changed right from the book |
| III | **PC Monitor** | CPU, GPU, RAM, drive and motherboard temperatures, usage, clocks, fans and power, with drive health and every sensor folded neatly by part |
| IV | **Handy Tools** | Unit, currency, data and download-time converters, calculator, OCR screen translator and autoclicker |
| V | **Gaming Tools** | Profit split, dice, armoury, timers, name generator and DPS calculator |
| VI | **Gaming** | Your games and the exact hours you play, counted in the background, with stats and streaks, updates for every installed game (one button, or Update all) and their patch notes, a ▶ to start any game at once, plus your Steam, Epic, Battle.net, GOG Galaxy and Legacy Games libraries, free games on the big PC stores to grab (in the store's own app) and when the next big sales start |
| VII | **Software** | The book's own programs: screen recorder, video cutter, a code editor, photo editor, screenshots with history and a keybind, a PDF reader that fills in forms, Word (.docx) and Excel (.xlsx) |
| VIII | **Handy Links** | Links to the official sites of useful software, and your own links with notes |
| IX | **Hardware** | Your PC in realistic 3D (your real case, parts, cooler, power supply and fans), the drivers every part needs with update alerts, your whole rig (monitors, keyboard, mouse, desk, chair, headset, speakers, webcam), the best upgrade for your use and budget (gaming, office, coding, design, multitasking, server or AI, from $5 to $9000), and a dream-build planner that checks every part fits (plus monitors, keyboard, mouse, headset, chair…), AI advice in your own currency, from an online parts database that updates itself |
| X | **Advanced** | Debloat, optimise and clean Windows, with a restore-point button first and every switch reversible |
| XI | **My files** | The book's own file explorer: tabs, your folders and drives, search, previews, copy/move/delete with the Recycle Bin, properties, and mounting ISO files |
| XII | **Remote** | Control another PC on your network or play your games from the couch, with pairing codes and encryption |
| XIII | **AI** | ChatGPT, Copilot, Claude, Gemini and Grok inside the book for chat, pictures, music and video — plus a sixth: your own local AI (Open WebUI, LM Studio, Jan, ComfyUI…) |
| XIV | **Keybinds** | Every shortcut key on your PC: what's taken, what it does, what's free, plus your games' keybinds |
| XV | **Notifications** | Messages, updates for your installed apps and their patch notes, with mark as read |
| XVI | **About** | Version, one-click updates, security check and changelog |

## Highlights

- **Real actions, not just information.** Settings, Advanced and the tools change your PC for real, and only when you press the button.
- **Your PC in 3D.** Turn, zoom and open your case, point at any part for its specs, and get upgrade advice that gives the most for your money.
- **Fast and light.** Built in Rust with Tauri and WebView2, so there's no heavy Electron runtime. Animations stop while you game, and in the tray the book gives its memory back.
- **Fits any screen** from 720p to 8K, with a 10–200 % size slider in Settings › Look.
- **Themes and profiles.** Change the look of the book and keep separate profiles, and switch them from the tray icon.
- **One-click, signed updates.** The book checks this page for new versions and verifies the signature before installing.
- **Fair play.** The book never injects into games and never reads or changes their memory.

## Install

1. Open [**Releases**](https://github.com/Hawkzie313/The-Windows-Book/releases/latest) and download `The Windows Book_x.x.x_x64-setup.exe`.
2. Run it and follow the installer.
3. If Windows SmartScreen says "Windows protected your PC", click **More info → Run anyway**. This appears for new apps that aren't widely downloaded yet.

You can check that your download is genuine by comparing its SHA-256 with the one listed in the release notes:

```powershell
Get-FileHash "The Windows Book_x.x.x_x64-setup.exe" -Algorithm SHA256
```

## Privacy and security

- Everything is saved only on your PC, with no accounts and no telemetry.
- The book only goes online for exchange rates, weather, Steam, GOG, winget and GitHub patch notes, website logos, the monthly PC parts database, free games (GamerPower), driver checks (Windows Update and NVIDIA) and update checks.
- No network ports are opened unless you turn on **Remote** yourself. Even then, only PCs you've paired with a one-time code can connect.
- The **Advanced** chapter changes real Windows settings, so create a restore point first (there's a button for it).
- The optional **Autoclicker** and **OCR translator** only run when you start them. Using automation in online games can break their rules, so you choose where you use it.

## Status

The latest version is **0.6.19** (see [CHANGELOG.md](CHANGELOG.md) for everything that changed). **0.6.0** was the first public version. The book is still young, so things may change, and feedback and bug reports are very welcome in [Issues](https://github.com/Hawkzie313/The-Windows-Book/issues).

## Credits

- PC parts data: [BuildCores OpenDB](https://github.com/buildcores/buildcores-open-db), licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- 3D view: [three.js](https://threejs.org/) (MIT).
- PDF reader: [pdf.js](https://mozilla.github.io/pdf.js/) by Mozilla (Apache 2.0).

---

<div align="center">Made by <b>Hawkzy</b></div>
