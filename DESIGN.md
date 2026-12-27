# Design notes

**What it is.** One black shape that grows out of the edge of the screen. The same shape works at the top and on the side.

- **Colour:** true black `#000`, white type at 100, 68 and 50 percent. Colour only comes from content: album light, a Join button, a file.
- **Home:** one row on plain black with hairlines between things. No boxes around the song, the day or the weather. Only the two things that are buttons, the mirror and the shelf, look like buttons. It is built once and only its words change, so nothing is swapped out from under a finger.
- **Album light:** the cover's two strongest colours in OKLCH. Dark orange on black is brown, so warm colours lean to red as they fade. A trace of grain hides banding.
- **Sizes:** open 790 wide, corner 30. Tabs 28 x 24 in a 30-high capsule. Wells: radius 16, white at 7 percent. Cards: radius 20, `#141518`. Buttons 26 high. Messages 372 x 60.
- **Type:** the Mac's own font on a Mac, Inter on Windows. 15 for titles, 13 for lists, 11 for details.
- **Icons:** Framework7 Icons. Apple's SF Symbols may not be used off Apple devices.
- **Motion:** springs that can be turned round at any moment. Growing 0.36 s with a slight overshoot, shrinking 0.3 s with none. No blur on anything that moves: it cost up to 70 ms a frame.
- **Glass:** bends the real picture of the screen behind it. It is left out of screenshots, or it would see itself.
- **Out of the way:** hidden over full-screen apps. Opens only when the pointer rests at the edge, never when it passes or clicks a tab there.
