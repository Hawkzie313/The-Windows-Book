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

The Windows Book is a free desktop app made by Hawkzy that puts the things you normally need ten different programs for into one place. It opens like a real book, and each chapter is a tool: a clock and planner, a full hardware monitor, your computers and their parts with upgrade advice, Windows settings and optimisation, gaming tools, a torrent downloader, remote play, AI chat and more.

Everything you type stays on your own PC. There are no accounts, no ads and no tracking.

## Chapters

| | Chapter | What it does |
|---|---|---|
| I | **Main** | Big clock and weather, calendar, events and to-do lists, plus a world clock for 80+ cities, a UTC/GMT time converter and reminders with an alarm |
| II | **PC Monitor** | CPU, GPU, RAM, drive and motherboard temperatures, usage, clocks, fans and power, with drive health, a motherboard check, a power supply test and every sensor folded neatly by part |
| III | **Gaming** | Your games and the exact hours you play, counted in the background, with achievements, stats and streaks, updates for every installed game and their patch notes, plus your Steam, Epic, Battle.net, GOG Galaxy and Legacy Games libraries, a wishlist with price alarms, free games to grab with the sign of their store, and when the next big sales start |
| IV | **Gaming Tools** | Profit split, dice, armoury, name generator, DPS calculator, maps, wikis, mods and game repair |
| V | **Keybinds** | Every shortcut key on your PC: what's taken, what it does, what's free, plus your games' keybinds |
| VI | **Handy Tools** | Unit, currency, data and download-time converters, calculator, timers, OCR screen translator and autoclicker |
| VII | **My files** | The book's own file explorer: tabs, your folders and drives, search, previews, copy/move/delete with the Recycle Bin, properties, and mounting ISO files |
| VIII | **Software** | The book's own programs: screen recorder, video cutter, a code editor, photo editor, screenshots with history and a keybind, a PDF reader that fills in forms, Word (.docx) and Excel (.xlsx), and **Rainmeter**: widgets for your desktop, made and placed from the book |
| IX | **Hardware** | My Computers (this PC and up to nine more, with their parts and what each is for), the drivers every part needs with update alerts, your whole rig with up to three setups, the best upgrade for your use and budget (inside the PC first), and a dream-build planner that checks every part fits, from an online parts database that updates itself |
| X | **AI** | ChatGPT, Copilot, Claude, Gemini and Grok inside the book for chat, pictures, music and video — plus a sixth: your own local AI (Open WebUI, LM Studio, Jan, ComfyUI…) |
| XI | **Handy Links** | Links to the official sites of useful software, and your own links with notes |
| XII | **Settings** | The Windows settings you actually use, changed right from the book |
| XIII | **Advanced** | Debloat, optimise and clean Windows, with a restore-point button first and every switch reversible |
| XIV | **Torrent** | A torrent downloader without ads: magnet links and .torrent files, choose the files, a queue, seeds and peers, start and stop for each one, limits for speed and for how many run at once, sorting, UPnP port mapping |
| XV | **Remote** | Control another PC on your network or play your games from the couch, with pairing codes and encryption |
| XVI | **Notifications** | Messages, updates for your installed apps (each with a switch to **update by itself**) and their patch notes, and **Remote chat**: write and send files between your own paired PCs |
| XVII | **About** | Version, one-click updates, security check and changelog |

## Highlights

- **Real actions, not just information.** Settings, Advanced and the tools change your PC for real, and only when you press the button.
- **Your computers, drawn to scale.** Up to ten of them. Zoom in, point at any part for its specs, and get upgrade advice that gives the most for your money.
- **Torrents without another program.** Paste a magnet link, choose the files, done. No ads.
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
- The book only goes online for exchange rates, weather, Steam, GOG, winget and GitHub patch notes, website logos, the monthly PC parts database, free games (GamerPower), driver checks (Windows Update and NVIDIA), update checks, and the torrents you add yourself.
- No network ports are opened unless you turn it on yourself. With **Remote** on, only PCs you've paired with a one-time code can connect. **Remote chat** uses the same encrypted connection, straight from PC to PC; the conversation is kept only on the PCs that are in it. **Torrent** only connects outwards, unless you switch on *UPnP port mapping*.
- With torrents, the others who share the same file can see your IP address. That is how torrents work in every program. Only download what you have the right to.
- In the **AI** chapter you sign in on the AI's own site. The book reads your account's limits there (only the numbers: how much is used or left, and when it starts again) and keeps them on your PC. It never looks at your chats.
- The **Advanced** chapter changes real Windows settings, so create a restore point first (there's a button for it).
- The optional **Autoclicker** and **OCR translator** only run when you start them. Using automation in online games can break their rules, so you choose where you use it.

## Status

The latest version is **0.9.4** (see [CHANGELOG.md](CHANGELOG.md) for everything that changed). **0.6.0** was the first public version. The book is still young, so things may change, and feedback and bug reports are very welcome in [Issues](https://github.com/Hawkzie313/The-Windows-Book/issues).

## Credits

- PC parts data: [BuildCores OpenDB](https://github.com/buildcores/buildcores-open-db), licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- Torrents: [librqbit](https://github.com/ikatson/rqbit) by Igor Katson (Apache 2.0).
- 3D pictures: [three.js](https://threejs.org/) (MIT).
- PDF reader: [pdf.js](https://mozilla.github.io/pdf.js/) by Mozilla (Apache 2.0).

---

<div align="center">Made by <b>Hawkzy</b></div>
