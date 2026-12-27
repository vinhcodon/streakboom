# Privacy and your data

The reference for what Peak reads, keeps and sends. The principles behind it are the charter's article 4 and [ADR-0031](decisions/0031-the-sensory-contract-and-senses.md). The website's [privacy page](https://streakboom.com/privacy/) says the same in plain words; the README's promises are the short version. If you change what Peak reads or sends, change this file, the README promise, the app's Settings text and the website in the same release.

Streakboom has no account and no server of its own. With no API key entered or stored, the app contacts only GitHub, to check for updates (and the installer fetches Microsoft's WebView2 runtime if Windows lacks it). Once you type a key in Settings, Brain, or store one, the app also contacts the AI provider you chose, as listed below.

## API keys

- Your API keys are stored in the Windows Credential Manager, one entry per brain (`gemini-api-key`, `claude-api-key`, `openai-api-key`; service `streakboom`), and sent only to the provider you chose, in a request header. They are never written to a file or sent to any other window of the app.
- Paws uses the key you set for Peak. The one exception is a computer where an earlier test build stored a separate key for Paws (the same name with `-paws` added); that key is then used for Paws instead. No field in Settings sets one.
- Uninstalling does not remove the keys. Remove them in Settings, Brain, **Remove key**, for each brain you gave a key (it removes the key of the brain chosen there). A separate Paws key from an earlier test build is not removed by that button; it can be removed in Windows Credential Manager.

## What the AI provider receives

With no key entered or stored, nothing is sent to any provider, and Peak (and Paws, if invited) says only scripted lines. With a key:

- **While you connect.** Once you have ticked the age box and typed a key that looks complete, the app asks the provider which models that key can use, before the key is saved. **Connect** then has the provider write a greeting from Peak's character text and a short hello (if that model fails, the app may ask for the list of models and try another), and stores the key only if a greeting comes back. With a stored key, Settings, Brain lists the models again, and if a model is missing or overloaded the app asks the provider for its list of models and tries another one.

- **Each message you send to Peak** (an ordinary reply) carries Peak's character text, the name you asked to be called (if you set one in Settings, General, "Call me"; it is sent even with the memory switch off, and you remove it by emptying that field), the recent lines of the chat, and your computer's local time, the date with the weekday and the part of the day (for example `10:05, Saturday 14 November 2026, morning`), so the model does not guess them and can turn "today" into a day to keep. No time zone and no place are sent. If the memory switch is on (below), it also carries the facts Peak noted about you and the list of days you asked it to keep (not while Paws visits). While Peak has just asked you whether to keep a day and waits for your answer, that one date and its words go along too, whatever the switch.
- **Noting facts.** While **Remember things I tell it in chats** (Settings, Memory) is on, which it is by default, the app sends a separate request to the same provider every 4 chat messages, with the recent chat lines and the facts already noted, to pick out a few new ones. It also sends one right after you let Peak keep a day, if the habits switch (**Remember my habits**) is on too. These requests count toward a daily limit of their own. With the memory switch off, no such request is made, and neither the facts nor the list of kept days is sent.
- **Unprompted lines.** Now and then, when Peak would say something on its own, a connected brain may write the line instead of a scripted one. The request carries Peak's character text, the hour and the part of the day (no date), Peak's mood, and the name of the moment (for example `night`, or `long` when Streakboom has run for 90 minutes or more). At most 6 such lines a day. They have no switch of their own: Quiet mode, or having no key, stops them.
- **A short remark after a fall** (Settings, Brain, on by default): after Peak falls, a connected brain may write one sentence for it. What is sent is Peak's character text, the name of the event (for example `ground_lost`) with a short description of it, and five numbers about how Peak feels, never anything about your windows or screen. It counts toward the same 6 unprompted lines a day.
- **Paws, only when you invite it.** Paws comes into the chat box when you choose Invite Paws in from the tray menu or type call Paws. It uses the same brain. Each pet's reply in the chat box is its own request.
  - Paws's request holds its character text, your local time and date (as for Peak), a short note on who is in the room, the name you asked to be called (if you set one), and up to 8 recent lines Paws heard: your messages to it or to both, its own lines, and Peak's lines said to it.
  - The app never attaches to Paws's request the facts Peak noted, the days you asked Peak to keep, or anything Peak notices around it. If your own words or Peak's lines among those recent lines mention them, Paws receives those words.
  - While Paws is visiting, Peak's requests are as in a chat with Peak alone (with the noted facts if that switch is on), plus the same note on who is in the room and recent lines from the shared chat, Paws's lines to Peak included. The days you asked to keep are not attached while Paws visits. Once Paws has gone home, Peak answers as in a chat with Peak alone.
  - Paws reads nothing on your computer: it has no senses of its own.
- **The chat itself** is kept in memory only: one shared chat of the last 40 lines since Streakboom started. Ending a visit or closing the chat box does not empty it, so recent lines can come from an earlier visit. `/clear` in the chat box empties it, and it is gone when Streakboom closes.
- **The daily limit.** Peak and Paws share one count of chat messages a day: 60, or 120 on a day Paws has joined.
- **The providers' rules.** Each provider's own terms apply to what you send. Google's [Gemini API terms](https://aistudio.google.com/docs/terms) (effective 23 March 2026) say that the API is for developers building "for professional or business purposes, not for consumer use", that users must be 18 or older, and that only paid services may be used when an app is made available to users in the European Economic Area, Switzerland or the UK. They do not say how this applies when each person brings their own key, as in Streakboom: read them before you use a Gemini key. On its unpaid services, the terms say, Google uses what you submit and the answers to improve its products, human reviewers may read them, and you should not submit personal information there; for the EEA, Switzerland and the UK the data terms of the paid services apply even to unpaid quota. For Claude and OpenAI, what you send goes to Anthropic or OpenAI to be answered; see [Anthropic's terms](https://www.anthropic.com/legal) and [OpenAI's terms](https://openai.com/policies). The app shows a note on this before you connect.

## What Peak remembers

Stored on your computer in `memory.json`. Settings, Memory shows it and has two switches (habits, and things told in chats). There you can edit or delete each noted fact, delete each kept day or all of them, send Peak's usual place back to the default, forget the habits, or **Forget everything**. The names are set in Settings, General.

- The names you gave.
- Coarse habit counts: how many sessions began in each hour of the day and on each weekday.
- Touch counts and milestones.
- Up to 20 short facts noted from your chats (see Noting facts above).
- **Days you ask Peak to keep.** If you tell Peak in the chat to remember a day (a birthday, an anniversary) and answer yes to its question, the date and a few of your own words are kept: at most 24 days, 40 characters each. They are sent as described above, under the same switch as the facts. The cheer on the day is a scripted line that needs no key.
- **Peak's usual place.** If you tell Peak "sit here" (or "this is your spot"), one number is kept: how far along the floor of the screen Peak stood (0 to 100%). Settings, Memory shows it and has a button back to the default; **Forget everything** removes it too.
- Whether Peak has already introduced Paws (yes or no). **Forget everything** keeps this flag, the two switches, and whether the one-time note about noted facts was shown, so that neither is repeated.

## Usage stats (off by default)

- If you opt in, the app records funnel event names (for example "opened the chat") and timestamps with a random id, in a local queue on your computer. Nothing is sent automatically; **Settings, Privacy, Copy stats** puts it on your clipboard so you can share it by hand. Opting out deletes the id and the queue.
- A second switch, **Daily activity counts**, adds a few numbers per day: scratches, rubs, pokes, messages sent, lines the pet said and you reacted to, minutes the app ran, times Quiet mode was switched on. Only counts, never text. Anyone who agreed to the first, narrower wording is asked again and is not counted until they say yes; turning the switch off deletes the numbers.
- Details: `spec/05-north-star-metrics.md`.

## What Peak notices around it

All of these readings are kept only in memory, never written to a file or sent anywhere, and gone when Peak closes. Peak never reads what you type, which keys you press, what is on your screen, window titles or app names.

- **Activity.** *When* you last used the keyboard or the mouse (one number, never which keys), where the pointer is, and whether the primary mouse button is pressed, so it remembers where you last clicked and can guess which row you are typing on.
- **Under its feet.** What kind of thing is just under Peak (the bare desktop, the taskbar or some window), and, only while it stands there, an opaque number that says "the same window as a moment ago", so it notices when that window is closed, minimized or dragged away. A window's class name is looked at only to tell the desktop and the taskbar from other windows, and is dropped at once.
- **A coarse picture of where windows are** (Settings, Privacy, **on** by default; switch it off there). A grid of 16 by 9 squares, each noted as the bare desktop, the taskbar or some window, with an opaque number that tells which squares belong to the same window. No titles, names or contents. Peak uses it to hop up onto a window's top edge, to climb along a window's side, to find what it lands on when it falls, and to find the ends of the ledge it stands on after a landing. It goes up by itself at most once in five minutes, and only when you are not working and not in Quiet mode; when it falls or lands, it looks at the grid at once.
- **Covered or not.** When the Start menu or Search is opened over Peak, it asks the system whether something it cannot be raised over is at a few points of its body and, if so, hops to the nearest place where nothing is. Only "covered or not" at those points is used.

## On a Mac (not released yet)

There is no Mac version to download. In the version built from source everything above holds, with these differences:

- **Keys** are in the macOS Keychain instead of the Windows Credential Manager.
- **Full screen.** Peak and the chat box step out of sight while a program fills the screen and something keeps the display awake, such as a film. For this the app reads one number from macOS: how many programs ask it to keep the display on. Not which ones, nor why.
- **The program before the chat box.** While the box is open the app keeps the process number of the program that was in front, only to give the keyboard back to it. Its name is not read.
- **The shortcut** you may set for the chat box is registered with macOS, which tells the app only that this combination was pressed. The app watches no other key and asks for no permission for it.
- **Screen Recording.** Test builds have an experimental switch for a very small grey picture of the screen (off by default). macOS then asks you for the Screen Recording permission, and only when you turn the switch on. An ordinary build has neither the switch nor the picture.

## Files on your computer

The app's own files are in `%APPDATA%\com.streakboom.app\` (the WebView2 data that Windows keeps for the app is in `%LOCALAPPDATA%\com.streakboom.app`):

- `state.json`: window position, Quiet mode, the brain in use and the chosen models.
- `pet.json`: everything else about the pet, including the date of the day Paws last joined (for the daily limit).
- `memory.json`: what Peak remembers (above).
- `duo.json`: which pets are out.
- Small logs, never sent, with no words of yours, no titles and no pictures:
  - `update-trace.log`: one line when an update starts to install, and one when it fails (see Updates).
  - `perch-trace.log`: one line each time Peak tries to climb or hop onto a window edge (which rule stopped it, and numbers such as how many ledges the grid showed).
  - `leave-trace.log`: names and numbers about how Peak leaves a place.

When you uninstall, tick **Delete the application data** (the uninstaller is in English only) to remove Streakboom's two data folders: `%APPDATA%\com.streakboom.app` and `%LOCALAPPDATA%\com.streakboom.app` (the second holds the WebView2 data). The box is not ticked by default, and an update never removes them. Your API keys are not in either folder, and uninstalling does not remove them: see [API keys](#api-keys) and [Removing everything](features.md#removing-everything).

## Updates

- The app reads a small manifest from GitHub to see whether there is a new version. Settings, General has three choices: **Install automatically**, **Ask me** (the default: it checks in the background and downloads only when you say yes) and **Don't check** (no background checks; **Check for updates** in Settings, About still asks GitHub when you click it). The installer is downloaded from GitHub's release assets, and only an update with a valid signature is installed. GitHub sees the address of the connection, like any server.
- When an install starts, the app writes one line to `update-trace.log` (the version it comes from and the one it goes to). If the download or the install fails, it asks `api.github.com/rate_limit` once (a page that does not use up the quota), with the fixed program name `Streakboom-updater` and nothing about you, and writes one more line: the server's answer as a number (such as 403) and how many unsigned calls GitHub says are left for your network. Capped at 64 KB.

## The website

The website is a separate thing from the app and measures its visitors in its own way (Cloudflare, GitHub Pages, Microsoft Clarity and a sticker counter). Its [privacy page](https://streakboom.com/privacy/) lists who receives what; the details are in [`website.md`](website.md).

## Preview and developer builds only

A Stable build has none of the following, and takes no picture even if the checkbox was switched on in a Preview (ADR-0207).

**A known fault, until the next Preview release.** In Preview builds up to 0.11.11, with the coarse picture of where windows are switched off, the grid is still read while the grey picture is on or the tester layer is open. It stays in memory only and is not sent. A fix is coming; the Preview release that carries it removes this paragraph.

- **A small grey picture of the screen.** Settings, Privacy has a checkbox, off by default: Let Peak look at a tiny grey picture of the screen, to move out of the way of what you see. The tray has an item for the same picture, and a layer can draw what Peak believes about the screen, for testers.
  - When it is on, about every ten seconds while Peak is awake (about once a second with the layer open), Peak asks Windows for a grey picture of the screen 192 cells wide (at most 216 tall, 108 on a 16:9 screen).
  - The picture is small, but it can still contain readable text, especially large or zoomed text. Peak does not recognise text; it only asks which cells are empty and where the brightness changes sharply. It uses that to walk or hop to a clear place when its body covers a good part of what you see, when you ask it to step aside, and before it dozes off.
  - For the instant of the capture Peak asks Windows to leave its own small windows out (the pet, its bubble, the layer), but not the chat box: when the box is open it can be in the picture. If Windows refuses, that picture is thrown away. While the layer is open, a first picture is also taken before Peak's windows are left out, to count how much of it they cover; it is dropped in the same way.
  - The picture is kept in memory for an instant and is never saved, logged or sent. It is not taken while you are in a full-screen program, presenting or away (the session locked), and a black capture is dropped.
- **Notes of the experiment.** `bubble-trace.log` records when Peak's speech bubble window is made, fitted, hidden or destroyed (words such as `made` and `hide`, and numbers). `loop-trace.log` and `chat-trace.log` in the data folder: one line for an action Peak made (a name such as `act poke`), for a look at the picture (a number) and for a chat message that reached the daily gate (the gate's answer, the number of characters and the count of the day; never the words). Cut to the newest half past 64 KB, never sent.
