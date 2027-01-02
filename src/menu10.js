/* =========================================================
   MENU TEN — About
   Left page:  the app (title page, buttons, contents)
   Right page: from the maker + updates
   Edit the texts below freely.
   ========================================================= */
(function () {
  const ABOUT_ME = [
    'Hey, I’m Hawkzy — a solo developer.',
    'I have decades of experience with PCs, and I’m trying to make a handy app for the things you would normally need many different apps for.',
    'It might be a large and complex app, but I feel it’s handy — and it’s kind of like a debloater: an all-in-one tool. Fewer apps to install, fewer windows, fewer resources being used.',
    'The app is still at an early stage, but it works very well.',
    'Hope you enjoy the app!'
  ];
  const SIGNATURE = 'Hawkzy';

  const CHANGELOG = [
    { v: '1.0.2', date: '2027-01-02', title: 'One typeface and longer playlists', items: [
      'Chapter titles and the menu: every chapter is in one and the same typeface and weight now, the theme’s own or the one you picked in Look. Before, each chapter had a typeface of its own, so some names looked bold and others thin',
      'Music, Local: a playlist holds up to 150,000 songs, three times as many as before. When a playlist is full, the book tells you',
      'Music, Local: long playlists sort, search and scroll faster. The names of the songs are kept while the book reads them, and it goes on where it stopped the next time you open it. The “…” button of a song no longer lands on its number in a narrow window'
    ] },
    { v: '1.0.1', date: '2027-01-02', title: 'Taskbar, columns and every game', items: [
      'Desktop mode: maximised programs sit right on the book’s taskbar again, without an empty strip above it, and on your other screens they no longer end up behind it. The book checks what Windows really keeps free and puts it right by itself',
      'Desktop mode: when you open the book in front of your programs, it stays there while you click on a program on another screen. It steps back when you choose a program on its own screen',
      'PC Monitor, Processes: the columns get the room their numbers need in every theme and font, so nothing overlaps. Drag the line between two columns to any width, or double-click it to fit the text',
      'Gaming: total played, number of games and most played show on every tab of This PC, for the games on that tab',
      'Gaming, Game stats: all your games, not only your Favorites. A new menu next to the sorting picks Steam, Epic Games, Battle.net and the rest, or all of them together',
      'Video, Local: the play button on a cover shows only while the mouse is over it',
      'Hardware, This PC: the + − Fit buttons on the drawing are bigger, and pressing + twice quickly no longer jumps back to the start',
      'Chapter titles and the menu: every chapter is written with capitals and small letters now, in every theme, with letters that are easy to read'
    ] },
    { v: '1.0.0', date: '2027-01-02', title: 'One file with everything', items: [
      'Video, Local: a click on a cover shows the story, seasons and episodes, and nothing starts by itself. To play, press the round button in the upper right corner of a cover, or Play on the right page',
      'Video, Local: while something plays you can look through the library. The film goes on in a small player in the corner, and a click makes it big again',
      'PC Monitor, Processes: works like the Processes tab in Task Manager now, with apps, background and Windows processes, each program with its own windows and processes inside it, and the totals over every column',
      'Processes: right-click for everything: end task, end process tree, efficiency mode, priority, open file location, search online. Choose, move and size the columns, and add GPU, GPU engine, power, publisher, PID and more',
      'Backup: one file with the whole book, now also your film library and what you have seen, playlists, downloads, covers, widgets and every page’s choices. It is read back and checked before the book says it is saved',
      'Backup: sign-ins, passwords and keys are never in the file. The ones on the PC you restore to stay as they are. Backups from older versions still work',
      'What you have seen follows a film that gets another folder, drive letter or PC',
      'SoMe and streaming: a page you leave goes to sleep after two seconds and closes after two minutes, so it takes almost nothing. Discord no longer stays open by itself; switch on “Keep it open when I leave” to have its message counter',
      'Maps, wikis and the router’s page sleep too when you don’t look at them',
      'Under the hood: every chapter gone through for faults, every part the book is built from checked for known security holes, and less work while the book is hidden'
    ] },
    { v: '0.9.11', date: '2027-01-02', title: 'Two books, and your library your way', items: [
      'Desktop mode: drag the shut book to any of your screens and open it there. Your settings stay as they are, and the book comes back on that screen next time',
      'Desktop mode: right-click the shut book for a second book on another screen. Both are open at the same time, each on its own page, with one calendar, one set of lists and one look',
      'Drop a book on the screen where the other one is and they change places. The right-click menu can move the book too, or put it back in the middle',
      'Music: bigger playlist tiles with sharper covers, at most eight in a row',
      'Video, Local: when you add a folder you can leave folders inside it out of the library, and change that later',
      'Video, Local: film sets can stand as one on the shelf, in the order they were made. “Not a set” takes one apart again',
      'Video, Local: sort films, series and videos by name, date added, year, rating, last watched, not seen, length or file size, both ways',
      'Video, Local: choose whether the next episode, the next film of a set or the next video plays by itself, also in the player',
      'Big screen: drag the line between what you picked and the shelves to give one of them more room. Double-click puts it back',
      'Folders and covers: rescan the library, or clear it entirely. Your files always stay where they are'
    ] },
    { v: '0.9.10', date: '2027-01-02', title: 'Media, SoMe and every display', items: [
      'Media: the Music chapter is now Media, with Music and Video. Music keeps its Local and Streaming, and Video has the same two',
      'Video, Local: your films and series as a library in the spirit of Kodi. It knows films, seasons and episodes by their file names, and uses the covers and stories Kodi keeps beside them',
      'Shelves, poster wall or list, in five sets of colours, and a big screen over the whole book that follows the arrow keys',
      'A new film player: MP4, MKV, AVI, WMV, WebM and more, subtitles from the film or a file, sound tracks, speed, small pictures over the time bar, the next episode by itself, and it goes on where you stopped',
      'Covers and stories online when you ask for them: only the names go to TVmaze and Wikipedia',
      'Video, Streaming: Netflix, Prime Video, HBO Max, Hulu, Disney+, Discovery+, Twitch and YouTube, each on its own page with your own account, also over both pages and in full screen',
      'New chapter SoMe: Facebook, Instagram, X, TikTok, YouTube, Snapchat and Discord, in the colours of your theme. Keep one open and the number of new messages shows in the side menu',
      'Desktop mode on every display: the book’s taskbar stands on your other displays too. Choose the same one everywhere, each display its own programs, no programs, or none, and its side of the screen',
      'Desktop mode: a click on the book’s name on the taskbar brings you to the book itself. Choose what a double-click opens; the tray icon keeps its own',
      'Book settings, Look: theme, light or dark and font stand together at the top, the rest beneath',
      'Software: Torrent is a tab here now, and Video editing and PDF reader are called Video edit and Reader'
    ] },
    { v: '0.9.9', date: '2027-01-02', title: 'Music, a new chapter', items: [
      'New chapter XVI, Music: your own songs and your Spotify in one player, with a box of playlists for each on the left page',
      'Local: open a playlist (M3U, M3U8, PLS, XSPF, WPL, AIMP), add a folder or drop songs on the book. MP3, FLAC, M4A, OGG, OPUS, WAV, WMA, APE and more play, with covers and names from the files',
      'Streaming: sign in to Spotify’s own player right on the page (free or Premium), or connect your Spotify Premium once and see your playlists in the book’s own look, with search and likes',
      'Playlists: find, sort, drag songs to another place, pick several, add them to another playlist, play next, and save as a playlist file. Taking a song off never deletes the file',
      'Lyrics light up line by line and a click jumps there. They come from the song, a file beside it, or LRCLIB on the internet (you can switch that off)',
      'Music video: one button swaps the song for its video and back. The book uses a video beside the song, or YouTube, and remembers the one you picked',
      'Six visuals in your theme’s colours, also over the whole book; an equaliser with ready-made sounds, crossfade, even loudness and a sleep timer',
      'The music plays on in every other chapter, and your keyboard’s media keys work',
      'The side menu scrolls to the chapter you open, so it is always in sight'
    ] },
    { v: '0.9.8', date: '2027-01-01', title: 'The Windows button on the left or in the middle', items: [
      'Desktop mode: choose where the Windows button stands under ⚙ › Look: on the left beside the book’s name, or in the middle as the first one of your programs. The name stays on the left either way',
      'Desktop mode: the Windows key opens Start at the button in the middle too, when you have chosen that',
      'Desktop mode: the program icons on the taskbar are in full colour now, also when a program is minimised. A minimised one has a smaller mark under it',
      'Desktop mode: with very many open programs, the first ones on the taskbar can always be reached by scrolling'
    ] },
    { v: '0.9.7', date: '2027-01-01', title: 'Fancy frames where you want them', items: [
      '⚙ › Look › Where the fancy frames show (new): a switch for each place: the edge of the window or screen, the side menu, the pages, the boxes on them, and settings, messages and menus',
      'Chosen apart for the book as an app and in desktop mode',
      'Desktop mode: the frame around the whole screen is off from the start, so only the book itself has fancy frames. Switch it on again there if you miss it'
    ] },
    { v: '0.9.6', date: '2027-01-01', title: 'One search for the book and Windows, the taskbar on any side, and a lighter book', items: [
      'Desktop mode: the search button finds everything in one place: the book first, then your programs, Windows settings and your files. Arrow keys and Enter work, and something from the book opens right at its page',
      'Desktop mode: choose where the taskbar is under ⚙ › Look: top, bottom, left or right. Your programs keep clear of it on every side',
      'Desktop mode: the minimise, maximise and close buttons beside the clock are gone. To put the book away, use the closing book in the side menu',
      'Desktop mode: the title above the Start menu fits at every width, and its letters no longer run into each other',
      'Fixed: every visit to Software or Handy Tools left the whole page behind in memory, so the book grew slower the longer it ran',
      'Fixed: in Remote chat, several files sent at once could show in another order on the other PC',
      'Fixed: the autoclicker, screen translator and video editor listened once more at every visit, so one dropped video could open several times',
      'Fixed: in the Western, Fantasy, Medieval, Pirate, Dracula and Devil themes “My files” and “Notifications” had giant cut-off letters and made the menu twice as wide',
      'Advanced: the graphics card in GPU & NVIDIA has real curved blades. Both fans turn the same way: they speed up, blur at full speed and run out',
      'Safer: the limit on wrong Remote codes can’t be dodged with many connections at once, a flood of connections is turned away, and libraries with known weak spots are updated',
      'Lighter: the sound engine rests when nothing plays, desktop mode asks Windows for less, and icons in Handy Links load when you can see them'
    ] },
    { v: '0.9.5', date: '2027-01-01', title: 'A full taskbar and all of Windows in your theme in desktop mode, clear torrent bars, and quieter notifications', items: [
      'Desktop mode: the top line is a full taskbar now. It has search, all windows, your pinned programs, the small icons of programs that run (the rest behind the arrow), the keyboard’s language, network and sound, the clock and the desktop at the far end',
      'Desktop mode: right click on a program for a new window, minimise or close. A program that asks for attention lights up, and turning the wheel over the sound sign makes it louder or softer',
      'Desktop mode: all of Windows wears your theme: colours and Start, the icons of This PC, Recycle Bin, drives and your own folders, mouse pointers, sounds, a golden frame around the window you use, and your other screens. In app mode everything is as you had it, also after a crash. Each part has a switch under ⚙ › Background & startup',
      'Notifications: updates and patch notes give no number, pop-up or sound any more. Only messages from your apps and Remote chat do. Updates and patch notes still stand in Messages to read, with their links',
      'Torrent: the bar is green while a torrent runs, yellow when you pause it and red when you stop it',
      'Advanced: the fan blades in the GPU & NVIDIA picture sit in the middle and at even distances'
    ] },
    { v: '0.9.4', date: '2027-01-01', title: 'Apps that update themselves, a top bar that stays, and a Start menu in your theme', items: [
      'Notifications › Updates: a switch for every app. When it is on, the book installs new versions of that app itself while it runs, and not during a full-screen game. Some apps make Windows ask for permission first',
      'Notifications › Messages: updates, patch notes and Remote chat now come through here as messages, with links straight to the update or the patch notes. Each has its own switch, and the number in the side menu counts new messages only',
      'Desktop mode: the top line is always there, like the taskbar. Maximised programs end below it, and a window that lies over it moves down. Only real full screen, such as a game or F11, covers it',
      'Desktop mode: Windows’ own Start menu wears your theme, with its colours and a frame with the book’s name. In app mode your own Windows colours are back. Switch it off under ⚙ › Background & startup',
      'Advanced: the same look as Settings, in three parts with a picture for every section, and each picture moves in its own way',
      'The logo turns its pages when you point at it or press it, and now and then by itself',
      'The bell in the side menu no longer has a red exclamation mark'
    ] },
    { v: '0.9.3', date: '2027-01-01', title: 'Your own AI limits, Rainmeter in Software, steady torrent bars, and icons that move', items: [
      'AI: signed in on Claude, ChatGPT, Grok, Perplexity or Gemini? Then the book shows your own account’s limits, as the site itself gives them: how much is used or left and when it starts again. For Gemini, click the meter and choose Read mine from Gemini. ChatGPT only tells what is left of some things, like Deep research, and when your messages are used up. Where a site tells nothing, the book still counts your messages. Only the numbers are kept, on your PC',
      'Rainmeter is now a tab in the Software chapter',
      'Rainmeter in desktop mode: the open book lies in front of your elements, and they all show when you put the book away. In app mode they are on your normal desktop as always. Under ⚙ › Background & startup you can choose to see the ones beside the book, or to keep them all in front',
      'Torrent: the bars no longer start over when you click, select or sort something',
      'Torrent: total downloaded, total uploaded and your average ratio, also counting torrents you remove from the list',
      'Icons move when the mouse is on them: in the chapter menu, Settings, tabs, folders and the buttons under the menu. Each one moves like the real thing: the gears turn tooth by tooth, the bell swings with its clapper, the dice roll, the folder opens, the padlock springs open and the rocket takes off. ⚙ › Look › Animations turns it off',
      'The chapter sign sits right under the title, just as close with every theme and every font',
      'The button for desktop mode and app mode says which one you are in, and that a click switches',
    ] },
    { v: '0.9.2', date: '2027-01-01', title: 'Remote chat between your own PCs, start and stop for every torrent, and bigger headlines', items: [
      'Notifications › Remote chat (new): write, and send pictures or any other file, between the PCs you paired in Remote. Press New chat, choose which PCs are in it and confirm; the chat then shows up on all of them. Nothing is saved on a PC until Download is pressed there, and pictures show a small preview first. Paste a picture or drop files on the conversation to send them',
      'Remote chat: a PC that was off gets everything when it is back, and each message says who received it. It goes straight from PC to PC, encrypted. Every PC in the chat needs this version, and one of each pair needs “Allow connections” on in Remote. Switch the chat off there if you don’t want it',
      'Torrent: every torrent has its own start or pause, stop and folder buttons, and Start all and Stop all are at the top. A stopped one shows its start button again, and a finished one can be started to seed',
      'Torrent settings: how many torrents are active in all, how many download and how many upload at the same time',
      'Torrent settings: set the download and upload limit in KB/s, MB/s, Kbit/s or Mbit/s, and the port to use is always shown under UPnP port mapping',
      'Torrent: stronger colours in the bars',
      'The chapter’s name on the left page is bigger, and the chapter number under it a little smaller',
      'The light bulb in the side menu opens the book’s Issues page on GitHub, where you can write ideas and report bugs'
    ] },
    { v: '0.9.1', date: '2027-01-01', title: 'My rig with three setups, a torrent queue with seeds and peers, and upgrades that start inside the PC', items: [
      'My rig: every computer from My Computers counts in. Three setups in a grid, each with its own name, desk, screens and gear; choose where each computer stands, and the drawing shows the towers, laptops and mini PCs that are there. Press Computers to see them all side by side',
      'Recommended upgrade: the main parts inside the PC always come first — processor, graphics card, memory, motherboard, power supply, fans, cooler and case — then storage, and only then things outside the PC. A new list goes through every main part: upgrade it, fine as it is, or save for it',
      'Torrent: every torrent has its number in the queue, and a green check when it is finished. Three download at the same time and the rest wait for their turn (change it in Torrent settings); move one up or down with the small arrows',
      'Torrent: a sign on each one shows what it does: downloading, seeding, waiting, paused or stopped. The bar goes from dark red over yellow to green as it fills',
      'Torrent: sort the list by number, name, size, seeded longest, active longest, progress, shared most or newest',
      'Torrent › Seeds and peers (new): who you are connected to, their program, how much they have and how fast each one is. Also how long a torrent has been active and seeded',
      'Torrent settings: UPnP port mapping (before: Let others reach this PC), now with your own port number and a line that tells whether your router really opened it',
      'Fixed: Share it on a finished torrent keeps sharing until you pause it, also when downloads stop at once',
      'Fixed: the book finds your router more reliably, so an opened port no longer closes now and then'
    ] },
    { v: '0.9.0', date: '2026-12-31', title: 'A Torrent chapter, My Computers, better free-game covers and an autoclicker that listens', items: [
      'Torrent (new chapter, between Rainmeter and Remote): paste a magnet link, open a .torrent file or drop one on the book, choose the files and the folder, and it downloads. No ads and no other program. See the speed, the time left and every file; pause, limit the speed, or remove it with its files to the Recycle Bin',
      'Torrent settings: what happens when a download is finished (stop at once is the standard), keep the PC awake, let others reach this PC (off until you turn it on) and open magnet links from your browser with the book',
      'Hardware › My Computers (was My PC): this PC and up to nine more in a grid, each a desktop, laptop, mini or gaming computer, and what it is for: main, gaming, workstation, server, AI, media center or backup. Give its brand and model or its specs, choose its exact parts, and see it drawn',
      'Free games: tall box covers that line up like the rest of Gaming, and the sign of the store each game is on',
      'Autoclicker: a new speed counts at once, also while it is clicking, and F7 uses what the page shows',
      'Settings › Profiles: the profiles are in a grid again'
    ] },
    { v: '0.8.2', date: '2026-12-21', title: 'Pages that open at once, new 3D icons, a book that spins shut, and motherboard and power supply checks', items: [
      'Windows’ settings are kept ready: a page opens with what the book already knows, instead of asking Windows every time. Once a day the book looks again quietly in the background and changes only what is different. A switch you flip is updated right away, and ⚙ › Windows settings, kept ready has a button to look now',
      'PC Monitor › HW Checker › Motherboard check (new): temperatures, the clock battery, the memory slots and the graphics card’s slot, parts with a problem and the hardware errors Windows noted. HWiNFO and CPU-Z can be installed there too',
      'PC Monitor › HW Checker › Power supply test (new): loads the processor and the graphics card together, lets go and loads again, and watches the 12, 5 and 3.3 volt lines. If the PC switches off during the test, the book tells you at the next start',
      'New 3D icons for the chapters, folders, drives and buttons',
      'The closing book in the side menu shuts the book: it spins and becomes a small book in the middle of the screen. A click opens it at the same page. Desktop mode uses it too, instead of the big logo',
      'Rainmeter: a new element goes beside the small book, and in desktop mode elements stay above the book’s background. Only the ones the open book covers step aside',
      'Start opens where you press it: beside the book’s logo, near the top, and in its usual place from the taskbar',
      'Synthwave 84: sharp letters, without the blurry glow',
      'The arrow keys no longer turn to another chapter'
    ] },
    { v: '0.8.1', date: '2026-12-17', title: 'Start at the logo from the taskbar, a book that only closes and new feedback and settings icons', items: [
      'The Windows key and the taskbar’s Start button open the Start menu at the book’s logo too, while the book can be seen. When the book is away, Start is back where Windows keeps it',
      'Side menu: the closing book only closes the book, so its front shows again. It no longer sends the book to the tray',
      'Side menu: feedback (ideas, changes and bugs) has a light bulb instead of a bug, and the settings gear is metal'
    ] },
    { v: '0.8.0', date: '2026-12-17', title: 'The book as your desktop, Rainmeter widgets, a Start logo, all your achievements, mods and game repair', items: [
      'Rainmeter (new chapter under Advanced): clocks, PC meters, music, weather, news, launchers, notes and more on your desktop, one element at a time. Each has 22 looks, its own colours, letters, size and place, with a live preview. Packs from VisualSkins or your own .rmskin file can be switched on part by part. ⚙ › Background & startup chooses whether they show only in desktop mode or always',
      'Desktop mode (new button at the bottom of the side menu): the book and its background become your desktop and the taskbar is gone. The title bar shows your open programs, sound, messages and the clock. Put the book away and it becomes one big logo. The same button brings the window and the taskbar back',
      'New logo: a window of four panes that is also an open book. It takes the colours of every theme, and a click on it opens the Windows Start menu right there',
      'Gaming › Achievements (new): every achievement of every Steam game on this PC, what is left, which one is easiest and how rare each is. Games from other stores can be followed by hand. The Trophies chapter is gone',
      'Gaming Tools › Mods (new): browse and install mods from Nexus Mods, Thunderstore, Modrinth, the Steam Workshop and CurseForge, with search, kinds and sorting. Installed mods shows them by game, to turn off, on or remove',
      'Gaming Tools › Game repair (new): puts in missing DirectX, Visual C++ and .NET parts, resets caches, checks a game’s files, repairs its anti-cheat and firewall rule, and shows why it crashed',
      'Gaming › Suggested games: right-click a game, or press the heart, to put it on your wishlist',
      'AI: two rows of big, clean logos with the name under them. A click opens the AI, with free or paid and what you used in its details',
      'Handy Links: App links and My bookmarks are apart again. Merging tidies only your bookmarks',
      'Side menu: the chapter names follow the fonts of the titles and the closing book really closes'
    ] },
    { v: '0.7.19', date: '2026-12-17', title: 'Wishlist alarms on every game, bolder AI cards and a tidier side menu', items: [
      'Gaming: right-click any game to put it on your wishlist, in every list. A small window asks when to ring: when it comes out, when an offer ends, or at a day and time of your own, 1 hour before if you don’t change it',
      'Gaming › Wishlist: alarms as a Windows notification with the alarm sound, also while the book is in the tray. Steam’s exact release hour and the end of its sales are read by itself',
      'Gaming: Pirated games is no longer a tab of its own. Those games are under Other games',
      'AI: every AI has its own colour and a much bigger logo, and the line above Made with AI can be dragged up and down',
      'Handy Tools › Screenshots: moved here from Software',
      'Handy Links: the white circle behind the logos is gone, and the logos are bigger',
      'Settings: PC, Security and Windows each have a frame, a name plate and a colour of their own',
      'Side menu: profile, settings and bug report are bigger painted icons without rings, evenly spread. The chapters fit the height of the window',
      'Gaming Tools: My Inventory is removed'
    ] },
    { v: '0.7.18', date: '2026-12-17', title: 'Looks for Windows itself, fancy frames, a Hall of Fame and Gaming that works on its own', items: [
      'Settings › Windows looks (new): six looks for Windows itself: Cherry blossom, Bows and hearts, Lilac dream, Rose gold, Mermaid and Midnight fairy. Each has colours for the taskbar, Start and windows, a wallpaper for your screen, desktop, drive and folder icons, mouse pointers and soft sounds. See it first, choose the parts, and put Windows back as it was with one click',
      'Windows looks › Fancy frames (new): lace and gold around the window you work in, in every program, and along the taskbar. They show while the book runs and stay away from games and films in full screen',
      'Gaming › This PC finds more: games are looked for on every drive, also ones Steam or Epic have lost track of, and downloaded games that aren’t installed yet. Copies without a shop go under Pirated games',
      'Gaming: genre, tags, review score, how many play now, size and release date on every game’s right page',
      'Gaming: give every game your own rating from 1 to 10 and sort by it',
      'Gaming › Hall of Fame (new): your best games on a podium and a wall, in your own order, with a note on why',
      'Gaming works by itself: Steam, Epic Games and Battle.net start minimised when a game needs them and stay down. Playing, updating with progress and uninstalling are all in the book',
      'My files: the size of the chosen folder is counted by itself and shown under Details and at the bottom',
      'My files: new icons for your drives. Windows’ drive, NVMe, SSD, hard disk, USB stick, network and disc each have their own sign, and every drive its own colour'
    ] },
    { v: '0.7.17', date: '2026-12-17', title: 'New icons, photos sorted by trip, OneDrive favourites, player profiles and an inventory that fills itself', items: [
      'Faster: a page turns the moment you click and is done in about a third of a second, without stutter also in a big window, and buttons light up at once. The frames, shadows and moving pages are much lighter for the graphics card',
      'New icons: every chapter, every page in Settings and all folders and file types in My files have painted icons in real colours, bigger and without the gold ring. ⚙ › Look › Coloured chapter icons brings back the plain ones',
      'Every chapter’s title has a font and colours of its own that follow the theme',
      'Settings: tiles that fill the page, with bigger icons',
      'My files › OneDrive (new): choose up to five favourite folders. They are pinned in File Explorer, and the long list of all OneDrive folders can be hidden from its side bar. Nothing is moved, and it can be turned back',
      'My files › OneDrive › Sort my photos (new): pictures and videos by year, and in each year by trip (named after the place), people, camera month, screenshots, chats and videos. Folders you named yourself keep their name, and exact copies are put apart. You see the plan first, can rename or leave out anything, and can put every file back',
      'My files › OneDrive › Phone folder (new): new pictures from the phone go to a folder with its name, like Samsung Galaxy A55, while the book runs',
      'Handy Links: My bookmarks and App links now both show all your links, each one once. Links you had twice are put together, with the stars, ratings and notes of both. Every link is marked Official, Unofficial or Not checked; click the mark to change it',
      'PC Monitor › Power: CPU, GPU, rest, total, today and all time each have their own colour and sign, with bigger numbers under the ring',
      'Gaming › Game stats › Player profiles (new): type your player name once and see your stats from Battlefield 6, 2042, V, 1 and 4, Overwatch 2, Dota 2, World of Warcraft, Old School RuneScape, Albion Online, Chess.com, Lichess and TETR.IO. Last Epoch and Minecraft are read from the saves on this PC. Call of Duty, Fortnite, Apex, VALORANT and League don’t share theirs, and the book says so',
      'Gaming Tools › My Inventory is back and fills itself: the items of every game that keeps them in Steam (Counter-Strike 2, Dota 2, Team Fortress 2, Rust, PUBG, trading cards and more), with pictures, rarity, search, favourites and what an item sells for. Guild Wars 2 works with your own key',
      'AI: DeepSeek and Qwen, with what they are good for, what is free and where your text is stored. The second local AI only shows when the first one is added',
      'Hardware › Drivers › All makers (new): Intel, NVIDIA, AMD, Logitech, HyperX, Razer, Corsair, SteelSeries, ASUS, MSI, printers, network cards and about 35 more, each with its own driver page and app',
      'Software › Uninstaller is now called DDU',
      'Advanced › Debloat: over 30 more apps, what each one does right on its row, and whether it is safe to remove, safe if you don’t use it or better kept. Apps on this PC come first',
      'Advanced › Interface: 23 more options'
    ] },
    { v: '0.7.16', date: '2026-12-17', title: 'Trophies and your book in numbers, a wishlist, many more games found and faster pages', items: [
      'Trophies (new chapter): 42 trophies in four levels — easy, medium, hard and three extreme ones that take months. Medium and up count days and weeks, not only clicks, so nobody finishes them in a day. “Closest” shows the ones you are nearest to, and three are surprises',
      'Trophies › Your book in numbers (new): time in the book, days used and days in a row, a calendar of the last half year, your favourite chapters, when you read and what you did on the PC. Counted only on this PC from this version on; pause it or start over whenever you like',
      'Gaming Tools › My Inventory is taken out for now; what you saved in it is kept for when it comes back',
      'Faster: pages turn at once when you click and no longer wait for each other. The turn is drawn ahead of time, so it stays smooth also on a busy PC, and a new click in the middle of a turn goes straight on',
      'The book remembers where you are: every chapter, tab, list and text stays where you left it — when you open a patch note, start an update, change chapter, or after the book was closed or updated. Nothing jumps to the top any more',
      'Tall and small windows: the two pages go one above the other, like a book turned on its side, with the chapters as icons and the tabs on one line. ⚙ › Look has a choice for it: by itself, always side by side or always stacked',
      'Gaming › This PC: finds many more games — Xbox and Game Pass, Ubisoft Connect, EA app, Rockstar, Riot, Amazon Games and itch.io, and a search through all your drives for games no launcher knows about (Other games)',
      'Gaming › This PC › Pirated games (new): games with a crack’s or repack’s files in their folder get their own group, and the book says which file it saw. Wrong? Move the game to Other games, or hide it',
      'Gaming › Wishlist (new): add games from Steam and the other stores. See the price in each store, the lowest price ever, the release date and the latest news — and the book tells you when a game comes out, goes on sale, gets a new date, a patch or news',
      'Notifications, About, Updates and Patch notes look for news every time you open them',
      'The book opens even when the graphics driver is stuck: instead of an empty, invisible window it starts again by itself without graphics acceleration, and tells you to restart the PC',
      'Hardware › Drivers: Update now updates the driver, right in the book. NVIDIA: downloads it from NVIDIA, checks NVIDIA’s signature and installs it, with a progress bar (RTX and GTX 16 desktop cards; laptop and older chips get NVIDIA’s page). Windows Update drivers and the makers’ apps each have their own Update button',
      'Hardware › Drivers: the maker’s app opens when its update is done — a tick turns that off — and if an update fails you see why',
      'Handy Tools › Data: buttons for things you know the size of — photo, song, album, HD movie, 4K movie, 4K Blu-ray, small, normal and big game and more — and streams under Speed. Download time has the same buttons',
      'AI: every AI has its own tile and colour, with what it is good for and what is free and what is paid under the logo. A click only shows that AI; the details open with “More info”',
      'AI: two local AIs of your own choosing, each with its own place. The book looks for the ones already on this PC, or you give an address or choose a program',
      'A few titles that were cut off beside their buttons (Things to do, My keybinds, Updates) and names in the PC Monitor gauges are whole again'
    ] },
    { v: '0.7.15', date: '2026-12-15', title: 'An uninstaller like DDU, My Inventory, macros, a stress test with a score and shop prices in the book', items: [
      'Software › Uninstaller (new): removes old drivers the way DDU does — a clean NVIDIA, AMD or Intel graphics driver removal, or any driver you tick, with a restore point first, Safe Mode on one click and Windows Update kept from putting the driver back. For apps: uninstall, then it finds the leftover folders and registry keys and removes the ones you tick (registry keys are backed up first, folders go to the Recycle Bin)',
      'Every chapter: its name is the big title, with “Chapter V” on a badge under it — each theme has its own badge',
      'Titles everywhere a little bigger and bold; the small section titles (Video editing, Software panels, lists) are easier to see',
      'The filled gold buttons have a calmer, deeper tone in every theme — still easy to spot',
      'Settings: a grid of square tiles with a drawn icon on top and the name under it',
      'Advanced: no more “Home + Pro” on every tweak — only the ones that need Pro say “Pro”. More Interface options, a GPU › NVIDIA group (DLSS indicator, Auto HDR, variable refresh rate, windowed-game optimizations, MPO), and more Maintenance (flush or reset caches, shader caches, Store cache, DISM, drive check, network reset)',
      'Windows cleaner (was File cleaner): a Windows tab and an Apps tab with only the apps installed on this PC, how many files and how much space each one takes, and what to clean',
      'Router: devices sorted by Wi-Fi band (2.4, 5 and 6 GHz), a New port forwarding tab — the device by name or IP, a single port or a range, TCP, UDP or both — that can also make the Windows Firewall rules, and a prompt when the router has UPnP off',
      'PC Monitor: bigger gauges with a moving temperature ring that turns from cool to warm to hot by the normal ranges for each part (hover to see them); the power cells are now small gauges too; All sensors is the first tab on the right; the sort arrow in Processes sits right next to the column name',
      'PC Monitor › Stress test: pick what you use the PC for (gaming, streaming, creating, coding, office, overclocking) and it tests what that needs; temperatures update every second while it runs; a score out of 100 with what it means and tips, each run folds away and earlier runs are kept in a list',
      'Gaming Tools › My Inventory (new): your items per game, with Favorites, Critical, Mats, For sale and General tabs, a warning when something runs low, worth for what you sell, search and sorting',
      'Gaming Tools › Dice: every die has its own shape and material (ruby, bone, sapphire, emerald, obsidian, gold, marble), bigger in the middle; “Loot available” with Need / Greed / Pass for each player, an “I’m here” button, and the results in separate Need, Greed and Pass sections',
      'Gaming Tools › Names: a longer list showing each name’s style, and new moods: neutral, they/them, cool, cute and romantic',
      'Keybinds: “Add macro” — a key that types text, presses keys and waits, in any program. A new Keybind helper tab: sees the game you are playing, suggests free keys that don’t clash with that game and can ask the book’s AI for ideas',
      'Handy Tools › Data: 1 GB is 1024 MB as Windows counts it (with the 1000-based units still there for drive boxes), a bits / bytes picker between From and To and many more units',
      'Handy Tools › Calculator: half as wide with shortcuts beside it, history and tips under it, and a sheet on the right page that writes out every step of how the answer was found',
      'Handy Tools › Recorder: an × on each recording and a Clear button',
      'Software › Screenshots: capture just one window — the game you are playing, a browser or an app',
      'Software › Coding: a history box, more fonts, looks and options',
      'Software › Photo edit: a library of filters, emoji, stickers and GIFs, half-width sliders and a panel for your project’s details and specs',
      'Software › PDF reader: rename the document, deleted pages close properly, tools on the left (mark up, page tools, settings) and signatures you can draw and put on the page',
      'Software › Writy: many more file formats and page sizes; Mathy: drag rows taller or shorter; both with lighter panels in the book’s style',
      'Hardware: “Show more” at the bottom of every long search list',
      'Hardware › Your shop: click a shop to see what it sells for that part, with prices, right in the book — the 5 cheapest on price sites like Prisjakt — and a “What your shop sells” button on every part in Dream build',
      'Hardware › Dream build: a “Server & workstation only” filter (Xeon, EPYC, Threadripper, workstation graphics, ECC memory, enterprise drives…), and older parts are shown from the start',
      'AI: Perplexity is one of the choices, between Grok and your local AI, with its own usage meter'
    ] },
    { v: '0.7.14', date: '2026-12-15', title: 'Units, Data, Currency and Calculator each with a look of their own', items: [
      'Handy Tools › Units: a dial with the category’s sign and a needle that shows how many of the new unit make one of the old, the answer in big letters, and each category in its own colour',
      'Handy Tools › Data: a rack that lights one step for every thousand (B, KB, MB, GB, TB … or bps, Mbps, Gbps), with the answer and what Windows shows in big letters',
      'Handy Tools › Currency: two coins with each currency’s own sign — they flip when you change currency — and the amount in big letters',
      'Handy Tools › Calculator: looks like a real little calculator — a case, a glowing screen and raised keys that press down'
    ] },
    { v: '0.7.13', date: '2026-12-15', title: 'Post-it notes, usage meters for the AIs, wikis like the maps and a genre filter', items: [
      'Main › Things to do: now a board of post-it notes — add as many as you like, drag them by the top strip, resize them from the corner, give each a colour, and write in bold, italic, underline, strike-through, lists and a bigger or smaller text. Your open to-dos became notes; ticked notes still go to the History',
      'Gaming: right-click a game (Favorites and every launcher tab) to rename it — “Original” puts the launcher’s own name back',
      'Gaming: a Genre menu on This PC, Steam and every launcher tab — tick one or more genres to show only those games (the genres are looked up once per game)',
      'Gaming: bigger Play buttons',
      'Gaming Tools › Wiki: works like the maps now — the wiki’s own website shows in the book, so every wiki works. Keep as many as you like, each with your own name, game and start page (“📌 Start here” keeps the page you’re on)',
      'Gaming Tools › Map: each kept map page of a game can be renamed (✎)',
      'Calendar: week numbers down the left side of the month',
      'Fancy frames: softer in every theme — a gentle glow instead of sharp edges',
      'Titles in the panes sit a few pixels lower, clear of the frames',
      'PC Monitor: the small icons inside the gauges stay small, so the rings show again',
      'The round buttons at the bottom of the menu sit higher, clear of the frame’s corner',
      'AI: every AI card has a usage meter in its lower right corner — how many messages you sent in the book against the plan’s limit, how many are left and when the next one comes back; it turns amber and red as you get close. The sites don’t tell what’s left, so it counts your sends (never what you write) and uses the free plan’s usual limit; click it to set your own plan’s numbers or start the count again',
      'AI: bigger icons for each AI, with more room between them',
      'Main: Things to do is now above Events, keeping the same split between them',
      'Main › Search the book: a size slider for the text, starting at twice the normal size',
      'PC Monitor: the gauges no longer show big icons behind the numbers',
      'Gaming › Suggested games: a “← Back” button on both pages takes you back to where you were'
    ] },
    { v: '0.7.12', date: '2026-12-15', title: 'Shop search, new timers, a menu that always fits and quieter frames', items: [
      'Hardware › Your shop: type a part (like “r9 9950”) and a short list of matching parts opens, with typical prices in your currency and a button for each of your shops; a shop link still sets your own shop',
      'Handy Tools › Stopwatch & countdown: one above the other, half and half, with two new clocks in the theme’s colours — a chronograph with a sweeping hand for the stopwatch and a ring of lit segments for the countdown',
      'Gaming: bigger tabs with small pictures, in the theme’s style, and a bigger launcher row',
      'The chapter menu: dragging its edge works again in the app, its narrowest width always fits every chapter name and bubble (it follows your text size and font), it can grow wider on big screens, and a drag that ends over a chapter no longer opens it',
      '⚙ › Look › Fancy frames: a slider for how strong the frames show, instead of only on or off',
      'Handy Links › Link manager: “Remove imported” takes out every link that came in from your browsers’ bookmarks, keeping the links from before — and “Put back” brings them back',
      'Main: quiet pictures behind Things to do (a notepad, with ruled lines) and Events (a calendar page, with a dotted planner grid)'
    ] },
    { v: '0.7.11', date: '2026-12-15', title: 'Six new themes, a fuller Background & startup and profiles you choose', items: [
      'Six new themes, each with its own fonts, frame art, emblem, chapter-icon frame, scene behind the book, page-turn effect and sounds: Sakura (cherry blossom and moonlight — Dancing Script, Italiana, Nunito) and Mermaid (lagoon, pearl and coral — Sacramento, Josefin Sans) as soft, feminine themes; Tactical (olive drab and stencil — Stardos Stencil, Barlow); Nordic (oat, birch and sage, calm and neutral — DM Serif Display, Work Sans); Pirate (night sea and doubloons — Pirata One, Almendra); and Terminal (a phosphor-green screen — VT323, Share Tech Mono)',
      '⚙ › Background & startup: choose where the book opens (the closed cover, where you left off, or one chapter), a welcome chime, the theme’s scene on or off, your own picture behind the book with blur, how dark the background is, how often free games and sales are looked up, and quiet sounds while a game runs',
      '⚙ › Profiles: everything you change is saved in the profile in use — and for each part of the book (look, games and hours, gaming tools, calendar, notifications, Handy Links, tools, hardware, pages and layout) you choose Own or Shared',
      'Handy Links › Contents: drag sections to put them in order, drop a link card on a section to move it there, drag cards to arrange them, and double-click a section to rename it; 🗂 opens the Link manager',
      'Gaming › Suggested games: a list that could not be fetched is tried again after 5 minutes, instead of again and again'
    ] },
    { v: '0.7.10', date: '2026-12-15', title: 'A calendar grid, Suggested games and a Processes table you can arrange', items: [
      'Main › Calendar: a real grid with weekends shaded; today is marked in the theme’s accent colour, the day you pick in gold, so they never look alike',
      'Main › Events: click an event to open its full details — when, how long until it, reminder, where it came from, and your own notes; change the title, date or time there; ▴ Collapse closes it',
      'Gaming › This PC › Suggested games: a list made for you from what you play the most on this PC and the 5 genres you pick — AAA, mid-sized, indie and free-to-play, as you choose; best match, hidden gems or most played; games you already have are left out, and “Not for me” hides one',
      'PC Monitor › Processes: the window title has its own Description column, so the numbers sit next to the name; drag a heading to move a column, drag its edge to resize it (double-click the edge to reset); memory never wraps onto two lines'
    ] },
    { v: '0.7.9', date: '2026-12-15', title: 'Patch notes from the web, a new Autoclicker and a new Time page', items: [
      'Notifications: Clear all next to Mark all as read; when an app’s record has no patch notes, the book reads them online — Star Citizen from RSI Spectrum, games from Steam, or the maker’s own notes page',
      'Gaming › Free games: a button for each store (Steam, Epic Games Store, GOG…) with how many games each has',
      'Gaming Tools › Profit: total earned, total spent, net profit, per hour, per share and each share per hour — enter the time it took; Star Citizen and the other main games are back at the top of the game list',
      'Handy Tools › Autoclicker: remade — a live click pad, a mouse to pick the button, a graph of the clicks, quick-start presets, and new options: hold the button down, several spots in turn, random timing and spot, how long each click is held, and a start delay (the macro is gone)',
      'Handy Tools › Time: remade — the stopwatch (counts up, teal) and the countdown (counts down, warm) side by side, a focus / break cycle, the best lap marked, a world clock and “Time until” for dates',
      'AI: no more flicker when you pick an AI, its card stays open, and each one shows what it is best for, what is free and what the paid plan gives',
      'My files: the name column gets the room, the other columns shrink with the page, and the toolbar stays on one line'
    ] },
    { v: '0.7.8', date: '2026-12-15', title: 'Hell, blood and pearl themes, a four-part Handy Links and a power dial', items: [
      'Themes: Devil is now hell — orange fire, glowing lava cracks and a lava river, with burning Eater titles; Dracula is now blood — a blood moon, blood running down from the top and dripping Nosifer titles',
      'Themes: Space, Sci-fi and Fantasy are pearlescent — titles and buttons shimmer like pearl and opal, each with its own fonts (Syncopate, Jura, Cormorant Unicase)',
      'Handy Links: the platform tabs are now Favorites, My bookmarks, App links and Misc, each with its own contents; star any link, rate it 1–5, and sort by most used, best rated, recently opened, newest or A–Z',
      'Gaming Tools › Profit: Star Citizen, World of Warcraft, Diablo IV, Path of Exile 2 and Conan Exiles up front, each with what you did (mining, GDKP raid, the Pit, juiced maps, a Purge…) filling in the usual costs, cuts and split',
      'Gaming Tools › Wiki: add your own wiki links for any game, kept by game like in Handy Links',
      'Hardware › Recommended upgrade and Dream build: pick your shop (shops for your country, or paste a link from your own) and see prices in your own currency; small buys go inside the PC first, then the desk, headset and microphone, cables last',
      'PC Monitor: a fifth dial for power — CPU, GPU and the rest in watts, the total, and the energy used today; icons on the dials and the mode buttons',
      'Gaming: a slider next to Sort sets how big the game covers are'
    ] },
    { v: '0.7.7', date: '2026-12-15', title: 'A Link manager, and Import asks first', items: [
      'Handy Links › 🗂 Manage: a link manager with all your categories and links in one window — drag links (one or many) onto a category or up and down the list, drag categories into a new order, double-click to rename, tick several with Shift or Ctrl, Move to…, Delete, A–Z and Remove doubles; everything can be undone',
      'Handy Links › Import now asks first: move your bookmarks into the book’s system (your categories, the rest in “Needs attention”) — or keep them as they are, with your browser’s folders as sections'
    ] },
    { v: '0.7.6', date: '2026-12-15', title: 'A menu you can slide in every theme, a Report button and smarter bookmark imports', items: [
      'The menu’s width slider works in every theme (Cyber and Sci-fi hid it behind their cut corners) and keeps your width; slide it all the way in for icons only, and back out for the names',
      'Icons-only menu: a bigger seal and bigger chapter icons, easy to spot',
      'New Report button between the gear and Close book, for bug reports and feedback — for now it tells you it’s a work in progress',
      'The mouse wheel scrolls every list in the book again (the 3D pages kept it from Handy Links and others)',
      'Handy Links › Import: “Put them in my own categories” — each link goes into one of your categories, and links that fit none wait in a “Needs attention” section; links you already have are skipped even when saved a little differently (http/https, www, tracking codes)'
    ] },
    { v: '0.7.5', date: '2026-12-14', title: 'Themed search fields and a book that shuts all the way', items: [
      'Gaming Tools › Wiki and Map: the search and link fields are taller and in the book’s style — black on dark mode, light on light mode, a gold edge and a magnifier on search',
      'Close book: the book is mirrored, so its open cover swings over to the right, shuts all the way, then the closed book slides off to the tray'
    ] },
    { v: '0.7.4', date: '2026-12-14', title: 'HW Checker, and a new Close book', items: [
      'PC Monitor › HW Checker: MemTest86 / Windows\' memory test, Prime95, FurMark 2, OCCT, the OCCT power test, CrystalDiskInfo and CrystalDiskMark in one place — what each one checks, how long it takes, how to use it and how to read its result',
      'HW Checker: all optional — Install puts a tool on through Windows\' own installer (the makers\' own packages) only when you press it, Start opens it, Site goes to the maker; Windows\' own memory test needs no install',
      'Close book is now a half-closed book in the menu’s bottom right corner: it shuts the book and sends it to the tray. Your profile picture and the settings gear are big buttons on the same row, on the left'
    ] },
    { v: '0.7.3', date: '2026-12-14', title: 'Interactive map sites inside the book', items: [
      'Gaming Tools › Map: interactive map sites show right inside the book — Map Genie, TH.GL or any https map site, with its own filters, ticks and sign-in; back, reload and home on top',
      'Map: + Add map, and ready-made maps to add with one click (Conan Exiles first, from Map Genie, with a slide switch between The Exiled Lands and Isle of Siptah); switch each map between its interactive site and your own picture with pins',
      'Map: new maps find their own detailed map — type the game, press Find its map, and its Map Genie page opens in the book (or TH.GL, or a web search); every map you open there is kept for that game, with a switch (or a list) between them, and 📌 Keep this map works for any map site'
    ] },
    { v: '0.7.2', date: '2026-12-14', title: 'Processes, a stress test, a new seal and coloured chapter icons', items: [
      'Logo: a new seal — THE WINDOWS BOOK around the top, rings and stars; the standard theme has eight petals and rays around an open book, every other theme its own emblem inside the same seal',
      'Menu: each chapter\'s symbol has its own soft colour, blended with the theme (⚙ Look › Coloured chapter icons turns it off)',
      'PC Monitor: a new Processes part, like Task Manager — every program with its CPU, memory and disk use, sorted by any column, grouped by name, searchable, updating every 0.5, 1 or 2 seconds (or paused)',
      'Processes: End task, End process tree, set priority, open file location, search online, properties and copy name or path — from the buttons or a right-click; Windows\' vital processes and the book itself are protected',
      'PC Monitor: a new Stress test part — load the CPU, the FPU (AVX), the cache, the memory, a disk and the graphics card, on the threads you pick',
      'Stress test: every answer is checked, so a wrong one shows which thread made it; live temperature and load graphs, clock, power and throttling',
      'Stress test: stops by itself at your CPU or graphics temperature limit, after the time you set, or at the first error — and ends with a verdict',
      'AI: clicking an AI\'s icon always picks it and shows its card; clicking the one that\'s showing folds its card away'
    ] },
    { v: '0.7.1', date: '2026-12-14', title: 'Two local AIs, Writy and Mathy, and every title in the middle', items: [
      'Menu: the theme\'s own emblem is back above The Windows Book, changing with every theme; the Windows account picture and its card are gone',
      'AI: the icons are a little bigger, and you can add a second local AI of your own; only one + shows at a time',
      'Software: Word is now Writy and Excel is now Mathy',
      'Handy Links: a small Undo button under New link takes back the last change (up to 30 steps)',
      'PC Monitor: updates twice a second instead of about four times, so it stays lighter on the PC',
      'Boxes: every box title sits in the middle under its divider, whatever buttons are beside it',
      'Software › Screenshots: everything on the left page is centred, including the wait choice and the keybind line'
    ] },
    { v: '0.7.0', date: '2026-12-14', title: 'Themes that change everything, your Windows account and a lighter book', items: [
      'Themes: every theme now changes everything — its own corner pieces, dividers and emblem, chapter icons in its own frame, fonts, sounds, background, the shape of the pages, cover and buttons, and an effect while a page turns (a glitch in Cyberpunk, bats in Dracula, dust in Western, a warp in Space…)',
      'Themes: eight new ones — Dracula, Sci-fi, Space, Western, Fantasy, Modern, Medieval and Devil; Sapphire, Crimson and Ocean are gone (if you used one, the book moves you to Fantasy, Medieval or Modern)',
      'Themes: all the themes that were already in the book got the same makeover',
      'Themes: each theme has its own typical fonts, all bundled with the book; picking a theme in ⚙ Look switches to them',
      'Themes: detailed scenes behind the book — a wall of real fire for Devil, a steam pipe network for Cyberpunk, lit planets with rings, moons and a nebula for Space, a living planet and a space station for Sci-fi, a frontier town at sunset for Western, spells flying past an elven castle for Fantasy',
      'Themes: each theme\'s own frame around the window, the menu, the pages, the popups and the boxes in the book — a crown and fleurs-de-lis for Royal, circuits and hazard stripes for Cyberpunk, roses and lace for Rose, cherry blossoms for Blossom, dripping blood for Dracula, panels and lights for Sci-fi, planets and stars for Space, a sheriff\'s star, stitching and rope for Western, runes and a spell circle for Fantasy, a castle tower and battlements for Medieval, flames for Devil; the thin plain outlines are gone',
      'Themes: the genre themes draw a scene behind the book — a neon city, a synthwave sunset, a vampire castle, a starship horizon, planets, a desert, an elven castle, castle walls, hellfire; the plain colour themes stay plain',
      'Menu: the symbol inside each chapter icon has its own colour from the theme, so it stands out from its frame',
      'Menu: the button at the top right of the menu turns it into a narrow list of icons only, and back; a fine line now sits between the chapters and the list takes less room',
      'Look › Font: the fonts are bubbles like the themes, each showing WB in its own font, and every theme\'s fonts can be picked on their own',
      'Profiles: each profile now has a whole book of its own — games and hours, planner, notes, tools, every page — and Windows follows the profile: when you come back to it, the book sets Windows back to how that profile left it',
      'Backup: a snapshot of everything — every profile\'s own book and how Windows is set up; Restore the book and Windows puts both back by itself',
      'Every page: the title of each box sits in the middle of its bar; Main › Clock has the time converter on the left and the world clock all the way right',
      'Gaming › Free games: no trailers any more — four screenshots, the genre and the game\'s features, on the same tall cards as This PC, a little bigger',
      'Hardware › Dream build: drawn through the side panel like My PC and My rig, to scale',
      'AI: the AIs are a row of icons; click one and a small card folds out with what it can do and its sign-in and sign-out buttons',
      'The chapters in a new order: Main, PC Monitor, Gaming, Gaming Tools, Keybinds, Handy Tools, My files, Software, Hardware, AI, Handy Links, Settings, Advanced, Remote, Notifications, About (each chapter\'s number follows its place)',
      'Settings › Look: Fancy frames on or off — off gives the plain thin outlines back',
      'Gaming Tools › Profit: presets for 18 games (currency, usual costs and cuts), split equally, by shares, by percent or by time played, cuts off the top (org, guild, market tax), rounding, and Past splits with a running total',
      'Gaming Tools › Map: your own interactive map per game — a map picture (file or picture link), pins in coloured categories, show all / hide all, tick off what you collected (crossed out), hide collected, zoom and drag, and the map site\'s link to open',
      'Gaming Tools › Wiki: paste a page link from a game wiki (Fandom, starcitizen.tools, poe2wiki, bg3.wiki, minecraft.wiki and other MediaWiki sites) and read it in the book\'s own style, with search, contents, back and forward, and links that stay in the book',
      'Advanced › Performance: 9 more options — fullscreen optimizations off, optimizations for windowed games, game priority, foreground CPU time, precise timers, Windows core kept in RAM, SysMain off, no last-access time, no 8.3 names',
      'Advanced › Privacy & Ads: 16 more options — ads in File Explorer, account nags in Start, app tracking, language list, feedback surveys, inking and typing, online speech, cloud search, search history and highlights, Copilot, cloud clipboard, Edge tracking and shopping, CEIP, error reports and location',
      'Look › Font: the new Theme\'s own follows the theme; you can still pick a font of your own',
      'Your Windows account: the picture at the top of the menu is your Windows account picture — click it for your account card with your name, email, account type, PC, Windows version, when you signed in, OneDrive, and Lock, Switch user and Sign out that really do it',
      'Gaming: on the Steam, Epic and other store tabs, a game\'s playtime history now shows on the right page (for games in your Favorites)',
      'AI: the AI sites (ChatGPT, Copilot, Claude, Gemini, Grok and your local AI) show in the book\'s black, purple and gold — still the real site, with your account, history, pictures and voice; Book colours in the bar turns it off',
      'Hardware › My PC: the 3D view is gone — your PC is now drawn through its side panel in the same style as My rig, to scale and mirrored like you see it, with the case, motherboard, cooler, memory, graphics card, drives, power supply, fans and the way the air goes; point at a part for its specs, zoom with the scroll wheel or + / −',
      'Lighter: PC Monitor reads and draws about 4 times a second, only while it is open, and stands still in between — before, its dials and bars were always moving',
      'Lighter: Notifications › Messages draws new messages at most once a minute while you look at it (the menu badge and pop-ups still come at once) and no longer blinks',
      'Lighter: the pulsing lights (live dots, running games, remote sessions, the recording button) redraw 25 times a second instead of 60',
      'Lighter: the Timer draws its digits only while the stopwatch or countdown runs',
      'Lighter: in the tray, the AI site and the router page stop drawing too, and an AI site left in the tray for 5 minutes is closed (it opens again where you were)',
      'Lighter: Gaming covers are kept as small copies on disk — the same size on screen, about half the memory',
      'Timings: every repeating check in the book now runs at a pace that fits what it shows — the weather once an hour, game details and the sale countdown every 5 minutes, reminders and the game-running check once a minute, the message check every 10 s, the tray every minute; free games, drivers and the book\'s own update check run when you open their page'
    ] },
    { v: '0.6.19', date: '2026-12-14', title: 'Video editing, a recorder that hears each sound apart and your own devices', items: [
      'Software › Video editing (was Video cutter): join several parts with transitions (fade, dissolve, wipes, slides, circle, pixelize, zoom…), the same looks and colour sliders as Photo edit, speed, turn / mirror / flip, fade in / out, sound volume, text on the video, and save as MP4, MKV, MOV, WebM or GIF in the size you want',
      'Recorder: game sound, voice chat (Discord, TeamSpeak, Teams…) and your microphone each have their own switch and volume — the game sound can leave out the voice chat even when both play on the same speakers',
      'Recorder: your webcam in a corner of the video (pick the camera, corner and size), and the sounds mixed together or each on its own track for editing later',
      'Recorder: choose the file format — MP4, MKV, MOV or WebM',
      'Handy Links: Import bookmarks — brings in the bookmarks from Chrome, Edge, Brave, Opera or Vivaldi (or a bookmarks file exported from Firefox), sorted into the right sections with their names and links',
      'Hardware › Drivers: a new "Plugged in" list of what Windows finds on your PC — keyboard, mouse, wireless receiver, headset, microphone, webcam, controller, sound card and lighting — each with its driver, the maker\'s app (G HUB, Synapse, iCUE, NGENUITY, Armoury Crate, Realtek Audio Console, Xbox Accessories…) or a search for that exact model',
      'Keybinds: the keyboard drawing follows the keyboard plugged into your PC — its size and its macro keys (G1–G5 on a G815…), with Look it up to see it online',
      'Handy Tools: the Timer tab moved here from Gaming Tools',
      'Gaming › This PC: Epic Games and Battle.net games show their real cover art instead of a logo',
      'Fixed: Calendar events and reminders were forgotten after an update',
      'Fixed: the chapter menu could no longer be dragged wider or narrower',
      'Fixed: PC Monitor › Health flickered when you clicked the errors',
      'Fixed: the profile picture in Settings › Profile was stretched into an oval — it is round again'
    ] },
    { v: '0.6.18', date: '2026-12-13', title: 'Several platforms per link, a wider menu and a lighter book', items: [
      'Handy Links › + New link: pick one or more platforms (Windows, macOS, Linux, Android, iOS, Xbox, Raspberry Pi, Web) — or All',
      'Chapter menu: a gold grip on its right edge — drag it to make the menu wider or narrower (double-click: normal width, arrow keys work too); numbers on the menu are never cut off any more, long names end in …',
      'Lighter: the book uses much less CPU and graphics time — the gold shine on buttons runs only when the mouse comes over them, the menu numbers glow a few times and stop, and every animation (and the Hardware 3D view) waits while a game or another program has the focus',
      'Lighter: in the tray or minimised, the book gives memory back to Windows and stops drawing (reminders, game hours and checks keep running)',
      'Safer: the book’s page can never use the camera, microphone, location or other device permissions, browser keys (F5 reload, Ctrl+F, Ctrl+P…) are off, and links that open a new window always go to your normal browser',
      'Fixed: the Network router page kept checking its position 7 times a second after you left it',
      'Fixed: Software › Excel squeezed the other columns thin when some columns were made wider — they keep their width now and the sheet scrolls sideways'
    ] },
    { v: '0.6.17', date: '2026-12-13', title: 'Software of its own, Handy Links, game updates and patch notes', items: [
      'Software: a new chapter of the book’s own programs — Recorder and Video cutter (moved here from Handy Tools), Coding, Photo edit, Screenshots, PDF reader, Word and Excel; ⤢ Full page spreads a tool over both pages',
      'Software › Coding: a code editor with tabs, line numbers, colours for 25 languages, find & replace (case, whole word, regular expressions), go to line, comment lines, indent and word wrap; keeps each file’s encoding and line endings',
      'Software › Photo edit: looks (Golden, Royal, Noir, Vintage…), light, colour and effects (vignette, blur, sharpen, grain), crop with fixed shapes, rotate, flip, resize, brush, lines, arrows, boxes, circles, text and a colour picker; undo / redo; saves PNG, JPG or WebP',
      'Software › Screenshots: an area, one screen or all screens, with a wait if you want; saved as PNG and copied to the clipboard, with a history (copy, edit, save as, delete); Set keybind opens Keybinds ready to set one that works anywhere',
      'Software › PDF reader: read PDFs (pages, zoom, search, contents) and fill in PDF forms — Save keeps what you typed in the PDF; print or print to PDF',
      'Software › Word and Excel: write documents and spreadsheets in the book — fonts, headings, lists, tables, pictures; formulas (SUM, IF, VLOOKUP, SUMIF… 50+), number formats and sheets — opened and saved as .docx and .xlsx (and .html, .txt, .csv)',
      'Handy Links: the old Software links are now their own chapter, with + New link — a small window for name, platform, link and notes',
      'Gaming: new Updates tab — every installed game with an update waiting, Update on each and Update all at the bottom (Steam checks and downloads through its own app); and a Patch notes tab with each game’s patch notes',
      'Gaming: ▶ on every game box starts it straight from the book',
      'Notifications: Updates only lists apps installed on this PC (no removed apps, no games), with Update all; a new Patch notes tab shows the notes of each app update; Mark as read on every message, update and note',
      'Handy Tools › Currency: right-click a currency to pin it to the top or unpin it'
    ] },
    { v: '0.6.16', date: '2026-12-13', title: 'Game folders, free game details and colourful calendar marks', items: [
      'Gaming › This PC: Game folders on each launcher tab — add the folders where a launcher keeps games the book didn’t find (another drive, a moved library); Steam, Epic, GOG and Battle.net games are recognised by their own files',
      'Gaming › This PC: a sort menu for each launcher (A–Z, Z–A, most played, recently played, favorites first) and right-click a game for Play / Add to Favorites',
      'Gaming › This PC: no more doubles — a Steam library Windows lists twice (k:\\steam and K:\\Steam) is read once, and Favorites added twice are joined into one with all their hours',
      'Gaming › Free games: Get it in the Steam app opens that game’s own page in Steam (found by name, also for keys from other sites, with Get the key and how to activate it); Epic and Microsoft Store open the game’s page in their app',
      'Gaming › Free games: click a game for its genre, Steam review score, Metacritic, a trailer that plays in the book and screenshots you can open big; titles lose tags like “(Steam) Key”',
      'Main › Calendar: bigger marks, one per event in its own colour (up to four, then +N), and the same colour by each event in the list'
    ] },
    { v: '0.6.15', date: '2026-12-13', title: 'Game launchers, sale reminders and a world clock', items: [
      'Gaming › This PC: tabs under the totals — Favorites first (your games), then Steam, Epic Games Store, Battle.net, GOG Galaxy and Legacy Games with every game each has installed; Play starts it through its launcher, Add to Favorites counts its hours',
      'Gaming › Major sales: Add to my calendar — the sale shows in Main › Events with a reminder (when it starts up to 1 week before) and an alarm sound; alarm sound, on/off and volume in the gear › Look',
      'Gaming › Free games: Get it opens the game in the store’s own app when it is on this PC (Steam, Epic Games Launcher, Microsoft Store, Battle.net), and How to get it says what to press there',
      'Main: a world clock left of the UTC/GMT box — pick one of 80+ big cities and see its time now and how far ahead or behind you it is',
      'Hardware › Drivers: Locate software — when the book doesn’t see a maker’s app (like HyperX NGENUITY), choose its .exe; the book remembers it, reads its version and can open it'
    ] },
    { v: '0.6.14', date: '2026-12-13', title: 'Drivers, Properties and mounting ISO files', items: [
      'Hardware: new Drivers tab next to My rig — every part of your PC and desk with the driver it uses and the maker’s own software; NVIDIA’s newest GeForce driver, Windows Update’s newer drivers (install in one click) and software updates; the Hardware button counts new driver updates and the book pops up a note',
      'My files: Properties works — the book’s own window in your theme: type, opens with, size and size on disk, dates, Read-only and Hidden, Unblock; program details and where a shortcut points; drives with a used/free ring, rename, Disk Cleanup, Check for errors and Eject',
      'My files: mount ISO, IMG, VHD and VHDX files as a drive — double-click an ISO or right-click › Mount as a drive; eject it from the folder tree',
      'Free games: only the big PC stores now — Steam, Epic Games Store, GOG, EA app, Battle.net, Ubisoft Connect and Microsoft Store (no itch.io, Android or consoles)'
    ] },
    { v: '0.6.13', date: '2026-12-13', title: 'Free games and major sales', items: [
      'Gaming: new Free games tab — games you can get for free right now on Steam, Epic, GOG, itch.io and more, marked free to keep or free to play, with picture, normal price, until when and how to get it (list by GamerPower.com)',
      'Gaming: new Major sales tab — when the next big sales start on Steam, Epic, GOG, Humble, Ubisoft and EA, with a countdown; confirmed dates from the stores, expected ones marked; new dates arrive by themselves',
      'The Gaming button counts new free games and sales that just started, like Notifications, and the book pops up a note',
      'Chapter list: the open chapter now stands out in its own colour, and the hover colour matches every theme (gold for Royal, cyan for Cyberpunk, copper for Gunmetal…)'
    ] },
    { v: '0.6.12', date: '2026-12-13', title: 'My files, Windows settings in your backup', items: [
      'New chapter X · My files — the book’s own file explorer: tabs, a folder tree that opens down to where you are, your folders, pinned Quick access, every drive and Network; details, icons and large icons with thumbnails; search; preview; copy, move, rename, delete to the Recycle Bin, drag and drop, ZIP; right-click for more',
      'Backup: Export now also saves your Windows settings (Advanced switches and Settings choices); import it on a new Windows, press Yes, do it all and the book makes a restore point and puts them all back, then offers the restart they need',
      'My rig: Build my own desk — straight, L with the wing left or right, or U-shaped, with your own sizes, height and standing; drawn to scale',
      'My PC: more than one set of memory with how many sticks each; fan and stick counts show when the PC is locked; the count boxes follow light and dark; Upload pictures is gone for now',
      'Dream build: add parts inside the PC and gear for the desk, with how many, the same way as My PC',
      'Recommended upgrade: Your PC now lists everything you set in My PC and the AI is asked to make every suggestion fit your case, board, power supply and cooler',
      'PC Monitor updates twice a second; Autoclicker counts clicks this session and in total; Armoury picks classes, roles and levels from a list for your game',
      'Keybinds use the keyboard you chose in My rig (size and layout); chapter names light up in your theme’s colour; the gear window can be moved and resized and its profile button switches profiles',
      'Calendar: click the month to jump to any year, month and day; History for events and for things to do'
    ] },
    { v: '0.6.11', date: '2026-12-13', title: 'Pictures on your PC, your desk drawn to scale', items: [
      'My PC: Upload pictures — 2 to 5 pictures of your PC; drag four corners onto the case and the 3D model wears them, straightened (Open side panel still shows the parts)',
      'My PC: ask an AI which case, cooler, fans and power supply your pictures show, paste its answer back, and the book fills in those parts',
      'My rig: the right page draws your desk to scale — real screen sizes, desk type, chair, gear and PC — and checks it: a screen below its best refresh rate or resolution gets a button that fixes it (goes back in 15 s unless you keep it), how far to sit, whether it all fits the desk, tips for your chair',
      'Hardware: Lock / Unlock and Upload pictures sit at the bottom left; the parts database line moved to the right'
    ] },
    { v: '0.6.10', date: '2026-12-12', title: 'My rig, lock your PC, parts inside the PC', items: [
      'Hardware: new My rig tab next to My PC — your screens, keyboard, mouse, desk, chair, headset, speakers, webcam and more, with what it is worth and Ask an AI to make it better',
      'Chairs: gaming, office, ergonomic and recliners; desks: gaming, office, L-shaped and standing — pick a type, a real model or just “any make”',
      'My PC: only the parts in the PC now; Add a part finds sound cards, network cards, capture cards, drives, memory and more, and puts each next to its own kind',
      'My PC and My rig: Lock button — the search boxes go away and your picks look like the scanned parts; Unlock to add more later',
      'Fixed: the Other parts search showed its results out of sight; searching a type (“sound card”) finds every one; Dream build has a desk too'
    ] },
    { v: '0.6.9', date: '2026-12-12', title: 'Lighter on memory, AI questions inside the book', items: [
      'Much less memory: the AI chapter keeps only the AI you are looking at (each one is a whole web page of ~200 MB), and closes it 20 seconds after you leave the chapter',
      'Hardware: the 3D view gives its graphics memory back when you leave, and draws 30 pictures a second instead of 60',
      'Hardware: the parts lists are let go a minute after you leave the chapter',
      'Hardware, Ask an AI: opens the AI inside the book’s AI chapter with your question typed in, instead of a separate window'
    ] },
    { v: '0.6.8', date: '2026-12-12', title: 'Dream desk, AI logos, local prices and fixes', items: [
      'Fixed: after opening a chapter a few times, one click could do things two or three times (Ask ChatGPT opened three windows, a search list opened and closed again at once)',
      'Hardware, My PC: the search lists scroll with the mouse wheel, keep their place, and come into view when opened (fans, mouse, other parts)',
      'Hardware, Dream build: new “At the desk” group — monitor, second monitor, keyboard, mouse, headset, speakers, webcam, chair and anything else (search or type it)',
      'Hardware, Ask an AI: uses the town you set for the weather on the Main page — prices in your own currency (today’s exchange rate) and shops in your country',
      'AI: each AI shows its own logo; your local AI can have a logo you choose'
    ] },
    { v: '0.6.7', date: '2026-12-12', title: 'Your fans, monitors, other parts and your own local AI', items: [
      'AI: add a sixth AI of your own — a local AI on your PC or home network (Open WebUI, LM Studio, Jan, ComfyUI…): its address shows it in the book, its program starts with Start',
      'My PC: the case is now chosen in the parts list, like the cooler and power supply',
      'My PC: front, top and rear case fans — search the fan you have (120, 140, 200 mm…) and how many; the 3D view uses their real size',
      'My PC: “Other parts” — add anything from the parts database (headset, webcam, chair, an extra drive…) or just type it',
      'My PC: new box for monitors, keyboard and mouse — the screens Windows sees are matched to their exact model',
      '3D: the rear fan sits beside the motherboard’s ports behind its own opening with a grille, and the top has a mesh vent over the radiator or top fans',
      '3D: a detailed I/O shield with your motherboard’s ports (USB, USB-C, network, audio, video, Wi-Fi antennas)',
      '3D: the radiator moved towards the glass; its hoses go to the front end and no longer pass through the fans',
      '3D: the graphics card’s power cable comes up through a grommet in the shroud; memory and the first NVMe drive no longer overlap the graphics card (the board is the real ATX size, 305 × 244 mm)',
      'Parts database: adds case fans, monitors, keyboards, mice and other parts (downloaded again once for this update)'
    ] },
    { v: '0.6.6', date: '2026-12-12', title: 'Hardware in realistic 3D, AI upgrades and small buys', items: [
      'Hardware 3D view: reflections, soft shadows, spinning fans with real blades, heatsink fins and heat pipes, memory heat spreaders, the graphics card’s name on its shroud, cables and a power supply label',
      'Water coolers (AIO): pump with a light ring, hoses and the radiator with its fans — on top of the case when it fits, else at the front',
      'My PC: choose your CPU cooler and power supply from a searchable list (Windows does not report them) — the 3D view, upgrade advice and AI questions use them',
      'Recommended upgrade: new use “AI (run models on your PC)” — puts video memory first',
      'Recommended upgrade: checks that your power supply is big enough for a new graphics card, and adds one when it is not',
      'Recommended upgrade: small buys for every use and budget from $5 — cables, cleaning, comfort and network gear, with a shop search',
      'Recommended upgrade: picks the set of upgrades that gives the most for your budget'
    ] },
    { v: '0.6.5', date: '2026-12-12', title: 'New chapter VIII: Hardware', items: [
      'New chapter VIII · Hardware, between Software and Advanced (the chapters after it moved up one number)',
      'My PC: every part Windows reports, in a 3D case you can turn, zoom and open — point at a part for its name and main specs',
      'My PC: search for your own case — the 3D view uses its real size, side panel and colour',
      'Recommended upgrade: pick what the PC is for and a budget from $5 to $9000 — the book finds the upgrades with the most gain for the money, with free tips first and a personal note',
      'Recommended upgrade: Ask ChatGPT, Claude, Copilot or Grok — your PC, use and budget are typed in for you',
      'Dream build: a searchable list for every part, checked to fit together (socket, memory type, case size, cooler height, power), shown in 3D',
      'Parts come from BuildCores OpenDB, a public parts database that adds new parts by itself — the book fetches it once a month (Update now for at once)',
      'Prices are estimates (the database has none) — Prices ↗ opens a shop search for today’s price'
    ] },
    { v: '0.6.4', date: '2026-12-12', title: 'Keybinds that open apps, Grok, and a smarter Armoury', items: [
      'Fixed: Keybinds › Click to set keys did not catch the keys you pressed — it now catches them every time, also keys the book already uses',
      'Keybinds can open an app or a file: pick from your most used apps, every app in the Start menu, a game from Gaming, or Custom to choose any file',
      'AI: Grok is the fifth AI, with sign in and sign out like the others',
      'Armoury: the Game field lists your games from Gaming, or choose a game on a disk, or type a name',
      'Armoury: every loadout line has a slot list (from WoW, Diablo, Star Citizen and Path of Exile 2) with Custom to type your own; new Pets & companions and Other gear sections',
      'Search the book: black with white text in dark mode, white with black text in light mode',
      'New CHANGELOG.md next to the README with every version from the first'
    ] },
    { v: '0.6.3', date: '2026-12-12', title: 'Game stats tab, Search the book and a Guide', items: [
      'Gaming has a new Game stats tab: everything each game keeps about you, read from its files on this PC and its servers, and checked again a minute after you close the game',
      'Star Citizen: active days, sessions, crashes, contracts by name, places and quantum destinations, ships owned and called, your setup, on-foot kills and deaths where the game logs them, and your RSI citizen record',
      'Hours found in a game’s own logs (or Steam, for Steam games added as a program) count as playtime from before the book',
      'Main: Search the book finds any chapter, setting, tweak or tool and opens it',
      'Main: the Guide button explains how the book works, with tips for every chapter'
    ] },
    { v: '0.6.2', date: '2026-12-12', title: 'Game stats, app icons and two neon themes', items: [
      'Gaming › Stats now shows the stats each game keeps on your PC, found by itself when you add a game: Steam achievements and counters, Star Citizen kills, ship losses, K/D, missions, aUEC and ships flown, and your WoW characters',
      'The Gaming page no longer flickers when it refreshes or when you pick a game; covers stay put',
      'Every program has its icon in Personalisation › Other system tray icons, Startup apps and Installed apps',
      'Windows Security: one switch turns all protection on or off — virus protection, firewall and SmartScreen',
      'New themes: Cyberpunk (black, neon yellow & cyan) replaces Obsidian, Synthwave ’84 (purple, hot pink & cyan) replaces Walnut',
      'New fonts built into the book: Sci-fi (Oxanium Bold + Exo 2), Cyberpunk (Orbitron + Rajdhani) and Synthwave ’84 (Audiowide + Saira)',
      'Each profile badge shows that profile’s own theme colours',
      'The Settings window is bigger'
    ] },
    { v: '0.6.1', date: '2026-12-12', title: 'Backups, new themes and text size', items: [
      '⚙ Settings › Backup: export the whole book to one file and import it again, e.g. after a new Windows',
      'Three new themes: Gunmetal (steel & copper), Blossom (lilac & pearl pink) and Walnut (warm brown & brass)',
      'Size is now UI Scale, and the new Text Scale makes only the text bigger or smaller (10–200 %)',
      'Notification sound: a soft chime for new messages, patch notes and book updates, with its own on/off and volume',
      'New versions are shown inside the book; a Windows notification only if you turn it on in ⚙ Settings › Background & startup',
      'About: the “Update from an installer” box is gone — updates come from GitHub by themselves'
    ] },
    { v: '0.6.0', date: '2026-12-12', title: 'First public release', items: [
      'The Windows Book is now on GitHub: github.com/Hawkzie313/The-Windows-Book',
      'New versions arrive by themselves: About shows “New” and Update now installs them',
      'Checked from cover to cover: security, every chapter and tab, and every screen size'
    ] },
    { v: '0.5.21', date: '2026-12-12', title: 'Check for updates works', items: [
      'About → Check for updates now looks for new versions on GitHub',
      'When a new version is out, About shows “New” and Update now installs it'
    ] },
    { v: '0.5.20', date: '2026-12-12', title: 'Donation button fixed', items: [
      'Donation button fixed'
    ] },
    { v: '0.5.19', date: '2026-12-12', title: 'Badges in the right place', items: [
      'Fixed: the number of unread notifications and patch notes showed on Keybinds instead of Notifications, and the “New” update mark showed on Notifications instead of About (they moved down one when Keybinds was added)'
    ] },
    { v: '0.5.18', date: '2026-12-12', title: 'Real RAM temperatures', items: [
      'PC Monitor › All sensors: a folded RAM stick now shows its own temperature, not its “Critical High Limit” setting',
      'Fixed: the Memory tab could show a stick’s limit settings (like 85 °C) as stick temperatures. Limits still show when a part is opened'
    ] },
    { v: '0.5.17', date: '2026-12-12', title: 'Sensors fold up', items: [
      'PC Monitor › All sensors: each part (CPU, board, RAM, GPU, drives…) now folds up. Folded, it shows just its main temperature — CPU package, GPU core, drive temperature and so on — with lowest and highest',
      'Click a part’s name to open it and see every reading; “Expand all” / “Collapse all” does them all at once. What you opened is remembered'
    ] },
    { v: '0.5.16', date: '2026-12-12', title: 'UTC/GMT converter', items: [
      'Main: the city list is replaced by a small box in the top-right corner of the clock — pick UTC or GMT and a time (every 15 minutes), and it shows what that is in your own time, including “next day” / “day before”. Summer time is taken into account and your choice is remembered'
    ] },
    { v: '0.5.15', date: '2026-12-11', title: 'World time', items: [
      'Main: above the digital clock there is now a list of time zones — each shows its UTC/GMT offset, the time there and a city (70 cities, sorted by offset)',
      'Pick one and the clock shows the time in that city, with the day and how many hours ahead of or behind you it is. Summer time is taken into account, and your choice is remembered'
    ] },
    { v: '0.5.14', date: '2026-12-11', title: 'Size slider', items: [
      'The book no longer zooms itself to fit the window — it is laid out as before, and fits every screen from 720p to 8K and ultrawide on its own',
      'Settings › Look › Size is now a slider from 10 % up to 200 %. Ctrl + 0 puts it back to 100 % from anywhere; Ctrl + and Ctrl − step it by 10 %',
      'On short windows (720p) the chapter pages scroll instead of squeezing their boxes flat',
      'Fixed: the Keybinds view buttons ran past the edge on small windows'
    ] },
    { v: '0.5.13', date: '2026-12-11', title: 'Fits every screen', items: [
      'The whole book now scales with its window — from a 720p laptop to 1080p, 1440p, 4K, 6K and 8K, and on ultrawide screens (3440 × 1440, 5120 × 2160). It looks the same on all of them, whatever Windows’ own scaling is',
      'The Size setting on the Profile page (90–125 %) still works, on top of that',
      'The window can now be made smaller (it zooms out to fit), so it also fits a 720p screen with 125 % scaling',
      'Fixed: on short windows the AI chapter’s list ran off the bottom of the page — it now scrolls',
      'Fixed: the numbers in the Gaming Tools comparison bars sat slightly too low'
    ] },
    { v: '0.5.12', date: '2026-12-11', title: 'Keyboard keeps its shape', items: [
      'Keybinds: the drawn keyboard now grows in height with its width — keys stay square on a big full-screen window instead of looking stretched'
    ] },
    { v: '0.5.11', date: '2026-12-11', title: 'Built-in sensors, keyboard sizes and layouts', items: [
      'PC Monitor: extra sensors are built in — no LibreHardwareMonitor or HWMonitor needed. Press “Turn on” once: the book installs the PawnIO sensor driver and its own small sensor reader (one admin prompt), and from then on it starts by itself whenever PC Monitor is open',
      'New “All sensors” tab: every temperature, fan, voltage, power, clock and load reading on the PC — CPU cores, motherboard, each RAM stick, graphics card, drives — with now, lowest and highest, like HWMonitor',
      'Keybinds: choose your keyboard size — 100% (with number pad), 80% TKL, 75%, 65% or 60%. Keys a small keyboard reaches with Fn are still listed',
      'Keybinds: choose your layout — ANSI US, ISO UK, Nordic (Norwegian, Swedish / Finnish, Danish), German QWERTZ or French AZERTY. Keys show what is printed on them (Ø, Æ, Å, ß, é …) and the book guesses your layout from Windows',
      'Number-pad keys and the ISO key next to Shift can now be checked, and number-pad keys can be used for your own keybinds'
    ] },
    { v: '0.5.10', date: '2026-12-11', title: 'Game keybinds', items: [
      'Keybinds: “+ Add game or app” — choose a game’s main folder and the book finds its keybind files and adds a tab for it',
      'Each game tab shows every key the game uses and what it does, on a keyboard view (per Ctrl / Alt / Shift) and as a searchable list grouped like in the game, with mouse, controller and joystick / HOTAS bindings listed apart',
      'Clashes: keys the game uses that Windows, an overlay (NVIDIA, Steam, Discord …), another app or your own book keybinds also grab — and the keys that are still free',
      'Star Citizen: your own changes (actionmaps.xml) on top of the game’s defaults, read straight out of Data.p4k with the game’s own action names — LIVE, PTU and EPTU each get their own list',
      'Also reads Unreal Engine games (Input.ini), older Unreal games (Killing Floor 2, Borderlands, Rocket League), Counter-Strike 2 and other Source games, Minecraft, World of Warcraft and Elite Dangerous (your own controls and the game’s preset)',
      '“Read again” after you change keys in a game. The book only reads these files — it never changes a game'
    ] },
    { v: '0.5.9', date: '2026-12-11', title: 'Keybinds chapter', items: [
      'New chapter XI · Keybinds: every shortcut key on your PC — Windows’ own, your apps’ (read from PowerToys, OBS and ShareX settings, otherwise the known defaults of apps you have installed), keys set on Start-menu and desktop icons, and the book’s own',
      'A live check of 887 key combinations shows which are held right now — and which are free. Windows does not say which program holds a key, so unknown ones are marked “a program running now”',
      'A keyboard view per Ctrl / Alt / Shift / Win combination, a searchable full list and a list of free keys',
      'Your own keybinds for the book: show / hide the book, open any chapter or Handy Tool, start the OCR translator, the recorder or the autoclicker — they work anywhere, also in games and while the book is in the tray',
      'Profile page: a shortcut to the Keybinds chapter next to the tray icon setting (Notifications is now chapter XII, About XIII)',
      'Fixed: minimise, maximise and close stopped working after the AI chapter (or the router login) had been opened. Showing the book from the tray was hit by the same bug'
    ] },
    { v: '0.5.8', date: '2026-12-11', title: 'AI sign-in fixes', items: [
      'Fixed: the Google (and other) sign-in window stayed open as a blank “Sign In - Google Accounts” box after signing in to Claude or the others — it now closes by itself',
      'Each AI now shows “✓ signed in” and a Sign out button once you are signed in, instead of always saying Sign in. Sign out signs you out of just that one (“Sign out of all” is still there)',
      'Fixed: Gemini’s Sign in seemed to do nothing when Google was already signed in — it now shows Google’s account chooser',
    ] },
    { v: '0.5.7', date: '2026-12-10', title: 'Tray shortcut and startup apps', items: [
      'Double-click the tray icon to jump straight to a page or tool — calculator, OCR translator, autoclicker, any chapter… Pick it in your profile (Profiles → Tray icon shortcut). Each profile has its own; a single click still just shows the book',
      'Advanced → new Startup group: Startup apps — turn programs that start with Windows on or off, the same switches as Task Manager, with search and On / Off filters',
      'Startup apps now include Store apps (Teams, Terminal, Phone Link…) and show each program’s real name and publisher, like Task Manager — also in Settings → Startup',
      'Fixed: the OCR translator’s and autoclicker’s Start button text was squashed and off-centre when the window was small',
    ] },
    { v: '0.5.6', date: '2026-12-10', title: 'Security, firewall, router & devices', items: [
      'Settings → new Security group. Windows Security: what Defender does with found viruses, malware and worms (per danger level), threats found with Allow / Restore, quick scan, SmartScreen on or off, and Core isolation (memory integrity, kernel stack protection, LSA protection, driver blocklist)',
      'Settings → Firewall: every network profile on or off (or all at once), let a program through, or open a port or port range (TCP, UDP or both) — your own rules are listed and can be turned off or removed',
      'Settings → BitLocker: turn drive encryption on or off per drive. The recovery key is saved to a file you choose first',
      'Settings → PC → Virtual memory: page file size — automatic, 10 GB, 50 GB, 100 GB or your own, on the drive you pick',
      'Settings → Windows → Windows features (turn optional features on or off) and Right-click menu (add installed programs such as Terminal, VS Code or Notepad++, or your own program, to the right-click menu of files, folders and folder backgrounds)',
      'Advanced → new Network group: Router & devices. Finds your router, lists every device on your network with its name, maker and kind (you can rename them), port forwarding over UPnP, and the router’s own page inside the book with a login saved once (encrypted)',
      'Advanced → Performance: “Speed up startup” now removes both of Windows’ waits before startup apps open',
      'Every Settings and Advanced item now shows whether it works on Windows Home + Pro or needs Pro, and Settings shows which Windows you have',
      'OCR translator: reads 10 languages at once — English, Chinese, Spanish, Russian, Portuguese, German, French, Japanese, Korean and Turkish — and picks the right one per line',
    ] },
    { v: '0.5.5', date: '2026-12-10', title: 'Fewer antivirus false alarms', items: [
      'Admin and PowerShell actions now start PowerShell in a plain, readable way — no encoded commands, no execution-policy bypass and no hidden relaunch. That pattern is what malware uses, so Windows Defender’s AI scanner could flag the book (“Wacapew.A!ml”) even though it is safe',
      'The installer now carries Microsoft’s own WebView2 setup instead of downloading it during install',
      'Admin actions now also stop safely if their script was changed on disk before it ran (this check used to cover only normal actions)',
    ] },
    { v: '0.5.4', date: '2026-12-10', title: 'Health, Explorer prompt, game folders, Choco Cooky font', items: [
      'Fixed: Reliability history (and Windows Memory Diagnostic) said “requires elevation” instead of asking — Windows’ admin prompt now shows',
      'PC Monitor → Health: “Show in Event Viewer” opens Event Viewer filtered to just those events — hardware errors, unexpected shutdowns, blue screens or memory test results',
      'Blue screens and Memory now have the Event Viewer button too',
      'Advanced: tweaks that need Explorer restarted (like removing Bing web results) now ask “Restart Explorer now?” — or tell you how to do it later. Sign-out and restart tweaks ask the same way',
      'Gaming: add a game by choosing its main folder — the book finds the game’s program inside by itself',
      'Gaming: size on disk now counts the whole game folder, not only the folder the .exe is in (also for games you already added); “Change” picks another folder',
      'Settings → Font: new Choco Cooky choice (uses Samsung’s Choco Cooky if it is installed, otherwise Windows’ Segoe Print)',
      'Fixed: a build could finish without its installer being filed in builds\\'
    ] },
    { v: '0.5.3', date: '2026-12-10', title: 'AI inside the book', items: [
      'Chapter X · AI: the AI you pick now shows right inside the book, on the right page — type there and the answer comes there',
      'Left page: the four AIs with a Sign in button each, what they can make, and the files you saved from them',
      'Back, reload, new chat and “Pop out” (its own window) above the AI'
    ] },
    { v: '0.5.2', date: '2026-12-10', title: 'AI windows fix', items: [
      'Fixed: an AI window (ChatGPT, Copilot, Claude, Gemini) could open blank and stay empty'
    ] },
    { v: '0.5.1', date: '2026-12-10', title: 'AI chapter', items: [
      'New chapter X · AI: ChatGPT, Copilot, Claude and Gemini, each on its own website in a window of the book (Notifications and About are now XI and XII)',
      'Free without signing in, or sign in inside its window to use a paid plan you already have — the book never sees your password',
      'Chat with any of them; make pictures (ChatGPT, Copilot, Gemini), music (Gemini) and video (ChatGPT and Gemini, mostly on paid plans)',
      'Ask box: type once, pick an AI and it opens a new chat with your question in it',
      'Pictures, music and videos you download from them are saved in Downloads\The Windows Book AI and listed in the chapter',
      'The sites keep their sign-ins in their own profile, apart from the book, and can’t use the book’s commands; “Sign out of all four” clears them',
      'Builds now leave out CPU threads that report hardware errors (scripts/cpu-mask.txt)'
    ] },
    { v: '0.5.0', date: '2026-12-10', title: 'Remote, screen recorder, game stats & couch gaming', items: [
      'New chapter IX · Remote: connect two PCs that have the book — choose which is the host and which is the client, and control the host’s mouse and keyboard from the other PC (Notifications and About are now X and XI)',
      'Pairing uses a 6-digit code shown on the host; after that the PCs know each other. Everything is encrypted, nothing goes through outside servers, and it is off until you turn on “Allow connections”',
      'Picture made on the graphics card (NVIDIA / AMD, or the processor), with sound, a choice of screen, quality and frame rate, and Wake-on-LAN for saved PCs',
      'Couch gaming: on the Gaming page, choose a paired PC above your games, press a game and Play — it starts on the main PC and streams to this one in full screen, with sound and your controller (a virtual Xbox controller; the host needs the free ViGEmBus driver)',
      'Optional: the main PC switches to the TV’s resolution while you play, and back afterwards',
      'Handy Tools → Recorder (next to the video cutter): record a screen with or without the PC’s sound, choose quality, frame rate and folder; Scroll Lock starts and stops it (Ctrl+Alt+F9 if another program has Scroll Lock)',
      'The video cutter lists your recordings — open one and cut it straight away',
      'Gaming: click a game to see its stats — this week, last 30 days, a day-by-day chart, weekday and time of day, sessions, streaks, rank and size on disk',
      'About → Security check knows about the Remote port when you have turned it on'
    ] },
    { v: '0.4.14', date: '2026-12-10', title: 'Tray profiles, OCR languages, name generator', items: [
      'Right-click the tray icon → Profiles ▸ to switch profile in one click',
      'The PayPal link and update source are built into the app, so they can’t be changed by editing a file',
      'OCR translator: translate to English or to the language your Windows is set to',
      'Name generator: 13 kinds of names (gamertags, teams, mounts, weapons, spells, bosses, places, planets, taverns…) in 22 styles, plus masculine / feminine and “starts with”'
    ] },
    { v: '0.4.13', date: '2026-12-10', title: 'Health details, Wi-Fi power saving', items: [
      'PC monitor → Health: click Hardware errors, Memory errors, Unexpected shutdowns or Blue screens to see each event, what it means and how to fix it — with buttons for Memory Diagnostic, crash dumps and Reliability history',
      'Hardware errors no longer count Windows’ informational records',
      'Settings → Network: Wi-Fi power saving (power plan) and whether Windows may switch the Wi-Fi card off',
      'Notifications → Updates: the right page scrolls again'
    ] },
    { v: '0.4.12', date: '2026-12-09', title: 'Softer, smoother page turns', items: [
      'Pages bend much more, and the turn starts and ends without any jolt',
      'Turning back a chapter (3 → 2) bends the page the other way round',
      'The curve stays round all the way: no folds, and the page edge never sticks to the book'
    ] },
    { v: '0.4.11', date: '2026-12-09', title: 'Soft, bending pages', items: [
      'Pages are soft paper now: when a page turns it bends, its edge leads as it lifts and trails behind as it falls, and it settles last',
      'Light and shadow follow the curve of the page, and the turn is a little slower and gentler',
      'The cover stays stiff: it’s a hardcover'
    ] },
    { v: '0.4.10', date: '2026-12-09', title: 'More apps in Debloat, and Teams really goes', items: [
      'Advanced → Debloat apps: LinkedIn, Snipping Tool, Paint, Notepad, Calculator, Microsoft Store, Cortana, Camera, Films & TV and Maps can now be removed',
      'Fixed: Microsoft Teams stayed installed. Every kind of Teams is removed now (new Teams, the Windows 11 Chat Teams and classic Teams), plus the installer that put it back at every sign-in',
      'Apps are closed before they are removed (Windows refuses to remove a running app), removed for every user, and the book only says “Removed” when Windows really removed it — otherwise it shows Windows’ own reason'
    ] },
    { v: '0.4.9', date: '2026-12-09', title: 'Updates with just one file', items: [
      'The installer now carries its own signature inside it, so an update is only the .exe: no .sig file to send along',
      'Still just as safe: the book checks that signature before installing, and a changed or fake installer is refused',
      'Books older than 0.4.9 need the .sig next to the .exe one last time to update to this version'
    ] },
    { v: '0.4.8', date: '2026-12-09', title: 'Clearer errors, and fixes for virtual machines', items: [
      'Sound works on PCs and virtual machines without a sound device: it explains why nothing is listed (and how to add a sound card to a VM), and can start the Windows Audio service if it is off',
      'Sound reads straight from Windows’ audio system, which is much faster (no PowerShell)',
      'Tweaks that Windows only lets an administrator change (like “Remove Bing web results”) now ask for admin instead of failing with “access denied”',
      'Fixed: “Clean temporary files” said “PowerShell did not finish” because it also deleted the book’s own working folder',
      'Error messages are in plain words with what to do, instead of raw PowerShell output'
    ] },
    { v: '0.4.7', date: '2026-12-09', title: 'More software in the library', items: [
      'Emulators: DuckStation (PlayStation 1), and Waydroid moved here from Misc',
      'Notetaking: Joplin. Designing: Draw.io. Coding: Notepad++, Zed and Git. Misc: 7-Zip',
      'Monitoring: Prometheus, Grafana, Zabbix, CrystalDiskInfo, HDDScan, CrystalDiskMark, GPU-Z, TCPView, CurrPorts, RAMMap, BlueScreenView and the ELK Stack',
      'A library you already have gets the new programs added once; anything you added or changed yourself is kept'
    ] },
    { v: '0.4.6', date: '2026-12-09', title: 'Settings that do more, right in the book', items: [
      'System: full PC specs: motherboard, CPU, RAM, graphics card and VRAM, power supply estimate, SSDs and hard drives with live stats',
      'Display: resolution, scale, HDR and night light for each screen, changed directly in Windows (a new resolution goes back by itself unless you keep it)',
      'Sound: a volume mixer for each app. Power: disk sleep. Network: Cloudflare Family (1.1.1.3) in the DNS list',
      'New Devices section: Bluetooth on/off, paired devices, and peripherals you can switch off',
      'Personalisation: a wallpaper slideshow from a folder you choose, and which tray icons show',
      'Startup apps and installed apps are now separate; installed apps show where they are and can be uninstalled'
    ] },
    { v: '0.4.5', date: '2026-12-09', title: 'Every page works again — all in Rust', items: [
      'Gaming, Weather, Notifications, the Cleaner, the OCR translator, the autoclicker and the video cutter are back: nothing in the book waits for the rebuild any more',
      'Much faster under the hood: finding running games takes 5 ms instead of a third of a second, the registry scan 1 s instead of about 10, and the tools no longer start helper programs',
      'New messages show up within about 5 seconds (it was a minute)',
      'Safer: the video cutter only starts its own unchanged ffmpeg, your DeepL key is locked with Windows’ own encryption, and the helper windows can do nothing but their one job',
      'Registry fixes only ask for admin when they touch the whole PC; your own entries are fixed straight away (always backed up first)'
    ] },
    { v: '0.4.4', date: '2026-12-09', title: 'A book that feels alive', items: [
      'Page turns are one smooth motion: the page lifts, bends a little, catches the light and throws a shadow on the page below. Still quick (0.7 s)',
      'Opening and closing the cover is smoother too, and the closed book lifts a little under the mouse',
      'Buttons press in, give a small gold ripple and lift under the mouse; menu numbers pop, panels glow, switches squish',
      'Soft, quiet sounds: a paper rustle for page turns and a gentle tick for clicks. Turn them on or off and set the volume in ⚙ → Look',
      'The open book now uses the width of the window, with a small gap on each side'
    ] },
    { v: '0.4.3', date: '2026-12-09', title: 'Settings and Advanced are back', items: [
      'The Settings chapter works again on the new core: System, startup menu, Display, Sound, Power, Network, Personalization, Apps & Startup, Updates and Privacy',
      'Advanced → tweaks and maintenance jobs work again, with the same one-time admin prompt and the original values saved first',
      'Profiles can now save the PC’s Windows settings and tweaks and put them back later'
    ] },
    { v: '0.4.2', date: '2026-12-09', title: 'Book settings, themes and profiles', items: [
      'The ⚙ button now opens the settings for the book itself. The Settings chapter is still there for Windows settings',
      'Look: 7 themes (Royal, Emerald, Crimson, Sapphire, Obsidian, Rose, Ocean), dark, light or like Windows, 5 fonts, 4 sizes, and animations on or off',
      'Background & startup: keep running in the background or close fully, start with Windows, start quietly in the tray',
      'Profiles: up to 3, each with a round picture framed in its theme colour, its own look and its own Notifications, Settings and Advanced page choices. Switch with the round button in the title bar',
      'A profile can save the PC’s Windows settings and Advanced tweaks and put them back later. It shows how many would change and asks before it changes anything'
    ] },
    { v: '0.4.1', date: '2026-12-09', title: 'Updates install themselves', items: [
      'About → Updates: a newer installer in Downloads or your update folder (also its sub-folders, like builds\0.4.2) shows up by itself. Press Install and the book updates and opens again',
      'Every update must be signed with the maker’s own key. A changed or fake installer is refused and nothing is installed',
      'Ready for GitHub: once the update address is set, the book checks by itself every few hours. Press Update now and it downloads, installs and restarts',
      'A notice tells you once when a new version is waiting. The About chapter is marked New',
      'No Node.js and no zip needed any more'
    ] },
    { v: '0.4.0', date: '2026-12-09', title: 'Rust core + new Handy Tools', items: [
      'Handy Tools → Data: bits, bytes, KB/MB/GB/TB and KiB/MiB/GiB/TiB, plus speeds (Mbps, MB/s, MiB/s…). Shows how Windows would write the size and why a 1 TB drive shows as 931 GB',
      'Handy Tools → Calculator: normal and advanced mode (sin/cos/tan, inverse, ln, log, powers, roots, n!, mod, π, e, Deg/Rad, memory). Type on the keyboard, history you can reuse, and whole-number answers in HEX, OCT and BIN',
      'Handy Tools → Download time: file size + your speed (Mbps or MB/s) gives the time and the clock time it’s done. Count what you already have, set a real-world speed, and compare with other speeds',
      'The Rust core now runs the PC Monitor: no helper programs any more, and the microcode row no longer gets stuck on “Reading…”'
    ] },
    { v: '0.3.12', date: '2026-12-09', title: 'Install finds Node.js', items: [
      'Fixed: About → Install said “Node.js is not installed” when Node.js was installed after the book was started — it now reads Windows’ current settings and the usual Node.js folders'
    ] },
    { v: '0.3.11', date: '2026-12-09', title: 'Bigger clock + weather', items: [
      'Main: the clock is bigger',
      'Main: weather under the clock — now, feels like, high/low, wind, rain chance and the next 4 days, in gold line drawings',
      'Type your town once (⚙ to change it later), °C or °F. No location access needed',
      'Weather from Open-Meteo (free, no account); only your town’s coordinates are sent. Works offline with the last weather'
    ] },
    { v: '0.3.10', date: '2026-12-09', title: 'Back to 0.3.7', items: [
      'The update-file changes from 0.3.8 and 0.3.9 are removed — everything is exactly as in 0.3.7',
      'Updating works as before: save the zip, open About and press Install'
    ] },
    { v: '0.3.7', date: '2026-12-09', title: 'Notifications know your PC', items: [
      'Messages: text now scales with the window; the app list no longer gets cut off on small windows',
      'Messages: the app list is every app Windows lets send notifications — newly installed apps show up by themselves, marked New',
      'Updates → On your PC: tells you when an app is installed, updated or removed (checked every 30 minutes)',
      'Updates → New versions: installed apps with a newer version (from winget), with an Update button',
      'Built-in GitHub app sources are only checked when that app is installed'
    ] },
    { v: '0.3.6', date: '2026-12-09', title: 'Settings chapter finished', items: [
      'Every Settings section now changes the real Windows settings',
      'Advanced startup: restart to the F8 menu (Safe Mode etc.), to the recovery menu, or straight into the BIOS — plus “F8 works at every boot”',
      'System: PC info and rename · Display: screens, windowed-game optimizations, VRR, Auto HDR, laptop brightness',
      'Sound: output/input device, volume, mute, what happens to game sound during calls',
      'Power: power plan, screen and sleep timers · Network: DNS (Cloudflare, Google, Quad9, AdGuard), private/public, fixes',
      'Personalization: dark mode, accent colours, wallpaper, taskbar · Apps & Startup: turn startup apps on/off',
      'Updates: pause up to 5 weeks, active hours, latest updates · Privacy: app permissions, clipboard history, security status'
    ] },
    { v: '0.3.5', date: '2026-12-09', title: 'PC Monitor: GPU, VRAM, board, power & health', items: [
      'Four gauges: CPU, GPU, RAM and VRAM, with temperatures, and GPU in the 2-minute history',
      'Graphics tab: usage, temperature, hot spot, VRAM use and temperature, clocks, power draw and limit, fan',
      'Processor tab: temperature, power, clock and microcode (with Intel 13th/14th gen stability-fix check)',
      'Health tab: hardware errors, memory errors, unexpected shutdowns and blue screens from Windows’ own records, plus temperatures and disk health',
      'Board & power tab: motherboard, BIOS, board temperatures and fans; power supply sensors (smart PSUs) or an estimated load',
      'Memory: temperature per RAM stick; Drives: activity, read/write speed, temperature, health, wear and hours per disk',
      'Optional extra sensors via LibreHardwareMonitor (step-by-step on the Health tab)'
    ] },
    { v: '0.3.4', date: '2026-12-08', title: 'Video cutter: names and folders', items: [
      'Video cutter: “Open clip…” remembers the folder you were in last time',
      'Type the name of the cut clip yourself (a suggestion is filled in)',
      '“Save to”: choose the folder cut clips are saved in — or keep them next to the original',
      'Never overwrites: if the name is taken, a number is added'
    ] },
    { v: '0.3.3', date: '2026-12-08', title: 'File cleaner & Registry cleaner', items: [
      'Advanced → File cleaner: temp files, Recycle Bin, thumbnail and web caches, error reports, crash dumps, DNS, recent documents, shader caches',
      'Browsers: cache, history, cookies and last session for Chrome, Edge, Firefox, Brave, Opera, Opera GX and Vivaldi (bookmarks and passwords are never touched)',
      'Apps: Discord, Steam, Battle.net, Epic, Spotify and VS Code caches; System items (Windows temp, memory dumps, update caches) ask for admin once',
      'Analyze first to see how much space you get back, then Run Cleaner — browsers and apps that are open are skipped',
      'Advanced → Registry cleaner: startup entries, leftover uninstall entries, app paths, file types, shared DLLs, fonts, sounds and more',
      'Every registry fix is backed up to a .reg file first (Documents\\The Windows Book\\Registry backups) — restore with one click',
      'No ads, no subscription, no internet — everything runs on your PC'
    ] },
    { v: '0.3.2', date: '2026-12-08', title: 'Your own update folder', items: [
      'About → Updates: “Choose folder…” sets the folder you download updates to — new zips there show up by themselves',
      '“Choose zip…” now opens in that folder (or the last place you picked a zip from)'
    ] },
    { v: '0.3.1', date: '2026-12-08', title: 'Install button fixed', items: [
      'Fixed: About → Install stopped at “Build” with “The build made no installer” (older versions looked for the installer in the old place)',
      'The Install button now finds the new installer in either place',
      'The zip size no longer shows “· MB” when it is unknown',
      'Version numbers now simply count up with every build (0.3.1, 0.3.2…)'
    ] },
    { v: '0.3.0-test.9', date: '2026-12-08', title: 'New foreword', items: [
      'About → “From the maker” has a new foreword'
    ] },
    { v: '0.3.0-test.8', date: '2026-12-08', title: 'Installer in its own folder', items: [
      'Building now puts the finished installer in its own folder, “installer” — just the one file you share',
      'Older installers in that folder are removed, so it always holds the newest version',
      'The big “dist” working folder is cleaned up after building',
      'With a GitHub update address set, “installer\\for GitHub release” holds the 3 files to upload'
    ] },
    { v: '0.3.0-test.7', date: '2026-12-08', title: 'Separate game versions & video cutter', items: [
      'Games that share a program name (like World of Warcraft Midnight, Forever and Classic) are now counted separately',
      'Every running game program is matched by its full folder path and belongs to exactly one game',
      'Handy Tools → Video cutter: open or drop a clip, mark start and end, save the cut',
      'Precise mode cuts exactly to the frame in a few seconds; Fast mode is instant',
      'Drag the gold markers, press I / O, or type the time (like 0:12.4); preview just the cut part',
      'Saved as a new file next to the original — the original is never changed'
    ] },
    { v: '0.3.0-test.6', date: '2026-12-08', title: 'Games noticed every 30 seconds', items: [
      'The book looks for running games every 30 seconds again (start and end times stay exact to the second)',
      'If the PC loses power mid-game, at most 30 seconds are lost'
    ] },
    { v: '0.3.0-test.5', date: '2026-12-08', title: 'Exact game hours, quieter background', items: [
      'Game hours: the book looks for games once a minute, but start and end times now come from Windows itself — to the second',
      'A game noticed late is counted from when it really started; when it closes, the exact moment is used',
      'A launcher handing over to the game counts as one session; time while the PC sleeps is not counted',
      'Even if the PC loses power mid-game, at most one minute is lost',
      'Windows notifications are read once a minute'
    ] },
    { v: '0.3.0-test.4', date: '2026-12-08', title: 'Faster autoclicker, lighter book', items: [
      'Autoclicker really clicks as fast as you set (up to 500 per second): it is no longer slowed down by Windows 11’s power saving for background programs',
      'Each click now holds the button down for a moment, like a real finger — games no longer ignore clicks',
      'Precise high-resolution timing for clicks and macros; long macros no longer drift',
      'The Status panel shows the real, measured clicks per second',
      'PC Monitor only reads sensors while its page is open — not in the background or when hidden in the tray',
      'Countdown alarm rings on time even when the book is hidden in the tray',
      'Clock, stopwatch and game pages pause drawing while the book is hidden'
    ] },
    { v: '0.3.0-test.3', date: '2026-12-07', title: 'Update from a downloaded zip', items: [
      'Save the new The-Windows-Book zip in Downloads, open About and press Install — that’s all',
      'The book unpacks it, checks it is a newer The Windows Book, builds the installer, installs it and opens again',
      'If anything fails, nothing is changed; your games, hours, settings and your own PayPal / update settings are kept',
      'A small notice tells you when a newer zip is waiting in Downloads',
      'Your build folder is kept up to date too (new files + the new Setup in its dist folder)',
      'Fixed: test versions were sometimes seen as newer than the finished version'
    ] },
    { v: '0.3.0-test.2', date: '2026-12-07', title: 'Counts hours in the background', items: [
      'The book now lives in the taskbar tray: closing the window only hides it, so game hours are counted all the time',
      'It doesn’t matter how a game is started — Steam, Battle.net, Epic or a desktop shortcut',
      'Learns the other programs in each game’s folder, so a launcher that hands over to the real game is still counted',
      'Steam games started outside Steam (which Steam doesn’t count) are added on top of Steam’s hours',
      'Settings → Background & startup: keep running in the tray, start with Windows, start quietly in the tray',
      'Tray icon shows what is being counted right now; right-click → Quit really closes it',
      'Page turns: going down the chapters (1 → 2) now turns from left to right, going up from right to left'
    ] },
    { v: '0.3.0-test.1', date: '2026-12-07', title: 'OCR translator & autoclicker', items: [
      'Handy Tools → OCR translator: select any area of the screen and it is read live and translated to Norwegian in a gold overlay',
      'Reads English, French, Spanish, German and Russian at the same time and picks the right one for every line (Windows’ own OCR)',
      'Google (free) or DeepL (your own key, stored encrypted); the overlay never grows past your area, lets clicks through and is hidden from screenshots and streams',
      'Hotkeys Alt+Shift+A start · Alt+Shift+S stop · Alt+Shift+R new area; "Install missing languages" adds Windows OCR languages in one step',
      'Handy Tools → Autoclicker: left / right / middle, single / double / triple, up to 100 clicks a second, at the cursor or a fixed spot, stop after clicks or time',
      'Macro tab: record mouse clicks and keys with timing and play them back (loops and speed); profiles you can save and switch',
      'Game guard (on by default) pauses the autoclicker while a game or anti-cheat protected program is in front',
      'Fair-play text updated honestly: these two tools are the only parts that read the screen or send clicks, and only after you start them'
    ] },
    { v: '0.2.0-test.3', date: '2026-11-10', title: 'One-click updates', items: [
      '"Update now" on the About page: downloads, checks and installs the new version, then reopens',
      'Updates only come from your own GitHub releases and are checked with a SHA-512 fingerprint',
      'Nothing is downloaded or installed without your click; your saved data is kept'
    ] },
    { v: '0.2.0-test.2', date: '2026-11-10', title: 'Pages turn the right way', items: [
      'Going forward now turns the right page over to the left, like a normal book',
      'The page is turned in two halves, so it looks right on every PC (it looked reversed on some)',
      'Opening and closing the cover use the same smooth turn',
      'Fixed: after opening, the inside of the cover could stay on top of the left page'
    ] },
    { v: '0.2.0-test.1', date: '2026-11-10', title: 'Security test version', items: [
      'Newest supported engine (Electron 45) with debug & "run as Node" switches removed from the .exe',
      'Every page runs sandboxed — no access to Node.js or your files',
      'Strict Content Security Policy: no outside scripts, no eval, only listed image sites',
      'Only the book’s own page can talk to the app core; every value is checked and rate-limited',
      'Admin scripts (Advanced page) are fingerprint-checked before they run as administrator',
      'Links only open https pages in your browser; the page cannot navigate away or open windows',
      'Camera, microphone, screen capture, USB and location permissions are always refused',
      'Fair play: never touches games — no injection, memory reading, input or overlays; no open ports',
      'Security check on the About page to test all of this on your PC'
    ] },
    { v: '0.1.0', date: '2026-11-10', title: 'The first edition', items: [
      'The book: black, purple and gold, opening cover and turning pages',
      'I · Main — analog clock, calendar, events and things to do',
      'II · Settings — PC and Windows settings (more coming)',
      'III · PC Monitor — temperatures, usage, every RAM stick and drive',
      'IV · Handy Tools — imperial ⇄ metric and currency converter',
      'V · Gaming Tools — profit split, dice, armoury, timers, names, DPS',
      'VI · Gaming — your games with hours played',
      'VII · Software — library of official download sites',
      'VIII · Advanced — debloat, optimise and clean Windows 11',
      'IX · Notifications — only the messages you want + patch notes',
      'X · About — this page'
    ] }
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'];
  const api = () => (window.hawkzy && window.hawkzy.about) || {
    info: async () => ({ version: '0.9.3', preview: true, paypal: true, revolut: true, crypto: '0x65b7aBdaE18c97A3c61DdC314d5910f5B8759ACf', cryptoNote: 'Kraken Wallet · Ethereum (ERC-20) network', updateRepo: '', canAutoUpdate: false }),
    installUpdate: async () => ({ error: 'dev' }),
    security: async () => null,
    checkUpdate: async () => ({ state: 'preview' }), open: async () => {}
  };
  let info = null, upd = null, checking = false, L = null, R = null;

  function left() {
    const chapters = (window.HawkzyMenus || []).map((m, i) => `<li><span class="toc-num">${ROMAN[i]}</span><span class="toc-name">${esc(m.name)}</span><span class="toc-dots"></span><small>${esc(m.intro || '')}</small></li>`).join('');
    return `
    <div class="planner about">
      <div class="ab-title">
        <svg class="ab-emblem"><use href="#emblem"/></svg>
        <h1><small>The</small>Windows Book</h1>
        <svg class="ab-div"><use href="#divider"/></svg>
        <div class="ab-tag">Your PC, bound in gold</div>
        <div class="ab-by">made by Hawkzy</div>
        <div class="ab-ver"><span class="ab-ed">First edition</span> · <span class="ab-v">version …</span></div>
        <div class="ab-btns">
          <button class="gold-btn ab-check">Check for updates</button>
          <button class="ab-donate" aria-haspopup="true" aria-expanded="false"><span>♥</span> Support the book</button>
        </div>
        <div class="ab-give" hidden>
          <div class="ab-give-h">Thank you for thinking of it — choose how you’d like to give</div>
          <div class="ab-give-opts">
            <button class="ab-give-opt" data-give="revolut"><i>R</i><b>Revolut</b><small>Opens in your browser</small></button>
            <button class="ab-give-opt" data-give="paypal"><i>P</i><b>PayPal</b><small>Opens in your browser</small></button>
            <button class="ab-give-opt" data-give="crypto"><i>Ξ</i><b>Crypto</b><small>Wallet address</small></button>
          </div>
          <div class="ab-wallet" hidden>
            <code class="ab-addr"></code>
            <button class="chip ab-copy">Copy</button>
            <small class="ab-wnote"></small>
          </div>
        </div>
        <div class="ab-status muted-s"></div>
      </div>
      <section class="pane grow">
        <div class="pane-head"><h3>Contents</h3></div>
        <div class="pane-body"><ol class="toc ab-toc">${chapters}</ol>
          <div class="sub-h">Good to know</div>
          <ul class="ab-facts">
            <li>Everything you type is saved only on this PC — no accounts, no tracking.</li>
            <li>Online only for: exchange rates, Steam & GitHub patch notes, website logos.</li>
            <li class="ab-tech"></li>
          </ul>
          <button class="chip ab-data">Open my data folder</button>
          <div class="sub-h">Security & fair play</div>
          <p class="ab-fair">The Windows Book never injects into games and never reads or changes their memory. It opens no network ports unless you turn it on yourself. <b>Torrent</b> connects outwards to the others who share a file (they can see your IP address, as with every torrent program) and opens a port only with its own switch. With <b>Remote</b> on, only PCs you paired with a one-time code can connect, everything is encrypted, and you can stop it at any time. It only reads the names of running programs to count playtime. Two Handy Tools work only after you start them: the <b>OCR translator</b> reads the screen area you choose and shows a click-through overlay, and the <b>Autoclicker</b> sends mouse clicks and keys — its Game guard pauses it while a game is in front. Using automation in online games can break their rules; you choose where you use it.</p>
          <button class="gold-btn ab-sec">Run security check</button>
          <ul class="ab-checks"></ul>
        </div>
      </section>
    </div>`;
  }

  function right() {
    return `
    <div class="planner about">
      <div class="panes" data-split="about">
        <section class="pane ab-letter">
          <div class="pane-body">
            <div class="chap-num">Foreword</div>
            <h2 class="chap-title small">From the maker</h2>
            <svg class="page-div"><use href="#divider"/></svg>
            ${ABOUT_ME.map((p, i) => `<p class="${i === 0 ? 'lead' : ''}">${esc(p)}</p>`).join('')}
            <div class="ab-sign">— ${esc(SIGNATURE)}</div>
          </div>
        </section>
        <div class="splitter"><svg><use href="#divider"/></svg></div>
        <section class="pane">
          <div class="pane-head"><h3>Updates</h3><span class="muted-s ab-upd-sub"></span></div>
          <div class="pane-body">
            <div class="ab-upd"></div>
            ${CHANGELOG.map((c) => `
              <div class="ab-rel">
                <div class="ab-rel-h"><b>Version ${esc(c.v)}</b><span>${esc(c.title)}</span><small>${new Date(c.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</small></div>
                <ul>${c.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
              </div>`).join('')}
          </div>
        </section>
      </div>
    </div>`;
  }

  function badge() {
    const li = document.querySelector('#menu li[data-chapter="About"]'); if (!li) return;
    let b = li.querySelector('.menu-badge');
    if (upd && upd.state === 'available') { if (!b) { b = document.createElement('span'); b.className = 'menu-badge'; li.appendChild(b); } b.textContent = 'New'; }
    else if (b) b.remove();
  }
  function renderStatus() {
    badge();
    if (!L || !L.querySelector('.ab-v')) return;
    if (info) {
      L.querySelector('.ab-v').textContent = 'version ' + info.version;
      if (/test|beta|alpha/i.test(info.version)) L.querySelector('.ab-ed').textContent = 'Test version';
      L.querySelector('.ab-tech').textContent = info.preview ? 'Preview in a browser — buttons work in the app.'
        : `Built with Rust · Tauri ${info.tauri} · WebView2 ${info.webview} · ${info.platform}`;
      const has = { revolut: !!info.revolut, paypal: !!info.paypal, crypto: !!info.crypto };
      L.querySelectorAll('.ab-give-opt').forEach((b) => { b.disabled = !has[b.dataset.give]; b.title = has[b.dataset.give] ? '' : 'Not set up yet'; });
      L.querySelector('.ab-donate').classList.toggle('dim', !has.revolut && !has.paypal && !has.crypto);
      L.querySelector('.ab-addr').textContent = info.crypto || '';
      L.querySelector('.ab-wnote').textContent = info.cryptoNote ? `${info.cryptoNote} — check the network before you send` : 'Check the network before you send';
    }
    const st = L.querySelector('.ab-status'), box = R.querySelector('.ab-upd');
    L.querySelector('.ab-check').textContent = checking ? 'Checking…' : 'Check for updates';
    let html = '', line = '';
    if (!upd) line = '';
    else if (upd.state === 'available') {
      line = `New version ${esc(upd.latest)} is ready`;
      html = `<div class="ab-new"><b>Version ${esc(upd.latest)} is available</b><small>You have ${esc(info ? info.version : '')}</small>
        <div class="ab-upbtns">
          ${info && info.canAutoUpdate ? `<button class="gold-btn ab-install">Update now</button>` : ''}
          ${/^https:\/\/github\.com\//.test(upd.url || '') ? `<a class="chip ab-page" href="${esc(upd.url)}" target="_blank" rel="noopener noreferrer">Release page ↗</a>` : ''}
        </div>
        ${info && !info.canAutoUpdate ? `<small class="ab-hint">${info.updateRepo ? 'One-click update works in the installed app (from the Setup .exe).' : ''}</small>` : '<small class="ab-hint">Downloads, checks the signature and installs by itself. The book closes and opens again.</small>'}
        <div class="ab-prog" hidden><i></i><span></span></div>
        ${upd.notes ? `<p>${esc(upd.notes.replace(/[#*`>]/g, '').trim().slice(0, 400))}</p>` : ''}
        </div>`;
    } else if (upd.state === 'uptodate') line = '✓ You have the newest version';
    else if (upd.state === 'none') line = 'No releases published yet';
    else if (upd.state === 'unset') line = 'Online updates are not set up yet';
    else if (upd.state === 'preview') line = 'Update check works in the app';
    else if (upd.state === 'error') line = 'Could not check: ' + esc(upd.msg || '');
    st.innerHTML = line;
    box.innerHTML = html;
    const ib = box.querySelector('.ab-install'); if (ib) ib.onclick = installNow;
    if (installing && ib) { ib.disabled = true; ib.textContent = 'Updating…'; showProg(); }       // you came back to the page while it was downloading
    R.querySelector('.ab-upd-sub').textContent = info ? 'You have ' + info.version : '';
  }

  let installing = false, lastProg = null;
  function showProg() {
    const p = lastProg, pr = R && R.querySelector('.ab-prog'); if (!pr) return;
    pr.hidden = false;
    if (!p) { pr.querySelector('span').textContent = 'Getting ready…'; return; }
    if (p.installing) { pr.querySelector('i').style.width = '100%'; pr.querySelector('span').textContent = `Installing ${p.version || ''} — the book will close and open again…`; return; }
    pr.querySelector('i').style.width = (p.percent || 0) + '%';
    pr.querySelector('span').textContent = p.total ? `Downloading ${p.percent}% · ${p.mb} / ${p.total} MB` : 'Downloading…';
  }
  async function installNow() {
    if (installing) return;
    installing = true; lastProg = null;
    // the new version opens the book on the page you leave it on
    if (window.TwbPlace) window.TwbPlace.flush();
    try { localStorage.setItem('twb-reopen', '1'); } catch {}
    const box = R.querySelector('.ab-new'); if (!box) return;
    box.querySelector('.ab-install').disabled = true;
    box.querySelector('.ab-install').textContent = 'Updating…';
    const pr = box.querySelector('.ab-prog'); pr.hidden = false; pr.querySelector('span').textContent = 'Getting ready…';
    let r; try { r = await api().installUpdate(); } catch (e) { r = { error: String(e.message || e) }; }
    if (r && r.error) {
      installing = false;
      const msg = { dev: 'Updates install by themselves only in the installed app.', unset: 'Update source not set.', uptodate: 'You already have the newest version.' }[r.error] || ('Update failed: ' + r.error + ' — nothing was changed.');
      pr.querySelector('span').textContent = msg; pr.classList.add('bad');
      box.querySelector('.ab-install').disabled = false; box.querySelector('.ab-install').textContent = 'Try again';
    }
  }
  if (window.hawkzy && window.hawkzy.about && window.hawkzy.about.onUpdateProgress) {
    window.hawkzy.about.onUpdateProgress((p) => {
      lastProg = p.error ? null : p;
      const pr = R && R.querySelector('.ab-prog');
      if (p.error) { installing = false; try { localStorage.removeItem('twb-reopen'); } catch {} if (pr) { pr.hidden = false; pr.classList.add('bad'); pr.querySelector('span').textContent = 'Update failed: ' + p.error + ' — nothing was changed.'; } return; }
      if (pr) { pr.classList.remove('bad'); showProg(); }
    });
  }

  /* ---- a new version: told inside the book (Windows notification only if chosen in ⚙ Settings) ---- */
  function tellUpdate(u) {
    if (!u || u.state !== 'available' || !u.latest) return;
    let told = ''; try { told = localStorage.getItem('twb-upd-told') || ''; } catch {}
    if (told === u.latest) return;
    try { localStorage.setItem('twb-upd-told', u.latest); } catch {}
    const box = document.getElementById('app'); if (!box) return;
    let wrap = box.querySelector('.hz-toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'hz-toasts'; box.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'hz-toast hi';
    el.innerHTML = `<span class="nt-ico" style="--c:#d4a640">♛</span><div><small>The Windows Book</small><b>Version ${esc(u.latest)} is out</b><span>Open About and press Update now</span></div>`;
    el.onclick = () => { const i = (window.HawkzyMenus || []).findIndex((m) => m.name === 'About'); if (i >= 0 && window.HawkzyGo) window.HawkzyGo(i); el.remove(); };
    wrap.appendChild(el);
    if (window.HawkzyFx && window.HawkzyFx.chime) window.HawkzyFx.chime();
    setTimeout(() => el.classList.add('out'), 12000); setTimeout(() => el.remove(), 12600);
  }
  if (window.hawkzy && window.hawkzy.about && window.hawkzy.about.onUpdateFound) {
    window.hawkzy.about.onUpdateFound((u) => { if (u && u.state === 'available') { upd = u; renderStatus(); tellUpdate(u); } });
  }

  async function check() {
    if (checking) return;
    checking = true; renderStatus();
    try { upd = await api().checkUpdate(); } catch (e) { upd = { state: 'error', msg: String(e.message || e) }; }
    checking = false; renderStatus();
  }

  async function securityCheck() {
    const ul = L.querySelector('.ab-checks'), btn = L.querySelector('.ab-sec');
    btn.textContent = 'Checking…'; btn.disabled = true;
    const rows = [];
    const add = (ok, name, detail) => rows.push({ ok, name, detail });
    // tests run inside the page itself
    add(typeof require === 'undefined' && typeof process === 'undefined' && typeof module === 'undefined', 'No Node.js inside the page', 'the page cannot touch files or start programs');
    let evalBlocked = false; try { (0, eval)('1'); } catch { evalBlocked = true; }
    add(evalBlocked, 'Code injection blocked', 'eval and inline scripts are refused (Content Security Policy)');
    let netBlocked = false;
    try { await fetch('https://example.com/', { cache: 'no-store' }); } catch { netBlocked = true; }
    add(netBlocked, 'Page cannot reach the internet', 'only the app core makes the few online calls');
    const br = window.hawkzy || {};
    const generic = ['ipcRenderer', 'invoke', 'send', 'sendSync', 'require', 'electron', 'process'].some((k) => k in br);
    add(!generic, 'Only named app functions exposed', 'no all-purpose channel to the app core');
    let m = null; try { m = await api().security(); } catch {}
    if (m) {
      add(m.engineSupported, 'Supported engine', m.engine);
      add(m.sandbox && m.contextIsolation && !m.nodeIntegration, 'Sandbox & isolation on', 'sandbox ' + m.sandbox + ' · isolation ' + m.contextIsolation);
      add(m.webSecurity, 'Web security on', 'same-origin rules enforced');
      add(!m.debugFlags && !m.runAsNode, 'No debug / remote-control switches', m.packaged ? 'release build refuses them' : 'test run from source');
      add(!m.devTools || !m.packaged, 'Developer tools locked', m.packaged ? 'disabled in the .exe' : 'allowed only when run from source');
      {
        // Remote (chapter IX) listens on 47821 only while you have "Allow connections" on
        const other = (m.ports || '').split(',').filter((p) => p && !(m.remoteOn && p === '47821')).join(',');
        add(m.ports === null ? null : other === '', m.remoteOn ? 'Only the Remote port is open' : 'No open network ports',
          m.ports === null ? 'could not check' : other ? 'listening on ' + other : m.remoteOn ? '47821 for Remote (you turned it on) — paired PCs only, encrypted' : 'nothing can connect to the app');
      }
      add(true, 'Blocked so far', `${m.blocked.netBlocked} web requests · ${m.blocked.navBlocked} navigations · ${m.blocked.permBlocked} permissions · ${m.blocked.ipcBlocked} bad messages`);
    } else add(null, 'App core checks', 'run the check inside the app');
    ul.innerHTML = rows.map((r) => `<li class="${r.ok === null ? 'na' : r.ok ? 'ok' : 'bad'}"><b>${r.ok === null ? '–' : r.ok ? '✓' : '✕'} ${esc(r.name)}</b><small>${esc(r.detail || '')}</small></li>`).join('');
    btn.textContent = 'Run security check'; btn.disabled = false;
  }

  function mount(l, r) {
    L = l; R = r;
    L.querySelector('.ab-sec').onclick = securityCheck;
    window.HawkzySplit && window.HawkzySplit(R.querySelector('.panes'), 72);
    L.querySelector('.ab-check').onclick = check;
    const give = L.querySelector('.ab-give'), don = L.querySelector('.ab-donate'), wal = L.querySelector('.ab-wallet');
    don.onclick = () => {
      if (info && !info.paypal && !info.revolut && !info.crypto) { L.querySelector('.ab-status').textContent = 'Donations are not set up yet'; return; }
      give.hidden = !give.hidden; don.setAttribute('aria-expanded', String(!give.hidden));
      if (give.hidden) { wal.hidden = true; L.querySelectorAll('.ab-give-opt').forEach((b) => b.classList.remove('on')); }
    };
    give.onclick = (e) => {
      const opt = e.target.closest('.ab-give-opt');
      if (opt && !opt.disabled) {
        const w = opt.dataset.give;
        L.querySelectorAll('.ab-give-opt').forEach((b) => b.classList.toggle('on', b === opt && w === 'crypto' && wal.hidden));
        if (w === 'crypto') wal.hidden = !wal.hidden;
        else { wal.hidden = true; api().open(w); L.querySelector('.ab-status').textContent = `Opening ${w === 'paypal' ? 'PayPal' : 'Revolut'} in your browser — thank you ♥`; }
      }
      if (e.target.closest('.ab-copy')) {
        const btn = e.target.closest('.ab-copy'), addr = (info && info.crypto) || '';
        const done = () => { btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = 'Copy'; }, 1600); };
        (navigator.clipboard ? navigator.clipboard.writeText(addr) : Promise.reject()).then(done, () => {
          const r = document.createRange(); r.selectNodeContents(L.querySelector('.ab-addr'));
          const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); document.execCommand('copy'); done();
        });
      }
    };
    L.querySelector('.ab-data').onclick = () => api().open('data');
    renderStatus();
    // the update check runs when you open this page
    (info ? Promise.resolve(info) : api().info()).then((i) => { info = i; if (i && i.updateRepo) check(); else renderStatus(); }).catch(() => {});
  }


  window.MenuTen = { left, right, mount };
})();
