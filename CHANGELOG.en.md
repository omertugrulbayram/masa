# Release notes (English)

Shown in Masa's "What's new" window when the language is English. Headings must match CHANGELOG.md (`## <version>`).

## 3.91.3

- **Dock off for now:** The dock is disabled until it's ready; the Windows taskbar stays as usual. The dock options in Settings are hidden too.

## 3.91.2

- **Store apps open from the dock:** Microsoft Store apps such as Terminal and WhatsApp now open from the dock (pinned, new window); before, Windows silently refused with "access denied".
- Clicking an app in the dock twice quickly no longer wastes the second click (minimize → restore).

## 3.91.1

- **The dock no longer covers windows:** The fixed dock's strip is now reserved with Windows, so maximized browsers and other windows end above the dock and their bottom buttons work again. The space is released in smart or peek mode and in fullscreen games/videos.

## 3.91.0

- **Status corner in the dock:** While the taskbar is hidden, Wi-Fi/Ethernet, volume and (on laptops) battery now show at the right end of the dock; click to open Windows quick settings (Wi-Fi, sound, Bluetooth…). Next to it, the time and date; click for notifications and the calendar.
- **Times for dates:** When adding a date you can enter an optional time or time range (e.g. 14:00–16:00). It shows in the list, on the desktop card and in the notch calendar; dates on the same day are sorted by time.

## 3.90.1

- **Dock always visible:** The dock is now "Fixed" by default; it no longer hides and shows on its own when windows come over it. Change it in Settings → General → Notch → "Dock behaviour".
- **Notch off for now:** The notch at the top covered the browser, so it's off by default. Turn it on in Settings → General → Notch.

## 3.90.0

- **"Now" page in the notch:** Masa already has a calendar, so the notch's calendar/timer page is replaced by a page that changes with what you're doing:
  - The app in front and its tab name (the open page in a browser), how long you've spent in that app today, and today's total screen time.
  - **Downloads:** Your latest downloads; click to open, drag to drop them somewhere (WhatsApp, Discord, a folder…), show in folder. On top while you're in a browser.
  - **Recently copied:** The last texts and links you copied; click to copy again, open a link or pin it to Masa's Clipboard card. Kept only in memory, never written to disk; nothing is saved while a password manager is in front.
  - Claude Code's 5-hour limit and time until it resets; start/pause a focus round in one click.

## 3.89.1

- **The dock replaces the taskbar:** The dock is now on by default; the Windows taskbar is hidden and comes back when Masa quits. It stays hidden even if Masa's helper restarts or Explorer crashes. To turn it off: Settings → General → Notch → "Dock instead of the taskbar".
- **Notification area:** The ˄ button on the dock briefly shows the hidden taskbar and takes you to the icons next to the clock (Discord, Steam…); it hides again when you move the mouse away.

## 3.89.0

- **Dock:** Optionally replace the Windows taskbar with a springy dock at the bottom of the screen. Open apps, your pinned apps (the first time it takes the ones pinned to the taskbar), window previews, right-click to close or pin; Masa's logo on the start button. The taskbar is hidden while the dock is on and comes back when you turn it off or Masa quits. Settings → General → Notch → "Dock instead of the taskbar" (off by default).
- **Connections in the notch:** Wi-Fi (network list, connect, password), Bluetooth (on/off, paired devices) and screen brightness now work.
- **Calendar and to-dos in the notch:** The calendar shows the dates you added to Masa and religious days; the to-do list is Masa's.
- **Shelf:** Drop a file or text on the notch; it stays on the shelf, and you can drag it somewhere else or open it from there.
- **Masa look:** The notch uses Masa's font, the theme's accent colour and Masa's mascot for Claude Code; "Nectar" is now "Masa" in its texts.
- **Settings:** Notch and dock behaviour (Fixed / Smart / Peek) can be chosen in Settings → General → Notch.

## 3.88.1

- **Notch:** A Claude Code session that is already running shows up right away, and the album cover appears even if the notch opened after the song started.

## 3.88.0

- **Notch (Nectar):** A spring-animated island at the top center of the screen. Reach the top edge to open it: the song that's playing (cover, play/pause, next/previous), volume, weather, clock, calendar and what Claude Code is doing right now (a mascot and an orange dot while it waits for you). It hides in fullscreen games, videos and presentations and never blocks your clicks. The interface comes from the open-source [Nectar](https://github.com/kua8/Nectar) by kua8; Masa supplies the music, volume and Claude Code data. Turn it off in Settings → General → Notch.
- **License is now GPL-3.0:** Nectar is GPL-3.0, so Masa is too from this version on. The code is still open and free; earlier versions stay MIT.

## 3.87.1

- **Picking a wallpaper works again:** After you set your own wallpaper, Masa turned its background off, and picking a Masa wallpaper (or a pixel wallpaper from your photo) in Look then changed nothing. Now picking one turns Masa's background back on and applies it right away.

## 3.87.0

- **Guide:** A step-by-step tour with the mascot: the buttons on the desktop, My desk sections, Look, Cards, moving cards around and searching settings. It shows once on first launch; start it again any time from Settings → General → "Start guide".
- **Updates install themselves:** Once a new version is downloaded, Masa updates itself after the PC has been idle for 5 minutes and reopens in a few seconds; your cards stay put. Turn it off in Settings → General → "Install updates automatically".
- **Update reminders:** While an update is waiting, an "Update" button appears at the bottom right of the desktop, with a reminder every 3 hours. Masa now checks for updates every 2 hours and when the PC wakes from sleep.

## 3.86.1

- **Readable text in the pixel calendar:** Month, days and day details now use the cards' font, drawn sharp; the background and marks stay pixel.
- **Holy night fasts:** The days of Raghaib, Miraj, Barat and Mawlid are marked as voluntary fasting days (teal in the calendar), with a reminder the evening before.

## 3.86.0

- **Islamic days card:** Today's Hijri date, tonight's holy night, today's and (in the afternoon) tomorrow's fast, iftar and suhoor times in Ramadan, and the next holy nights and Eids with days left. Dates follow the Diyanet calendar (2026–2029) and work offline. Settings → Cards → "Islamic days".
- **Pixel calendar:** Click the calendar button on the pixel card, or the wall calendar in the room or scene, and the scene turns into a chunky pixel wall calendar: holy nights get a gold dot, Eids are green, Ramadan purple, sunnah fasts (Arafah, Ashura, white days, Shawwal) teal. Click a day to see its Hijri date, holy night and fast. Arrows, the wheel or ←→ change the month; Esc or X closes it.
- **Reminders:** A notification on holy nights and Eid, and the evening before Ramadan and sunnah fasts. The mascot says it too. Settings → Cards → "Islamic day reminders".
- **Holy night decorations:** Lanterns and a crescent over the scene on holy nights; the wall calendar's header turns gold on Islamic days.

## 3.85.2

- **The mascot stays put again:** Dragging is gone; it always sits below the cards on the right. A mascot you moved returns there by itself.

## 3.85.1

- **Mascot question box removed:** Clicking it still tells you something useful right now, but no question box opens below. Clicking again closes the bubble.

## 3.85.0

- **Friday reminder:** On Fridays you get a "Blessed Friday" notification 45 min before dhuhr (while the prayer times card is on; can be turned off in Settings → Cards).
- **The mascot speaks up:** It tells you in a bubble about Friday, prayer times coming and starting, a class within 10 min, rain within an hour, an exam today or tomorrow and unfinished tasks in the evening, plus a short morning summary. Each once a day; quiet during focus and at night. The bubble's button opens the related page. Turn it off in Settings → Cards → "Mascot speaks up on its own".
- **Ask the mascot:** Click it for something useful right now, with a box to ask: "weather", "maghrib time", "Friday", "next class", "any match", "exam", "to-do", "time".
- **Move the mascot:** Drag it anywhere and it stays there. Settings → Cards → Mascot position → "Put it back" returns it below the cards.
- **More lively:** Smooth pose changes; it waves and leans toward your cursor when you hover, and looks toward a card you click.

## 3.84.0

- **Prayer times card:** The six daily prayer times (fajr, sunrise, dhuhr, asr, maghrib, isha) for your weather city, using the Diyanet method. The next prayer and the time left are shown on top, the current one is highlighted; after isha it shows tomorrow's fajr. You can get a notification at each prayer time. Times are saved, so it works without internet too. Turn it on in Settings → Cards → Prayer times.

## 3.83.1

- **Masa no longer changes your wallpaper on start:** Even with the Masa background turned off, Masa's old picture came back as the wallpaper every time it started. Now Masa leaves the wallpaper alone when its background is off, and if you changed your wallpaper while Masa was closed it keeps yours and turns its own background off.

## 3.83.0

- **Rain warning:** The weather card has a new line based on the hourly forecast: "Rain 16:00 · 80%", or "Raining · stops around 18:00" while it rains, with a snowflake for snow. On the first start of the day you get a "Rain today, don't forget your umbrella" notification if rain is expected, and "Rain is coming" when it starts within an hour.
- **Temperature was wrong or empty on some computers:** The GPU temperature is now read the same way Task Manager does it; it works on NVIDIA, AMD and Intel and doesn't wake a laptop's graphics card. On computers where Windows reports a fixed value that never changes, that wrong value is no longer shown. With LibreHardwareMonitor running, "distance to TjMax" and GPU readings are no longer mistaken for the CPU temperature. Hover the temperature row to see where the value comes from.

## 3.82.0

- **The matches card stays short:** With many teams selected the matches card kept growing down the screen. Now the first 2 matches are shown and the rest scroll inside the card with the mouse wheel; the top of the next match peeks out faded at the bottom, and the fade goes away at the end.

## 3.81.8

- **Cards open filled even before the internet is back:** The Events, Game deals, Weather and Exchange rates cards keep the last data they fetched. When Masa starts or a source site stops responding for a while, the card shows that data instead of staying empty, and refreshes on its own once the site is back. (Matches are live scores, so they are never shown stale.)

## 3.81.6

- **The Cafeteria card no longer disappears:** When kykyemek.com didn't respond, the card was hidden entirely. The last menu fetched is now saved; even if the site is down or Masa restarts, the card keeps showing it with a "can't be fetched right now" note. With no menu at all the card shrinks to a one-line notice that opens the site when clicked.

## 3.81.5

- **Antivirus warning fixed:** Some antivirus programs (Avast "IDP.Generic") blocked masa-yardimci.exe. To move desktop icons out from under the cards it wrote into Explorer's memory, which antivirus programs mistook for something dangerous. Icons are now moved through Windows' own desktop interface and no other program's memory is touched. The helper now carries a name and version in its file details.

## 3.81.2

- **The output device list on the Sound card is readable:** The headphones/speakers dropdown showed white text on a white background; it now has light text on a dark background with the selected device highlighted.

## 3.81.1

- **The pinboard can be turned off:** Turn off Settings → Cards → Pinboard (or hide the card in Edit mode) and Ctrl+Alt+V is freed for other apps. The "Clear" button on the card removes all notes in one click.

## 3.81.0

- **Pinboard card:** Copy a link, some text or an image (screenshots too) and press Ctrl+Alt+V: it's pinned to your desktop like a note. Click a link to open it in your browser, click text to copy it back, click an image to open it full size. Up to 8 notes stay; each one slowly fades and disappears within a week, or remove it right away with ×.
- **The mascot reacts to music and focus right away:** It changes its pose as soon as a song starts, a focus round begins or the internet drops.
- **Fix:** Copying your weekly/monthly recap to the clipboard works again.

## 3.80.0

- **The mascot now lives on your desktop:** It sits under your cards on the right and changes with what you're doing: headphones and a little dance when music plays, thinking while you focus, a cap and a book 3 days before an exam, a ball while your team plays, a happy jump at goals and finished focus rounds, sad when the internet drops, asleep at night. Click it and it says something about the moment; double-click and it cheers. Turn it off in Settings → Cards → Mascot. (The old pixel creature is gone.)

## 3.79.0

- **Setup builds your desk from your answers:** The new "What should be on your desk?" step shows a small sample of every card (weather, dates, markets, to-dos, poem, subscriptions…). Click the ones you want and only those come to your desktop; the mascot explains each card as you hover over it.
- **Pick your city from a list:** The 81 provinces of Türkiye filter as you type: "sa" brings up Sakarya and Samsun; pick with the arrow keys and Enter, or click. The city box in Settings works the same way. Provinces are found without internet, so the weather shows up right away.

## 3.78.1

- **Uninstall completely in one go:** Settings → General → "Uninstall Masa completely". Click it twice and Masa closes, uninstalls and deletes your settings, notes and all its data; desktop icons come back if they were gathered, and your wallpaper and lock screen go back to how they were.

## 3.78.0

- **Meet Masa's mascot:** The lilac card from the logo is now a character with arms, legs and 14 poses. It welcomes you on first run, waves and blinks; it puts on a cap, holds a ball or wears headphones for the student, football and music options, holds a palette on the look step and jumps for joy at the end.
- **Mascot in the installer too:** While Masa installs, the mascot carries a stack of cards and cheers when it's done.

## 3.77.1

- **Fix:** When you reordered shortcuts by dragging, the new order wasn't saved if the pointer was slightly outside the tile when you let go, and the old order came back after a restart. It's now saved every time.
- **Direct download:** The "Download" buttons on the site and the GitHub page now go straight to the latest installer instead of the releases page; one click and it downloads.

## 3.77.0

- **New installer screen:** The installer no longer shows a plain Windows dialog. Masa's own glass card opens in the middle of the screen: the mascot lays out cards, a progress bar fills up, and when it's done it says "Your Masa is ready!" and opens Masa for you.
- **New first-run setup:** The setup questions were redesigned. Masa's mascot explains each step in a speech bubble, tells you what an option does when you hover over it and cheers when you pick something. Smooth transitions between steps, a progress strip at the top, and it fits on small screens too.

## 3.76.2

- **Fix:** Rain, snow and other scene motion sometimes sped up for a few seconds (at the turn of the minute, when the weather changed, after hiding and showing the cards). The scene now always plays at its own speed.

## 3.76.1

- **Fix:** After hiding and bringing back the cards, the pixel scene could look blocky and blurry (its size was measured mid-animation and stuck). The scene is now always drawn at the card's real size.

## 3.76.0

- **Your own wallpaper stays:** If you set your own wallpaper in Windows while Masa is running, Masa no longer paints over it. It notices the change, turns off its desktop background and lets you know; the cards stay. To turn it back on: Settings → Desktop background.

## 3.75.0

- **Hide button folds into the logo:** When you hide the cards (drawer, dither or paper plane), your chosen Masa logo now stays in the top-right corner instead of a small pixel sign. The cards fold into it and come back out when you press it.

## 3.74.0

- **26 more logos:** Settings → Logo now also has ASCII marbling, Cappadocia, Peacock feather, Tulip marbling, Backgammon, Terminal ghost, Marbling, Night marbling, Rune stone, Spellbook, Tide marbling, Toast, Celestial map, Iznik tile, Vampire, Agate, Gamepad, Alchemy glass, Dragon scale, Ink rings, Sleepyhead, Beehive, Disco, Northern lights, Hourglass, Autumn. That makes 52 special designs next to the six colors.

## 3.73.3

- **Fix:** the taskbar could show Electron's atom icon instead of Masa's. The development copy now registers with Windows as a separate app.

## 3.73.2

- Same as 3.73.1: fix for the wrong taskbar icon after changing the logo (made a release pipeline test sturdier).

## 3.73.1

- **Fix:** after changing the logo, Masa's icon on the taskbar showed up wrong. The small sizes of the shortcut icon are now written in a format Windows reads everywhere.

## 3.73.0

- **Shortcut icon changes too:** the logo you pick in Settings → Logo now also goes on the Masa shortcut on your desktop, in the Start menu and pinned to the taskbar. Switching back to the original logo restores the shortcut. After an update, Masa puts your logo back on the shortcut when it starts.
- **Fix:** two lines on the English lock screen clock were still in Turkish.

## 3.72.0

- **10 more logos:** Settings → Logo now also has Ice, Pirate, Tea, Football fan, Astronaut, Camping, Pencil sketch, Lava, Cotton candy and Jelly. That makes 26 special designs next to the six colors.

## 3.71.2

- Same as 3.71.0: 16 new logos (made the folder finder test in the release pipeline sturdier).

## 3.71.1

- Same as 3.71.0: 16 new logos (made the opening animation test in the release pipeline sturdier).

## 3.71.0

- **16 new logos:** Settings → Logo now has special designs next to the six colors: Pixel, Headphones, Aquarium, Samurai, Half skeleton, Crescent, Felt, Painting, With a cat, New Year, Galata, Cassette, Grass block, Rain, Fez and Old computer. The logo you pick shows in the tray, the taskbar, notifications and the opening animation.

## 3.70.1

- Same as 3.70.0: opening animation and new hide button styles (fixed a test in the release pipeline).

## 3.70.0

- **Opening animation:** when Masa starts, the logo bounces in at the middle of the screen, then shrinks and flies to the top of your cards; the cards come out from there one by one. Turn it off in Settings → Cards → Opening animation. It doesn't play when Windows animations are off.
- **New hide button styles:** there are now three: **Drawer** (cards slide into the button and spring back out), **Dither** (cards dissolve in place in a checkered pixel pattern) and **Paper plane** (each card folds up and glides to the button). If you had picked one of the old styles, you're switched to Drawer.

## 3.69.0

- **6 styles for the hide button:** the hide button on the cards isn't just a black hole anymore. Pick one in Settings → Cards → Hide button: **Black hole**, **Dust** (cards turn to pixel dust and blow away), **Deck of cards** (gathered into a deck, dealt back face up), **Old TV** (switch off like a tube screen), **Bubbles** (float away as bubbles, pop back) and **Dominoes** (topple one by one, stand back up). Each style has its own button icon and pixel sign left on the desktop.
- **Fix:** when the Recap page opened early, Save and Copy did nothing.

## 3.68.0

- **Small screens:** on small screens like 1366×768 or 1024×720 the settings window opens narrow; the left menu then shows only icons (hover for the name) and two-column sections stack; the close button, mood buttons, descriptions and the look code box no longer overflow.
- **Layout mode:** with every side card on, the Dorm meals card slipped below small screens.
- **Look link:** when Masa was in the background, an opened link's code sometimes wasn't filled in.
- **Updates from GitHub:** every version is published on GitHub (installer + update info); installed Masas find it there, download it and show a notification.

## 3.67.0

- **Update notifications:** when a new version comes out, Masa downloads it in the background and shows a "Masa update ready" notification; click it to install right away and restart Masa, otherwise it installs the next time Masa starts. The old version is removed in place (only one Masa stays), and old downloaded installers are deleted when the new version starts.
- **Security:** only Masa's own pages can reach its main process; no window can open new windows or go to outside addresses; camera, microphone, location and notification permission requests are denied; text in a masa:// link can't be read as a command-line flag. A security test now checks all of this on every release (406 broken and malicious inputs, requests from a foreign page, path traversal, inline scripts).
- **Fix:** in Recap, pressing Save or Copy before the card was drawn did nothing.

## 3.66.0

- **Open folder finds everything:** not just Desktop, Documents and Downloads anymore; your whole user folder, the other drives, folders at the root of C:\ and app folders in Program Files are searched. Every file type is found ("package json", "notes md", "setup exe"). The list builds in the background when Open folder opens (about 1 s here) and is released from memory after 20 minutes of no use; Windows and system folders are skipped.
- **Desktop shortcut:** the installer puts a Masa shortcut with the new logo on your desktop; the Start menu and desktop icons show the new logo right after installing.
- **Sound card fixed:** with the music indicator on, the Sound card was sometimes empty (the helper defined the same Windows audio object under two names, and the second use failed).
- **Cards don't overflow:** when lyrics appeared or an app was added to the Sound card, cards could slip below the screen; they're refitted as soon as that happens.
- **Hanging clock:** briefly showed a wrong "25:00" while opening.
- **Lock screen picture:** it was cut off and logged an error when the computer went to sleep; it no longer tries during sleep and retries after waking.
- **Fewer log errors:** if the card window handle file is locked at that moment, it's rewritten shortly after.

## 3.65.0

- **New logo:** Masa's new face: two stacked glass cards and a smiling face. The app icon, installer and Start menu use it.
- **Pick your logo:** Settings → Logo has six colors: Masa, Turquoise, Lavender glass, Sunset, Matte sage, Night blue. The one you pick changes right away in the tray, the taskbar, Masa's windows and notifications, and shows in the top left of the settings window.
- **Fix:** with every card on and the thick-bordered Shadow block style, the Sound card slipped below small screens.

## 3.64.0

- **Claude Code in your room:** while Claude Code works, a small laptop appears on the desk in the pixel room: code scrolls on its screen, an orange "?" blinks when Claude asks you something or waits for approval, and the screen turns green with a check mark when it's done (it stays for 3 minutes).
- **What's new:** after an update the settings window opens once and shows what changed, with your own pixel scene on top. Press "Great" and it won't show again.
- **Share your look:** Settings → Appearance → "Link" copies a share link. When a friend clicks it, Masa opens and previews the look; pressing Apply puts your wallpaper, scene, card style and clocks on their desktop. You can also paste a link into the code box.
- **Second screen:** if you have two screens, Settings → Cards → Pixel room → Second screen puts your pixel scene and a big clock (date, weather, next countdown) in the bottom right of the other screen. It stays behind your apps and never blocks clicks.
- **English:** Settings → General → Language. Cards, settings, first-time setup, notifications and the tray menu switch to English; new installs start in English when Windows isn't in Turkish.
- **Safe start:** if Masa closes while starting twice in a row, the next start resets the card layout and look and tells you with a notification. Your dates, to-dos, notes and screen time stay; old settings are saved in veri-guvenli.json.
- **Keyboard and screen readers:** in settings Ctrl+1…9 jumps to the sections and Ctrl+F goes to search; on desktop cards the focused button shows a clear ring; unnamed buttons and fields got labels for screen readers.
- **Smaller installer:** only the Turkish and English language files ship, with maximum compression.
- **Fixes:** in Layout mode the ⤢ × corner buttons no longer cover the text in the card header (shortcut, CPU %). When an app starts playing sound the cards are refitted (the Sound card used to slip below the screen).
