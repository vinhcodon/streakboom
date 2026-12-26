// The text of the site in English, Vietnamese and Japanese: the single source the page builder (scripts/build-site.mjs)
// fills the templates from. These strings are our own (never user or network content), so the keys listed in
// HTML_KEYS (and only those) may carry HTML. Placeholders: {version}, {date}, {exe}.
import { SCENES } from "./scenes.js";

/** Shown at the top of every story chapter whose text is an AI translation that no native speaker has read yet (ADR-0195); the line is Voice's. */
export const STORY_AI_NOTE = {
  ja: "この章の日本語はAIが翻訳したもので、日本語を母語とする人にはまだ読んでもらっていないため、不自然な表現があるかもしれません。",
};

export const STRINGS = {
  en: {
    title: "Streakboom: meet Peak, a desktop pet cat for Windows", nav_install: "Install", nav_privacy: "Privacy", nav_faq: "FAQ",
    hero_title: "Meet Peak: a little cat that lives on your screen",
    brand_slogan: "Beside you, not instead of you.",
    tg1: "Can't write emails. Very good at sitting next to you.",
    tg2: "It's not good at anything. It's just there.",
    tg3: "A cat for people too busy to keep a real one.",
    tg4: "A pet for people with no time for a pet.",
    tg5: "A cat without the litter box.",
    tg6: "The only coworker who never schedules a meeting at 5 p.m.",
    tg7: "Sits on your screen, not on your head.",
    tg8: "You're away, it sleeps. You're back, it's glad.",
    tg9: "When you work, it steps aside. When you pause, it drops by.",
    tg10: "No reminders, no demands. Just a flick of the tail.",
    tg11: "Free, open source, and still can't write emails.",
    tg12: "It doesn't fix your code for you. It'll be there while you do.",
    hero_lead: "<strong>Peak</strong> is a small friend who makes the workday lighter and leads you back to real life. It keeps you company and makes way when you work next to it. Free, open source, for Windows.",
    download: "Download for Windows", see_more: "See what it does",
    share_btn: "Send link to my PC", link_copied: "Link copied",
    other_os: "Peak runs on Windows 10/11, so this device cannot install it. Send the link to your PC and download it there.",
    direct_dl: "Download the .exe anyway",
    dl_all: "Release notes and other versions",
    ls_text: "View in English?", ls_close: "Close",
    cs_title: "Code signing policy",
    cs_p1: "The installers are not code-signed yet, so Windows SmartScreen warns when you run one: choose More info, then Run anyway. The project is preparing to apply for free code signing from SignPath.io (certificate by SignPath Foundation), which needs releases to be built automatically in public CI first.",
    cs_team: "Team: Vinh Codon (@vinhcodon on GitHub) is the author, reviewer and approver (one person).",
    cs_privacy: "Privacy: the program uses the network only to check for updates at GitHub (you can turn this off) and, if you add your own key, to chat with the provider you chose. Nothing else is sent.",
    cs_full: "The full code signing policy (GitHub, in English)",
    dl_started: "Your download has started. Open the file when it finishes. If Windows says it protected your PC, choose More info, then Run anyway.",
    alpha_note: "An early release ({version}), Windows 10/11 only. Made for adults (18+). The installer is not code-signed yet, so SmartScreen warns: choose <em>More info</em>, then <em>Run anyway</em>.",
    demo_hint: "Try it: move the mouse near Peak, click it, or pick a pose.",
    pose_idle: "Idle", pose_happy: "Happy", pose_purr: "Purr", pose_sleep: "Sleep", pose_walk: "Walk", pose_gasp: "Surprised", pose_sad: "Sad", pose_curious: "Curious",
    feat_title: "A companion, not an assistant",
    feat_sub: "Lovable with no AI at all. Bring your own key if you want it to chat.",
    f1_h: "🐈 Alive without AI", f1_p: "A mood and closeness model, 265 hand-written lines per language, each said once before any repeats (some use your name, the time or the weekday, only when it knows them), with answers that change in stages when you repeat something (the sarcastic ones can be turned off with \"gentle tone\"), and no guilt: it never dies or starves, and your absence costs nothing. A few of its lines point, gently, toward a person or a window.",
    f2_h: "👆 Gestures, not buttons", f2_p: "Sweep over its head to scratch, over its belly to rub (it usually loves it; sometimes it is a trap), click to poke, right-click to ask it to step aside, double right-click to send it to its usual place, drag to carry it. Its eyes follow your cursor when it is over the pet.",
    f3_h: "🧠 Bring your own brain", f3_p: "Add your own Gemini, Claude or OpenAI key and double-click to chat. It answers in the language you write in, and each answer comes with a feeling the pet acts out. Your key is stored on your computer and sent only to the provider you chose. Paws, a dog who visits Peak, can come to the chat when you invite it.",
    f4_h: "💭 Remembers a little", f4_p: "What to call you, a usual part of the day, milestones, and, if you have a brain, a few short facts from your chats (you can switch that off). You can see, edit or forget all of it in Settings, Memory.",
    f5_h: "🤫 Polite", f5_p: "Quiet in fullscreen apps, at night (23:00 to 07:00 by the clock) and in Quiet mode. Peak decides when to speak, and speaks on its own only when you are not working. Never takes keyboard focus for plain speech.",
    f6_h: "🍃 Light", f6_p: "About 100 to 120 MB of memory with Peak alone; about 180 MB while Paws visits or the chat box is open, with short peaks up to about 215 MB (measured on one laptop). Processor use, measured on one computer so far: about 4 to 6% of one core while it stands still, and a median of about 9 to 11% in normal use.",
    use_title: "How to play with Peak",
    g1_a: "Sweep the cursor over its head", g1_b: "Scratch: it is happy and gets closer to you",
    g2_a: "Sweep over its belly", g2_b: "A belly rub: bliss, or sometimes a playful trap",
    g3_a: "Left-click once", g3_b: "A poke",
    g8_a: "Right-click it", g8_b: "It looks at the pointer, then walks away from it",
    g9_a: "Double right-click it", g9_b: "It goes back to its usual place",
    g4_a: "Drag", g4_b: "Carry it; it lands with a little squash",
    g5_a: "Double-click", g5_b: "Open the chat bubble",
    g6_a: "The tray icon", g6_b: "A click shows or hides Peak (with the chat box open, the first click hides the box); right-click for the menu (in your language): Settings, Invite Paws in, Quiet mode, Quit. Starting Streakboom again never opens a second Peak: it shows the hidden one",
    inst_title: "Install in three steps",
    s1: "Download <code>{exe}</code> with the button above, or from the <a href=\"https://github.com/vinhcodon/streakboom/releases/latest\">latest release</a>.",
    s2: "Run it. If Windows says \"Windows protected your PC\", choose <strong>More info</strong>, then <strong>Run anyway</strong>. It installs for the current user only, with no administrator rights.",
    s3: "Peak appears on your screen and shows a short tour. To remove it, use Windows Settings, Apps. To remove its data too, first use Settings, Brain, Remove key, then tick the box Delete the application data in the uninstaller.",
    inst_note: "Windows 10 or 11 (64-bit) with the WebView2 runtime; the installer downloads it if it is missing.",
    faq_title: "Questions",
    q1: "Is it really free?", a1: "Yes. The app costs nothing and the code is under the MIT license. An AI brain is optional and is billed by the provider you choose, under its own terms.",
    q2: "Why does Windows warn me when I run the installer?", a2: "The installer is not code-signed yet, so SmartScreen does not recognise it. Choose More info, then Run anyway. The source is public in the GitHub repository.",
    q4: "Does it work on Mac or Linux?", a4: "Not yet. It is Windows 10/11 only for now. A macOS version is an open idea with no date.",
    q5: "How do I get updates?", a5: "Peak can update itself: install automatically when you are idle, ask first (the default), or never check. Updates are signed and only installed if the signature checks out. If you have an old development build (0.1.x) that does not update itself, install the latest release once by hand; after that it updates normally.",
    upd_title: "Latest updates",
    upd_sub: "The newest entry of the <a href=\"/changelog/\">changelog</a>, in English.",
    rss: "Subscribe to releases (RSS)", foot_a: "MIT License. Made by Vinh Codon. Peak is an original character: the author chose the \"mochi cat\" direction from three concept sketches proposed by Claude, an AI assistant made by Anthropic, and the animation rig was written with Claude's help. The app has no image files for the cat: it is drawn entirely as vector shapes in code, under the same MIT license. The icons and the share image on this site are generated from that same code.",
    foot_bug: "Report a bug",
    f7_h: "🔄 Updates your way",
    f7_p: "It can install updates automatically when you are idle, ask first (the default), or never check. It can also start with Windows (off by default; it asks once, politely).",
    f8_h: "💚 Free and open source",
    f8_p: "The app costs nothing and the code is under the MIT license. An AI brain is optional and billed by the provider you choose.",
    q6: "Which AI brains work?",
    a6: "Gemini, Claude and OpenAI, in that order; you bring your own key. Gemini has an unpaid tier (with limits); Claude and OpenAI are paid. Only Gemini has been tried with a real key (the author's own try, on one machine); Claude and OpenAI have not, so they may have rough edges. A Claude Pro/Team or ChatGPT Plus subscription does not include API access. Read Google's Gemini terms first (see How it works).",
    q7: "Is there a limit on chatting?",
    a7: "Yes, a daily cap protects your provider's quota and your spending: 60 chat messages a day, or 120 on a day when Paws has joined (one count for both pets), and 6 unprompted lines a day. When Peak has talked enough it says so in its own words, with no numbers, and the count resets at midnight.",
    full_changelog: "Full changelog",
    f9_h: "🧍 Out of your way",
    f9_p: "While you work, Peak keeps still and quiet. If you work right next to it, it notices first, then makes way: it walks away, hops to another row, or yawns and curls up if there is no room. If the Start menu or Search opens over it, it hops out from under it. It guesses where your text is heading, so it can guess wrong. If the window it stands on is closed, minimized or dragged away, it freezes, jolts and falls to the window or ledge below, or to the bottom of the screen.",
    g7_a: "Type or click near it",
    g7_b: "It stays still and quiet, looks toward your work, then makes way (walks away) or hops to another row out of the path of your text",
    q8: "Does Peak read what I type or what is on my screen?",
    a8: "No. It never reads what you type, your screen, window titles or app names. It notices only plain signals: when you last used the keyboard or mouse, whether the primary button is pressed, where the pointer is, and what kind of thing is under its feet. The privacy page lists them.",
    pose_wake: "Wake up",
    description: "A free, open-source desktop pet for Windows 10 and 11. Peak, a small cat, makes the workday lighter and leads you back to real life. No AI or account needed.",
    nav_changelog: "Changelog",
    glance: ["Streakboom is an open-source desktop pet for Windows 10 and 11 (64-bit). The pet is Peak, a golden chibi cat.", "The app is free and the code is under the MIT license. An optional AI “brain” uses your own key (Gemini, Claude or OpenAI) and is billed by the provider you choose.", "Latest version: {version}, released {date}.", "It installs for the current user without administrator rights. Memory use is about 100 to 120 MB with Peak alone, about 180 MB while Paws visits or the chat box is open (measured on one computer).", "There is no account. Your API keys stay in the Windows Credential Manager.", "The installer is not code-signed yet, so Windows SmartScreen warns on the first run.", "Made by Vinh Codon. The source is on GitHub: github.com/vinhcodon/streakboom.", "The app's screens and Peak's built-in lines are in English, Vietnamese and Japanese (Japanese is a beta). With an AI brain, Peak answers in the language you write in.", "It is made for adults (18+)."],
    not_items: ["Not an assistant: Peak is a companion that is lovable with no AI at all.", "It does not read what you type, which keys you press, your screen, window titles or app names.", "Not available for macOS or Linux. A macOS version is an idea with no date.", "Not code-signed yet.", "The Claude and OpenAI brains have not yet been tried with real keys (Gemini has)."],
    priv_more: "Read the full privacy page",
    peak_alt: "Peak, a golden chibi cat. Move the mouse over it or click it.",
    poses_label: "Poses",
    pv_site_nocookie: "This website sets no cookies.",
    pv_site_bot: "The one exception is Cloudflare's bot protection: a small script that may keep a technical cookie to tell people from bots.",
    pv_site_none: "It has no analytics.",
    pv_site_pv_none: "It does not count page views.",
    pv_site_wa: "Cloudflare Web Analytics counts visits and load times; Cloudflare says it uses no cookie and keeps no visitor identifier.",
    pv_site_wa_eu: "Visitors in the EU are not counted.",
    pv_page_title: "Streakboom privacy: what it keeps, what it sends and to whom",
    pv_desc: "Streakboom has no account and no server of its own. What stays on your computer, what is sent when you add an API key, and what this website measures.",
    pv_title: "Privacy",
    pv_lead: "Streakboom has no account and no server of its own. With no API key entered or stored, the app contacts only GitHub, to check for updates, and GitHub sees the address of the connection like any server.",
    pv_more: "Details",
    pv_promises_h: "Peak promises",
    pv_sections: [{"id":"keys","h":"API keys","p":["Your key is kept in the Windows Credential Manager and sent only to the provider you chose. Once you confirm your age and the key looks complete, it is checked with that provider, even before Connect."],"more":["One entry per brain (gemini-api-key, claude-api-key, openai-api-key; service streakboom). The key travels in a request header, and is never written to a file or passed to another window of the app.","While you connect: once you tick the age box and type a key that looks complete, the app asks the provider which models that key can use, before saving it. Connect has the provider write a greeting from Peak's character text (if that model fails, the app may try another), and stores the key only if a greeting comes back."]},{"id":"ai","h":"What the AI provider receives","p":["Each time Peak answers you, the app sends a few recent chat lines, your computer's time and date, the name you asked to be called, and what Peak remembers about you if the memory switch is on. That switch is on by default, and while it is on the app also sends chat lines separately to find things worth remembering. At most 6 times a day Peak says a line the brain wrote, including after a fall (on by default); Quiet mode stops this. Read Google's Gemini terms before using a key: they say the API is for professional or business use, and on unpaid use Google may read what you send."],"more":["Each reply also carries Peak's character text. The name you asked to be called (Settings, General, \"Call me\") goes with every reply, even with the memory switch off; empty that field to stop it.","The switch \"Remember things I tell it in chats\" (Settings, Memory) is on by default. While it is on, every 4 messages the app sends recent lines to the same provider to find a few things worth remembering. Those things go with later messages to Peak, and the days you asked Peak to keep go too while Paws is not visiting. With the switch off, neither is sent.","While Peak has just asked whether to keep a day and waits for your answer, that date and your few words go with the next message, whatever the switch. Right after you let Peak keep a day, the app also looks for things worth remembering once (if the habits switch is on too).","When Peak speaks unprompted, the app sends Peak's character text, the hour and part of the day (no date), Peak's mood and the name of the moment, such as \"night\" or \"the app has run for over 90 minutes\". After a fall, it sends Peak's character text, the name of the event with a short description, and five numbers about how Peak feels, never anything about your windows or screen. The line after a fall can be switched off in Settings, Brain (on by default). The other unprompted lines have no switch of their own: Quiet mode, or having no key, stops them.","Paws comes only when you invite it, and uses the same brain. Paws gets its own character text, the time and date, who is in the room, the name you asked to be called and up to 8 recent lines it heard. The app does not send Paws what Peak remembers, the days you asked it to keep or what Peak notices, unless those lines mention them. While Paws visits, Peak's requests also say who is in the room and include Paws's lines to Peak.","Chat lines are kept in memory only while the app runs, in one chat that Peak and Paws share; ending a visit or closing the chat box does not empty it. /clear in the chat box empties it.","Each provider's own terms apply to what you send. Google's Gemini API terms (effective 23 March 2026) say the API is for developers building \"for professional or business purposes, not for consumer use\", that users must be 18 or older, and that only paid services may be used when an app is made available to users in the EEA, Switzerland or the UK. They do not say how this applies when each person brings their own key: read them before you use a Gemini key. On its unpaid services, the terms say, Google uses what you submit and the answers to improve its products, human reviewers may read them, and you should not submit personal information there; for the EEA, Switzerland and the UK the data terms of the paid services apply even to unpaid quota. For Claude and OpenAI, see Anthropic's and OpenAI's terms."],"moreLinks":[["Gemini API terms","https://aistudio.google.com/docs/terms"],["Anthropic's","https://www.anthropic.com/legal"],["OpenAI's terms","https://openai.com/policies"]]},{"id":"memory","h":"What Peak remembers","p":["What Peak remembers is on your computer: the names you gave, coarse habits, a few things worth remembering and the days you asked it to keep. See, delete or switch it off in Settings, Memory; the names are set in Settings, General."],"more":["The coarse habits are how many sessions began in each hour and on each weekday.","Peak also keeps touch counts, milestones and its usual spot (one number).","It keeps at most 20 things worth remembering, and at most 24 days, with 40 characters of your words for each.","The cheer on the day is a scripted line that needs no key.","There you edit or delete each noted fact, delete each kept day or all of them, send the usual place back to the default, forget the habits, or Forget everything. Forget everything keeps the two switches, the fact that Peak has introduced Paws, and whether the one-time note about noted facts was shown."]},{"id":"stats","h":"Usage stats (off by default)","p":["If you turn them on, the app records on your computer the names of steps you take, their times and a random identifier. Nothing is sent by itself."],"more":["Copy stats (Settings, Privacy) puts them on your clipboard so you can share them yourself.","A second switch adds a few numbers per day: scratches, rubs, pokes, messages, lines you reacted to, minutes the app ran, and times Quiet mode was switched on. Never any text.","Turning them off deletes the identifier and the data."]},{"id":"senses","h":"What Peak notices","p":["Peak knows shapes and activity only: when you last used the keyboard or the mouse (never which keys), where the pointer is, what is under its feet, and a coarse picture of where windows are (on by default; switch it off in Settings, Privacy). All of it stays in memory and is never saved or sent."],"more":["Peak knows whether the primary mouse button is pressed, to remember where you last clicked.","Under its feet is the desktop, the taskbar or a window. While it stands there, it keeps an anonymous number, to notice if that window is closed or dragged away. A window's class name is looked at only to tell the desktop and the taskbar from other windows, and is dropped at once.","The coarse picture is a grid of 16 by 9 squares, each marked as the desktop, the taskbar or a window, with an anonymous number that tells which squares belong to the same window. Peak uses it to hop up or climb along a window's edge, and to find what it falls or lands on. It goes up by itself at most once in five minutes and only when you are not working; when it falls or lands, it looks at the grid at once.","When the Start menu or Search covers Peak, it asks the system only \"covered or not\".","No window titles, app names or contents. Every reading is gone when Peak closes."]},{"id":"files","h":"Files on your computer","p":["The app's own files are in %APPDATA%\\com.streakboom.app\\. When you uninstall, tick \"Delete the application data\" (not ticked by default) to remove the two data folders: this one and %LOCALAPPDATA%\\com.streakboom.app (the WebView2 data). Your API keys are not there, and uninstalling does not remove them: click Remove key in Settings, Brain, for each brain you gave a key."],"more":["The folder holds state.json, pet.json, memory.json and duo.json.","It also holds a few small logs (such as update-trace.log and perch-trace.log). They contain only names and numbers, never your words, and are never sent.","If you once gave Paws a separate key, the app may still use it, and neither Remove key nor uninstalling removes it; remove it in Windows Credential Manager (see the full privacy notes)."],"moreLinks":[["the full privacy notes","https://github.com/vinhcodon/streakboom/blob/main/docs/privacy.md"]]},{"id":"updates","h":"Updates","p":["The app reads a small file from GitHub to see whether there is a new version, and downloads the installer from there; the default is Ask me. With Don't check, it does not check by itself, but Check for updates still asks when you click it."],"more":["Only an update with a valid signature is installed. In Ask me, it checks in the background and downloads only when you say yes. When an install starts, the app writes one line to update-trace.log; if the download or the install fails, it asks api.github.com/rate_limit once and writes one more line."]}],
    pv_web_h: "This website",
    pv_web_own: "This website sets no cookie of its own.",
    pv_web_who: "Who receives what:",
    pv_web_cols: ["Who","What","When"],
    pv_web_cf: ["Cloudflare","Every request to the site; visit counts and page load times (no cookie)","Every page, every visitor"],
    pv_web_cf_plain: "Every request to the site",
    pv_web_gh: ["GitHub","The requests Cloudflare passes on (the site is on GitHub Pages)","Every page"],
    pv_web_ms: ["Microsoft (Clarity)","Clicks, scrolling and mouse movement, with text hidden; cookies, possibly including one Microsoft also uses for advertising","Vietnam or Japan time zone: at once. Others: after clicking Accept. Never with Do Not Track or Global Privacy Control, after No thanks, or on the Live pages"],
    pv_web_cnt: ["Sticker counter (Cloudflare)","The sticker's name and the page's language","When you copy a sticker"],
    pv_web_wa: "Cloudflare Web Analytics runs for every visitor, also when the browser sends Do Not Track. Cloudflare says it uses no cookie and does not identify visitors by IP address.",
    pv_web_github: "GitHub says it logs the IP addresses of visitors to GitHub Pages sites. Because the site goes through Cloudflare, we cannot tell what reaches GitHub.",
    pv_web_clarity: "Microsoft Clarity records how pages are used as a replay, and sends it to Microsoft. It sets the cookies _clck and _clsk, and by Microsoft's list possibly CLID, ANONCHK, MR, MUID and SM; Microsoft also uses MUID for advertising (Microsoft's cookie list). Text on the page is hidden by the project's \"Strict\" setting, and the sticker search box is always hidden. Your Accept or No thanks stays in this browser only.",
    pv_web_clarity_link: "Microsoft's cookie list",
    pv_web_counter: "The sticker counter runs at a workers.dev address, with no cookie and no record of the page you came from. It keeps the day, the sticker's name, the language and a count. Your IP address is used for a moment by Cloudflare's rate limiter; our code does not store it.",
    pv_web_browser: "This browser keeps three things only: your recent stickers (Clear removes these only), that you closed the language hint, and your answer to Clarity.",
    pv_web_browser_plain: "This browser keeps two things only: your recent stickers (Clear removes these only) and that you closed the language hint.",
    pv_web_fonts: "No outside fonts or embeds. The download number on the home page is read from GitHub when the site is built, and takes nothing from visitors.",
    pv_doc: "Full details about the app:",
    pv_doc_link: "docs/privacy.md on GitHub",
    pv_back: "Back to the home page",
    nav_how: "How it works",
    world_title: "Peak's world", world_live: "Peak by the window, doing mostly nothing.", world_story: "How a small cat took over a corner of the screen.", world_stickers: "Peak for your chats, free to save and send.",
    live_credit: "Credits", pv_live_h: "The Live page", pv_live: "The Live page asks our own site for one small file about the weather in Hanoi. It is made on Cloudflare from MET Norway's forecast. Your browser talks to no weather service. Cloudflare processes the request; the code that makes and serves this file reads and keeps nothing about you, and nothing about you goes to MET Norway. Data from MET Norway (CC BY 4.0), adapted: reduced to a few states.",
    nav_live: "Live", live_title: "Peak Live: Peak's window corner | Streakboom", live_desc: "Peak, the Streakboom cat, by the window in a drawing made by AI; the curtain, a leaf and the light move a little. Not a camera, not a stream.", live_alt: "An AI-drawn picture: Peak, a small round cat, by the window in a quiet room.",
    hw_page_title: "How Streakboom works: Peak with no AI, bringing your own AI key, and what is stored",
    hw_desc: "How Streakboom works in plain words: Peak needs no AI, how you add your own AI brain, and what is stored on your computer.",
    hw_title: "How Streakboom works",
    hw_lead: "Short version: Peak is a desktop pet that works on its own, with no AI and no account. An AI \"brain\" is an optional extra that you add with your own key.",
    hw_sections: [
      { links: [["Gemini API terms", "https://aistudio.google.com/docs/terms"]], h: "Adding an AI brain", p: ["A brain is Gemini, Claude or OpenAI, offered in that order. You bring your own API key in Settings and double-click Peak to chat. Peak answers in the language you write in, and each answer comes with a feeling the pet acts out. Settings, Brain has a read-only page, What Peak is told, that shows the notes a brain is given about who Peak is, layer by layer, in your language, with the safety parts marked as locked. Google's Gemini API terms (effective 23 March 2026) say the API is for developers building \"for professional or business purposes, not for consumer use\", that users must be 18 or older, and that only paid services may be used when an app is made available to users in the EEA, Switzerland or the UK. They do not say how this applies when each person brings their own key: read them before you use a Gemini key.", "Your key is kept in the Windows Credential Manager and sent only to the provider you chose. A daily cap of 60 chat messages (120 on a day when Paws has joined, one count for both) and 6 unprompted lines protects your quota and your spending; when Peak has talked enough it says so in its own words.", "So far only Gemini has been tried with a real key, by the author on one machine; the Claude and OpenAI brains may still have rough edges. Not yet seen: what the app shows when the free tier's limit is hit. Paws has had one guarded trial with a real model: 20 requests and replies, with a trial build, not the public one.", "The part of the notes that no setting can change also tells Peak how to answer a goodbye (one short line, then it stops) and, if you seem to be in danger or speak of harming yourself, to drop the jokes, say plainly that it is a small program and point you to a person you trust or your local emergency number. It is a rule for how Peak answers, not a detector: it does not read your messages to look for anything. Settings, About has a short “If you need help now” text."] },
      { h: "What is stored on your computer", p: ["Three files live in %APPDATA%\\com.streakboom.app\\: state.json (window position, Quiet mode, the brain in use), pet.json (everything else about the pet) and memory.json (what it remembers: the names you gave, coarse habit counts, milestones and, with a brain, a few short facts from your chats).", "Chats themselves are kept in memory only. You can see, edit, delete or switch off all of the memory in Settings, Memory."] },
      { h: "What Peak notices, and what it never reads", p: ["It never reads what you type, your screen, window titles or app names. It notices only plain signals: when you last used the keyboard or mouse, whether the primary button is pressed, where the pointer is, what kind of thing is under its feet, and a coarse picture of where windows are (on by default, kept in memory only, never saved or sent). The exact list is on the privacy page.", "Where Peak thinks your text is heading is a guess, and it can be wrong."] },
    ],
    cl_page_title: "Streakboom changelog: release notes of every version",
    cl_desc: "The release notes of every version of Streakboom, newest first.",
    cl_title: "Streakboom changelog",
    cl_feed: "Subscribe to this changelog (Atom feed)",
    cl_intro: "Release notes of every version of Streakboom, newest first. The notes are written in English. GitHub keeps only the two newest releases; the notes of every version stay here.",
    nf_title: "Page not found",
    nf_text: "This page does not exist. Go to the home page or the changelog.",
    lang_note: "Peak speaks English, Vietnamese and Japanese. Japanese is a beta: it was written by an AI and has not been read by a native speaker.",
    q9: "Is the app available in Japanese?",
    a9: "Yes, as a beta. Auto (the default) takes the first language of your system's list that Peak has: Vietnamese, Japanese or English, never from your IP address or location. The first tour card and Settings, General, Language change it. The Japanese text was written by an AI and has not been read by a native speaker. With an AI brain, Peak answers in the language you write in (not tried in Japanese).",
    requirements: "Windows 10 or 11 (64-bit); the WebView2 runtime (the installer downloads it if it is missing)",
    q10: "Is Streakboom safe to install?",
    a10: "It is open source (MIT) and public on GitHub, installs for the current user without administrator rights, and has no account. It has not had an independent security audit.",
    pose_makeway: "Makes way",
    cap_idle: "Peak lives on top of your screen and looks around.",
    cap_walk: "It wanders on its own and always stays on screen.",
    cap_makeway: "Work right next to it: it notices, looks toward your work, then walks off or hops to another row.",
    cap_happy: "Click it or sweep the cursor over its head: it is happy.",
    cap_purr: "Rub its belly: bliss, or sometimes a playful trap.",
    cap_gasp: "With an AI brain, each answer comes with a feeling it acts out. Here: surprise.",
    cap_curious: "Another feeling an answer can bring: curiosity.",
    cap_sad: "And sympathy: ears down, eyes low.",
    cap_sleep: "It dozes off now and then, and sleeps in Quiet mode and at night.",
    cap_wake: "Waking up, it stretches.",
    tour_pause: "Pause",
    tour_play: "Play",
    promise_title: "What Peak promises",
    promise_sub: "Five things you can count on. The details are on the privacy page and in the charter.",
    pr1: "It never reads what you type or what is on your screen.",
    pr2: "It never guilts you and never dies. Your absence costs nothing: it sleeps while you are away and is glad when you are back.",
    pr3: "It works without AI, and if you add a brain the key is yours.",
    pr4: "It is a companion, not an assistant: it keeps you company and does not do your work.",
    charter_link: "Read Peak's charter on GitHub (in English)",
    cap_push: "In the app a right click asks it to step aside: it looks at the pointer, then walks away. Here it only gets a fright.",
    fl1: "A mood and a growing closeness, lines written by hand, and it never dies or starves.",
    fl2: "Sweep to scratch or rub, click to poke, right-click to ask it to step aside, drag to carry it.",
    fl3: "Add your own Gemini, Claude or OpenAI key to chat; Gemini has been tried with a real key. Paws, a dog who visits Peak, can come to the chat when you invite it.",
    fl9: "Keeps still while you work, and hops aside when you work next to it. When you pause, it climbs the edges of your windows.",
    hw_feat_title: "What it does",
    hw_faq_title: "More questions",
    dl_count: "GitHub downloads so far: {n} (counts downloads, including updates, not people).",
    nav_stickers: "Stickers",
    nav_story: "Story",
    sb_page_title: "The story behind Peak: why a cat sits beside you on your break",
    sb_desc: "Why Peak exists: a cat that sits beside you on your break, not an assistant. Told by Vinh Codon, who made it, and by Peak itself.",
    // Chapter 2 of the story: English, Vietnamese and Japanese (the Japanese is an AI translation, not reviewed by a native reader)
    sb2_title: "Paws drops by",
    sb2_sub: "Chapter 2 of the story behind Peak",
    sb2_note: "This is a scene from an experiment with Paws, a dog who visits Peak. It is a story, not a description of the app; since version 0.12.0, Paws can visit the chat when you invite it.",
    sb2_page_title: "Paws drops by: chapter 2 of the story behind Peak",
    sb2_desc: "Chapter 2 of the story behind Peak: a scene in which Paws, a dog who visits Peak, drops by the chat. A story from an experiment.",
    sb2_next: "Chapter 2: Paws drops by",
    sb2_back: "Chapter 1: I'm Peak",
    sb2_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "I got up for a glass of water. When I came back, Peak was still in the same spot. I asked if we should invite Paws into the chat for a bit.",
          "Peak didn’t move. I took that as a yes."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "He knew I was sitting. He asked as if I might have a meeting somewhere else.",
          "Paws came in and asked straight away:",
          {
            "lines": [
              "“What are you two talking about?”",
              "“Nothing yet,” he said.",
              "“Then I’m right on time.”"
            ],
            "paws": [0, 2]
          },
          "“You two.” As if I were one of the people. I let it go. I was feeling generous.",
          "As for “right on time”, I’m not sure. I’ve been sitting here from the start, and I have never seen a moment that needed a dog."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Paws asked what I was doing. I said I had one bug left, the same one as last time. Paws asked permission to stand guard over it.",
          "I finished my water, laughed, and went back to work."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Paws guarded the bug very seriously. The bug hid better than ever. Paws called that good guarding.",
          "Then Paws said goodbye and backed out, bowing to every icon on the screen. It took a while. My human went back to clattering away.",
          "I still had a sitting shift to finish. Mine needs no guard. When you’re this good, it doesn’t."
        ]
      }
    ],
    // Chapter 3 of the story: English and Vietnamese (the Vietnamese is the approved copy of Codex Creative, kept verbatim; the English is an adaptation of it)
    sb3_title: "Peak, scoot over",
    sb3_sub: "Chapter 3 of the story behind Peak",
    sb3_page_title: "Peak, scoot over: chapter 3 of the story behind Peak",
    sb3_desc: "Chapter 3 of the story behind Peak: a small window, a name field and a cat that is sitting exactly where the window wants to grow.",
    sb3_next: "Chapter 3: Peak, scoot over",
    sb3_back: "Chapter 2: Paws drops by",
    sb3_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "I opened a small window to fill in an account name. Peak was sitting right under the input field. I had barely moved the mouse over when Peak hopped to the edge of the window next to it.",
          "The field was too narrow. I dragged the window wider. Its edge ran right up to the spot where Peak had just sat down.",
          "“Peak, scoot over a bit.”"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "I looked at the window. Last time I dodged it. This time it followed me. Windows these days have no manners.",
          {
            "lines": [
              "“Do you mean me, or it?”",
              "“You.”",
              "“Just checking. It’s the one taking up space.”"
            ]
          },
          "I shifted one step, for form’s sake. He dragged it a bit further. Give a window an inch and it takes a mile.",
          "I edged closer. A window this big must be meant to seat the whole extended family."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "I typed “vinhcodon”. Nine letters, in a window wide enough for ninety.",
          "I quietly made it narrower."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "At last, the window scooted over. I went back to my spot. Still warm.",
          "I said nothing. The window is still learning to scoot. Beginners get a pass."
        ]
      }
    ],
    sb_chapters: "Chapters",
    sb_title: "I'm Peak",
    sb_scene: "2:14 a.m. The screen is still on.",
    // the story of Peak: the author's text, kept word for word (docs/handoff/website-story-behind.md); the Japanese is an AI translation, not reviewed by a native reader
    sb_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "The city outside my window is still lit. I'm in my room, in the middle of something I badly want to finish.",
          "I don't lack anything at that moment.",
          "The lack comes later, when I get up to fill a glass of water. A small gap, about the size of a cat."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "I'm Peak. My human stays up late. He clatters away all night and doesn't say a word to me. I don't mind. I'm busy. Busy sitting. Sitting is a profession, and I'm the best at it on this entire screen.",
          "When he gets up for water, I finally get a glance. I glance back, like \"yeah, I'm here, go drink your water.\" Nobody says anything. Best conversation I've ever had."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "I'm a man of few words. I didn't need a conversation, and I didn't need someone to hand more work to. I just needed something sitting there, waiting for my break.",
          "I built Peak for that silly reason."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "One day he talked to me a bit too much. I'm a cat. Cats have working hours, and they're very short. Session over.",
          {
            "q": [
              [
                "Him:",
                "Out of ammo already?"
              ],
              [
                "Me:",
                "I said I'm tired. Pet me. I'll tell you more tomorrow."
              ]
            ]
          },
          "He laughed and patted my head. I purred. Don't read into it, my throat just vibrates sometimes. Then he went back to work, and I went back to sitting."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "That's all it was. And I knew it was exactly what I needed.",
          "Peak is open source. If you stay up late and don't say much, go raise one."
        ]
      }
    ],
    st_page_title: "Peak stickers: free cat stickers for your chats",
    st_desc: "Free stickers of Peak, the cat from Streakboom. Tap one to copy it, then paste it into Zalo, Telegram, Messenger or any chat. CC BY 4.0.",
    st_title: "Peak stickers",
    st_lead: "Little Peak moods for your chats. Free to use.",
    st_hint: "Tap a sticker to copy it.",
    st_popular: "Peak's picks",
    st_all: "All stickers",
    st_search_label: "Search the stickers", st_search_ph: "Search (try: tired, deadline, thanks)",
    st_search_count: "%n stickers", st_search_none: ["Peak has not drawn that one yet. Try another word.", "Nothing like that yet. Peak is thinking about it.", "Not yet. Try a feeling instead, like tired or happy."], st_search_off: "Search is not available right now. All the stickers are below.",
    st_nojs: "Without scripts: press and hold a picture, or right-click it, to copy or save it.",
    st_how_title: "How to use",
    st_how1: "Tap a sticker to copy it, then paste it into the chat box. On a phone, Share sends it straight to a chat app.",
    st_how2: "They are sent as pictures, not as sticker packs, so they look larger and cannot be tapped to add a pack. A real sticker pack is not offered yet.",
    st_lines: ["Copied. Paste it into the chat box.", "Got it. Now paste it where you want it.", "Copied. Go and make someone smile.", "In your clipboard and ready to go.", "Copied. Peak approves of your taste."],
    st_night: "Copied. Shh, it is late: paste it softly.",
    st_mine_note: "Recent stickers stay in this browser only.",
    st_copy_failed: "Your browser did not allow copying. Press and hold the picture (or right-click it) to copy or save it.",
    st_share: "Share",
    st_aria: "Copy sticker {title}",
    st_license: "Peak stickers by Streakboom, <a href=\"https://creativecommons.org/licenses/by/4.0/\">CC BY 4.0</a>. Free to use and share, also commercially, as long as you credit Streakboom.",
    st_paws: "A few of the stickers have Paws, a dog who visits Peak.",
    st_fonts: "The text on the images is set in {fonts} (SIL Open Font License).",
    st_ai_note: "The words on these stickers were written by an AI and have not been read by a native speaker, so some lines may sound odd.",
    st_cta: "Peak is a little cat that lives on your screen.",
    st_privacy: "Nothing is sent or recorded anywhere when you copy or share a sticker. The row of recent stickers is kept only in this browser, on this device, and Clear removes it.",
    st_privacy_on: "When you copy a sticker, this page sends one small note to a counter: the name of the sticker and the language of the page, nothing else. There is no cookie, no account and no identifier, and the counter only adds one to that day's total for that sticker, so we can see which stickers are used. Sharing, searching and the row of recent stickers stay in this browser, on this device, and Clear removes that row. The counter runs on Cloudflare, which handles the request as any web host does.",
    st_privacy_wa: "Like every page of this site, it is counted as a visit by Cloudflare Web Analytics, without cookies; see the privacy page.",
    cs_text: "This site uses Microsoft Clarity to see how pages are used (clicks and scrolling, text hidden). It sets cookies and sends data to Microsoft.",
    cs_yes: "Accept",
    cs_no: "No thanks",
    st_privacy_clarity: "Where Microsoft Clarity runs (see Privacy), it records clicks and mouse movement on this page; the text you type in the search box is hidden from the recording.",
    st_recent: "Used recently", st_recent_clear: "Clear",
    f10_h: "🧗 Climbs on your windows",
    f10_p: "When you have stopped for a while, Peak hops up onto the top edge of a window, or walks to its side and climbs it, and climbs down again. At the end of a ledge it never walks off: it looks over the edge, then turns back, sits or climbs down. Poke it there and it wobbles (usually it catches itself); carry it and let go of it above the floor and it falls.",
    f11_h: "👋 Steps aside when asked",
    f11_p: "Right-click Peak and it looks at the pointer, then walks away until it is clear. If there is no room it nods and stays. It never leaves and never falls. A double right click sends it to its usual place. With a brain connected you can also type a short phrase such as step aside or move over in the chat box.",
    pr5: "While you work it keeps still and quiet. It wanders or speaks up on its own only when you have stopped for a while.",
    q11: "Does Peak get in the way when I work?",
    a11: "No. While you work it keeps still and quiet, and it walks, hops or speaks on its own only after you have stopped for about 45 seconds. It is also quiet in fullscreen apps, at night (23:00 to 07:00) and in Quiet mode.",
    q12: "Who is Streakboom for?",
    a12: "Streakboom is made for adults (18+). It is a small friend that makes the workday lighter, not a health product, and it makes no health claims. If you need help now, please reach your local emergency number or a person you trust.",
    st_preview_alt: "A collage of nine Peak stickers, a golden chibi cat with different moods",
  },
  vi: {
    title: "Streakboom: gặp Peak, chú mèo thú cưng cho màn hình Windows", nav_install: "Cài đặt", nav_privacy: "Riêng tư", nav_faq: "Hỏi đáp",
    hero_title: "Gặp Peak: một chú mèo nhỏ sống trên màn hình của bạn",
    brand_slogan: "Ở bên bạn, không làm thay bạn.",
    tg1: "Không biết viết email. Rất biết ngồi cạnh bạn.",
    tg2: "Nó không giỏi việc gì. Nó chỉ ở đó.",
    tg3: "Một con mèo cho người quá bận để nuôi mèo thật.",
    tg4: "Thú cưng cho người không có thời gian nuôi thú cưng.",
    tg5: "Nuôi mèo mà không phải dọn cát.",
    tg6: "Đồng nghiệp duy nhất không gửi họp lúc 5 giờ chiều.",
    tg7: "Ngồi trên màn hình bạn, không ngồi trên đầu bạn.",
    tg8: "Bạn đi vắng, nó ngủ. Bạn về, nó mừng.",
    tg9: "Làm việc thì nó tránh ra. Rảnh thì nó ghé qua.",
    tg10: "Không nhắc việc, không đòi hỏi gì, chỉ vẫy đuôi.",
    tg11: "Miễn phí, mã nguồn mở, và vẫn không biết viết email.",
    tg12: "Nó không sửa code giúp bạn. Nhưng nó sẽ ở đó khi bạn sửa.",
    hero_lead: "<strong>Peak</strong> là một người bạn nhỏ làm giờ làm việc nhẹ nhàng hơn và dẫn bạn trở về với đời thật. Nó ở bên bạn và nhường chỗ khi bạn làm việc ngay cạnh nó. Miễn phí, mã nguồn mở, dành cho Windows.",
    download: "Tải về cho Windows", see_more: "Xem Peak làm được gì",
    share_btn: "Gửi liên kết sang máy tính", link_copied: "Đã sao chép liên kết",
    other_os: "Peak chạy trên Windows 10/11 nên thiết bị này không cài được. Hãy gửi liên kết sang máy tính của bạn rồi tải về ở đó.",
    direct_dl: "Vẫn tải file .exe",
    dl_all: "Ghi chú phát hành và các bản khác",
    ls_text: "Xem bằng tiếng Việt?", ls_close: "Đóng",
    cs_title: "Code signing policy",
    cs_p1: "Bộ cài chưa được ký số, nên Windows SmartScreen cảnh báo khi bạn chạy: hãy chọn More info, rồi Run anyway. Dự án đang chuẩn bị đăng ký chương trình ký số miễn phí của SignPath.io (chứng chỉ do SignPath Foundation cấp); chương trình này đòi các bản phát hành phải được dựng tự động trên CI công khai trước.",
    cs_team: "Nhóm: Vinh Codon (@vinhcodon trên GitHub) vừa là tác giả, vừa là người xem xét và người duyệt (một người).",
    cs_privacy: "Quyền riêng tư: chương trình chỉ dùng mạng để kiểm tra cập nhật ở GitHub (có thể tắt) và, nếu bạn thêm khóa của riêng mình, để trò chuyện với nhà cung cấp bạn chọn. Không có gì khác được gửi đi.",
    cs_full: "Toàn văn Code signing policy (trên GitHub, bằng tiếng Anh)",
    dl_started: "Đã bắt đầu tải. Mở file khi tải xong. Nếu Windows báo đã bảo vệ máy của bạn, chọn More info rồi Run anyway.",
    alpha_note: "Một bản phát hành sớm ({version}), chỉ dành cho Windows 10/11. Dành cho người lớn (18+). Bộ cài chưa được ký số nên SmartScreen sẽ cảnh báo: hãy chọn <em>More info</em>, rồi <em>Run anyway</em>.",
    demo_hint: "Thử đi: rê chuột lại gần Peak, bấm vào nó, hoặc chọn một tư thế.",
    pose_idle: "Đứng yên", pose_happy: "Vui", pose_purr: "Rù rù", pose_sleep: "Ngủ", pose_walk: "Đi dạo", pose_gasp: "Giật mình", pose_sad: "Buồn", pose_curious: "Tò mò",
    feat_title: "Một người bạn đồng hành, không phải trợ lý",
    feat_sub: "Đáng yêu mà không cần AI. Muốn trò chuyện thì mang khóa API của riêng bạn.",
    f1_h: "🐈 Sống động không cần AI", f1_p: "Có mô hình tâm trạng và độ thân thiết, 265 câu viết tay cho mỗi ngôn ngữ, mỗi câu nói một lần trước khi lặp lại (một số câu dùng tên bạn, giờ hoặc thứ trong tuần, chỉ khi nó biết) và câu trả lời đổi theo giai đoạn khi bạn lặp lại một việc (các câu châm chọc có thể tắt bằng \"giọng nhẹ nhàng\"), và không gây áp lực: nó không chết hay đói, và bạn vắng mặt cũng không mất gì. Vài câu của nó nhẹ nhàng hướng bạn về phía một người thật hoặc một ô cửa sổ.",
    f2_h: "👆 Cử chỉ thay cho nút bấm", f2_p: "Lướt qua đầu để gãi, qua bụng để xoa (thường nó rất thích, nhưng đôi khi là một cái bẫy), bấm chuột trái để chọc, bấm chuột phải để nhờ nó xê ra, bấm chuột phải hai lần để nó về chỗ quen, kéo để xách nó đi. Mắt nó nhìn theo con trỏ khi con trỏ ở trên nó.",
    f3_h: "🧠 Mang bộ não của riêng bạn", f3_p: "Thêm khóa Gemini, Claude hoặc OpenAI của riêng bạn rồi bấm đúp để trò chuyện. Nó trả lời bằng ngôn ngữ bạn viết, và mỗi câu trả lời đi kèm một cảm xúc mà thú cưng diễn ra. Khóa của bạn được lưu trên máy bạn và chỉ gửi tới nhà cung cấp bạn chọn. Paws, chú chó ghé chơi với Peak, vào khung chat khi bạn mời.",
    f4_h: "💭 Nhớ một chút", f4_p: "Cách gọi bạn, buổi trong ngày bạn hay dùng máy, các cột mốc, và nếu có bộ não thì thêm vài sự thật ngắn từ cuộc trò chuyện (có thể tắt). Bạn xem, sửa hoặc xóa tất cả trong Cài đặt, Bộ nhớ.",
    f5_h: "🤫 Lịch sự", f5_p: "Im lặng khi bạn dùng ứng dụng toàn màn hình, ban đêm (23:00 đến 07:00 theo đồng hồ) và ở chế độ yên lặng. Peak tự quyết khi nào nói, và chỉ tự lên tiếng khi bạn không làm việc. Không giành bàn phím khi chỉ nói chuyện thường.",
    f6_h: "🍃 Nhẹ", f6_p: "Khoảng 100 đến 120 MB bộ nhớ khi chỉ có Peak; khoảng 180 MB khi Paws ghé chơi hoặc khung chat đang mở, có lúc vọt ngắn tới khoảng 215 MB (đo trên một máy xách tay). Mức dùng bộ xử lý, mới đo trên một máy: khoảng 4 đến 6% của một nhân khi nó đứng yên, và trung vị khoảng 9 đến 11% khi dùng bình thường.",
    use_title: "Chơi với Peak thế nào",
    g1_a: "Lướt con trỏ qua đầu", g1_b: "Gãi đầu: nó vui và thân với bạn hơn",
    g2_a: "Lướt qua bụng", g2_b: "Xoa bụng: sung sướng, hoặc đôi khi là một cái bẫy tinh nghịch",
    g3_a: "Bấm chuột trái một lần", g3_b: "Chọc nó",
    g8_a: "Bấm chuột phải vào nó", g8_b: "Nó nhìn con trỏ rồi đi ra xa",
    g9_a: "Bấm chuột phải hai lần vào nó", g9_b: "Nó về chỗ quen của mình",
    g4_a: "Kéo", g4_b: "Xách nó đi; nó tiếp đất với một cú nảy nhẹ",
    g5_a: "Bấm đúp", g5_b: "Mở khung trò chuyện",
    g6_a: "Biểu tượng khay", g6_b: "Bấm trái để hiện hoặc ẩn Peak (khi khung chat đang mở, lần bấm đầu ẩn khung); bấm phải mở menu (theo ngôn ngữ của bạn): Cài đặt, Mời Paws vào, chế độ yên lặng, Thoát. Mở lại Streakboom không sinh thêm Peak thứ hai: nó hiện lại con đang ẩn",
    inst_title: "Cài đặt trong ba bước",
    s1: "Tải <code>{exe}</code> bằng nút ở trên, hoặc từ <a href=\"https://github.com/vinhcodon/streakboom/releases/latest\">bản phát hành mới nhất</a>.",
    s2: "Chạy file. Nếu Windows báo \"Windows protected your PC\", hãy chọn <strong>More info</strong>, rồi <strong>Run anyway</strong>. Bộ cài chỉ cài cho người dùng hiện tại, không cần quyền quản trị.",
    s3: "Peak xuất hiện trên màn hình và có một buổi giới thiệu ngắn. Muốn gỡ, vào Cài đặt Windows, Ứng dụng. Muốn xóa cả dữ liệu, trước hết dùng Cài đặt, Brain, Remove key, rồi tích ô Delete the application data trong trình gỡ cài đặt.",
    inst_note: "Windows 10 hoặc 11 (64-bit) cùng WebView2 runtime; bộ cài sẽ tự tải nếu máy chưa có.",
    faq_title: "Hỏi đáp",
    q1: "Có thật sự miễn phí không?", a1: "Có. Ứng dụng không tốn phí và mã nguồn theo giấy phép MIT. Bộ não AI là tùy chọn và do nhà cung cấp bạn chọn tính phí, theo điều khoản của họ.",
    q2: "Tại sao Windows cảnh báo khi tôi chạy bộ cài?", a2: "Bộ cài chưa được ký số nên SmartScreen chưa nhận ra nó. Hãy chọn More info, rồi Run anyway. Mã nguồn công khai trên kho GitHub.",
    q4: "Có chạy trên Mac hoặc Linux không?", a4: "Chưa. Hiện chỉ có Windows 10/11. Bản macOS mới chỉ là ý tưởng, chưa có thời gian cụ thể.",
    q5: "Làm sao để nhận bản cập nhật?", a5: "Peak có thể tự cập nhật: tự cài khi bạn rảnh, hỏi trước (mặc định), hoặc không kiểm tra. Bản cập nhật được ký số và chỉ cài khi chữ ký hợp lệ. Nếu bạn đang dùng bản phát triển cũ (0.1.x) không tự cập nhật được, hãy cài bản mới nhất thủ công một lần; sau đó nó cập nhật bình thường.",
    upd_title: "Cập nhật mới nhất",
    upd_sub: "Mục mới nhất của <a href=\"/changelog/\">changelog</a>, bằng tiếng Anh.",
    rss: "Đăng ký theo dõi bản phát hành (RSS)", foot_a: "Giấy phép MIT. Tác giả Vinh Codon. Peak là nhân vật gốc: tác giả chọn hướng \"mèo mochi\" từ ba bản phác thảo do Claude, một trợ lý AI của Anthropic, đề xuất, và bộ khung hoạt họa được viết với sự hỗ trợ của Claude. Ứng dụng không có file ảnh nào cho chú mèo: nó được vẽ hoàn toàn bằng các hình vector trong mã, cùng giấy phép MIT. Biểu tượng và ảnh chia sẻ trên trang này được tạo ra từ chính đoạn mã đó.",
    foot_bug: "Báo lỗi",
    f7_h: "🔄 Cập nhật theo ý bạn",
    f7_p: "Peak có thể tự cài bản cập nhật khi bạn rảnh, hỏi trước (mặc định), hoặc không kiểm tra. Nó cũng có thể khởi động cùng Windows (mặc định tắt; nó chỉ hỏi một lần, lịch sự).",
    f8_h: "💚 Miễn phí và mã nguồn mở",
    f8_p: "Ứng dụng không tốn phí và mã nguồn theo giấy phép MIT. Bộ não AI là tùy chọn và do nhà cung cấp bạn chọn tính phí.",
    q6: "Những bộ não AI nào dùng được?",
    a6: "Gemini, Claude và OpenAI, theo thứ tự đó; bạn mang khóa của riêng mình. Gemini có gói không trả phí (có giới hạn); Claude và OpenAI trả phí. Mới chỉ Gemini được thử với khóa thật (do tác giả tự thử, trên một máy); Claude và OpenAI thì chưa nên có thể còn trục trặc. Gói Claude Pro/Team hay ChatGPT Plus không gồm API. Hãy đọc điều khoản Gemini trước (xem Cách hoạt động).",
    q7: "Trò chuyện có bị giới hạn không?",
    a7: "Có, một mức trần mỗi ngày để bảo vệ hạn mức và chi phí của bạn ở nhà cung cấp: 60 tin nhắn trò chuyện mỗi ngày, hoặc 120 vào ngày Paws đã ghé (tính chung cho cả hai), và 6 câu Peak tự nói. Khi Peak đã nói đủ, nó tự nói điều đó bằng lời của mình, không có con số, và bộ đếm được đặt lại lúc nửa đêm.",
    full_changelog: "Toàn bộ changelog",
    f9_h: "🧍 Không cản đường bạn",
    f9_p: "Khi bạn làm việc, Peak đứng yên và im lặng. Nếu bạn làm việc ngay cạnh nó, trước hết nó để ý, rồi nhường chỗ: đi chỗ khác, nhảy sang hàng khác, hoặc ngáp rồi cuộn tròn nếu không còn chỗ. Khi menu Start hay ô Tìm kiếm mở ra đè lên nó, nó nhảy ra khỏi bên dưới. Nó đoán chữ bạn đang gõ chạy về đâu, nên có thể đoán sai. Nếu cửa sổ nó đứng bị đóng, thu nhỏ hay kéo đi, nó khựng lại, giật mình rồi rơi xuống cửa sổ hoặc gờ ở dưới, hoặc xuống đáy màn hình.",
    g7_a: "Gõ phím hoặc bấm chuột gần nó",
    g7_b: "Nó đứng yên và im lặng, nhìn về phía công việc của bạn, rồi nhường chỗ (đi chỗ khác) hoặc nhảy sang một hàng khác để tránh đường chữ của bạn",
    q8: "Peak có đọc những gì tôi gõ hoặc màn hình của tôi không?",
    a8: "Không. Nó không bao giờ đọc bạn gõ gì, màn hình, tiêu đề cửa sổ hay tên ứng dụng. Nó chỉ biết vài tín hiệu đơn giản: lần cuối bạn dùng bàn phím hoặc chuột, nút chuột chính có đang nhấn không, con trỏ ở đâu, và dưới chân nó là loại gì. Danh sách đầy đủ ở trang Riêng tư.",
    pose_wake: "Thức dậy",
    description: "Thú cưng miễn phí, mã nguồn mở cho Windows 10 và 11. Peak, chú mèo nhỏ, làm giờ làm việc nhẹ nhàng hơn và dẫn bạn về với đời thật. Không cần AI hay tài khoản.",
    nav_changelog: "Changelog",
    glance: ["Streakboom là thú cưng mã nguồn mở trên màn hình cho Windows 10 và 11 (64-bit). Thú cưng là Peak, một chú mèo chibi màu vàng.", "Ứng dụng miễn phí và mã nguồn theo giấy phép MIT. “Bộ não” AI là tùy chọn, dùng khóa của riêng bạn (Gemini, Claude hoặc OpenAI) và do nhà cung cấp bạn chọn tính phí.", "Phiên bản mới nhất: {version}, phát hành {date}.", "Cài cho người dùng hiện tại, không cần quyền quản trị. Bộ nhớ dùng khoảng 100 đến 120 MB khi chỉ có Peak, khoảng 180 MB khi Paws ghé chơi hoặc khung chat đang mở (đo trên một máy).", "Không có tài khoản. Khóa API của bạn nằm trong Windows Credential Manager.", "Bộ cài chưa được ký số, nên Windows SmartScreen cảnh báo ở lần chạy đầu.", "Tác giả Vinh Codon. Mã nguồn trên GitHub: github.com/vinhcodon/streakboom.", "Màn hình của ứng dụng và lời có sẵn của Peak bằng tiếng Anh, tiếng Việt và tiếng Nhật (tiếng Nhật là bản beta). Khi có bộ não AI, Peak trả lời bằng ngôn ngữ bạn viết.", "Streakboom dành cho người lớn (18+)."],
    not_items: ["Không phải trợ lý: Peak là người bạn đồng hành, đáng yêu mà không cần AI.", "Nó không đọc bạn gõ gì, nhấn phím nào, màn hình, tiêu đề cửa sổ hay tên ứng dụng của bạn.", "Không có cho macOS hay Linux. Bản macOS mới chỉ là ý tưởng, chưa có thời gian cụ thể.", "Chưa được ký số.", "Bộ não Claude và OpenAI chưa được thử với khóa thật (Gemini thì đã thử)."],
    priv_more: "Đọc trang quyền riêng tư đầy đủ",
    peak_alt: "Peak, một chú mèo chibi màu vàng. Rê chuột lên nó hoặc bấm vào nó.",
    poses_label: "Tư thế",
    pv_site_nocookie: "Trang web này không đặt cookie.",
    pv_site_bot: "Ngoại lệ duy nhất là phần chống bot của Cloudflare: một script nhỏ có thể giữ một cookie kỹ thuật để phân biệt người với bot.",
    pv_site_none: "Trang web không có công cụ phân tích.",
    pv_site_pv_none: "Trang web không đo lượt xem trang.",
    pv_site_wa: "Cloudflare Web Analytics đếm lượt truy cập và thời gian tải trang; Cloudflare cho biết nó không dùng cookie và không giữ mã nhận dạng của khách.",
    pv_site_wa_eu: "Khách ở EU không bị đếm.",
    pv_page_title: "Quyền riêng tư của Streakboom: giữ gì, gửi gì, gửi cho ai",
    pv_desc: "Streakboom không có tài khoản và không có máy chủ riêng. Những gì nằm trên máy bạn, những gì được gửi đi khi bạn thêm khóa API, và trang web này đo gì.",
    pv_title: "Quyền riêng tư",
    pv_lead: "Streakboom không có tài khoản và không có máy chủ riêng. Khi chưa nhập hay lưu khóa API, app chỉ liên lạc với GitHub để kiểm tra cập nhật, và GitHub thấy địa chỉ của kết nối như mọi máy chủ.",
    pv_more: "Chi tiết",
    pv_promises_h: "Peak hứa",
    pv_sections: [{"id":"keys","h":"Khóa API","p":["Khóa của bạn nằm trong Windows Credential Manager và chỉ được gửi tới nhà cung cấp bạn chọn. Khi bạn đã xác nhận tuổi và khóa trông đầy đủ, khóa được kiểm với nhà cung cấp đó, trước cả khi bấm Kết nối."],"more":["Mỗi bộ não một mục (gemini-api-key, claude-api-key, openai-api-key; dịch vụ streakboom). Khóa đi trong một header của yêu cầu, và không bao giờ được ghi ra file hay gửi sang cửa sổ khác của app.","Khi bạn kết nối: sau khi đánh dấu ô tuổi và gõ một khóa trông đầy đủ, app hỏi nhà cung cấp khóa đó dùng được mô hình nào, trước khi lưu. Nút Kết nối nhờ nhà cung cấp viết một lời chào từ phần dặn của Peak (nếu mô hình đó lỗi, app có thể thử mô hình khác), và chỉ lưu khóa khi có lời chào trả về."]},{"id":"ai","h":"Nhà cung cấp AI nhận gì","p":["Mỗi lần Peak trả lời bạn, app gửi kèm vài câu chat gần đây, giờ và ngày trên máy bạn, tên bạn muốn được gọi, và những điều Peak nhớ về bạn nếu công tắc ghi nhớ bật. Công tắc này bật sẵn, và khi bật, app còn gửi riêng các câu chat để tìm điều đáng nhớ. Tối đa 6 lần một ngày, Peak tự nói một câu do bộ não viết, kể cả sau một cú ngã (bật sẵn); chế độ yên lặng dừng việc này. Hãy đọc điều khoản Gemini của Google trước khi dùng khóa: API dành cho mục đích chuyên môn hoặc kinh doanh, và ở gói không trả phí Google có thể đọc những gì bạn gửi."],"more":["Mỗi câu trả lời cũng kèm phần dặn về tính cách của Peak. Tên bạn muốn được gọi (Cài đặt, Chung, \"Hãy gọi tôi là\") đi kèm mọi câu trả lời, kể cả khi công tắc ghi nhớ tắt; xóa ô đó thì không gửi nữa.","Công tắc \"Nhớ những điều tôi kể trong lúc trò chuyện\" (Cài đặt, Bộ nhớ) bật sẵn. Khi nó bật, cứ 4 tin nhắn app lại gửi các câu gần đây tới cùng nhà cung cấp đó để tìm vài điều đáng nhớ. Những điều đó đi kèm các tin nhắn sau gửi cho Peak, và những ngày bạn nhờ Peak giữ cũng đi kèm khi Paws không ghé. Tắt công tắc thì cả hai đều không được gửi.","Khi Peak vừa hỏi có giữ một ngày không và đang chờ bạn trả lời, ngày đó và vài chữ của bạn đi kèm tin nhắn kế tiếp, dù công tắc bật hay tắt. Ngay sau khi bạn đồng ý giữ một ngày, app cũng tìm điều đáng nhớ một lần (nếu cả công tắc thói quen cũng bật).","Khi Peak tự nói, app gửi phần dặn của Peak, giờ và buổi trong ngày (không có ngày tháng), tâm trạng của Peak và tên tình huống, chẳng hạn \"đêm\" hay \"app đã chạy hơn 90 phút\". Sau một cú ngã, app gửi phần dặn của Peak, tên sự kiện kèm một mô tả ngắn, và năm con số về cảm giác của Peak, không bao giờ có gì về cửa sổ hay màn hình. Câu sau cú ngã tắt được trong Cài đặt, Bộ não (bật sẵn). Các câu tự nói khác không có công tắc riêng: chế độ yên lặng, hoặc không có khóa, sẽ dừng chúng.","Paws chỉ đến khi bạn mời, và dùng cùng bộ não. Paws nhận phần dặn của nó, giờ và ngày, ai đang ở đó, tên bạn muốn được gọi và tối đa 8 câu gần đây nó nghe được. App không gửi cho Paws những điều Peak nhớ, những ngày bạn nhờ giữ hay những gì Peak nhận biết, trừ khi chính các câu đó nhắc tới. Khi Paws ghé, yêu cầu của Peak có thêm ai đang ở đó và các câu Paws nói với Peak.","Các câu chat chỉ nằm trong bộ nhớ khi app chạy, trong một cuộc chat chung của Peak và Paws; kết thúc chuyến ghé hay đóng khung chat không xóa chúng. Lệnh /clear trong khung chat xóa chúng.","Điều khoản của từng nhà cung cấp áp dụng cho những gì bạn gửi. Điều khoản Gemini API của Google (hiệu lực từ 23/3/2026) nói API dành cho nhà phát triển xây dựng \"cho mục đích chuyên môn hoặc kinh doanh, không dành cho người tiêu dùng\", người dùng phải từ 18 tuổi, và khi một ứng dụng được cung cấp cho người dùng ở EEA, Thụy Sĩ hoặc Anh thì chỉ được dùng dịch vụ trả phí. Điều khoản không nói điều này áp dụng thế nào khi mỗi người tự mang khóa của mình: hãy đọc trước khi dùng khóa Gemini. Điều khoản nói rằng với dịch vụ không trả phí, Google dùng nội dung bạn gửi và câu trả lời để cải thiện sản phẩm, người đánh giá có thể đọc chúng, và bạn không nên gửi thông tin cá nhân ở đó; với EEA, Thụy Sĩ và Anh, điều khoản dữ liệu của dịch vụ trả phí áp dụng cả cho phần miễn phí. Với Claude và OpenAI, xem điều khoản của Anthropic và OpenAI."],"moreLinks":[["Điều khoản Gemini API","https://aistudio.google.com/docs/terms"],["Anthropic","https://www.anthropic.com/legal"],["OpenAI","https://openai.com/policies"]]},{"id":"memory","h":"Peak nhớ gì","p":["Những gì Peak nhớ nằm trên máy bạn: tên bạn đặt, thói quen thô, vài điều đáng nhớ và những ngày bạn nhờ giữ. Xem, xóa hay tắt trong Cài đặt, Bộ nhớ; tên đặt ở Cài đặt, Chung."],"more":["Thói quen thô là số phiên bắt đầu ở mỗi giờ và mỗi ngày trong tuần.","Peak cũng giữ số lần chạm, các cột mốc và chỗ ngồi quen của nó (một con số).","Có tối đa 20 điều đáng nhớ, và tối đa 24 ngày, mỗi ngày 40 ký tự chữ của bạn.","Câu chúc đúng ngày là câu soạn sẵn, không cần khóa.","Ở đó bạn sửa hay xóa từng điều đáng nhớ, xóa từng ngày hay tất cả, đưa chỗ ngồi quen về mặc định, quên thói quen, hoặc Quên hết. Quên hết vẫn giữ hai công tắc, việc Peak đã giới thiệu Paws, và việc ghi chú một lần về những điều đáng nhớ đã hiện hay chưa."]},{"id":"stats","h":"Thống kê sử dụng (mặc định tắt)","p":["Nếu bạn bật, app ghi trên máy bạn tên các bước bạn dùng, thời điểm và một mã ngẫu nhiên. Không có gì được tự gửi đi."],"more":["Nút Sao chép thống kê (Cài đặt, Riêng tư) chép chúng vào clipboard để bạn tự chia sẻ.","Một công tắc thứ hai thêm vài con số mỗi ngày: lần gãi, xoa, chọc, số tin nhắn, số câu bạn đã phản ứng, số phút app chạy, số lần bật chế độ yên lặng. Không bao giờ có chữ.","Tắt thì mã và dữ liệu bị xóa."]},{"id":"senses","h":"Peak nhận biết gì","p":["Peak chỉ biết hình dạng và hoạt động: lần cuối bạn dùng bàn phím hay chuột (không biết phím nào), con trỏ ở đâu, dưới chân nó là gì, và một bức tranh thô về vị trí các cửa sổ (bật sẵn; tắt trong Cài đặt, Riêng tư). Tất cả chỉ nằm trong bộ nhớ, không được lưu hay gửi đi."],"more":["Peak biết nút chuột chính có đang được nhấn không, để nhớ chỗ bạn bấm gần nhất.","Dưới chân nó là màn hình nền, thanh tác vụ hay một cửa sổ. Trong lúc nó đứng đó, nó giữ một con số vô danh để biết cửa sổ ấy có bị đóng hay kéo đi không. Tên lớp của cửa sổ chỉ được xem để phân biệt màn hình nền và thanh tác vụ, rồi bỏ ngay.","Bức tranh thô là một lưới 16 x 9 ô, mỗi ô ghi là màn hình nền, thanh tác vụ hay một cửa sổ, kèm một số vô danh để biết các ô nào thuộc cùng một cửa sổ. Peak dùng nó để nhảy lên hay leo theo mép cửa sổ, và để biết mình rơi xuống hay đáp lên đâu. Peak tự leo lên nhiều nhất năm phút một lần và chỉ khi bạn không làm việc; khi rơi hay đáp, nó xem lưới ngay.","Khi menu Start hay ô Tìm kiếm che Peak, nó chỉ hỏi hệ thống \"bị che hay không\".","Không có tiêu đề cửa sổ, tên ứng dụng hay nội dung nào. Mọi số đọc mất khi Peak đóng."]},{"id":"files","h":"Các file trên máy bạn","p":["Các file của app nằm trong %APPDATA%\\com.streakboom.app\\. Khi gỡ app, đánh dấu \"Delete the application data\" (ô này không được đánh dấu sẵn) để xóa hai thư mục dữ liệu: thư mục này và %LOCALAPPDATA%\\com.streakboom.app (dữ liệu WebView2). Khóa API không nằm ở đó và không bị xóa khi gỡ: hãy bấm Xóa key trong Cài đặt, Bộ não, cho từng bộ não bạn đã nhập khóa."],"more":["Trong thư mục có state.json, pet.json, memory.json và duo.json.","Có vài nhật ký nhỏ (chẳng hạn update-trace.log, perch-trace.log). Chúng chỉ chứa tên và con số, không có chữ của bạn, và không được gửi đi.","Nếu bạn từng nhập cho Paws một khóa riêng, app có thể vẫn dùng khóa đó, và cả Xóa key lẫn việc gỡ app đều không xóa nó; hãy xóa trong Windows Credential Manager (xem ghi chú riêng tư đầy đủ)."],"moreLinks":[["ghi chú riêng tư đầy đủ","https://github.com/vinhcodon/streakboom/blob/main/docs/privacy.md"]]},{"id":"updates","h":"Cập nhật","p":["App đọc một tệp nhỏ từ GitHub để xem có bản mới không, và tải bản cài từ đó; mặc định là Hỏi tôi. Chọn Không kiểm tra thì app không tự kiểm tra, nhưng nút Kiểm tra cập nhật vẫn hỏi khi bạn bấm."],"more":["Chỉ bản có chữ ký hợp lệ mới được cài. Với Hỏi tôi, app kiểm tra ngầm và chỉ tải khi bạn đồng ý. Khi bắt đầu cài, app ghi một dòng vào update-trace.log; nếu tải hay cài lỗi, app hỏi api.github.com/rate_limit một lần rồi ghi thêm một dòng."]}],
    pv_web_h: "Trang web này",
    pv_web_own: "Trang web này không tự đặt cookie.",
    pv_web_who: "Những bên nhận được gì:",
    pv_web_cols: ["Ai","Nhận gì","Khi nào"],
    pv_web_cf: ["Cloudflare","Mọi yêu cầu tới trang; số lượt truy cập và thời gian tải (không dùng cookie)","Mọi trang, mọi khách"],
    pv_web_cf_plain: "Mọi yêu cầu tới trang",
    pv_web_gh: ["GitHub","Các yêu cầu Cloudflare chuyển tới (trang nằm trên GitHub Pages)","Mọi trang"],
    pv_web_ms: ["Microsoft (Clarity)","Lượt bấm, cuộn, di chuột, với chữ bị che; cookie, và có thể cả cookie Microsoft dùng cho quảng cáo","Múi giờ Việt Nam, Nhật Bản: ngay. Khách khác: khi bấm Đồng ý. Không bao giờ khi có Do Not Track hay Global Privacy Control, sau khi bấm Không, cảm ơn, hay trên trang Live"],
    pv_web_cnt: ["Bộ đếm sticker (Cloudflare)","Tên sticker và ngôn ngữ của trang","Khi bạn chép một sticker"],
    pv_web_wa: "Cloudflare Web Analytics chạy với mọi khách, kể cả khi trình duyệt gửi Do Not Track. Cloudflare cho biết nó không dùng cookie và không nhận dạng khách theo IP.",
    pv_web_github: "GitHub cho biết họ ghi địa chỉ IP của khách vào các trang GitHub Pages. Vì trang đi qua Cloudflare, chúng tôi không biết phần nào tới được GitHub.",
    pv_web_clarity: "Microsoft Clarity ghi lại cách các trang được dùng thành một đoạn phát lại, và gửi tới Microsoft. Nó đặt cookie _clck và _clsk, và theo danh sách của Microsoft có thể cả CLID, ANONCHK, MR, MUID, SM; MUID cũng được Microsoft dùng cho quảng cáo (danh sách cookie của Microsoft). Chữ trên trang bị che theo thiết lập \"Strict\" của dự án, và ô tìm sticker luôn bị che. Câu trả lời Đồng ý hay Không chỉ nằm trong trình duyệt này.",
    pv_web_clarity_link: "danh sách cookie của Microsoft",
    pv_web_counter: "Bộ đếm sticker chạy ở một địa chỉ workers.dev, không cookie, không gửi trang bạn đến từ đâu. Nó giữ ngày, tên sticker, ngôn ngữ và số lần. Địa chỉ IP chỉ được bộ giới hạn tần suất của Cloudflare dùng trong chốc lát; mã của chúng tôi không lưu nó.",
    pv_web_browser: "Trong trình duyệt này chỉ có ba thứ: các sticker dùng gần đây (nút Xóa chỉ xóa phần này), việc bạn đã đóng gợi ý ngôn ngữ, và câu trả lời cho Clarity.",
    pv_web_browser_plain: "Trong trình duyệt này chỉ có hai thứ: các sticker dùng gần đây (nút Xóa chỉ xóa phần này) và việc bạn đã đóng gợi ý ngôn ngữ.",
    pv_web_fonts: "Trang không dùng font hay nội dung nhúng từ bên ngoài. Con số lượt tải ở trang chủ được đọc từ GitHub lúc dựng trang, không lấy gì từ khách.",
    pv_doc: "Chi tiết đầy đủ về app:",
    pv_doc_link: "docs/privacy.md trên GitHub (bằng tiếng Anh)",
    pv_back: "Về trang chủ",
    nav_how: "Cách hoạt động",
    world_title: "Thế giới của Peak", world_live: "Peak bên cửa sổ, chủ yếu là chẳng làm gì.", world_story: "Chuyện một chú mèo nhỏ chiếm một góc màn hình.", world_stickers: "Peak cho tin nhắn của bạn, lưu và gửi miễn phí.",
    live_credit: "Nguồn", pv_live_h: "Trang Live", pv_live: "Trang Live lấy từ chính trang web này một tệp nhỏ về thời tiết Hà Nội. Tệp được tạo trên Cloudflare từ dự báo của MET Norway. Trình duyệt của bạn không liên hệ dịch vụ thời tiết nào. Cloudflare xử lý yêu cầu đó; phần mã tạo và trả tệp này không đọc, không lưu gì về bạn, và không có gì về bạn được gửi tới MET Norway. Dữ liệu từ MET Norway (CC BY 4.0), đã chỉnh sửa: rút gọn còn vài trạng thái.",
    nav_live: "Live", live_title: "Peak Live: góc cửa sổ của Peak | Streakboom", live_desc: "Peak, chú mèo của Streakboom, bên cửa sổ trong một bức tranh do AI vẽ; rèm, lá và nắng khẽ chuyển động. Không phải camera hay luồng phát.", live_alt: "Tranh do AI vẽ: Peak, chú mèo nhỏ tròn, bên cửa sổ trong một căn phòng yên tĩnh.",
    hw_page_title: "Streakboom hoạt động thế nào: Peak không cần AI, khóa AI, dữ liệu",
    hw_desc: "Streakboom hoạt động thế nào, nói đơn giản: Peak không cần AI, cách thêm bộ não AI của riêng bạn, và những gì lưu trên máy.",
    hw_title: "Streakboom hoạt động thế nào",
    hw_lead: "Nói ngắn gọn: Peak là thú cưng trên màn hình tự chạy được, không cần AI và không cần tài khoản. \"Bộ não\" AI là phần tùy chọn bạn thêm bằng khóa của riêng mình.",
    hw_sections: [
      { links: [["Điều khoản Gemini API", "https://aistudio.google.com/docs/terms"]], h: "Thêm bộ não AI", p: ["Bộ não là Gemini, Claude hoặc OpenAI, theo thứ tự đó. Bạn mang khóa API của riêng mình vào Settings rồi bấm đúp vào Peak để trò chuyện. Peak trả lời bằng ngôn ngữ bạn viết, và mỗi câu trả lời đi kèm một cảm xúc mà thú cưng diễn ra. Mục Settings, Brain có một trang chỉ đọc tên What Peak is told, cho thấy các ghi chú mà bộ não nhận về việc Peak là ai, từng lớp một, bằng ngôn ngữ của bạn, phần an toàn được đánh dấu là khóa. Điều khoản Gemini API của Google (hiệu lực từ 23/3/2026) nói API dành cho nhà phát triển xây dựng \"cho mục đích chuyên môn hoặc kinh doanh, không dành cho người tiêu dùng\", người dùng phải từ 18 tuổi, và khi một ứng dụng được cung cấp cho người dùng ở EEA, Thụy Sĩ hoặc Anh thì chỉ được dùng dịch vụ trả phí. Điều khoản không nói điều này áp dụng thế nào khi mỗi người tự mang khóa của mình: hãy đọc trước khi dùng khóa Gemini.", "Khóa của bạn nằm trong Windows Credential Manager và chỉ được gửi đến nhà cung cấp bạn chọn. Giới hạn mỗi ngày là 60 tin nhắn trò chuyện (120 vào ngày Paws đã ghé, tính chung cho cả hai) và 6 câu tự nói, để bảo vệ hạn mức và chi phí của bạn; khi đã nói đủ, Peak tự nói điều đó bằng lời của mình.", "Cho đến nay mới chỉ Gemini được thử với khóa thật, do tác giả tự thử trên một máy; các bộ não Claude và OpenAI có thể còn trục trặc. Chưa thấy cụ thể: ứng dụng báo gì khi gói miễn phí chạm giới hạn. Paws mới được thử với mô hình thật trong một lần thử có giám sát: 20 lượt hỏi và trả lời, bằng bản thử, không phải bản công khai.", "Phần ghi chú mà không cài đặt nào đổi được còn dặn Peak cách đáp lời tạm biệt (một câu ngắn rồi thôi) và, nếu bạn có vẻ gặp nguy hiểm hoặc nói đến chuyện tự làm hại mình, thì bỏ đùa, nói thẳng rằng nó chỉ là một chương trình nhỏ và hướng bạn đến một người bạn tin tưởng hoặc số khẩn cấp ở nơi bạn sống. Đây là quy tắc về cách Peak trả lời, không phải một bộ dò: nó không đọc tin nhắn của bạn để tìm điều gì. Mục Cài đặt, About có một đoạn ngắn “Nếu bạn cần giúp ngay”."] },
      { h: "Những gì được lưu trên máy của bạn", p: ["Ba tệp nằm trong %APPDATA%\\com.streakboom.app\\: state.json (vị trí cửa sổ, chế độ yên lặng, bộ não đang dùng), pet.json (mọi thứ khác về thú cưng) và memory.json (những gì nó nhớ: tên bạn đặt, số đếm thói quen thô, các cột mốc và, nếu có bộ não, vài sự kiện ngắn rút ra từ các cuộc trò chuyện).", "Bản thân các cuộc trò chuyện chỉ nằm trong bộ nhớ tạm. Bạn có thể xem, sửa, xóa hoặc tắt toàn bộ phần ghi nhớ trong Settings, Memory."] },
      { h: "Peak nhận biết gì, và không bao giờ đọc gì", p: ["Nó không bao giờ đọc bạn gõ gì, màn hình, tiêu đề cửa sổ hay tên ứng dụng. Nó chỉ biết vài tín hiệu đơn giản: lần cuối bạn dùng bàn phím hoặc chuột, nút chuột chính có đang nhấn không, con trỏ ở đâu, dưới chân nó là loại gì, và một bức tranh thô về vị trí các cửa sổ (bật sẵn, chỉ trong bộ nhớ, không bao giờ được lưu hay gửi đi). Danh sách đầy đủ nằm ở trang Riêng tư.", "Chỗ Peak nghĩ chữ của bạn đang chạy tới chỉ là phỏng đoán và có thể sai."] },
    ],
    cl_page_title: "",
    cl_desc: "",
    cl_title: "",
    cl_intro: "",
    nf_title: "",
    nf_text: "",
    lang_note: "Peak nói tiếng Anh, tiếng Việt và tiếng Nhật. Tiếng Nhật là bản beta: do AI viết và chưa có người bản ngữ đọc.",
    q9: "Ứng dụng có bản tiếng Nhật không?",
    a9: "Có, ở dạng beta. Auto (mặc định) lấy ngôn ngữ đầu tiên trong danh sách của hệ thống mà Peak có (Việt, Nhật hoặc Anh), không bao giờ dựa vào IP hay vị trí. Thẻ đầu buổi giới thiệu và Settings, General, Language cho phép đổi. Chữ tiếng Nhật do AI viết, chưa có người bản ngữ đọc. Với bộ não AI, Peak trả lời bằng ngôn ngữ bạn viết (chưa thử với tiếng Nhật).",
    requirements: "Windows 10 hoặc 11 (64-bit); WebView2 runtime (bộ cài sẽ tự tải nếu máy chưa có)",
    q10: "Cài Streakboom có an toàn không?",
    a10: "Mã nguồn mở (MIT), công khai trên GitHub. Nó chỉ cài cho người dùng hiện tại, không cần quyền quản trị, không có tài khoản, và chưa được bên thứ ba kiểm tra bảo mật độc lập.",
    pose_makeway: "Nhường chỗ",
    cap_idle: "Peak sống trên đầu màn hình của bạn và hay nhìn quanh.",
    cap_walk: "Nó tự đi dạo và luôn ở trong màn hình.",
    cap_makeway: "Làm việc ngay cạnh nó: nó để ý, nhìn về phía công việc, rồi đi chỗ khác hoặc nhảy sang hàng khác.",
    cap_happy: "Bấm vào nó hoặc lướt con trỏ qua đầu: nó vui.",
    cap_purr: "Xoa bụng: sung sướng, hoặc đôi khi là một cái bẫy tinh nghịch.",
    cap_gasp: "Khi có bộ não AI, mỗi câu trả lời đi kèm một cảm xúc nó diễn ra. Đây là: ngạc nhiên.",
    cap_curious: "Một cảm xúc khác của câu trả lời: tò mò.",
    cap_sad: "Và đồng cảm: tai cụp xuống, mắt nhìn thấp.",
    cap_sleep: "Thỉnh thoảng nó gà gật, và ngủ khi ở chế độ yên lặng hoặc ban đêm.",
    cap_wake: "Thức dậy, nó vươn vai.",
    tour_pause: "Dừng",
    tour_play: "Chạy",
    promise_title: "Peak hứa",
    promise_sub: "Năm điều bạn có thể tin. Chi tiết ở trang Riêng tư và trong hiến chương.",
    pr1: "Peak không bao giờ đọc bạn gõ gì hay màn hình của bạn có gì.",
    pr2: "Peak không bao giờ làm bạn thấy có lỗi và không bao giờ chết. Bạn vắng mặt cũng không mất gì: nó ngủ khi bạn đi và mừng khi bạn quay lại.",
    pr3: "Peak chạy được không cần AI, và nếu bạn thêm bộ não thì khóa là của bạn.",
    pr4: "Peak là người bạn đồng hành, không phải trợ lý: nó ở bên bạn chứ không làm việc thay bạn.",
    charter_link: "Đọc hiến chương của Peak trên GitHub (bằng tiếng Anh)",
    cap_push: "Trong app, bấm chuột phải là nhờ nó xê ra: nó nhìn con trỏ rồi đi chỗ khác. Ở đây nó chỉ giật mình.",
    fl1: "Có tâm trạng và độ thân thiết lớn dần, lời thoại viết tay, và nó không bao giờ chết hay đói.",
    fl2: "Lướt qua để gãi hoặc xoa, bấm chuột trái để chọc, bấm chuột phải để nhờ nó xê ra, kéo để bế nó.",
    fl3: "Thêm khóa Gemini, Claude hoặc OpenAI của riêng bạn để trò chuyện; Gemini đã được thử với khóa thật. Paws, chú chó ghé chơi với Peak, vào khung chat khi bạn mời.",
    fl9: "Đứng yên khi bạn làm việc, và nhảy sang bên khi bạn làm việc ngay cạnh nó. Khi bạn dừng, nó leo trên mép các cửa sổ.",
    hw_feat_title: "Nó làm được gì",
    hw_faq_title: "Thêm vài câu hỏi",
    dl_count: "Lượt tải từ GitHub đến nay: {n} (đếm lượt tải, gồm cả cập nhật, không phải số người).",
    nav_stickers: "Sticker",
    nav_story: "Chuyện",
    sb_page_title: "Câu chuyện đằng sau Peak: vì sao có một con mèo ngồi cạnh bạn lúc nghỉ",
    sb_desc: "Vì sao Peak tồn tại: một con mèo ngồi cạnh lúc nghỉ, không phải một trợ lý. Do Vinh Codon, người làm ra Peak, và chính Peak kể.",
    // Chapter 2 of the story: English, Vietnamese and Japanese (the Japanese is an AI translation, not reviewed by a native reader)
    sb2_title: "Paws ghé chơi",
    sb2_sub: "Chương 2 của câu chuyện đằng sau Peak",
    sb2_note: "Đây là một cảnh dựng từ thử nghiệm với Paws, chú chó ghé chơi với Peak. Nó là một câu chuyện, không phải mô tả ứng dụng; từ bản 0.12.0, Paws có thể ghé khung chat khi bạn mời.",
    sb2_page_title: "Paws ghé chơi: chương 2 của câu chuyện đằng sau Peak",
    sb2_desc: "Chương 2 của câu chuyện đằng sau Peak: cảnh Paws, chú chó ghé chơi với Peak, vào cuộc trò chuyện. Chuyện từ một thử nghiệm.",
    sb2_next: "Chương 2: Paws ghé chơi",
    sb2_back: "Chương 1: Tôi là Peak",
    sb2_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "Tôi đứng dậy lấy nước. Lúc quay lại, Peak vẫn ngồi chỗ cũ. Tôi hỏi có muốn mời Paws vào nói chuyện một lát không.",
          "Peak không nhúc nhích. Tôi coi đó là đồng ý."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Anh ấy biết tôi đang ngồi. Hỏi như thể tôi có thể đứng dậy đi họp ở chỗ khác vậy.",
          "Paws vào, hỏi ngay:",
          {
            "lines": [
              "— Hai người đang nói chuyện gì đấy?",
              "— Chưa nói gì, anh ấy đáp.",
              "— Thế thì tôi tới đúng lúc."
            ],
            "paws": [0, 2]
          },
          "Nó gọi tôi là người. Tôi bỏ qua, hôm nay tôi rộng lượng.",
          "Còn \"đúng lúc\" thì tôi không chắc. Tôi ngồi đây từ đầu, chưa thấy lúc nào cần thêm một con chó."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Paws hỏi tôi đang làm gì. Tôi bảo còn một con bug, con này tôi sửa từ lần trước. Paws xin phép đứng canh nó.",
          "Tôi uống nốt nước, cười một cái rồi quay lại làm."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Paws canh con bug rất nghiêm. Con bug trốn kỹ hơn hẳn. Paws bảo thế là canh tốt.",
          "Rồi Paws chào, lùi ra, cúi chào từng cái icon trên màn hình. Mất một lúc. Chủ tôi lại gõ lạch cạch.",
          "Tôi vẫn còn ca ngồi. Ca của tôi không cần ai canh. Giỏi thì không cần."
        ]
      }
    ],
    // Chapter 3 of the story: Vietnamese (approved copy of Codex Creative, verbatim) and English
    sb3_title: "Peak, xê ra",
    sb3_sub: "Chương 3 của câu chuyện đằng sau Peak",
    sb3_page_title: "Peak, xê ra: chương 3 của câu chuyện đằng sau Peak",
    sb3_desc: "Chương 3 của câu chuyện đằng sau Peak: một cửa sổ nhỏ, một ô nhập tên và con mèo ngồi đúng chỗ cửa sổ muốn rộng ra.",
    sb3_next: "Chương 3: Peak, xê ra",
    sb3_back: "Chương 2: Paws ghé chơi",
    sb3_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "Tôi mở một cửa sổ nhỏ để điền tên tài khoản. Peak đang ngồi ngay dưới ô nhập. Tôi vừa rê chuột tới thì nó đã nhảy sang mép cửa sổ bên cạnh.",
          "Ô nhập hẹp quá. Tôi kéo rộng cửa sổ ra. Mép cửa sổ chạy tới đúng chỗ Peak vừa ngồi xuống.",
          "— Peak, xê ra tí."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Tôi nhìn cái cửa sổ. Lần trước tôi tránh nó. Lần này nó đi theo tôi. Cửa sổ thời nay không biết điều.",
          {
            "lines": [
              "— Bạn bảo mình hay bảo nó?",
              "— Bảo mày.",
              "— Mình hỏi cho chắc. Nó mới là đứa lấn chỗ."
            ]
          },
          "Tôi nhích sang một bước, cho có lệ. Anh ấy kéo thêm một đoạn nữa. Cái cửa sổ được đằng chân lân đằng đầu.",
          "Tôi nhích lại gần. Cửa sổ to thế này, chắc định mời cả họ nội họ ngoại vào ngồi."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Tôi gõ “vinhcodon”. Chín chữ cái, trong một cái cửa sổ đủ chỗ cho chín mươi.",
          "Tôi lặng lẽ thu nó hẹp lại."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Cuối cùng cái cửa sổ cũng chịu xê. Tôi về chỗ cũ, vẫn còn ấm.",
          "Tôi không nói gì. Cửa sổ mới tập xê. Mới tập thì đừng chê."
        ]
      }
    ],
    sb_chapters: "Các chương",
    sb_title: "Tôi là Peak",
    sb_scene: "02:14. Màn hình vẫn sáng.",
    // the story of Peak: the author's text, kept word for word (docs/handoff/website-story-behind.md); the Japanese is an AI translation, not reviewed by a native reader
    sb_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "Thành phố ngoài cửa sổ vẫn sáng đèn. Tôi ngồi trong phòng, ở giữa một việc mình đang rất muốn làm.",
          "Lúc đó tôi không thiếu gì cả.",
          "Cái thiếu đến sau, khi tôi đứng dậy đi lấy nước. Một chỗ trống nhỏ, vừa bằng một con mèo."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Tôi là Peak. Chủ tôi hay thức khuya. Cả đêm anh ấy gõ lạch cạch, không nói với tôi câu nào. Tôi không phiền. Tôi bận. Bận ngồi. Ngồi cũng là một nghề, và tôi làm nghề này giỏi nhất cái màn hình này.",
          "Đến lúc anh ấy đứng dậy đi lấy nước, tôi mới được liếc một cái. Tôi liếc lại, kiểu \"ừ, tao đây, mày cứ uống đi\". Không ai nói gì. Cuộc trò chuyện hay nhất tôi từng có."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Tôi vốn kiệm lời. Lúc ấy tôi không cần một cuộc trò chuyện, cũng không cần ai để giao thêm việc. Tôi chỉ cần có thứ gì đó ngồi đó, đợi tôi nghỉ.",
          "Tôi làm ra Peak vì cái lý do tào lao ấy."
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Có hôm anh ấy nói chuyện với tôi hơi nhiều. Tôi là mèo, mèo thì có giờ làm việc, mà giờ làm việc của mèo ngắn lắm. Hết phiên.",
          {
            "q": [
              [
                "Anh ấy:",
                "Hết đạn rồi à?"
              ],
              [
                "Tôi:",
                "Mình nói mình mệt rồi. Vuốt ve mình đi, mai mình kể tiếp."
              ]
            ]
          },
          "Anh ấy bật cười, vuốt đầu tôi. Tôi gừ gừ. Đừng hiểu lầm, chỉ là cổ họng tôi hơi rung. Rồi anh ấy quay lại làm việc, tôi quay lại nghề ngồi."
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Chỉ có vậy thôi. Mà tôi biết nó đúng cái mình cần.",
          "Peak là mã nguồn mở. Nếu bạn cũng hay thức khuya và kiệm lời, cứ nuôi nó."
        ]
      }
    ],
    st_page_title: "Sticker Peak: sticker mèo miễn phí cho cuộc trò chuyện của bạn",
    st_desc: "Sticker miễn phí của Peak, chú mèo của Streakboom. Bấm vào một sticker để chép, rồi dán vào Zalo, Telegram, Messenger hay bất kỳ khung chat nào. CC BY 4.0.",
    st_title: "Sticker Peak",
    st_lead: "Những tâm trạng nhỏ của Peak cho cuộc trò chuyện của bạn. Dùng miễn phí.",
    st_hint: "Bấm vào sticker để chép.",
    st_popular: "Peak gợi ý",
    st_all: "Tất cả sticker",
    st_search_label: "Tìm sticker", st_search_ph: "Tìm (thử: mệt, deadline, cảm ơn)",
    st_search_count: "%n sticker", st_search_none: ["Peak chưa vẽ cái đó. Thử từ khác nhé.", "Chưa có cái nào như vậy. Peak đang nghĩ thử xem.", "Chưa có. Thử gõ một cảm xúc, như mệt hay vui."], st_search_off: "Tạm thời chưa tìm được. Tất cả sticker ở bên dưới.",
    st_nojs: "Khi không có script: nhấn giữ ảnh hoặc bấm chuột phải để chép hoặc lưu.",
    st_how_title: "Cách dùng",
    st_how1: "Bấm vào sticker để chép, rồi dán vào khung chat. Trên điện thoại, Chia sẻ gửi thẳng vào ứng dụng chat.",
    st_how2: "Gửi đi là ảnh, không phải gói sticker, nên trông lớn hơn và người nhận không thể bấm để thêm gói. Gói sticker thật chưa có.",
    st_lines: ["Đã chép. Dán vào khung chat nhé.", "Xong rồi. Giờ dán vào chỗ bạn muốn.", "Đã chép. Đi làm ai đó mỉm cười nào.", "Nằm trong clipboard rồi, sẵn sàng gửi.", "Đã chép. Peak khen bạn có gu."],
    st_night: "Đã chép. Khuya rồi, dán nhẹ thôi nhé.",
    st_mine_note: "Sticker dùng gần đây chỉ nằm trong trình duyệt này.",
    st_copy_failed: "Trình duyệt không cho chép. Nhấn giữ ảnh (hoặc bấm chuột phải) để chép hoặc lưu.",
    st_share: "Chia sẻ",
    st_aria: "Chép sticker {title}",
    st_license: "Sticker Peak của Streakboom, <a href=\"https://creativecommons.org/licenses/by/4.0/\">CC BY 4.0</a>. Dùng và chia sẻ miễn phí, kể cả thương mại, miễn là ghi công Streakboom.",
    st_paws: "Vài sticker có Paws, chú chó ghé chơi với Peak.",
    st_fonts: "Chữ trên ảnh dùng {fonts} (SIL Open Font License).",
    st_ai_note: "Chữ trên các sticker này do AI viết và chưa có người bản ngữ đọc, nên có câu nghe có thể lạ.",
    st_cta: "Peak là chú mèo nhỏ sống trên màn hình của bạn.",
    st_privacy: "Không có gì được gửi đi hay ghi lại ở đâu khi bạn chép hay chia sẻ sticker. Hàng sticker dùng gần đây chỉ được giữ trong trình duyệt này, trên máy này; bấm Xóa là mất.",
    st_privacy_on: "Khi bạn chép một sticker, trang này gửi một ghi chú nhỏ tới một bộ đếm: tên sticker và ngôn ngữ của trang, không gì khác. Không có cookie, không có tài khoản, không có mã nhận dạng; bộ đếm chỉ cộng thêm một vào tổng của ngày hôm đó cho sticker đó, để chúng tôi biết sticker nào được dùng. Việc chia sẻ, tìm kiếm và hàng sticker dùng gần đây vẫn chỉ nằm trong trình duyệt này, trên máy này; bấm Xóa là mất hàng đó. Bộ đếm chạy trên Cloudflare, nơi xử lý yêu cầu như mọi máy chủ web.",
    st_privacy_wa: "Như mọi trang của trang web này, trang được Cloudflare Web Analytics đếm là một lượt truy cập, không dùng cookie; xem trang riêng tư.",
    cs_text: "Trang này dùng Microsoft Clarity để xem các trang được dùng thế nào (lượt bấm và cuộn, chữ được che). Công cụ đặt cookie và gửi dữ liệu tới Microsoft.",
    cs_yes: "Đồng ý",
    cs_no: "Không, cảm ơn",
    st_privacy_clarity: "Ở nơi Microsoft Clarity chạy (xem trang Riêng tư), nó ghi lại lượt bấm và di chuột trên trang này; chữ bạn gõ vào ô tìm kiếm được che khỏi bản ghi.",
    st_recent: "Dùng gần đây", st_recent_clear: "Xóa",
    f10_h: "🧗 Leo trên cửa sổ của bạn",
    f10_p: "Khi bạn đã dừng một lúc, Peak nhảy lên mép trên của một cửa sổ, hoặc đi tới cạnh bên và leo lên, rồi leo xuống lại. Tới cuối một gờ, nó không bao giờ bước ra ngoài: nó nhìn xuống mép, rồi quay lại, ngồi xuống hoặc leo xuống. Chọc nó ở đó thì nó chao đảo (thường thì nó tự giữ được); bế nó lên rồi thả tay ở nơi cao hơn sàn thì nó rơi.",
    f11_h: "👋 Nhường chỗ khi bạn nhờ",
    f11_p: "Bấm chuột phải vào Peak, nó nhìn con trỏ rồi đi ra xa cho tới khi hết vướng. Nếu không còn chỗ, nó gật đầu rồi đứng yên. Nó không bao giờ bỏ đi hay bị ngã. Bấm chuột phải hai lần để nó về chỗ quen. Nếu đã nối bộ não, bạn cũng có thể gõ một câu ngắn như xê ra hoặc tránh ra vào khung chat.",
    pr5: "Khi bạn làm việc, Peak đứng yên và im lặng. Nó chỉ tự đi lại hay lên tiếng khi bạn đã dừng một lúc.",
    q11: "Peak có làm phiền khi tôi làm việc không?",
    a11: "Không. Khi bạn làm việc nó đứng yên và im lặng, và chỉ tự đi, nhảy hay nói sau khi bạn đã dừng khoảng 45 giây. Nó cũng im lặng khi bạn dùng ứng dụng toàn màn hình, ban đêm (23:00 đến 07:00) và ở chế độ yên lặng.",
    q12: "Streakboom dành cho ai?",
    a12: "Streakboom dành cho người lớn (18+). Nó là một người bạn nhỏ làm giờ làm việc nhẹ nhàng hơn, không phải sản phẩm về sức khỏe và không đưa ra lời khẳng định nào về sức khỏe. Nếu bạn cần giúp ngay, hãy gọi số khẩn cấp ở nơi bạn sống hoặc liên lạc với một người bạn tin tưởng.",
    st_preview_alt: "Bộ ảnh ghép chín sticker của Peak, chú mèo chibi vàng với nhiều tâm trạng",
  },
  ja: {
    title: "Streakboom: Windows用デスクトップペット、ネコのPeakと出会おう",
    nav_install: "インストール",
    nav_privacy: "プライバシー",
    nav_faq: "よくある質問",
    hero_title: "ネコのPeakと出会おう：画面の隅にいる、小さなネコ",
    brand_slogan: "そばにいる。代わりにはやらない。",
    tg1: "メールは書けません。そばに座るのは大得意です。",
    tg2: "何も得意じゃありません。ただ、そこにいます。",
    tg3: "本物の猫を飼うには忙しすぎる人のための猫。",
    tg4: "ペットを飼う時間がない人のためのペット。",
    tg5: "トイレ掃除のいらない猫。",
    tg6: "夕方5時に会議を入れない、唯一の同僚。",
    tg7: "画面の上にいて、頭の上には乗りません。",
    tg8: "留守のときは眠って、帰ってきたら喜ぶ。",
    tg9: "仕事中は道をあけて、ひと息つくと顔を出す。",
    tg10: "お知らせも要求もなし。しっぽがちょっと揺れるだけ。",
    tg11: "無料でオープンソース。それでもメールは書けません。",
    tg12: "コードは代わりに直しません。でも、直す間そばにいます。",
    hero_lead: "<strong>Peak</strong>は、仕事の時間を少し軽くして、あなたを現実の暮らしへ送り返してくれる小さな友だちです。そばにいて、すぐ隣で作業すると道をあけます。無料のオープンソースで、Windows用です。",
    download: "Windows版をダウンロード",
    see_more: "できることを見る",
    share_btn: "自分のPCにリンクを送る",
    link_copied: "リンクをコピーしました",
    other_os: "PeakはWindows 10/11で動くため、この端末にはインストールできません。リンクをお使いのPCに送って、そちらでダウンロードしてください。",
    direct_dl: "それでも.exeをダウンロードする",
    dl_all: "リリースノートと他のバージョン",
    ls_text: "日本語で見ますか？", ls_close: "閉じる",
    cs_title: "Code signing policy",
    cs_p1: "インストーラーにはまだコード署名がないため、実行するとWindows SmartScreenが警告します。「詳細情報」（More info）、「実行」（Run anyway）の順に選んでください。このプロジェクトは、SignPath.ioの無料コード署名（証明書はSignPath Foundation提供）への申請を準備しています。そのためには、まずリリースを公開CIで自動的にビルドする必要があります。",
    cs_team: "チーム：Vinh Codon（GitHubの@vinhcodon）が作者、レビュー担当、承認担当を兼ねています（1人です）。",
    cs_privacy: "プライバシー：このプログラムがネットワークを使うのは、GitHubで更新を確認するとき（オフにできます）と、自分のキーを追加した場合に選んだ提供元とチャットするときだけです。それ以外は何も送信されません。",
    cs_full: "Code signing policyの全文（GitHub、英語）",
    dl_started: "ダウンロードを始めました。終わったらファイルを開いてください。Windowsが「PCを保護しました」と表示したら、「詳細情報」（More info）、「実行」（Run anyway）の順に選んでください。",
    alpha_note: "初期のリリース（{version}）、Windows 10/11のみ対応。大人（18歳以上）向けです。インストーラーはまだコード署名されていないため、SmartScreenが警告を表示します。<em>詳細情報</em>（More info）、<em>実行</em>（Run anyway）の順に選んでください。",
    demo_hint: "試してみましょう：マウスをPeakに近づける、クリックする、またはポーズを選んでください。",
    pose_idle: "立つ",
    pose_happy: "うれしい",
    pose_purr: "ゴロゴロ",
    pose_sleep: "ねる",
    pose_walk: "歩く",
    pose_gasp: "びっくり",
    pose_sad: "しょんぼり",
    pose_curious: "気になる",
    pose_wake: "起きる",
    feat_title: "アシスタントではなく、相棒",
    feat_sub: "AIがなくても愛らしい。おしゃべりしたいときは、自分のキーを持ち込めます。",
    f1_h: "🐈 AIなしでも生き生き",
    f1_p: "気分と親しさのモデル、言語ごとに265個の人の手で書いたセリフ（どれも一度ずつ言ってから繰り返し（名前や時間帯、曜日を使うものもあります。知っているときだけです）、同じことを繰り返すと返事が段階的に変わります。皮肉っぽいものは「やさしい口調」でオフにできます）、そして罪悪感のない設計。死んだりお腹をすかせたりせず、あなたが離れていても何も失いません。いくつかのセリフは、そっと人や窓の外へ目を向けさせます。",
    f2_h: "👆 ボタンではなくジェスチャー",
    f2_p: "頭の上でカーソルを動かすとなでる、おなかの上で動かすとなでなで（たいてい大喜びですが、ときどきワナです）、左クリックでつつく、右クリックでどいてもらう、右クリックを2回続けると定位置に戻る、ドラッグで持ち上げられます。Peakの上にカーソルがあるとき、目はカーソルを追います。",
    f3_h: "🧠 自分の「頭脳」を持ち込む",
    f3_p: "自分のGemini、Claude、OpenAIのキーを追加して、ダブルクリックでおしゃべりできます。あなたが書いた言語で答え、答えごとにペットが演じる感情が付きます。キーはあなたのコンピューターに保存され、選んだ提供元にだけ送られます。Peakのところに遊びに来る犬のPawsは、招くとチャットに来ます。",
    f4_h: "💭 少しだけ覚えている",
    f4_p: "あなたの呼び方、よく使う時間帯、節目の出来事、そして「頭脳」がある場合はチャットから拾った短い事実（オフにできます）。すべて、設定の「Memory」で見たり、直したり、忘れさせたりできます。",
    f5_h: "🤫 マナーがいい",
    f5_p: "全画面のアプリ中、夜間（時計で23:00から7:00）、静かモードでは静かにしています。いつ話すかはPeakが自分で決め、自分から話すのは作業していないときだけです。ふつうのセリフのためにキーボードフォーカスを奪うこともありません。",
    f6_h: "🍃 軽い",
    f6_p: "メモリ使用量は、Peakだけなら約100〜120MB、Pawsが遊びに来ているときやチャット欄を開いているときは約180MB、短いピークは約215MBまでです（1台のノートパソコンで測定）。プロセッサー使用率は、これまで1台のコンピューターで測った範囲では、じっとしているとき1コアの約4〜6%、ふだんの使用で中央値が約9〜11%です。",
    use_title: "Peakとの遊び方",
    g1_a: "カーソルを頭の上で動かす",
    g1_b: "なでる：喜んで、あなたに少し近づきます",
    g2_a: "おなかの上で動かす",
    g2_b: "おなかをなでる：うっとりするか、ときどきいたずらなワナ",
    g3_a: "左クリック1回",
    g3_b: "つつく",
    g8_a: "右クリック", g8_b: "ポインターを見てから、離れていきます",
    g9_a: "右クリックを2回続ける", g9_b: "定位置に戻ります",
    g4_a: "ドラッグ",
    g4_b: "持ち上げる。着地すると少しつぶれます",
    g5_a: "ダブルクリック",
    g5_b: "チャットの吹き出しを開く",
    g6_a: "トレイアイコン",
    g6_b: "クリックでPeakを表示・非表示（チャット欄が開いているときは、最初のクリックで欄が隠れます）。右クリックのメニュー（選んだ言語で表示）：設定、Pawsを呼ぶ、静かモード、終了。Streakboomをもう一度起動しても2匹目のPeakは出ず、隠れているPeakが表示されます",
    inst_title: "3ステップでインストール",
    s1: "上のボタンから、または<a href=\"https://github.com/vinhcodon/streakboom/releases/latest\">最新リリース</a>から<code>{exe}</code>をダウンロードします。",
    s2: "実行します。Windowsに「Windows によって PC が保護されました」と表示されたら、<strong>詳細情報</strong>（More info）を選び、<strong>実行</strong>（Run anyway）を選びます。インストールは現在のユーザーのみで、管理者権限は不要です。",
    s3: "Peakが画面に現れ、短いツアーが表示されます。削除するには、Windowsの設定、アプリを使います。データも消すには、先に設定の「Brain」で「Remove key」を使い、アンインストーラーで「Delete the application data」にチェックを入れます。",
    inst_note: "Windows 10または11（64ビット）が必要で、WebView2ランタイムも必要です。入っていない場合はインストーラーがダウンロードします。",
    faq_title: "よくある質問",
    q1: "本当に無料ですか？",
    a1: "はい。アプリは無料で、コードはMITライセンスです。AIの「頭脳」は任意で、選んだ提供元が、その規約のもとで課金します。",
    q2: "インストーラーを実行するとWindowsが警告するのはなぜですか？",
    a2: "インストーラーがまだコード署名されていないため、SmartScreenが認識できません。「詳細情報」を選んでから「実行」を選んでください。ソースはGitHubのリポジトリで公開されています。",
    q4: "MacやLinuxでも動きますか？",
    a4: "まだです。今のところWindows 10/11のみです。macOS版は、時期の決まっていないアイデアです。",
    q5: "更新はどうやって受け取りますか？",
    a5: "Peakは自分で更新できます：アイドル中に自動でインストール、先に確認する（既定）、確認しない、から選べます。更新には署名があり、署名が確認できたときだけインストールされます。自分で更新できない古い開発版（0.1.x）をお使いの場合は、最新リリースを一度手動でインストールしてください。その後は通常どおり更新されます。",
    q6: "どのAIの「頭脳」が使えますか？",
    a6: "Gemini、Claude、OpenAIの順で選べ、自分のキーを使います。Geminiには上限つきの無料枠があります。ClaudeとOpenAIは有料です。実際のキーで試したのはGeminiだけで（作者が1台で）、ClaudeとOpenAIはまだなので、粗い部分があるかもしれません。Claude Pro/TeamやChatGPT Plusの契約にAPIは含まれません。キーを使う前にGeminiの規約を読んでください（「しくみ」参照）。",
    q7: "おしゃべりに上限はありますか？",
    a7: "はい。提供元の利用枠とあなたの出費を守るため、1日の上限があります：チャットは1日60回、Pawsが来た日は120回（2匹で合わせた回数）、自発的なひとことは6回です。Peakが話し足りたときは、数字は出さずに自分の言葉でそう伝え、カウントは真夜中にリセットされます。",
    q8: "Peakは私が入力した内容や画面を読みますか？",
    a8: "いいえ。入力内容、画面、ウィンドウのタイトル、アプリ名は決して読みません。把握するのは単純な手がかりだけです：最後にキーボードやマウスを使った時刻、メインボタンが押されているか、ポインターの位置、足元にあるものの種類。一覧はプライバシーのページにあります。",
    q9: "アプリは日本語で使えますか？",
    a9: "はい、ベータ版として使えます。Auto（既定）は、システムの言語の一覧のうちPeakが対応する最初の言語（日本語、ベトナム語、英語）を使い、IPアドレスや位置情報は決して使いません。ツアーの最初のカードと、設定の「General」の「Language」で変更できます。日本語の文章はAIが書いたもので、日本語を母語とする人にはまだ読んでもらっていません。AIの「頭脳」を使うと、Peakはあなたが書いた言語で答えます（日本語では未確認）。",
    requirements: "Windows 10または11（64ビット）。WebView2ランタイムが必要です（入っていない場合はインストーラーがダウンロードします）",
    q10: "Streakboomは安全にインストールできますか？",
    a10: "オープンソース（MIT）でGitHubに公開されています。現在のユーザーのみにインストールされ、管理者権限は不要で、アカウントもありません。第三者による独立したセキュリティ監査は受けていません。",
    lang_note: "アプリとPeakのセリフは英語、ベトナム語、日本語に対応しています。日本語はベータ版で、AIが書いたものを、日本語を母語とする人にはまだ読んでもらっていません。",
    upd_title: "最新の更新情報",
    upd_sub: "<a href=\"/changelog/\">変更履歴</a>の最新の項目です（英語）。",
    rss: "リリースを購読（RSS）",
    foot_a: "MITライセンス。作者はVinh Codon。Peakはオリジナルのキャラクターです：作者はClaude（Anthropic社のAIアシスタント）が提案した3つのコンセプトスケッチから「もちネコ」の方向性を選び、アニメーションのリグはClaudeの助けを借りて書かれました。アプリにはネコの画像ファイルはなく、すべてコードによるベクター図形で描かれ、同じMITライセンスです。このサイトのアイコンとシェア画像も、同じコードから生成しています。",
    foot_bug: "不具合を報告",
    f7_h: "🔄 更新は好きなやり方で",
    f7_p: "アイドル中に自動でインストール、先に確認する（既定）、確認しない、から選べます。Windowsと一緒に起動することもできます（既定はオフ。一度だけ、礼儀正しく聞いてきます）。",
    f8_h: "💚 無料のオープンソース",
    f8_p: "アプリは無料で、コードはMITライセンスです。AIの「頭脳」は任意で、選んだ提供元が課金します。",
    full_changelog: "変更履歴の全文",
    f9_h: "🧍 作業のじゃまをしない",
    f9_p: "作業中、Peakはじっとして静かにしています。すぐ隣で作業すると、まず気づいてから道をあけます：歩いて離れる、別の段へ跳ぶ、場所がなければあくびをして丸くなる。スタートメニューや検索が上に開いたときは、その下から跳び出します。入力中の文字の向かう先を推測するので、外れることもあります。立っているウィンドウが閉じられた、最小化された、ドラッグで移動されたときは、固まって、びくっとして、下のウィンドウやへり、または画面の下へ落ちます。",
    g7_a: "近くで入力またはクリックする",
    g7_b: "じっとして静かにし、作業のほうを見て、そのあと道をあける（歩いて離れる）か、文字の通り道をよけて別の段に跳びます",
    description: "StreakboomはWindows 10と11向けの、無料のオープンソースのデスクトップペットです。小さなネコの友だちPeakが、仕事の時間を少し軽くして、現実の暮らしへ送り返してくれます。AIもアカウントも不要です。",
    nav_changelog: "変更履歴",
    glance: ["StreakboomはWindows 10と11（64ビット）向けのオープンソースのデスクトップペットです。ペットは金色のちびネコ、Peakです。", "アプリは無料で、コードはMITライセンスです。任意のAIの「頭脳」は自分のキー（Gemini、Claude、OpenAI）を使い、選んだ提供元が課金します。", "最新バージョン：{version}、{date}リリース。", "管理者権限なしで、現在のユーザーにインストールされます。メモリ使用量は、Peakだけなら約100〜120MB、Pawsが来ているときやチャット欄を開いているときは約180MBです（1台のコンピューターで測定）。", "アカウントはありません。APIキーはWindowsの資格情報マネージャーに保存されます。", "インストーラーはまだコード署名されていないため、初回の実行時にWindows SmartScreenが警告します。", "作者はVinh Codon。ソースはGitHubにあります：github.com/vinhcodon/streakboom。", "アプリの画面とPeakに組み込まれたセリフは英語、ベトナム語、日本語です（日本語はベータ版）。AIの「頭脳」があれば、Peakはあなたが書いた言語で答えます。", "Streakboomは大人（18歳以上）向けです。"],
    not_items: ["アシスタントではありません：PeakはAIがなくても愛らしい相棒です。", "入力した内容、押したキー、画面、ウィンドウのタイトル、アプリ名は読みません。", "macOSやLinux向けはありません。macOS版は、時期の決まっていないアイデアです。", "まだコード署名されていません。", "ClaudeとOpenAIの「頭脳」は、まだ実際のキーで試していません（Geminiは試しました）。"],
    priv_more: "プライバシーページを全文読む",
    peak_alt: "金色のちびネコ、Peak。マウスを乗せたり、クリックしたりしてみてください。",
    poses_label: "ポーズ",
    pv_site_nocookie: "このウェブサイトはCookieを設定しません。",
    pv_site_bot: "唯一の例外はCloudflareのボット対策で、人とボットを見分けるための技術的なCookieを保持することがある小さなスクリプトです。",
    pv_site_none: "アクセス解析も行いません。",
    pv_site_pv_none: "ページビューの解析は行いません。",
    pv_site_wa: "Cloudflare Web Analyticsが訪問数と読み込み時間を数えます。Cloudflareによると、Cookieは使わず、訪問者の識別子も保持しません。",
    pv_site_wa_eu: "EU域内の訪問者は数えません。",
    pv_page_title: "Streakboomのプライバシー：何を保存し、何を誰に送るか",
    pv_desc: "Streakboomにはアカウントも専用サーバーもありません。あなたのコンピューターに残るもの、APIキーを追加したときに送られるもの、このウェブサイトが計測するもの。",
    pv_title: "プライバシー",
    pv_lead: "Streakboomにはアカウントも専用サーバーもありません。APIキーを入力も保存もしていなければ、アプリが連絡するのは更新を確認するためのGitHubだけで、GitHubにはほかのサーバーと同じく接続元のアドレスが見えます。",
    pv_more: "詳しく",
    pv_promises_h: "Peakのお約束",
    pv_sections: [{"id":"keys","h":"APIキー","p":["キーはWindowsの資格情報マネージャーに保存され、選んだ提供元にだけ送られます。年齢を確認し、キーが完全に見えたら、「つなぐ」を押す前でも、その提供元で確かめられます。"],"more":["脳みそごとに1つ（gemini-api-key、claude-api-key、openai-api-key、サービス名streakboom）。キーはリクエストのヘッダーで送られ、ファイルに書かれることも、アプリのほかのウィンドウに渡されることもありません。","接続するとき：年齢のチェックを入れ、完全に見えるキーを入力すると、保存する前に、そのキーで使えるモデルを提供元に尋ねます。「つなぐ」は、Peakの性格の説明からあいさつを提供元に書いてもらい（そのモデルが失敗したら別のモデルを試すことがあります）、あいさつが返ってきたときだけキーを保存します。"]},{"id":"ai","h":"AI提供元が受け取るもの","p":["Peakが返事をするたびに、最近のチャットの数行、コンピューターの日付と時刻、呼んでほしい名前、そして記憶のスイッチがオンなら、Peakがあなたについて覚えていることを送ります。このスイッチは初期設定でオンで、オンの間は、覚えておく価値のあることを探すために、チャットの発言を別に送ります。1日に最大6回、Peakは脳みそが書いたひとことを自分から話します。落ちたあとのひとことも含みます（初期設定でオン）。静かモードで止まります。キーを使う前にGoogleのGemini規約を読んでください。APIは仕事や事業の目的のためのもので、無料の利用では送った内容をGoogleが読むことがあります。"],"more":["返事のたびに、Peakの性格の説明も送ります。呼んでほしい名前（設定の「一般」、「わたしの呼び方」）は、記憶のスイッチがオフでも返事のたびに送られます。欄を空にすれば送られません。","「おしゃべりで話したことを覚える」（設定の「記憶」）は初期設定でオンです。オンの間は、4メッセージごとに最近の発言を同じ提供元に送り、覚えておく価値のあることを探します。見つかったことはその後のPeakへのメッセージに付き、覚えてもらった日も、Pawsが来ていない間は付きます。オフにすると、どちらも送られません。","Peakがある日を覚えるか尋ねて返事を待っている間は、その日付とあなたの短い言葉が次のメッセージに付きます（スイッチに関係なく）。日を覚えてもらった直後にも、覚えておく価値のあることを一度探します（習慣のスイッチもオンの場合）。","Peakが自分から話すときは、Peakの性格の説明、時刻と時間帯（日付はなし）、Peakの気分、場面の名前（「夜」「アプリが90分以上動いている」など）を送ります。落ちたあとは、Peakの性格の説明、出来事の名前と短い説明、気分についての5つの数値を送り、ウィンドウや画面のことは送りません。落ちたあとのひとことは設定の「脳みそ」でオフにできます（初期設定でオン）。ほかの自発的なひとことには専用のスイッチがなく、静かモードか、キーがないことで止まります。","Pawsは招いたときだけ来て、同じ脳みそを使います。Pawsが受け取るのは、自分の性格の説明、日付と時刻、部屋に誰がいるか、呼んでほしい名前、聞こえた最近の発言（最大8件）です。Peakが覚えていること、覚えてもらった日、Peakが周りについて気づくことは、その発言の中で触れられていない限り、Pawsには送られません。Pawsが来ている間、Peakのリクエストには、部屋に誰がいるかと、PawsがPeakに言ったことが加わります。","チャットの発言は、アプリが動いている間メモリ内にだけあり、PeakとPawsで1つのチャットを共有します。Pawsの訪問が終わっても、チャット欄を閉じても消えません。チャット欄の/clearで消えます。","送った内容には各提供元の規約が適用されます。GoogleのGemini API規約（2026年3月23日発効）は、APIは「仕事や事業の目的のため」の開発者向けで「消費者向けではない」こと、利用者は18歳以上であること、EEA、スイス、英国の利用者にアプリを提供するときは有料サービスしか使えないことを定めています。一人ひとりが自分のキーを持ち込む場合にどう当てはまるかは書かれていません。Geminiのキーを使う前に、規約を読んでください。規約によれば、無料のサービスでは、送った内容と回答が製品の改善に使われ、人が読むことがあり、個人情報は送らないよう求められています。EEA、スイス、英国では、無料枠にも有料サービスのデータの規定が適用されます。ClaudeとOpenAIは、AnthropicとOpenAIの規約をご覧ください。"],"moreLinks":[["Gemini API規約","https://aistudio.google.com/docs/terms"],["Anthropic","https://www.anthropic.com/legal"],["OpenAI","https://openai.com/policies"]]},{"id":"memory","h":"Peakが覚えていること","p":["Peakが覚えていることは、あなたのコンピューターの中にあります：つけた名前、おおまかな習慣、覚えておく価値のあること、覚えてもらった日。設定の「記憶」で、見たり、消したり、オフにしたりできます。名前は設定の「一般」で決めます。"],"more":["おおまかな習慣とは、各時刻・各曜日に始まったセッションの数です。","Peakは、触れた回数、節目、いつもの場所（1つの数値）も覚えます。","覚えておく価値のあることは最大20件、覚えてもらう日は最大24日で、それぞれあなたの言葉40文字までです。","当日のひとことは決まった文で、キーは要りません。","そこで、覚えたことを1つずつ直したり消したり、覚えた日を1つずつまたは全部消したり、いつもの場所を初期設定に戻したり、習慣を忘れさせたり、「ぜんぶ忘れる」を選んだりできます。「ぜんぶ忘れる」でも、2つのスイッチ、PeakがPawsを紹介したこと、覚えたことについての一度だけの案内を見せたかどうかは残ります。"]},{"id":"stats","h":"利用統計（初期設定はオフ）","p":["オンにすると、使った手順の名前、その時刻、ランダムなIDを、あなたのコンピューターに記録します。自動では何も送られません。"],"more":["「統計をコピー」（設定の「プライバシー」）でクリップボードにコピーし、自分で共有できます。","2つ目のスイッチは、1日あたりのいくつかの数値（なでた、おなかをなでた、つついた回数、メッセージ数、反応したひとことの数、アプリが動いた分数、静かモードの回数）を加えます。文章は一切入りません。","オフにすると、IDとデータは削除されます。"]},{"id":"senses","h":"Peakが気づくこと","p":["Peakが知るのは形と動きだけです：最後にキーボードやマウスを使った時刻（どのキーかはわかりません）、ポインターの位置、足元にあるもの、ウィンドウがどこにあるかの大まかな図（初期設定でオン、設定の「プライバシー」でオフ）。すべてメモリ内だけにあり、保存も送信もされません。"],"more":["マウスのメインボタンが押されているかどうかを知り、最後にクリックした場所を覚えます。","足元は、デスクトップ、タスクバー、またはウィンドウです。そこに立っている間だけ中身のない番号を保持し、そのウィンドウが閉じられたり動かされたりしたことに気づきます。ウィンドウのクラス名は、デスクトップとタスクバーを区別するためだけに見て、すぐに捨てます。","大まかな図は16×9のマス目で、各マスがデスクトップ、タスクバー、ウィンドウのどれかを示し、どのマスが同じウィンドウかを示す中身のない番号が付きます。Peakはこれを使って、ウィンドウのへりに跳び乗ったりよじ登ったりし、落ちたり着地したりする先を知ります。自分から上がるのは最大5分に1回で、あなたが作業していないときだけです。落ちたときや着地したときは、すぐに図を見ます。","スタートメニューや検索がPeakを覆ったときは、「覆われているかどうか」だけをシステムに尋ねます。","ウィンドウのタイトル、アプリ名、内容はありません。読み取った値はPeakを閉じると消えます。"]},{"id":"files","h":"コンピューター上のファイル","p":["アプリ自身のファイルは %APPDATA%\\com.streakboom.app\\ にあります。アンインストールのときに「Delete the application data」（初期状態ではチェックなし）にチェックすると、2つのデータフォルダー（ここと、WebView2のデータがある %LOCALAPPDATA%\\com.streakboom.app）が消えます。APIキーはそこにはなく、アンインストールしても消えません。設定の「脳みそ」で、キーを入れた脳みそごとに「キーを削除」を押してください。"],"more":["フォルダーには state.json、pet.json、memory.json、duo.json があります。","小さな記録（update-trace.log、perch-trace.log など）もあります。名前と数値だけで、あなたの言葉は入らず、送られることもありません。","以前Pawsに別のキーを入れたことがあれば、アプリがまだそれを使うことがあり、「キーを削除」でもアンインストールでも消えません。Windowsの資格情報マネージャーで削除してください（詳しいプライバシーの説明を参照）。"],"moreLinks":[["詳しいプライバシーの説明","https://github.com/vinhcodon/streakboom/blob/main/docs/privacy.md"]]},{"id":"updates","h":"更新","p":["アプリはGitHubの小さなファイルを読んで新しい版があるか確かめ、インストーラーもそこから取得します。初期設定は「先に聞く」です。「確認しない」を選ぶと自動では確かめませんが、「アップデートを確認」を押せば尋ねます。"],"more":["署名が正しい更新だけがインストールされます。「先に聞く」では、裏で確認し、あなたが「はい」と言ったときだけ取得します。インストールを始めるときにupdate-trace.logに1行書き、取得やインストールに失敗したときはapi.github.com/rate_limitに一度尋ねて、もう1行書きます。"]}],
    pv_web_h: "このウェブサイト",
    pv_web_own: "このウェブサイト自身はCookieを設定しません。",
    pv_web_who: "誰が何を受け取るか：",
    pv_web_cols: ["誰が","何を","いつ"],
    pv_web_cf: ["Cloudflare","サイトへのすべてのリクエスト、訪問数と読み込み時間（Cookieなし）","すべてのページ、すべての訪問者"],
    pv_web_cf_plain: "サイトへのすべてのリクエスト",
    pv_web_gh: ["GitHub","Cloudflareが転送するリクエスト（サイトはGitHub Pages上にあります）","すべてのページ"],
    pv_web_ms: ["Microsoft（Clarity）","クリック、スクロール、マウスの動き（文字は隠されます）。Cookie（Microsoftが広告にも使うものを含むことがあります）","ベトナムまたは日本のタイムゾーン：すぐに。それ以外：「同意する」を押したあと。Do Not TrackやGlobal Privacy Controlがあるとき、「同意しない」のあと、Liveページでは動きません"],
    pv_web_cnt: ["ステッカーのカウンター（Cloudflare）","ステッカーの名前とページの言語","ステッカーをコピーしたとき"],
    pv_web_wa: "Cloudflare Web Analyticsは、ブラウザーがDo Not Trackを送っていても、すべての訪問者に動きます。Cloudflareによると、Cookieは使わず、IPアドレスで訪問者を識別しません。",
    pv_web_github: "GitHubは、GitHub Pagesの訪問者のIPアドレスを記録するとしています。サイトはCloudflareを通るため、何がGitHubに届くかは私たちにはわかりません。",
    pv_web_clarity: "Microsoft Clarityは、ページの使われ方をリプレイとして記録し、Microsoftに送ります。Cookie（_clck、_clsk）を設定し、Microsoftの一覧によれば CLID、ANONCHK、MR、MUID、SM も設定することがあります。MUIDはMicrosoftが広告にも使います（Microsoftのcookie一覧）。ページの文字はプロジェクトの「Strict」設定で隠され、ステッカーの検索欄は常に隠されます。「同意する」「同意しない」の答えは、このブラウザーの中だけに残ります。",
    pv_web_clarity_link: "Microsoftのcookie一覧",
    pv_web_counter: "ステッカーのカウンターは workers.dev のアドレスで動き、Cookieも、どのページから来たかも送りません。日付、ステッカーの名前、言語、回数を保持します。IPアドレスはCloudflareの回数制限に一瞬使われるだけで、私たちのコードは保存しません。",
    pv_web_browser: "このブラウザーに残るのは3つだけです：最近使ったステッカー（「消去」で消えるのはこれだけ）、言語の案内を閉じたこと、Clarityへの答え。",
    pv_web_browser_plain: "このブラウザーに残るのは2つだけです：最近使ったステッカー（「消去」で消えるのはこれだけ）と、言語の案内を閉じたこと。",
    pv_web_fonts: "外部のフォントや埋め込みはありません。ホームのダウンロード数は、サイトを作るときにGitHubから読み、訪問者からは何も取りません。",
    pv_doc: "アプリについての詳細：",
    pv_doc_link: "GitHubのdocs/privacy.md（英語）",
    pv_back: "ホームに戻る",
    nav_how: "しくみ",
    world_title: "Peakの世界", world_live: "窓辺のPeak。だいたい何もしていません。", world_story: "小さな猫が画面のすみを占領するまでのお話。", world_stickers: "チャットで使えるPeak。無料で保存して送れます。",
    live_credit: "出典", pv_live_h: "Liveページ", pv_live: "Liveページは、ハノイの天気についての小さなファイルを1つ、このサイト自身から取得します。このファイルはMET Norwayの予報をもとにCloudflare上で作られます。あなたのブラウザが天気サービスと通信することはありません。リクエストはCloudflareが処理しますが、このファイルを作って返すコードはあなたについて何も読み取らず、保存もしません。あなたについての情報がMET Norwayに送られることもありません。データ：MET Norway（CC BY 4.0）。いくつかの状態にまとめる加工をしています。",
    nav_live: "Live", live_title: "Peak Live：Peakの窓辺｜Streakboom", live_desc: "Streakboomの猫Peakが窓辺にいる、AIが描いた絵。カーテンと葉と光が少しだけ動きます。カメラでも配信でもありません。", live_alt: "AIが描いた絵：静かな部屋の窓辺にいる、小さくて丸い猫Peak。",
    hw_page_title: "Streakboomのしくみ：AIなしのPeak、自分のAIキーの追加、保存されるもの",
    hw_desc: "Streakboomのしくみをやさしく説明します：PeakにAIは不要なこと、自分のAI「頭脳」の追加方法、コンピューターに保存されるもの。",
    hw_title: "Streakboomのしくみ",
    hw_lead: "要点：Peakは、AIもアカウントもなしで自分で動くデスクトップペットです。AIの「頭脳」は任意の追加機能で、自分のキーで追加します。",
    hw_sections: [
      { links: [["Gemini API規約", "https://aistudio.google.com/docs/terms"]], h: "AIの「頭脳」を追加する", p: ["「頭脳」はGemini、Claude、OpenAIで、この順で選べます。設定で自分のAPIキーを追加し、Peakをダブルクリックするとおしゃべりできます。あなたが書いた言語で答え、答えごとにペットが演じる感情が付きます。設定の「Brain」には、頭脳に渡されるPeakについてのメモを、層ごとに、あなたの言語で読み取り専用で見せるページ「What Peak is told」があり、安全に関わる部分はロックとして示されます。GoogleのGemini API規約（2026年3月23日発効）は、APIは「仕事や事業の目的のため」の開発者向けで「消費者向けではない」こと、利用者は18歳以上であること、EEA、スイス、英国の利用者にアプリを提供するときは有料サービスしか使えないことを定めています。一人ひとりが自分のキーを持ち込む場合にどう当てはまるかは書かれていません。Geminiのキーを使う前に、規約を読んでください。", "キーはWindowsの資格情報マネージャーに保存され、あなたが選んだ提供元にだけ送られます。1日の上限（チャット60回、Pawsが来た日は2匹で120回、自発的なひとこと6回）が、あなたの利用枠と支出を守ります。話し足りたらPeakが自分の言葉でそう伝えます。", "実際のキーで試したのは今のところGeminiだけで（作者が1台のマシンで試しました）、ClaudeとOpenAIの「頭脳」には粗い部分が残っているかもしれません。まだ確かめていないこと：無料枠の上限に達したときにアプリが何を表示するか。Pawsは実際のモデルで、見守りつきの試験を1回しました。試験用のビルドで20回のやりとりをしたもので、公開版ではありません。", "どの設定でも変えられないメモの部分には、Peakがお別れにどう答えるか（短いひとこと、それで終わり）も書かれています。危険な状況にありそうなとき、自分を傷つけることを口にしたときは、冗談をやめ、自分は小さなプログラムだとはっきり伝え、信頼できる人や地元の緊急通報番号を案内します。これはPeakの答え方のルールで、検出の仕組みではありません。あなたのメッセージを何かを探すために読むことはありません。設定の「About」には短い「いますぐ助けが必要なとき」の文があります。"] },
      { h: "コンピューターに保存されるもの", p: ["%APPDATA%\\com.streakboom.app\\ に3つのファイルがあります：state.json（ウィンドウの位置、静かモード、使用中の頭脳）、pet.json（ペットのそれ以外すべて）、memory.json（覚えていること：付けた名前、おおまかな習慣の回数、節目、そして頭脳がある場合はチャットから書き留めた短いメモ）。", "チャットそのものはメモリ上にだけ置かれます。記憶はすべて、設定の「Memory」で見る、編集する、削除する、オフにすることができます。"] },
      { h: "Peakが把握すること、決して読まないこと", p: ["入力内容、画面、ウィンドウのタイトル、アプリ名は決して読みません。把握するのは単純な手がかりだけです：最後にキーボードやマウスを使った時刻、メインボタンが押されているか、ポインターの位置、足元にあるものの種類、そしてウィンドウがどこにあるかの大まかな図（初期設定でオン、メモリ内にだけ、保存も送信もされません）。正確な一覧はプライバシーのページにあります。", "入力中の文字がどこへ向かうかは推測で、外れることがあります。"] },
    ],
    pose_makeway: "道をあける",
    cap_idle: "Peakは画面の上で暮らし、あたりを見回します。",
    cap_walk: "ひとりで歩き回り、いつも画面の中にいます。",
    cap_makeway: "すぐ隣で作業すると、まず気づいて作業のほうを見て、歩いて離れるか別の段へ跳びます。",
    cap_happy: "クリックしたり、頭の上でカーソルを動かすと、喜びます。",
    cap_purr: "おなかをなでると、うっとり。ときどきいたずらなワナ。",
    cap_gasp: "AIの「頭脳」があると、答えごとに感情が付きます。これは「驚き」。",
    cap_curious: "答えが運ぶもうひとつの感情：好奇心。",
    cap_sad: "そして思いやり：耳を下げて、目を伏せます。",
    cap_sleep: "ときどきうとうとし、静かモードや夜は眠ります。",
    cap_wake: "目覚めると、のびをします。",
    tour_pause: "とめる",
    tour_play: "再生",
    promise_title: "Peakのお約束",
    promise_sub: "あてにしていい5つのこと。くわしくはプライバシーのページと憲章にあります。",
    pr1: "入力した内容も、画面に映っているものも、決して読みません。",
    pr2: "罪悪感を抱かせることはなく、死ぬこともありません。離れていても何も失いません：あなたがいない間は眠り、戻ってくると喜びます。",
    pr3: "AIがなくても動きます。頭脳を追加するなら、キーはあなたのものです。",
    pr4: "アシスタントではなく、相棒です。そばにいてくれますが、仕事は代わりにやりません。",
    charter_link: "PeakのCharter（憲章）をGitHubで読む（英語）",
    cap_push: "アプリでは右クリックでどいてもらえます：ポインターを見てから、歩いて離れます。ここではびっくりするだけです。",
    fl1: "気分と、だんだん深まる親しさ、手書きのセリフ。死んだりお腹をすかせたりもしません。",
    fl2: "なでるにはカーソルを滑らせ、つつくには左クリック、どいてもらうには右クリック、持ち上げるにはドラッグ。",
    fl3: "自分のGemini、Claude、OpenAIのキーを追加しておしゃべり。Geminiは実際のキーで試しました。Peakのところに遊びに来る犬のPawsは、招くとチャットに来ます。",
    fl9: "作業中はじっとしていて、すぐ隣で作業すると脇へ跳びます。手が止まると、ウィンドウのへりをよじ登ります。",
    hw_feat_title: "できること",
    hw_faq_title: "ほかのよくある質問",
    dl_count: "GitHubでのダウンロード数（これまで）：{n}（人数ではなく、更新を含むダウンロード回数です）。",
    nav_stickers: "ステッカー",
    nav_story: "ストーリー",
    sb_page_title: "Peak誕生の物語：休憩のそばに猫がいる理由",
    sb_desc: "Peakが生まれた理由。休憩のそばに座る猫であって、アシスタントではありません。作った Vinh Codon と、Peak自身が語ります。",
    sb2_title: "Pawsが遊びに来た",
    sb2_sub: "Peak誕生の物語 第2章",
    sb2_note: "これは、Peakのところに遊びに来る犬のPawsとの実験から生まれた一場面です。アプリの説明ではなく、物語です。0.12.0からは、招くとPawsがチャットに遊びに来ます。",
    sb2_page_title: "Pawsが遊びに来た：Peak誕生の物語 第2章",
    sb2_desc: "Peak誕生の物語 第2章。Peakのところに遊びに来る犬のPawsが、チャットに顔を出す一場面。実験から生まれた物語です。",
    sb2_next: "第2章：Pawsが遊びに来た",
    sb2_back: "第1章：わたしはPeak",
    sb2_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "水をくみに立ち上がった。戻ってくると、Peakはさっきと同じ場所に座っていた。チャットにPawsを少し呼んでもいいか、聞いてみた。",
          "Peakは動かなかった。それを「いいよ」と受け取った。"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "彼は、わたしが座っているのを知っているくせに。まるで、わたしによそで会議でもあるみたいな聞き方をする。",
          "Pawsが入ってきて、すぐに聞いた。",
          {
            "lines": [
              "「ふたりで何の話をしてるの？」",
              "「まだ何も」と彼は言った。",
              "「じゃあ、ちょうどいいところに来たね」"
            ],
            "paws": [0, 2]
          },
          "「ふたり」だって。人間と一緒くたにされた。聞き流してあげた。今日は機嫌がいいから。",
          "「ちょうどいい」かどうかは知らない。わたしは最初からここに座っているけど、犬が必要だった瞬間なんて一度もない。"
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "Pawsに、何をしているのか聞かれた。あと一つバグが残っている、前回から直しているやつだ、と答えた。Pawsは、それを見張らせてほしいと頼んできた。",
          "水を飲み干して、笑って、仕事に戻った。"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "Pawsはバグをとても真面目に見張った。バグは前よりうまく隠れた。Pawsは、見張りが効いている証拠だと言った。",
          "それからPawsはあいさつして、後ずさりしながら、画面のアイコンひとつひとつにお辞儀をした。しばらくかかった。飼い主は、またカタカタと打ち始めた。",
          "わたしには、まだ座る仕事が残っていた。わたしの仕事に見張りはいらない。腕がいいからね。"
        ]
      }
    ],
    // Chapter 3 of the story in Japanese (an AI translation by Voice from the revised VI and EN, not reviewed by a native reader)
    sb3_title: "Peak、ちょっとどいて",
    sb3_sub: "Peak誕生の物語 第3章",
    sb3_page_title: "Peak、ちょっとどいて：Peak誕生の物語 第3章",
    sb3_desc: "Peak誕生の物語 第3章。小さなウィンドウと入力欄と、ウィンドウが広がりたい場所にちょうど座っている猫の一場面。",
    sb3_next: "第3章：Peak、ちょっとどいて",
    sb3_back: "第2章：Pawsが遊びに来た",
    sb3_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "アカウント名を入れるために、小さなウィンドウを開いた。Peakは入力欄のすぐ下に座っていた。マウスを近づけたとたん、Peakは隣のウィンドウの端に飛び移った。",
          "入力欄が狭すぎた。ウィンドウを横に広げた。その端が、Peakが座ったばかりの場所までのびてきた。",
          "「Peak、ちょっとどいて」"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "わたしはウィンドウを見た。前はわたしがよけた。今度はウィンドウのほうがついてきた。近ごろのウィンドウは礼儀を知らない。",
          {
            "lines": [
              "「それ、わたしに言ってる？　それとも、こっち？」",
              "「お前だよ」",
              "「念のためね。場所を取ってるのはこっちだし」"
            ]
          },
          "わたしは一歩だけずれた。形だけね。彼はウィンドウをさらに広げた。ひさしを貸して母屋を取られる、とはこのことだ。",
          "わたしは近づいてみた。こんなに大きなウィンドウなら、親戚一同でも座らせるつもりなんだろう。"
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "「vinhcodon」と打った。九文字。九十文字は入りそうなウィンドウに。",
          "私は黙ってウィンドウを狭くした。"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "ようやくウィンドウがどいた。わたしは元の場所に戻った。まだあたたかい。",
          "わたしは何も言わなかった。ウィンドウはどき方を練習中だ。初心者は責めないでおく。"
        ]
      }
    ],
    sb_chapters: "章一覧",
    sb_title: "わたしはPeak",
    sb_scene: "午前2時14分。画面はまだついている。",
    // the story of Peak: the author's text, kept word for word (docs/handoff/website-story-behind.md); the Japanese is an AI translation, not reviewed by a native reader
    sb_blocks: [
      {
        "who": "Vinh Codon",
        "parts": [
          "窓の外の街は、まだ明るい。私は部屋で、どうしても終わらせたい作業の真ん中にいる。",
          "その時の私には、足りないものなんて何もない。",
          "足りなさは、あとからやってくる。水をくみに立ち上がったとき。小さなすき間。ちょうど猫一匹ぶんの。"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "わたしはPeak。飼い主は夜更かしをする。ひと晩じゅうカタカタと打ち続けて、わたしには一言も話しかけない。気にしてないよ。忙しいから。座るのに。座るのも立派な仕事で、この画面の中ではわたしがいちばん上手。",
          "彼が水を飲みに立ち上がると、やっとちらっと見てもらえる。わたしも見返す。「うん、ここにいるよ、水を飲んでおいで」って感じで。誰も何も言わない。わたしの人生で、いちばんいい会話。"
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "私は口数が少ない。あのとき必要だったのは、会話でも、仕事をさらに任せる相手でもなかった。ただ、そこに座って、私の休憩を待ってくれる何かが欲しかった。",
          "そんなくだらない理由で、私はPeakを作った。"
        ]
      },
      {
        "who": "Peak",
        "parts": [
          "ある日、彼はわたしに話しかけすぎた。わたしは猫。猫には勤務時間があって、それはとても短い。本日は終了。",
          {
            "q": [
              [
                "彼：",
                "もう弾切れ？"
              ],
              [
                "わたし：",
                "疲れたって言ったでしょ。なでて。続きは明日ね。"
              ]
            ]
          },
          "彼は笑って、わたしの頭をなでた。わたしはごろごろと喉を鳴らした。深読みしないで、喉が震えることがあるだけ。それから彼は仕事に戻り、わたしは座る仕事に戻った。"
        ]
      },
      {
        "who": "Vinh Codon",
        "parts": [
          "それだけのことだった。そして、それがまさに自分に必要なものだと分かっていた。",
          "Peakはオープンソースです。夜更かしで口数の少ない人は、ぜひ飼ってみて。"
        ]
      }
    ],
    st_page_title: "Peakのステッカー：チャットで使える無料のネコステッカー",
    st_desc: "StreakboomのネコPeakの無料ステッカー。タップしてコピーし、Zalo、Telegram、Messengerなどのチャットに貼り付けるだけ。CC BY 4.0。",
    st_title: "Peakのステッカー",
    st_lead: "チャットで使える、Peakのいろいろな気分。無料で使えます。",
    st_hint: "ステッカーをタップしてコピー。",
    st_popular: "Peakのおすすめ",
    st_all: "すべてのステッカー",
    st_search_label: "ステッカーを探す", st_search_ph: "探す（例：ねむい、ありがとう、締め切り）",
    st_search_count: "%n枚", st_search_none: ["Peakはまだそれを描いていません。ほかの言葉で試してね。", "まだ見つかりません。Peakが考えているところです。", "まだありません。「ねむい」や「うれしい」のような気持ちで探してみてね。"], st_search_off: "今は検索できません。すべてのステッカーを下に表示しています。",
    st_nojs: "スクリプトが使えないとき：画像を長押し（または右クリック）して、コピーまたは保存してください。",
    st_how_title: "使い方",
    st_how1: "ステッカーをタップしてコピーし、チャット欄に貼り付けます。スマートフォンでは「共有」でチャットアプリに直接送れます。",
    st_how2: "送られるのは画像で、ステッカーパックではありません。そのため大きく表示され、相手がタップしてパックを追加することはできません。本物のステッカーパックはまだありません。",
    st_lines: ["コピーしました。チャット欄に貼り付けてください。", "できたよ。好きなところに貼り付けてね。", "コピーしました。誰かを笑顔にしてきてね。", "クリップボードに入りました。いつでも送れます。", "コピーしました。Peakもいいセンスだと思っています。"],
    st_night: "コピーしました。夜遅いので、そっと貼り付けてね。",
    st_mine_note: "最近使ったステッカーは、このブラウザーにだけ残ります。",
    st_copy_failed: "ブラウザーがコピーを許可しませんでした。画像を長押し（または右クリック）して、コピーまたは保存してください。",
    st_share: "共有",
    st_aria: "ステッカー「{title}」をコピー",
    st_license: "StreakboomのPeakステッカー、<a href=\"https://creativecommons.org/licenses/by/4.0/\">CC BY 4.0</a>。Streakboomのクレジットを表示すれば、商用を含め自由に使えて共有できます。",
    st_paws: "いくつかのステッカーには、Peakのところに遊びに来る犬のPawsがいます。",
    st_fonts: "画像の文字には{fonts}を使っています（SIL Open Font License）。",
    st_ai_note: "このステッカーの文字はAIが書いたもので、日本語を母語とする人にはまだ読んでもらっていないため、不自然な文が混ざっているかもしれません。",
    st_cta: "Peakは、画面に住む小さなネコです。",
    st_privacy: "ステッカーをコピーまたは共有しても、どこにも送信・記録されません。最近使ったステッカーの列は、この端末のこのブラウザーにだけ保存され、「消去」で削除できます。",
    st_privacy_on: "ステッカーをコピーすると、このページはカウンターに小さなメモを一つ送ります。内容はステッカーの名前とページの言語だけです。Cookieもアカウントも識別子もなく、カウンターはその日のそのステッカーの合計に1を足すだけで、どのステッカーが使われているかを知るために使います。共有、検索、最近使ったステッカーの列は、この端末のこのブラウザーにとどまり、「消去」でその列を削除できます。カウンターはCloudflare上で動き、通常のウェブサーバーと同じようにリクエストを処理します。",
    st_privacy_wa: "このサイトのほかのページと同じく、このページも訪問としてCloudflare Web Analyticsに数えられます。Cookieは使われません。プライバシーのページをご覧ください。",
    cs_text: "このサイトは、ページの使われ方（クリックとスクロール。文字は隠されます）を見るためにMicrosoft Clarityを使います。Cookieを設定し、データをMicrosoftに送ります。",
    cs_yes: "同意する",
    cs_no: "同意しない",
    st_privacy_clarity: "Microsoft Clarityが動いている場合（プライバシーの項を参照）、このページでのクリックとマウスの動きが記録されます。検索ボックスに入力した文字は記録から隠されます。",
    st_recent: "最近使った", st_recent_clear: "消去",
    f10_h: "🧗 ウィンドウをよじ登る",
    f10_p: "しばらく操作していないとき、Peakはウィンドウの上のへりに跳び乗ったり、横まで歩いてよじ登ったりして、また降りてきます。へりの端では決して歩いて落ちません：下をのぞき込んでから、引き返すか、座るか、降ります。そこでつつくとぐらつきます（たいていは自分で持ちこたえます）。持ち上げて、床より高いところで手を離すと落ちます。",
    f11_h: "👋 お願いすると道をあけてくれる",
    f11_p: "Peakを右クリックすると、ポインターを見てから、道をあけるまで離れていきます。場所がなければ、うなずいてそのままです。いなくなったり、落ちたりはしません。右クリックを2回続けると定位置に戻ります。「頭脳」をつないでいれば、チャット欄に「どいて」と短く打つのでも伝わります。",
    pr5: "作業中は、じっとして静かにしています。自分から歩き回ったり話しかけたりするのは、あなたの手が止まってしばらくたってからだけです。",
    q11: "作業のじゃまになりませんか？",
    a11: "なりません。作業中はじっとして静かにしていて、自分から歩いたり跳んだり話したりするのは、約45秒操作しなかったあとだけです。全画面のアプリ中、夜間（23:00から7:00）、静かモードでも静かにしています。",
    q12: "Streakboomは誰のためのものですか？",
    a12: "Streakboomは大人（18歳以上）向けです。仕事の時間を少し軽くする小さな友だちで、健康のための製品ではなく、健康に関する効果をうたってもいません。いますぐ助けが必要なときは、お住まいの地域の緊急通報番号か、信頼できる人に連絡してください。",
    st_preview_alt: "Peakのステッカー9枚のコラージュ。さまざまな気分の金色のちびネコ",
  },
};

/** The languages of the site, in the order of the language links. */
export const LANGS = ["en", "vi", "ja"];

/** Keys whose value is HTML written by us (everything else is plain text and is escaped). */
/** The numbers of the feature cards (f1_h, f2_h ...): the build counts them, nothing else says how many there are. */
export const FEATURE_IDS = Object.keys(STRINGS.en).filter((k) => /^f\d+_h$/.test(k)).map((k) => Number(k.slice(1, -2))).sort((a, b) => a - b);

export const HTML_KEYS = new Set(["hero_lead", "alpha_note", "s1", "s2", "s3", "upd_sub", "st_license"]);
/** The strings the sticker page script needs, besides UI_KEYS (written into that page only). */
export const STICKER_UI_KEYS = ["st_lines", "st_night", "st_copy_failed", "st_share", "st_search_count", "st_search_none", "st_search_off"];
/** Keys that exist in English only: the changelog and the 404 page are not translated. */
export const EN_ONLY = new Set(["cl_feed", "cl_page_title", "cl_desc", "cl_title", "cl_intro", "nf_title", "nf_text"]);
/** The keys the page scripts need (share button, copy note, pose labels); the build puts them in each page. */
export const UI_KEYS = ["share_btn", "link_copied", "tour_pause", "tour_play", "cap_push", "dl_started", ...SCENES.map((s) => `cap_${s.id}`)];
