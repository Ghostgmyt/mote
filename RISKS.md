# What could go wrong, and what was done about it

**Tested**: made to happen on purpose on this Windows 11 laptop. **Guarded**: there is protection, but it was not made to happen. **Not checked**: be careful here.

## Files
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | Your original gets changed | Results are always new files. Tests compare the original before and after | Tested |
| 2 | A file with that name exists | Adds (2), (3) | Tested |
| 3 | Arabic, emoji, `%`, `&`, `[ ]` or `'` in the name | Names are passed safely to every tool | Tested |
| 4 | The file is damaged, empty, or has the wrong ending | A plain message saying so | Tested |
| 5 | The file was moved before you pressed the button | A plain message | Tested |
| 6 | The folder does not allow saving | Saves in Downloads, in the Mote folder | Tested |
| 7 | You press Stop halfway | The half-made file is removed. This was a real bug, now fixed | Tested |
| 8 | You start the same thing three times | Three separate results | Tested |
| 9 | Pictures stay locked and cannot be deleted | Files are released straight away | Tested |
| 10 | A zip tries to write outside its folder | Refused | Tested |
| 11 | Hidden Word or Excel left running | Mote closes the copy it started. This was a real bug, now fixed | Tested |
| 12 | Office gets stuck on a message nobody can see | PDF to Word no longer uses Word at all, because its import hung. Password prompts are refused at once. There is a 3 minute limit | Tested, except the limit |
| 13 | The file is locked with a password | A plain message | Tested for Word and Excel, guarded for PDF |
| 14 | The disk is full, or another app holds the file | A plain message | Guarded |
| 15 | Stopping halfway makes Office blacklist your file | Office only opens a throwaway copy. This was a real bug, now fixed | Tested |
| 16 | PDF to Word loses the layout | My own converter keeps headings, bold, lists, tables, pictures, columns and Arabic. Complicated designs, forms and magazines will need tidying | Tested on 5 kinds of page |
| 17 | iPhone HEIC photos | Supported, but I had no sample to try | Not checked |

## Window and motion
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | It blocks clicks on things underneath | Only the drawn parts catch the mouse | Tested |
| 2 | Animation stutters | Measured at 144 frames a second. The first opening is rehearsed unseen at startup, because it used to hitch | Tested |
| 3 | It covers the wrong place after a screen change | Moves back to its edge | Tested |
| 4 | The left side looks wrong | Mirrored layout | Tested |
| 5 | The interface crashes | Reloads by itself | Tested |
| 6 | The Windows helper stops | Restarts by itself | Tested |
| 7 | Something is dropped during a job | The job carries on and you are told | Tested |
| 8 | Words, links, folders or mixed files are dropped | All handled | Tested |
| 9 | Two copies are started | The second one just opens the first | Guarded |
| 10 | The shortcut belongs to another app | Clicking still works | Guarded |
| 11 | The computer sleeps during a timer | The time is worked out again on waking | Guarded |
| 12 | It sits on top of full-screen games and films | Right-click its tray icon, Hide for an hour | Guarded |
| 13 | More than one screen, or dragging it by hand | Written for it, but there is only one screen here | Not checked |

## AI
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | Ollama is closed | Mote starts it | Tested |
| 2 | Ollama or its model is missing | Says what to install, free | Guarded |
| 3 | It gets facts wrong | It is a small model. **Check names, dates and numbers yourself** | Cannot be prevented |
| 4 | A document hides orders for the AI | Common tricks are removed first and you are told. The AI cannot run anything by itself | Tested; a clever new trick could still work |
| 5 | It picks the wrong action | Originals are safe, and unclear requests show the choices | Tested on a few phrases |
| 6 | It writes for too long | Stop works | Tested |
| 7 | The document is very long | Reads the first part and is told it was cut | Guarded |
| 8 | Arabic comes out wrong | Reading and translating tried on short samples only | Tested lightly |
| 9 | Slow first answer | About 30 seconds the first time, then 1 to 2 | Tested |
| 10 | Speech is misheard, above all with noise or accents | Tried with one clear English voice | Tested lightly |
| 11 | Background removal runs out of memory | This was a real problem: the fine model needs up to 8 GB. Quick now uses a light model with under 1 GB. Fine is only used when enough is free | Tested |
| 12 | Hair and glass in background removal | Tried on one simple drawing only | Tested lightly |

## Screen, clipboard and privacy
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | It watches all the time | Only looks when you open it or ask | By design |
| 2 | Files leave the computer | Everything runs here. Going online is only for a page you ask for, a web search, or a typed currency | By design |
| 3 | The capture is the wrong size on a scaled screen | Checked at 125% | Tested |
| 4 | You change your mind while selecting | Esc | Tested |
| 5 | Mote shows up in recordings | It hides itself from them | Guarded |
| 6 | You quit while recording | Finishes the file first | Guarded |
| 7 | Nothing, a picture, or several files are copied | All handled | Tested |
| 8 | Screen pictures pile up | Mote's temporary files are deleted when you quit | Guarded |
| 9 | Password boxes get read | Skipped | Guarded |
| 10 | Copied passwords stay in Windows clipboard history | Windows keeps them if you turned that on (Win+V) | Know this |
| 11 | Selected words, and "Put it back" | Works through Windows accessibility. Windows blocked my test from bringing Word to the front | Not checked |

## Mac
Nothing below has run on a Mac. I only have this Windows laptop.
1. It may not start. 2. macOS will ask for Screen Recording, Accessibility and Automation permission. 3. Without them, seeing the screen or the front app does nothing. 4. An app that is not signed gets a warning, and signing costs Apple's yearly fee. 5. FFmpeg has to be installed, free. 6. Word to PDF is simpler without Microsoft Word for Windows. 7. PDF to Word is written to work, but has not been tried. 8. Reading text uses Apple's own reader through code I could not run. 9. Recording may pick the wrong screen. 10. The notch and Spaces may affect where it sits. 11. Files copied together paste as one.

## The island (added 27 December 2026)

| What could go wrong | Status |
|---|---|
| Icons show as words if the window is placed before they load | Happened. Fixed, and tested by replaying that order |
| It covers a game or a film | Tested: hides over full-screen apps |
| It opens when you only click a browser tab at the top | Tested |
| A message waits forever for a pointer that is not there | Happened. Fixed and tested |
| Another always-on-top window takes the click | Suspected. It now moves to the front when it opens. **Not confirmed yet** |
| Glass keeps reading the screen after closing | Happened. Fixed and tested: stops after 12 seconds |
| Blur makes opening stutter | Happened. Blur removed from everything that moves |
| Album colours turn brown on black | Happened. Fixed by eye |
| A copied password is remembered | Guarded: copies marked private by password managers are never read. A password copied from a plain page is not marked |
| A stopped transfer leaves half a file | Happened. Fixed and tested |
| Someone on the same Wi-Fi reads a file sent by QR link | Guarded: secret address, 10 minutes. The link itself is **not encrypted**. Mac to PC is |
| Claude Code settings get damaged | Tested on a copy: old settings backed up, only our lines removed, a broken file is left alone |
| Something is approved without you | Tested: it never answers by itself, and shows the whole command |
| Phone alerts do not arrive | Windows notifications are off on this PC, so this was **never seen working** |
| Real paper from a printer | **Not checked**: no printer here. Pages were checked as PDFs |
| Sending between two real computers | **Not checked**: tested within this PC only |
| Anything on a Mac | **Not checked.** `Check Mote.command` tests each part and writes a report |

## Pressing, Home and updates (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | On a Mac nothing can be pressed, because a Mac ignores clicks on windows that are not in front | Mote now asks for those clicks. This was a real bug | Not checked on a Mac |
| 2 | A press is lost because the screen redraws while the button is down | Redraws wait until the finger is up. This was a real bug | Tested: 32 slow presses, and the old code fails the same test |
| 14 | A big window is taken for a full-screen app, and Mote never opens over it | It goes by the frame of the window, not its size. This was a real bug, with Spotify stretched over a hidden taskbar | Tested |
| 15 | Mote only opens for a steady hand in the exact middle | The place to reach for is 500 wide, and small movements count as resting. This was a real problem | Tested with the real mouse over Spotify |
| 16 | Reaching for Mote grabs the edge of the window underneath and resizes it | When a window's resize handle lies along the top of the screen, the middle of that strip belongs to Mote | Tested with the real mouse |
| 3 | A permission question takes the keyboard for a moment and Mote closes | It asks for the keyboard again if the pointer is still on it | Guarded |
| 4 | Somebody sends a fake update | Every version is signed, and the key is not in the project | Tested |
| 5 | An update arrives damaged or tries to write elsewhere | Refused | Tested |
| 6 | An update does not start | Dropped after two tries, back to the last good one, never fetched again | Tested |
| 7 | An update restarts Mote while it is working | Only after five quiet minutes with nothing running, no song, no full-screen app | Guarded |
| 8 | An update needs new outside parts | Asks to download Mote again | Tested |
| 9 | The key is lost | No more updates to existing copies. Keep a second copy of the key | Yours to do |
| 10 | No internet, or the weather service is down | Shows the last weather for three hours, then says so | Guarded |
| 11 | The wrong city | Guessed from the time zone, one click to change | Tested |
| 12 | The camera stays on | It stops as soon as the mirror is left or Mote closes | Tested with a pretend camera |
| 13 | No camera, or it is not allowed | A plain message | Tested for not allowed |

## Stopping (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | Stop cannot be pressed, because the words coming in push it away | It sits still at the top and answers the moment it is touched. This was a real bug | Tested: the old version fails 8 of 12 |
| 2 | A tool does not listen for Stop | One shared stop covers every tool. It answers at once, whatever the tool is doing | Tested on 20 tools |
| 3 | Half-made files are left behind, or pages keep being saved | Every file a job names is cleared away if it was stopped. Your originals are never on that list | Tested |
| 4 | Stopping leaves a hidden Word or Excel open | Mote closes the one it started, and only that one | Tested |
| 5 | Trying again straight after Stop fails, because the old Word is still closing | Office jobs take turns | Tested |
| 6 | Reading aloud cannot be stopped | It has a Stop, also after closing and opening Mote | Tested with a pretend voice |
| 7 | Sending to another computer cannot be stopped | Press the device again | Not checked between two real computers |

## Smoothness and helpers (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | Black terminals open by themselves | Ollama was started without a hidden console, so Windows opened one for each of its helpers. It now shares a hidden one and closes with Mote. This was a real bug | Tested: 6 windows before, 0 after |
| 2 | A hitch the first time something is shown | Every kind of screen is rehearsed unseen at the start. With a song on, the first opening lost 33 frames before, 3 after | Tested |
| 3 | Mote is opened in the middle of that rehearsal | The rehearsal ends and the real things are shown | Tested at 25 moments |
| 4 | A long wait before the first words | The translator wakes while the language is being chosen | Tested: 11.6 s before, about half after |
| 5 | The translator holds on to graphics memory during a game | It lets go as soon as something is full screen, unless it is writing | Not checked with a game |

## Chat, email, calendars, looks (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | Transparency stops working because of another feature | Each permission is named one by one, and a test checks that the picture behind the glass really arrives. This was a real bug | Tested |
| 2 | A tab shows another tab's content while the computer is slow | The old content goes at once. This was a real bug | Tested with a slow and a failing computer |
| 3 | "hello" opens a file window | Talking wins over loose matches. This was a real bug | Tested with 49 phrases |
| 4 | A test opens something while the computer is in use | Calm tests cannot open, show, copy or lock anything | Tested |
| 5 | An email goes to the wrong person | Five seconds to undo, and nothing is sent without pressing Send | Tested with a pretend mail server, never with a real one |
| 6 | Somebody reads the mail password | It is an app password, locked with the computer's sign-in, and can be taken back on the mail's own page | Tested that it is never stored readable |
| 7 | Mote reads copies while a calendar is being linked | Only for ten minutes after pressing the button, and anything that is not a calendar link is ignored | Tested |
| 8 | The wrong country | Windows gives several countries one clock, so a guess only counts if the region agrees. Otherwise it asks | Tested |
| 9 | The strip for the island stays after Mote closes | It is given back when Mote ends, for whatever reason | Not tried on a real screen yet, off by default |

## The small island, colours and pause (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | The small island looks stubby or too thick on some screens | Its size follows the screen, with the proportions of a MacBook's notch (185 by 32) | Drawn on five screen shapes |
| 2 | Glass stays behind after switching to black | It is wiped whenever it is not wanted. This was a real bug | Tested |
| 3 | The pause button waits for the computer | It changes at once, and goes back to the truth if the music does not follow | Tested |

## Glass, room, side and Mac (28 December)
| # | What could happen | Protection | Status |
|---|---|---|---|
| 1 | The island opens black and then turns to glass | How much glass shows follows its size, and the last picture is kept ready. This was a real bug | Tested right after the start, again, and after a long rest |
| 2 | Words jump sideways when a tab opens | Nothing inside a sliding page is placed from outside it. This was a real bug | Tested: every word followed through 64 changes of tab |
| 3 | A label vanishes when it is pointed at | Tested on 234 buttons in both looks | Tested |
| 4 | The strip for the island stays empty and looks odd | It is a slim black bar now, with the app, battery and time | Tried on the real screen: windows move below it and back |
| 5 | Explorer restarts and forgets the strip | It is asked for again | Guarded |
| 6 | Mote.app cannot be made on a Mac | Anything half made is removed and Mote opens without it | Rehearsed with stand-ins for Apple's tools |
| 7 | A key meant for another app closes or reloads the island | That menu is gone, and only Quit ends Mote | Guarded |
| 8 | Mac parts are missing | All of them were really downloaded for an M1 | Tested, not run on a Mac |
| 9 | With the bar on, the opened island sits on top of the bar | It opens from under the bar, also messages and the drop places, and the time and battery are not shown twice. This was a real bug | Tested on every tab |
| 10 | On the black bar the small island can't be seen | It wears a fine line that lets go as it opens; with a song it takes a hint of its colour | Tested, and drawn in black and glass |
| 11 | Updates fail because GitHub sends you on to another address for the file | The update test now goes through the same kind of redirect | Tested |
| 12 | An app that crashed stays marked as using the microphone, so a call never ends | It also has to be running | Tested on a pretend list |
| 13 | A task in Claude that was stopped shows for ever | It goes away after twelve quiet minutes | Tested |
| 14 | The limit shows although Claude works again | The last answer decides, and the time Claude itself wrote down | Tested |
| 15 | A download that was cancelled is announced | Only a new finished file is | Tested |
| 16 | The circle can't be pressed, or presses go through to the window behind | It has its own place in the list of what Mote takes presses for | Tested |
| 17 | Over a dark app the glass and the black bar look like one | The glass never shows the bar, and keeps a frost of its own | Drawn over a light and a dark app |
| 18 | A copied file was moved before it is pasted | It says so, and pastes nothing | Tested |
| 19 | Mote presses Play on a song with the same name as the playlist | Your Library comes first, and the name has to match exactly | Tested on a pretend window |
| 20 | Spotify changes its window and the button stops working | Mote says it did not start instead of saying it did | Tested |
| 21 | A mistyped address is suggested for ever | Each one can be forgotten with the small x | Tested |
| 22 | The see-through look costs too much while the island is small | It takes 24 by 4 dots of what is behind it, in its own helper, and nothing at all in full-screen apps | Timed: 15 ms each |
| 23 | Words on the see-through bar vanish on a bright wallpaper | They turn dark | Drawn over a bright and a dark one |
| 24 | A song that starts in Mote's first seconds is forgotten | The practice drawing now puts back the song that is on at that moment. This was a real bug | Tested |

## Games, the bar and the last look through all the code (28 December, version 0.8.0)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | It opens while a game is on: the pointer at the top, Claude asking, something being dragged, a song, a message | While a game or film fills the screen its window is taken off the screen, so nothing can open | Tested, and with a pretend game on the real screen |
| 2 | Ctrl, Alt and Space pressed in a game open it | The shortcuts are given back while a game is in front | In the code, not tested with a real game |
| 3 | A game in a window, or one that keeps its frame, is not seen as a game | If it hides or locks the pointer, Mote does not react to it | Rule tested |
| 4 | A message or launcher takes the front for a moment and Mote thinks the game is over | It looks whether the game still fills the screen, and waits about a second | Tested by switching quickly |
| 5 | Something that mattered came during the game and is lost | It waits and is shown a moment after | Tested |
| 6 | A timer is missed because of a game | A timer is the one thing that still shows, small, then goes again | Tested |
| 7 | An empty strip above the open island | The tabs stand in the bar itself, and without the bar no room is kept for it | Tested, photographed |
| 8 | The glass looks cut off beside the bar | One shape with soft curves, in the bar's own shade | Photographed on the real screen |
| 9 | A faint line of wallpaper under the bar at 125% | Bar and free strip are whole dots of the screen | Measured: 38 of 38 |
| 10 | A game changes the size of the screen and the windows are rearranged in the middle of it | The strip is only touched once the game is over | In the code |
| 11 | The computer goes off while settings are saved, and all are lost | Written beside the old file, then swapped, with a good copy kept | Tested |
| 12 | Somebody presses Send, clicks elsewhere, and the email is quietly not sent. This was a real bug | It is sent all the same, once, and a failure is shown with the words kept | Tested |
| 13 | A meeting in two days says Tomorrow. This was a real bug | It says the day | In the code |

## Installing it (28 December, version 0.8.1)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | A document ends Mote on a Mac. This was a real bug, found on the first real Mac | It asks for an icon size a Mac has | Tested on a real Mac |
| 2 | PDF tools stop working after the first update. This was a real bug | The parts are linked where pages look for them | Tested in the installed app, Windows and Mac |
| 3 | On a slow computer the Windows helper is restarted before it is ever ready. This was a real bug | It is only ended for being stuck | Tested with a pretend slow one |
| 4 | A long job is ended by a small question waiting behind it. This was a real bug | Only the job in front can be too slow | Tested |
| 5 | A Mac app that changes its own folder loses its signature | The offline tools are kept beside the settings | Tested on a real Mac |
| 6 | The installer needs a password or asks questions | It installs for one person only, without either | Tested on a clean Windows |
| 7 | Windows or the Mac warn about an unknown maker | They do. The download page says what to press | Not avoidable for free today |
| 8 | An installed copy says it does not fit the updates | It keeps the full package.json that updates compare with | Tested |
| 9 | Something private goes public | Every saved version was searched for the email, name, keys and tokens | Searched, none found |
| 10 | A broken download is published | The release stays hidden until both have been installed and used by a test | In the workflow |
| 11 | Copying several files on a Mac loses one, because the small copy program ends too soon. This was a real bug | It stays a moment, looks whether all arrived, and tries again | Repeated 16 times on a real Mac before release |

## Its own AI, and memory (29 December, version 0.9.0)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | The download is cut off after 2 GB | It goes on where it stopped, also after Mote was closed | Tested by cutting it |
| 2 | A wrong or changed file arrives | Its fingerprint does not match, so it is thrown away and nothing is run | Tested |
| 3 | The download makes a game lag | It waits until the game is over | Tested |
| 4 | The disk is nearly full | It looks first and says how much room is needed | In the code |
| 5 | The AI keeps gigabytes of memory for nothing | Five minutes after the last word it is ended, at once when a game starts, and always with Mote itself | Tested |
| 6 | It is ended while it was only just waking up, and stays | It is ended as soon as it is up | Tested |
| 7 | The engine crashes, and the next question fails as well. This was a real bug while building | A new one takes over and the question is asked again | Tested by ending it |
| 8 | The graphics driver cannot run it | It is started again on the processor alone, and Mote remembers that | In the code |
| 9 | A new Windows lacks three small Microsoft files, so the engine and the background remover cannot start. The second could already happen | The installer brings them | Files checked in the installed app |
| 10 | The small model gives a wrong fact | It chooses its words strictly: at the old setting it named a wrong capital 2 to 3 times in 100, now 0 in 100. It is still a small model and can be wrong | Asked 100 times |
| 11 | Another program on the computer uses Mote's AI | It answers only on this computer, and only with a secret made new each time | In the code |
| 12 | The Windows helper is resting when it is needed | It is woken when the pointer reaches the island. The first question then takes a second or two | Tested |
| 13 | Somebody has Ollama and loses something | Nothing of Ollama is changed. The model is shared, and stays if either one is removed | Tried on a real one |

## Typing taken for a game (29 December, version 0.9.1)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | Typing in a maximised window hides the pointer, Mote takes that for a game, leaves, and stays away as long as that window is maximised. This was a real bug since 0.8.0 | A window with a title bar only counts when it locks the mouse in, and that is looked at again every time | Reproduced on the real screen, then tested |
| 2 | A maximised game that only hides the pointer is no longer seen as a game | The island stays, but does not react to a pointer that is hidden | Rule tested |

## A MacBook without a notch (29 December, version 0.9.2)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | It does nothing over full-screen apps, which on a Mac are everyday apps. This was a real bug: the rule was made for games on Windows | Nothing comes up by itself there, but the pointer at the top opens it | Reproduced and tested with Safari on a real Mac |
| 2 | It lies on top of the menus in the menu bar. This was a real bug | Without a notch it only shows while something is going on, and steps aside when the pointer goes to the menus | Tested and photographed |
| 3 | It opens while somebody only passes the top on the way to a menu or a tab | On a Mac the spot is much narrower and the pointer has to rest twice as long | In the code |
| 4 | Play, pause and skip do nothing on a Mac. This was a real bug: the small program that presses them ended too soon | It stays half a second | Tested with a real player on a real Mac |
| 5 | The Mac does not say what Spotify is playing | Mote also hears what Spotify and Music announce by themselves, and asks them once when it is opened | Tested with the same announcement, not with Spotify itself |
| 6 | Somebody says no when the Mac asks about Spotify | Now Playing says where to turn it on | In the code |
| 7 | Somebody had chosen Always on such a Mac | It changes to Auto-hide once, and can be chosen again | In the code |
| 8 | Any of this changes Windows | Every change is only for a Mac | All Windows tests run again |

## The floating shape (29 December, not released yet)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | It covers the tabs of a browser or the title of a window | When a window reaches the top it is gone, and comes back on the desktop. Resting the pointer at the top opens it | Tested |
| 2 | Somebody never wants it over one app | Settings, Never over these apps | Tested by pressing it |
| 3 | The first openings stutter, because the graphics chip prepares each new kind of picture the moment it is first seen. This was real: up to 200 ms | At the very first start everything is played through once in an unseen window. The result is kept, so later starts are short | Counted: 26 to 46 things left to prepare before, 4 to 20 after. Openings timed next to the old version: the same |
| 4 | Somebody wants it during that practice | The practice ends at once and it opens | In the code |
| 5 | The page stops while its window is unseen, and Mote never appears | The window is shown again after 14 seconds whatever happens, and when the page is loaded again | In the code |
| 6 | The pretend song of the practice stays, or is seen | It is taken away before the window is shown. A real song that starts meanwhile wins | Tested: the first opening shows no song |
| 7 | A shadow stays behind when it moves to the side or a notch is found. This was a real bug | Shadow and tabs are each put away by themselves | Tested, and photographed |
| 8 | On a bright page the edge of the shadow picture shows as a box. This was real | It fades out completely inside its picture | Photographed on a bright background |
| 9 | White words on glass over a white page cannot be read | Short messages are darker, and everything is black at the top | Photographed |
| 10 | Slow presses are lost while the shape is still moving | The press waits up to 160 ms for the finger to come up | Tested, 46 presses |
| 11 | A notch, the long bar or the side get a shape that does not fit there | They keep the attached shape | Photographed, all three |
| 12 | Somebody who had chosen Always finds it hidden | It changes to Auto-hide once, on Windows, and can be chosen again. With Make space it stays as it was | In the code |
| 13 | Words slide one way and then back while the tabs change | Every word is followed frame by frame through 32 changes | Tested |
| 14 | Windows swallows the press of the button and hands over only the release, while Mote is open without being the active window. Then nothing could be clicked. This was a real bug, about 60 clicks in a row | A release without its press counts as the click it was, unless the button was already down when the pointer came in | Seen on a real computer: 3 lost, 3 made good. Tested in the installed app on Windows |

## The icon on a message (29 December, version 0.10.0)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | Every message shows a bell, whoever sent it. This was real | It shows the icon of the app on the phone, or of the app on this computer. A bell only when nothing is known | Seen with a real WhatsApp message |
| 2 | Asking for an icon gives away what somebody wrote | Only the id of the app goes out, once, and the icon is kept here | In the code |
| 3 | A message is held up by a slow connection | After a second and a half it shows without | In the code |
| 4 | A message contains something that looks like an app id | Only the part Windows adds is read, never the words, and an id has to look like one | Tested |
| 5 | Windows changes how it keeps messages | Then it is the icon of Phone Link | Tested with a message that is not there |

## Found on a real MacBook (29 December, after 0.10.0)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | Every app has the same blank icon on a Mac. This was a real bug: the usual way hands out a placeholder there | The Mac draws the icon itself, large enough for a sharp screen | Photographed with the real Spotify on a real Mac |
| 2 | Deleted files are missing from Undo on a Mac. This was a real bug: newer Macs refuse to name the things in the Trash one by one | All names are asked for at once | Tested with deleted files on a real Mac |
| 3 | A check passes although what came back is wrong | The checks now compare the icons with each other and look for the file that was deleted | Both fail with the old code |
| 4 | Undo on a Mac shows the end of the alphabet instead of what was deleted last. This was a real bug | Mote remembers which names it has seen in the Trash. New ones come first | On the user's MacBook, by hand |
| 5 | Newer Macs do not start a closed app because somebody asks it something, so the calendar, an email or the music button fails. This was a real bug for the calendar | The app is started first, unseen, and asked again. Calendar is closed again, and opened at most every half hour | On the user's MacBook, by hand |
| 6 | With Always, Mote is missing in everyday apps that fill the screen of a Mac | It stays there now, except over a game, or over the app whose film or music plays. A pause of less than half a minute does not bring it back | Test "full" |
| 7 | It is in the way in one app | More, "Don’t show in …", for the app in front, with Undo. The other mouse button on the small island goes there at once | Test "full" |
| 8 | Mote stays open and nothing closes it. This was a real problem on a Mac: it only closed when it lost the keyboard, which it does not always have | A press beside it closes it. A drag or a held button whose end was missed is forgotten | Test "stuck" |
| 9 | Songs have no cover, because a newer Mac hands none over | The number Spotify announces leads to it, or else Apple's public list, only for the same song and artist. Arabic names and other spellings are compared by their consonants, and then the length has to fit too | Test "stuck", with real songs |
| 10 | A song without lyrics looks broken | It says that none were found | Test "stuck" |
| 11 | A Mac of a newer kind hands over numbers as text, so Mote never learns which app is in front, which one was closed, or that somebody clicked beside it. This was a real bug, found only with the real watcher | They are made numbers first | The real watcher has to name an app in maccheck |
| 12 | It opens late while a song plays, because every small movement started the waiting again. This was real | Half a second, and moving on the small island counts as staying | Test "stuck" |
| 13 | A cover is missing for good because the other side was busy once | It is tried up to four times, and only a real "not found" is remembered | Test "stuck" |
| 14 | The small bars and the glass cost battery and memory all day | Plain steps in the small island, a smaller picture behind the glass, and it is let go after three minutes | To be measured on a MacBook |
| 15 | While somebody skips through songs, the message falls behind and shows old ones long after. This was real | A song never waits in line. The newest takes the place of the last, and a pause ends it | Test "stuck" |
| 16 | A message from Claude names the folder, which says little | The name of the session, read from the end of Claude's own notes on this computer, and the folder only without one | Test "stuck" |
| 17 | The tabs underneath cannot be told from the page behind them | They are much darker, with a fine edge, and nearly solid until the glass is there | To be seen on a MacBook, over a white page |
| 18 | After Mote closes on a Mac, nobody can type in the app they are looking at until they click it. This was a real bug: the Mac leaves the keyboard with the panel that had it | A click no longer takes the keyboard. Mote only has it while there is something to type into, or when it was opened with the keys, and hands it back as it closes | The cause and the cure tried on a MacBook with a real window |
| 19 | The Mac keeps asking about Screen Recording. Its yes belongs to one exact copy of the app, so a second copy or a new download counts as another one | After two refusals Mote stops asking and says in Settings what to do. The copy for testing has a name of its own | To be seen on a MacBook |

## Messages only once on Windows (29 December)
| | What could happen | What Mote does | Checked |
|---|---|---|---|
| 1 | A message shows in Mote and pops up from Windows as well | The pop-up of that sender is switched off, with the switch Windows itself has for it. Whether that works at once is still to be seen with a real message | Switching tried with pretend senders |
| 2 | A message is lost because Mote is open, a game is running, or the app in front is one it stays away from | It waits and is shown a moment after. It also stays in the list of Windows | The list was checked with real test messages |
| 3 | Mote is closed or hidden, and nobody shows the messages | The pop-ups come back before it goes | Tested, 0.3 seconds |
| 4 | Somebody had chosen something of their own there | It is noted first and put back exactly | Tested |
| 5 | A call cannot be answered | Calls and what Windows itself says are never touched | Tested |
| 6 | Mote is ended the hard way and then removed | Its uninstaller puts the pop-ups back | In the code |
| 7 | Somebody wants both | Settings, Only in Mote | In the code |

## Calls on the Mac, and videos in a full-screen browser

| # | What could happen | What Mote does | Checked |
| --- | --- | --- | --- |
| 1 | A YouTube page in a full-screen browser counts as a film, so Mote hides | The browser's strip of tabs along the top shows it is a page | Tested with pretend windows; the strip was seen on a real Mac |
| 2 | Mote lies over a real full-screen video | Without that strip it hides, and it also hides when in doubt | Tested with pretend windows only |
| 3 | A video, a song or the page before joining looks like a call | Only the app itself says that a call is on, the way Teams, FaceTime and Chrome tell the Mac to stay awake. The first try, by microphone and sound, was wrong with real Teams | Signal seen in the log of a real Mac, tested with pretend values |
| 4 | The time goes on after leaving, or does not start again after joining again | The time is the one the app gives for this call | Found by the user in 0.11.0, tested with pretend values |
| 5 | A voice message in a chat looks like a call | It only says Microphone on, without a time | Tested with a pretend list |
| 6 | Muting ends the call | The microphone does not matter once the call is on | Tested with a pretend list |
| 7 | The helper of an app is shown instead of the app | Its name is followed up to the app itself | Tested in part on a real Mac |
| 8 | The Mac's own listening for Siri counts as a call | Only apps with a place in the Dock count | Tested with a pretend list |
| 9 | Looking costs power | The signal takes about 2 ms, once a second. The list of apps is only gone through while a microphone is on | Signal measured on the Mac |
| 10 | Somebody fears Mote listens | It reads one yes or no per app. Nothing is recorded, and no permission is asked for | In the code |
| 11 | An icon arrives after the call has ended | It is thrown away | Tested |
| 12 | Zoom, Webex, WhatsApp, Discord and Safari do not say when a call is on | Mote says Microphone on while it is, and does not guess more | Tested with a pretend list |
| 13 | A video has no picture | The browser's icon stands for it | In the code |
| 14 | Mote ends the hard way and its watcher runs on for ever | The watcher asks every few seconds whether Mote is still there. Before 0.11.1 that question did not work on a Mac | Proven on a Mac |
| 15 | The menu bar comes out, pushes the tabs down, and the page is taken for a film | The strip may lie a little lower | Seen in the log of a real Mac, tested with those windows |

## Headphones, camera, USB drive, low battery, and downloads on a Mac

| # | What could happen | What Mote does | Checked |
| --- | --- | --- | --- |
| 1 | A phone that plays through the computer, or a game controller, is taken for headphones | Told apart by the kind of device and its name | Tested |
| 2 | Headphones come and go while they connect, so the message comes twice | The same ones are named once in two minutes | In the code |
| 3 | The battery of the headphones answers slowly or not at all | The message comes without it after five seconds | Tested without a battery |
| 4 | Everything that is plugged in from the start is announced | The first look only remembers | Tested |
| 5 | A cloud or network drive, or an opened disk image, is taken for a USB drive | Only drives on USB, FireWire or a card reader count | Tested on Windows |
| 6 | A drive is locked or slow | Looked at for some seconds, then left alone. Nothing on it is read | In the code |
| 7 | Mote's own mirror makes it say Camera on | It leaves itself out | Tested |
| 8 | A video call shows as two things | Only the call shows | Tested |
| 9 | The Mac does not say which app uses the camera | It only says Camera on, and guesses nothing | In the code |
| 10 | The Mac asks about Downloads out of nowhere | Only after somebody turns it on in Settings, and then once | In the code |
| 11 | The question is answered with no | The switch stays off and says where to allow it | In the code |
| 12 | Safari keeps an unfinished download in a folder, and unpacks a finished one | Both are understood | Tested with pretend files |
| 13 | A message lies over a game | Nothing shows there. A low battery waits until the game is over | Tested |
