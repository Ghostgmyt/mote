# Mote

A small helper that lives at the top of your screen, on Windows and Mac. Your music with its words, your day, the weather, a shelf for files, and everyday jobs on whatever you drop on it: convert, shrink, cut out, translate, send, print. Free.

![Mote, open](docs/mote.png)

## Download

### [Windows: download Mote-Setup.exe](https://github.com/Ghostgmyt/mote/releases/latest/download/Mote-Setup.exe)
Open it. That is all: Mote installs itself and appears at the top of your screen.
If Windows shows a blue box, press **More info**, then **Run anyway**.

### Mac: [M1 or newer](https://github.com/Ghostgmyt/mote/releases/latest/download/Mote-Mac.dmg), or [Intel](https://github.com/Ghostgmyt/mote/releases/latest/download/Mote-Mac-Intel.dmg)
Not sure? Apple menu, **About This Mac**. If it says **Chip**, take the first. If it says **Processor**, take Intel.
1. Open it and drag **Mote** onto **Applications**.
2. Open Mote from Applications. The first time, your Mac says it cannot check it. Press **Done**.
3. Open **System Settings, Privacy & Security**, scroll down and press **Open Anyway**. Only this once.

Why the warning? Windows and Apple show it for apps whose maker has not paid them for a certificate. Mote is free and all of its code is here to read.

**New versions arrive by themselves.** You never have to download it again for them, except when Mote tells you so.

**The AI is optional.** The first time you chat, write or translate, Mote offers to fetch it: one press, 2.5 GB, or 1.3 GB for smaller computers. It is free, needs no account and no other app, and runs on your own computer, also without internet. Everything else works without it.

## Use it
- On the desktop it is a small pill at the top. When a window reaches the top, it hides, so it never covers your tabs. Rest your pointer at the top middle to open it. Move away and it leaves.
- The tabs are in the pill underneath. The last one, **More**, has everything else.
- In the way in one app? Open **More** and press **Don’t show in …**, or press the small island with the other mouse button. The list is in Settings, **Never over these apps**.
- Want it always there? Settings, **Show it**, **Always**. On a Mac that includes full screen, except over games and over a video playing there.
- **Home** shows your song, your day, the weather, a mirror and your shelf. Click any of them. Start typing and it goes straight to **Ask**.
- Click the weather to change the city, or between °C and °F.
- Drag a file up there and let go on **Change**, **Send** or **Shelf**.
- **Email:** drop a file, choose **Send**, then **Email**. It opens in your mail app filled in, or goes straight from Mote once your address is linked in Settings.
- **Calendar:** Settings, Calendar, then Google, Outlook or iCloud. Copy the link on the page that opens, and Mote notices.
- **Timer:** press Set a timer and slide to the minutes.
- Type a question, a sum, `10 min tea`, `100 usd to egp`, an app's name, or what to do with a file.

| Keys | |
|---|---|
| Ctrl+Alt+Space, or Ctrl+Shift+Space if another app has taken it | Open or close (Cmd+Shift+Space on a Mac) |
| Ctrl+Alt+V | Everything you copied |
| Ctrl+Alt+Z | Bring back the last app or file you closed or deleted |
| Ctrl+Alt+S | Use part of the screen |

On a Mac, use Cmd in place of Ctrl.

## The offline tools
Removing a background and turning speech into text run on your own computer. If their files did not come with your copy (90 to 200 MB each), Mote fetches them once from huggingface.co the first time you use them, and checks that they are exactly the right ones.

## The AI, and memory
Mote's AI is a small free engine ([llama.cpp](https://github.com/ggml-org/llama.cpp)) with one language model, fetched once and checked to be exactly the right files. A cut-off download goes on where it stopped, and waits while you play. If the Ollama app already has the same model, Mote shares it instead of fetching it again.

It is only in memory while you use it: five minutes after the last word, or at once when a game starts, it is gone completely. Settings, “AI on this computer”, removes it again.

`MOTE_TEST=ram` measures how much memory Mote takes, and `test/ram.ps1 -Id <process id>` measures one that is running.

## What leaves the computer
Files never go to a server, and neither does the mirror: the camera is on only while you look at it. These do go out, and only when used: the city for the weather (Open-Meteo), an email you send or open, to your own mail service, a look at Mote's own page for a new version, song name, artist and length (lyrics, and Apple's public list for a cover when the player gives none), the cover of a Spotify song on a Mac that does not hand it over (from Spotify itself), the id of the app on your phone a message came from, once, for its icon (Apple's App Store list), a currency lookup, your calendar link to its own server, and a question you send to Claude or ChatGPT.

## Live activities
What is going on stays in the small island while it lasts, and a second one gets a little circle beside it: calls, the camera, downloads (on a Mac after you turn them on), Claude Code, timers, your next event and music. Headphones that connect, a USB drive and a low battery are told in a moment. All of it is read on your own computer. For calls, Mote sees which app uses the microphone, never the sound. For Claude, it shows what it is doing, and when a limit you reached starts over; how much of a limit is used is not written anywhere on the computer, so Mote does not show it.

## On a Mac
Without a notch, Mote stays out of the menu bar until something is going on, like a song. When you go to your menus it steps aside. It opens when you rest the pointer at the very top, in the middle, in every app, also in full screen. If you want it always there: Settings, Show it, Always.

It shows the song of any player the Mac reports. Spotify and Music are also heard directly. The first time you open Mote while one of them is on, your Mac may ask whether Mote may control it. Say yes, or later turn it on in System Settings, Privacy & Security, Automation.

## Games and films
While a game or a film fills the screen, Mote is not there: its window leaves the screen, nothing opens, and its shortcuts belong to the game. What came meanwhile and still matters is shown a moment after. Only a timer you set yourself still rings.

## Your music, one press
Now Playing has a button that plays a playlist you choose, or the album you listen to most. On Windows it uses Spotify's own window: Mote reads the names in Your Library and presses Play there, the way a screen reader would. On a Mac it asks Music, or Spotify with a playlist link you paste. No account and no paid plan is needed. Mote counts albums from songs that played for at least half a minute, only on your computer, and forgets them after 60 days.

## Updates
Mote looks for a new version every half hour, fetches it quietly (about 0.6 MB) and starts it when you are away from the computer. Every version is signed, and one that does not start is dropped for the last good one. To send one out: raise `version` in `package.json`, run `node tools/release.mjs`, and put the two files from `dist` in a new GitHub release. The address is `updates` in `package.json`: `https://github.com/<owner>/<name>/releases/latest/download/`. If the parts in `dependencies` or Electron change, people are asked to download Mote again instead.

## From the code
With Node.js 22 or newer: `npm ci`, then `npm start`. Or, in a copy of this folder:
- **Windows:** double-click `Open Mote.cmd`.
- **Mac:** open Terminal, type `bash ` with a space after it, drag `Open Mote.command` onto the window and press Return. The first time it fetches the Mac parts into this folder (about 350 MB) and makes **Mote.app** there. After that, just double-click Mote. To test every part, do the same with `Check Mote.command`; it writes a report to your Desktop.

## For developers
`src/main` is the app, `src/renderer` the interface, `src/main/host` the Windows and Mac helpers. `src/boot.js` starts the newest checked version. `test/update.mjs` tests the updater, and `MOTE_TEST=press MOTE_CALM=1` presses every button slowly. Tests run with `MOTE_TEST=<name>` for each file in `test/`; build sample files first with `node test/fixtures.mjs <folder>`. Test copies are invisible, except `click`, which has to be on screen.

## Checks that use the real thing
`node test/start.mjs` starts Mote the normal way several times. `test/drag.ps1 -Folder <folder with "Test page.pdf"> -Out <pictures> -Max -Drop 0` drags a real file from a full-size window. `node test/use.mjs` uses it with the real mouse and keyboard (Mote must be started with `--remote-debugging-port=47555`). `node test/reach.mjs Spotify` goes up to it over that app the way a hand does. `MOTE_TEST=smooth` times every frame, `frames` counts the ones that never reached the screen, `stop` stops every tool midway and `early` opens Mote while it is still starting. The other tests run Mote in a test mode, so always run these too.
