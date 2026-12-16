THE WINDOWS BOOK
================
Your PC, bound in gold - made by Hawkzy
TEST VERSION 0.7.15 - An uninstaller like DDU, My Inventory, macros, a stress test with a score and shop prices in the book

FIRST TIME (one-time setup)
1. Install Node.js (LTS) from https://nodejs.org
2. Unzip this folder anywhere.
3. Double-click  Start-The-Windows-Book.bat   (the first run downloads what it needs, ~1-2 min)

MAKE ONE INSTALLER (.exe)
1. Fill in windowsbook.config.json FIRST (PayPal link, update repo) - after building
   it is locked inside the protected app.
2. Double-click  Build-Installer.bat
   -> installer\The Windows Book Setup 0.7.15.exe   (this ONE file is all you share)
   The installer: choose folder, Desktop + Start menu shortcuts, shows up in
   Windows "Apps" with an uninstaller, no admin needed. People who install it
   do NOT need Node.js - only you need it once, to build.
   Your saved data is kept if someone uninstalls and reinstalls.
3. Want a single file without installing? Run:  npm run build:portable

HOW UPDATES WORK
Updates come from GitHub:  https://github.com/Hawkzie313/The-Windows-Book
The book knows this address (it is built into the app since 0.5.21).
Version 0.6.0 is the first version published there.

For everyone who installed the book:
  - The book checks GitHub by itself shortly after it starts. When a new version
    is out, About shows "New" in the menu.
  - Or open About and press "Check for updates".
  - Press "Update now": it downloads the new Setup, checks its signature (made with
    your private key, so nobody else can fake an update), installs it and opens again.
    Saved data (games, hours, notes, settings...) is kept.
  - "Update now" works in the installed app (from the Setup .exe), not when started
    with Start-The-Windows-Book.bat.
  - Until 0.6.0 is published, "Check for updates" says "No releases published yet".

To publish a new version (for you, the maker):
  1. Build it as usual: the files land in  builds\<version>\
       The Windows Book_<version>_x64-setup.exe
       The Windows Book_<version>_x64-setup.exe.sig
       latest.json
  2. On GitHub: The-Windows-Book > Releases > Draft a new release
       Tag:   v<version>   (for example v0.6.0 - the "v" matters)
       Title: The Windows Book <version>
       Notes: what's new + the SHA-256 from build-info.txt
  3. Drag ALL THREE files from builds\<version>\ into the release and press Publish.
     Do NOT tick "Set as a pre-release" - the book only looks at the latest full release.
  4. Done: every installed book finds the new version by itself.
  Keep the repository Public, and turn on 2-step login on your GitHub account -
  your releases are what everyone installs.
  Never upload %USERPROFILE%\.tauri\the-windows-book.key - it stays only on your PC
  (and in your backup).

MY FILES (chapter X)
- The book's own file explorer: tabs (Ctrl+T / Ctrl+W, middle-click a folder for a new tab), back / forward / up,
  an address bar you can click to type in, search inside the folder you are in, and a folder tree on the
  left page that opens itself down to where you are: your folders, Recycle Bin, pinned Quick access folders,
  This PC with every drive, and Network.
- Details, icons or large icons with real thumbnails; sort by name, date, type or size; hidden items and
  file name extensions on or off; details and a text preview of the file you click on the left page.
- New folder / text document, rename (F2), cut / copy / paste (shares the clipboard with File Explorer),
  delete to the Recycle Bin (Shift+Del for good), drag and drop, ZIP / unzip, open with, run as admin,
  properties, open a terminal here, pin to Quick access. Recycle Bin: put back or empty.
- Properties (right-click, or Alt+Enter style from the menu): the book's own window in your theme - type, opens
  with (+ Change), where, size and size on disk, made / changed / opened, Read-only and Hidden, Unblock for files
  from the internet; Details for programs (version, maker) and Shortcut (where it points). Drives: a used / free
  ring, rename the drive, Disk Cleanup, Check for errors, Eject. Several files: how many and how big together.
- Mount ISO / IMG / VHD / VHDX: double-click an ISO or right-click > Mount as a drive; it opens as a new drive in a
  new tab. Eject it from the folder tree (right-click the drive).

BACKUP TO A NEW WINDOWS
- Export a backup (gear > Backup) also saves your Windows settings: the Advanced switches you turned on or off and
  the Settings chapter's choices (privacy, power, updates, display, sound, boot, security, firewall, features).
- Import it on a new Windows and the book asks "Put your Windows settings back?" - Yes makes a restore point and
  puts them all back by itself (one admin prompt), then offers the restart some of them need.
  Things that belong to one PC (screens, sound devices, Wi-Fi, page file, drive letters) are left alone.

WINDOWS WARNING ON FIRST RUN
- The installer isn't code-signed (a signing certificate costs money), so Windows
  SmartScreen may say "Windows protected your PC". Click "More info" > "Run anyway".

QUICK PREVIEW
Open src\index.html in any browser to see the design (window buttons only work in the app).

WHERE TO CHANGE THINGS
- Menu names / text ........ src\app.js   (the MENUS list at the top)
- Colours .................. src\style.css (the :root block at the top)
- Window size .............. main.js

PC MONITOR (Menu III)
- CPU, RAM and GPU usage + temperatures, every CPU thread, each RAM stick, all drives
- Updates every 2 seconds (drives and temperatures every 8 seconds)
- Windows hides the CPU, board and RAM temperatures, fans and voltages. Press
  "Turn on" under Extra sensors (Health tab) once: the book installs the PawnIO
  sensor driver and its own sensor reader (one admin prompt). After that every
  sensor shows - also in the "All sensors" tab, like HWMonitor.
- LibreHardwareMonitor's web server (port 8085) still works too, if you run it.

HANDY TOOLS (Menu IV)
- Imperial <-> metric converter: length, area, volume, cooking, weight, temperature,
  speed, pressure, energy, power, torque, fuel economy
- Type a number (comma or dot both work, simple maths like 6*12 too)
- Click the result to copy it; click any unit on the right page to convert to it
- Currency tab: 160+ currencies with today's rates (ExchangeRate-API, backup: European Central Bank)
  Rates refresh every 3 hours or with Refresh; the last rates are kept for offline use.
  Star a currency on the right page, or right-click it, to pin it to the top (right-click again to unpin).

MAIN (Menu I) - WORLD CLOCK & REMINDERS
- Clock: left of the UTC/GMT box, pick a city (over 80 big cities in the world) to see its time now, and how
  far ahead or behind you it is.
- Calendar: a coloured mark for each event on a day (up to four, then +N); the same colour shows by the event
  in the Events list.
- Events can carry a reminder (Major sales > Add to my calendar): the book pops up a note, a Windows notice and
  rings the alarm sound. Alarm sound (Bells, Digital or Harp), on/off and volume: gear > Look.

GAMING TOOLS (Menu V) - six tabs
- Profit: total reward, costs (pick who paid -> they get it back), crew size & names,
          share each, payout per person, total sum. "Copy as text" for Discord.
- Dice: add names (comma separated works), roll a d20 for everyone, ranked results,
        crits/fumbles, reroll ties, history. Also d4-d100 and a single big die.
- Armoury: characters from any game with picture, armour, weapons and vehicles.
           "Export picture" saves a PNG card.
- Timer: stopwatch with laps + countdown with presets, sound and a Windows notification.
         Keeps running while you use other pages.
- Names: character / guild / pet / vehicle names in Fantasy, Sci-fi, Norse or Dark style.
- DPS: compare weapon A vs B - burst DPS, sustained DPS (with reloads) and time to kill.

GAMING (Menu VI)
- Your favourite games as cover boxes. Click "+ Add game":
    * Steam games: picked from the games installed on this PC. Hours, last played and
      the cover come from Steam's own files (no login needed). Hours update after you quit.
    * Any other game: choose its .exe. the app counts time while that program runs
      (exact start and end times) - the book must be running; in the tray is fine.
- Type "hours from before" to add time you played before using the app.
- Play button starts the game. Change cover lets you use your own picture.
- Drag boxes to change the order, or sort by most played / recently played / A-Z.
- Tabs under the totals: Favorites (the games you added, first) and every launcher on the PC - Steam, Epic Games
  Store, Battle.net, GOG Galaxy and Legacy Games - with the games each has installed. Play starts a game through
  its launcher; Add to Favorites puts it with your games and the book counts its hours from then on.
  Right-click a game for Play / Add to Favorites. Each launcher has its own sort (A-Z, Z-A, most played,
  recently played, favorites first) and Game folders: add the folders where that launcher keeps games the book
  doesn't find by itself (another drive, a moved library) - Steam libraries, Epic, GOG and Battle.net games
  are recognised by their own files, other game folders by their program. Each game is listed once, even when
  Windows lists a library twice.
- Free games: games you can get for free right now on the big PC stores only (Steam, Epic Games Store, GOG,
  EA app, Battle.net, Ubisoft Connect and Microsoft Store), marked "Free to keep"
  or "Free to play"; picture, normal price, until when and how to get it. Get it opens the game in the store's
  own app when it is on this PC (Steam, Epic Games Launcher, Microsoft Store, Battle.net) and How to get it says
  what to press there - for Steam it opens that game's own page in Steam, also for keys handed out on other
  sites (then Get the key opens that site and How to get it explains Activate a Product on Steam). Click a game
  for its genre, Steam review score, Metacritic score, trailer (plays in the book) and screenshots (click one
  to see it big, arrows for the next) - from the same game on Steam. GOG, EA and Ubisoft give theirs away on their websites (it then shows in their app). The book checks every 30 minutes in the
  background; new ones show as a number on the Gaming button and pop up a note. List by GamerPower.com.
- Major sales: when the next big sales start on Steam, Epic, GOG, Humble, Ubisoft and EA, with a countdown.
  "Confirmed" dates come from the store; "Expected" is when that sale usually runs. When a sale starts the
  Gaming button shows a number and the book pops up a note. New dates arrive by themselves (sales.json on GitHub).
  Add to my calendar: the start goes into Main > Events with a reminder (when it starts, 15 min ... 1 week before)
  and the alarm sound if you want it.
- Updates: every installed game that has an update waiting (Steam reads it from its own files; GOG compares
  your build with GOG's newest). Update starts it in the game's launcher - for Steam it checks the game's files
  and downloads what is new or missing - and Update all (at the bottom) does every one. Epic and Battle.net
  update in their own app (the button opens it). The list refreshes by itself while games update.
- Patch notes: the patch notes of every installed game, newest first - Steam news marked as patch notes,
  GOG's changelog, Battle.net's patch notes page. Click a game to read each patch (click a patch to fold it).
- Play straight from the book: the ▶ on a favourite's box, or on any game in a launcher tab, starts it at once.

SOFTWARE (Menu VII) - the book's own programs
- Recorder and Video cutter: moved here from Handy Tools, they work as before (record, then trim).
- Coding: a code editor - tabs for open files, line numbers, colours for 25 languages (JavaScript, Python,
  Rust, C/C++, C#, HTML, CSS, JSON, PowerShell, SQL, Markdown...), find & replace (match case, whole word,
  regular expressions), go to line (Ctrl+G), comment lines (Ctrl+/), copy line (Ctrl+D), Tab / Shift+Tab indent,
  word wrap, text size. Files keep their encoding (UTF-8, UTF-16, ANSI) and line endings. Unsaved work stays
  in the book until you save it.
- Photo edit: open, paste (Ctrl+V) or drop a picture. Looks (Golden, Royal, Mono, Noir, Sepia, Vintage...),
  Light (exposure, brightness, contrast, fade), Colour (saturation, temperature, tint, hue) and Effects
  (vignette, blur, sharpen, grain, sepia, black & white) - all changeable until you save. Crop (free, 1:1, 4:3,
  3:2, 16:9...), rotate, flip, resize, brush, line, arrow, box, circle, text and a colour picker. Undo / redo.
  Saves PNG, JPG or WebP.
- Screenshots: an area (drag a box), the screen under the mouse, or all screens, with a wait of 3-10 s if you
  want. Saved as PNG in Pictures\Screenshots\The Windows Book (or a folder you choose) and copied to the
  clipboard. The history shows every picture: copy, edit in Photo edit, save as, show in folder, delete (to the
  Recycle Bin). Set keybind opens Keybinds with a new keybind for screenshots ready - press it anywhere, also in
  a game or with the book in the tray.
- PDF reader: pages, zoom, turn, search, the PDF's own contents. Forms: click a field and type, tick boxes,
  pick from lists - Save keeps what you filled in inside the PDF. Print (or print to PDF).
- Word: write documents - title and headings, fonts and sizes, bold / italic / underline / strike, colours,
  marker, alignment, lists, indents, links, pictures, tables, page breaks, find & replace, word count.
  Opens and saves Word documents (.docx), web pages (.html) and text (.txt, .md). Print or print to PDF.
- Excel: spreadsheets with formulas (=SUM(A1:A5), IF, VLOOKUP, SUMIF, COUNTIF, ROUND... over 50 functions,
  other sheets with Sheet2!A1), bold / italic / underline, colours, alignment, number formats (number, money,
  percent, date, time), column widths (drag the edge), several sheets, sort, insert and delete rows and columns,
  fill down / right, copy and paste with other programs, undo. Opens and saves .xlsx, .csv and .tsv.
- ⤢ Full page spreads Coding, Photo edit, Screenshots, PDF, Word and Excel over both pages (Esc goes back).

HANDY LINKS (Menu VIII)
- Your software list as a book: contents on the left, sections of cards on the right
- Click a card to open the official website in your normal browser
- Search everything, or filter by platform (WIN / MAC / LINUX / ANDROID / iOS / XBOX / PI / WEB)
- "+ New link" opens a small window: name, platforms (pick one or more, or All), the link and notes (and which section it goes in);
  hover a card and click the pencil to change or delete it

HARDWARE (Menu IX) - five tabs
- My PC: every part Windows reports (as in Settings > System) in a 3D case you can turn and zoom.
  Windows does not report the case, CPU cooler, power supply or fans - choose them from searchable lists
  in the parts list (fans: front, top and rear, with how many). The 3D view uses their real sizes.
  Add a part: anything that goes inside (sound card, network card, an extra drive, memory...) from the
  database or as you type it; a drive goes with the drives. Lock PC (bottom left) hides the search boxes.
  Memory: add more than one set of sticks (mixed kits), each with how many. Locked, fans and kits show their count.
- My rig: everything at the desk - screens Windows sees (matched to their model), keyboard, mouse, desk,
  chair, headset, speakers, webcam and anything else. Chairs: gaming, office, ergonomic, recliner;
  desks: gaming, office, L-shaped, standing - or Build my own desk: straight, L (wing left or right) or U-shaped
  with your own sizes in cm, height and standing. The right page draws your desk to scale (real screen sizes,
  chair, PC) and checks it: a screen below its best refresh rate or resolution gets a button that fixes it,
  how far to sit, whether the screens fit the desk, tips for your chair - and asks an AI to improve it.
- Drivers: every part of My PC and My rig with the driver Windows uses for it and the maker's own software
  (G HUB, iCUE, Synapse, Armoury Crate, Samsung Magician...). Each part says Up to date, Update, Get software,
  Windows driver or Check site. NVIDIA cards: your driver vs NVIDIA's newest with a Download button. Windows
  Update's driver search finds newer drivers for the rest - tick them and Install (Windows asks for permission).
  The makers' software updates with one click (winget). Links to the board maker's driver page, AMD and Intel.
  The book checks twice a day; new updates show as a number on the Hardware button and pop up a note.
  Software the book doesn't see (e.g. HyperX NGENUITY in its own folder): press Locate software and choose its
  .exe - the book remembers it, reads its version and can open it.
- Ask an AI uses the town you set for the weather on the Main page: prices in your currency, shops in your country.
  It opens in the book's AI chapter with the question typed in.
- Recommended upgrade: pick what the PC is for (gaming, office, coding, designing, multitasking, server, AI)
  and a budget ($5 - $9000). The book lists the upgrades with the most gain per dollar, free tips first,
  small buys (cables, cleaning, comfort) for low budgets, a personal note - or sends your PC, use and budget to ChatGPT, Claude, Copilot or Grok.
- Dream build: a list for every part, checked to fit together (socket, memory type, case size, power),
  plus the desk: monitors, keyboard, mouse, headset, speakers, webcam, chair, desk and anything else.
- Parts come from BuildCores OpenDB (CC BY-NC-SA 4.0), downloaded once a month (~16 MB, kept as a
  ~5 MB index in %APPDATA%\the-windows-book\hw-parts). Prices are estimates; "Prices" opens a shop search.

ADVANCED (Menu X) - debloat, optimise, clean
- 6 sections: Privacy & Ads, Performance, Interface, Memory & Storage, Debloat Apps, Maintenance
- Every switch shows the REAL current Windows setting. Click ? for what it does / what it affects.
- Flip the switches you want (purple = waiting), then press Apply. One Windows admin prompt.
- The app saves the original value first, so switching off puts it back the way it was.
- Removed apps come back via "Get it back" (Microsoft Store).
- After Apply, the app re-reads Windows and tells you if a change did not stick.
- Make a restore point first (button at the top).
- Settings changed with policies make Windows say "managed by your organization" - that is normal.
- History of changes: %APPDATA%\The Windows Book\tweaks-log.json, original values: tweaks-backup.json

AI (Menu XIII)
- ChatGPT, Copilot, Claude, Gemini and Grok on their own websites, right on the book's page.
- The sixth is your own local AI: press "Add your own local AI" and give its address on this PC or your
  home network (e.g. Open WebUI on http://localhost:3000) and/or choose its program (LM Studio, Jan...).
  An address shows it in the book; a program starts with Start. Edit or remove it any time, and give it a logo.
- Only the AI you look at is kept open (each is a whole web page); it closes 20 s after you leave the chapter.
  Pop out keeps one in its own window instead.

NOTIFICATIONS (Menu XV)
- Messages: Discord, Messenger, TeamSpeak, WhatsApp... read from Windows' own notification
  centre (read-only, nothing leaves your PC). Pick which apps show, highlight words (your name),
  hide words ("is now playing"). The apps must have Windows notifications turned on.
- Updates: updates for the apps installed on this PC only (not removed apps, not games - those are in Gaming >
  Updates), with "you have / latest" versions, Update on each and Update all. Checked every 3 hours or with
  Check now.
- Patch notes: the patch notes of each new app update (from the app's winget listing, or its GitHub release),
  plus any GitHub app or RSS feed you add. "Patch notes for this version" on an update opens them.
- Messages, updates and patch notes each have a Mark as read button (and Mark all as read at the top); the
  purple number on the menu counts what you have not read.

ABOUT (Menu XVI)
- About the app, about the maker, version history, Check for updates and Donate.
- To switch on the two buttons, open windowsbook.config.json (in the app folder) BEFORE building and fill in:
    "paypal":     your PayPal link   e.g. https://www.paypal.com/paypalme/YourName
    "updateRepo": where you publish new versions as GitHub releases, e.g. YourName/the-windows-book
- Texts are at the top of src\menu10.js (ABOUT_ME, CHANGELOG) - edit them freely.

CHAPTER MENU
- Drag the gold grip on the menu's right edge to make it wider or narrower (double-click it for the normal
  width; with the grip selected the left / right arrow keys work too). The book remembers the width.

CONTROLS
- Click a menu item -> the book opens / turns pages
- Left / Right arrow keys -> previous / next chapter
- Esc or "Close book" -> closes the book
- Gear button (top right) -> Settings (same as menu II)
- Drag the right edge of the menu -> make the menu wider/narrower
- Drag window edges -> resize; double-click title bar -> maximize


OCR TRANSLATOR (Handy Tools > OCR translator)
  1. Press "Select area" and drag a box around the chat / text.
  2. Press Start (or Alt+Shift+A). The translation appears in a gold box
     over that area (or just below it - see "Overlay").
  3. Alt+Shift+S stops, Alt+Shift+R picks a new area.
  If a language shows a red dot it is not installed in Windows yet:
  press "Install missing languages" (one admin prompt; needs internet).
  Games must run in BORDERLESS / WINDOWED mode - Windows can't put
  anything over exclusive fullscreen.
  If your Windows is older than 10 (2004) the overlay can't hide itself
  from screen capture: choose "Just below the area" in that case.

AUTOCLICKER (Handy Tools > Autoclicker)
  Timer: Click [Left] [Single] at [10] [cps] at [the cursor] Stop [never],
  then Start or F7 (change the key on the right). Macro: Record, do your
  clicks/keys, stop with F7, then Play. Save setups as profiles.
  Game guard (right side) pauses it while a game is in front.

COUNTING GAME HOURS IN THE BACKGROUND
  Closing the book hides it to the tray (the small icons by the clock;
  click the ^ arrow if you don't see it). It keeps counting hours there,
  however you start your games. Right-click the icon > Quit to close it.
  Settings (chapter II) > Background & startup:
    - Keep running in the tray            (on)
    - Start with Windows                  (off - switch on to count from sign-in)
    - Start quietly in the tray           (on)
  Start with Windows only works in the installed app, not with
  Start-The-Windows-Book.bat.

UPDATING (from version 0.3.0-test.3 on)
  1. Save the new The-Windows-Book-x.y.z.zip in your Downloads folder - or in your
     own update folder (About > Updates > "Choose folder...").
  2. Open the book > About (chapter XV) > press "Install x.y.z".
     (Or "Choose zip..." if it is somewhere else.)
  3. Wait a minute or two - it builds and installs, then opens again.
  Needs Node.js (same as Build-Installer.bat) - this way is for YOU (the builder).
  FRIENDS: don't send them the zip. Send the Setup .exe from your "installer"
  folder - it installs over their version, keeps their data, no Node.js needed. The first time, if it asks,
  show it the folder you build from (the one with Build-Installer.bat).
  Updating TO 0.3.0-test.3 itself must be done the old way, once:
  unzip over your folder (keep node_modules) > Build-Installer.bat > Setup.

VIDEO CUTTER (Handy Tools > Video cutter)
  Open a clip (or drag it onto the page), drag the gold start/end markers
  or press I / O while playing, then "Save cut". Precise = exact to the
  frame (a few seconds), Fast = instant but may start up to ~1 s early.
  Type a name for the cut and pick "Save to" (or keep it next to the original).
  Existing files are never overwritten - a number is added instead.
  This version adds the ffmpeg tool, so the first build/update downloads
  about 70 MB once and takes a bit longer.
