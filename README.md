<div align="center">

# 📖 The Windows Book

**Your PC, bound in gold.**

An all-in-one Windows companion: monitor, tune, clean and enjoy your PC from one beautiful leather-and-gold book.

[**⬇ Download the latest version**](https://github.com/Hawkzie313/The-Windows-Book/releases/latest)

Windows 10 / 11 (64-bit) · Free · No account · No tracking

</div>

<!-- Add a screenshot here when you have one:
![The Windows Book](docs/screenshot.png)
-->

---

## What is it?

The Windows Book is a free desktop app made by Hawkzy that puts the things you normally need ten different programs for into one place. It opens like a real book, and each chapter is a tool: a clock and planner, a full hardware monitor, Windows settings and optimisation, gaming tools, remote play, AI chat and more.

Everything you type stays on your own PC. There are no accounts, no ads and no tracking.

## Chapters

| | Chapter | What it does |
|---|---|---|
| I | **Main** | Big clock and weather, calendar, events and to-do lists, plus a UTC/GMT time converter |
| II | **Settings** | The Windows settings you actually use, changed right from the book |
| III | **PC Monitor** | CPU, GPU, RAM, drive and motherboard temperatures, usage, clocks, fans and power, with drive health and every sensor folded neatly by part |
| IV | **Handy Tools** | Unit and currency converters, screen recorder, video cutter, OCR screen translator, autoclicker, file and registry cleaner |
| V | **Gaming Tools** | Profit split, dice, armoury, timers, name generator and DPS calculator |
| VI | **Gaming** | Your games and the exact hours you play, counted in the background, with stats, streaks and patch notes |
| VII | **Software** | Quick links to the official sites of useful software |
| VIII | **Advanced** | Debloat, optimise and clean Windows, with a restore-point button first and every switch reversible |
| IX | **Remote** | Control another PC on your network or play your games from the couch, with pairing codes and encryption |
| X | **AI** | ChatGPT, Copilot, Claude and Gemini inside the book for chat, pictures, music and video |
| XI | **Keybinds** | Every shortcut key on your PC: what's taken, what it does, what's free, plus your games' keybinds |
| XII | **Notifications** | Messages about your PC and patch notes for your games |
| XIII | **About** | Version, one-click updates, security check and changelog |

## Highlights

- **Real actions, not just information.** Settings, Advanced and the tools change your PC for real, and only when you press the button.
- **Fast and light.** Built in Rust with Tauri and WebView2, so there's no heavy Electron runtime.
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
- The book only goes online for exchange rates, weather, Steam and GitHub patch notes, website logos and update checks.
- No network ports are opened unless you turn on **Remote** yourself. Even then, only PCs you've paired with a one-time code can connect.
- The **Advanced** chapter changes real Windows settings, so create a restore point first (there's a button for it).
- The optional **Autoclicker** and **OCR translator** only run when you start them. Using automation in online games can break their rules, so you choose where you use it.

## Status

**0.6.0** is the first public version. The book is still young, so things may change, and feedback and bug reports are very welcome in [Issues](https://github.com/Hawkzie313/The-Windows-Book/issues).

## Support the book

The Windows Book is free. If it helps you and you'd like to support it:

- [Revolut](https://revolut.me/hawkzy)
- [PayPal](https://www.paypal.com/ncp/payment/JMUCB64Q46HXQ)
- Crypto: `0x65b7aBdaE18c97A3c61DdC314d5910f5B8759ACf` (Kraken Wallet)

Thank you ♥

---

<div align="center">Made by <b>Hawkzy</b></div>
