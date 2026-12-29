import type { Lang } from "./lines.ts";
import type { ProviderId } from "./bus.ts";

export type ErrKind =
  | "invalid_key"
  | "rate_limit"
  | "network"
  | "region"
  | "blocked"
  | "empty"
  | "server"
  | "model"
  | "storage"
  | "billing"
  | "unknown";

export interface UiStrings {
  settings: string;
  inputHint: string;
  chatHint: string;
  brainBad: string;
  close: string;
  language: string;
  auto: string;
  gentle: string;
  // brain request + guide
  askText: string;
  askYes: string;
  askLater: string;
  guideTitle: string;
  step1: string;
  step2: string;
  step3: string;
  openStudio: string;
  keyPlaceholder: string;
  connect: string;
  connecting: string;
  age: string;
  dataNote: string;
  keyNote: string;
  back: string;
  // settings: brain
  brainLabel: string;
  brainOn: string;
  brainOff: string;
  getBrain: string;
  replaceKey: string;
  removeKey: string;
  sure: string;
  removed: string;
  thinking: string;
  capHit: string[]; // in-character ways to say "enough for today"; one is picked at random
  callBusy: string[]; // a pet that is out says it when a mention could not bring the other pet out (ADR-0158); no pronoun for the speaker, so that either pet can say it
  pawsOffline: string[]; // a question for Paws with no brain: an honest line, not a pretend answer
  /** [W] ADR-0206: what Paws says when the person's request failed and Peak is tucked in. Billing uses `err` (docs/plans/copy-0.12.0-paws.md 1e). */
  pawsErr: { network: string; invalid_key: string; region: string; other: string };
  slowHint: string;
  copyStats: string;
  statsCopied: string;
  statsHint: string;
  // memory: asking, and the "What the pet remembers" page
  nameAsk: string;
  callMeAsk: string;
  nameHolder: string;
  callMeHolder: string;
  nameOk: string;
  nameSkip: string;
  sectionMemory: string;
  memIntro: string;
  memLearn: string;
  memCallMe: string;
  shortcutsTitle: string;
  shortcutsIntro: string;
  shortcutInvite: string; // ADR-0177: the help's one line on inviting Paws (the Shortcuts card)
  shortcutBox: string;
  shortcutPress: string;
  shortcutReset: string;
  shortcutNone: string;
  shortcutInBox: string;
  shortcutNeeds: string;
  shortcutNotActive: string;
  memNone: string;
  memSave: string;
  memDays: string;
  memUsual: string;
  memParts: { morning: string; afternoon: string; evening: string; night: string };
  memTouches: string;
  memMarks: string;
  memMarkNames: Record<string, string>;
  memForgetHabits: string;
  memForgetAll: string;
  memForgetNote: string;
  memEmpty: string;
  providers: Record<ProviderId, { name: string; company: string; tag: string; step1: string; step2: string; step3: string; open: string; age: string; cost: string; dataNote: string; keyNote: string }>;
  brainSaved: string;
  brainInUse: string;
  useBrain: string;
  brainPick: string;
  activateNow: string;
  activeLine: string;
  usageToday: string;
  personaTitle: string;
  personaLead: string;
  personaNote: string;
  personaShow: string;
  personaHide: string;
  personaLocked: string;
  personaVoice: string;
  personaLanguage: string;
  personaCore: string;
  personaVoiceJa: string;
  personaTone: string;
  personaMood: string;
  personaCloseness: string;
  remarksLabel: string;
  remarksNote: string;
  groundMapLabel: string;
  groundMapNote: string;
  screenPictureLabel: string;
  screenPictureNote: string;
  screenPictureMacNote: string;
  screenPictureMacAsked: string;
  screenPictureMacNo: string;
  pgGeneral: string;
  pgPersonality: string;
  pgBrain: string;
  pgMemory: string;
  pgPrivacy: string;
  pgAbout: string;
  sectionPersonality: string;
  updatesLabel: string;
  updatesAuto: string;
  updatesAsk: string;
  updatesOff: string;
  updatesNoteAuto: string;
  updatesNoteAsk: string;
  updatesNoteOff: string;
  updatingNow: string;
  tourSteps: string[];
  tourNext: string;
  tourDone: string;
  tourSkip: string;
  tourReplay: string;
  autostart: string;
  autostartNote: string;
  autostartMove: string; // macOS only: the app runs outside an Applications folder
  startupAsk: string;
  startupYes: string;
  startupLater: string;
  startupOn: string;
  memAi: string;
  memAiNote: string;
  memFacts: string;
  memFactsNone: string;
  memKept: string;
  memSeat: string;
  memSeatDefault: string;
  memSeatTaught: string;
  memForgetSeat: string;
  memKeptNone: string;
  memForgetKept: string;
  memForgetFacts: string;
  memNotice: string;
  sectionAbout: string;
  openWebsite: string;
  /** The tray icon's menu (the only menu Peak has, ADR-0055). */
  trayShow: string;
  traySettings: string;
  trayQuiet: string;
  trayQuit: string;
  /** ADR-0200 decision 2a: the tray's Paws item, shown with the experiment only; one item whose words follow Paws's presence. The Vietnamese words are the
   *  author's; the copy is C4's (`docs/plans/invite-paws-copy.md` section 2). */
  trayInvitePaws: string;
  traySendPawsHome: string;
  /** The invite package's lines (C4's copy, sections 4, 5 and 7). [P] Peak in character, [S] system text, [W] Paws in character. */
  pawsAccept: string[]; // [P] Peak's line in the bubble when an invitation is accepted, one at random, never the same twice in a row
  pawsRowIn: string; // [S] the row when Paws arrives
  pawsFirst: string[]; // [W] Paws's first line, one at random (not in Quiet)
  pawsAlready: string[]; // [P] the tray's invite (or another route to the one path) while Paws is in
  pawsNotIn: string; // [P] a typed send-away while Paws is not in
  pawsRowOut: string; // [S] the row when Paws leaves while the box stays (C4's copy section 6)
  pawsBye: string[]; // [W] Paws's last line, one at random (not in Quiet)
  pawsInviteFailed: string; // [S] the invitation cannot happen; plain, never a joke, never blames the person
  pawsIntro: string; // [P] Peak's one introduction of Paws, the first time Paws joins (ADR-0200 decision 2c)
  pawsIntroHint: string; // [S] the hint after it
  /** "If you need help now" (spec 12 section 4): a static card, no numbers, no country. */
  helpTitle: string;
  helpText: string;
  /** The brain providers want an adult key holder (spec 12 section 5, ADR-0056). */
  brainAdult: string;
  versionLabel: string;
  previewTag: string; // shown beside the version when this is a Preview build (ADR-0090)
  checkUpdates: string;
  checkingUpdates: string;
  upToDate: string;
  updateAvailable: string; // contains {v}
  // Test builds (ADR-0095): a Preview is shown only by hand
  updateAvailablePreview: string; // contains {v}: a newer test build, on a test build
  updateAvailableSwitch: string; // contains {v}: a newer regular version, on a test build
  testBuildsLink: string;
  testBuildsWarn: string;
  testBuildsGo: string;
  testBuildsCancel: string;
  testBuildsNone: string;
  updatesNoteAutoPreview: string;
  updateNow: string;
  updating: string;
  updateFailed: string;
  updModeOff: string;
  updateText: string; // contains {v}
  updateYes: string;
  updateLater: string;
  slowChat: string;
  sectionGeneral: string;
  sectionBrain: string;
  sectionPrivacy: string;
  consentText: string;
  consentNote: string;
  dailyConsentText: string;
  dailyLabel: string;
  dailyNote: string;
  consentYes: string;
  consentNo: string;
  statsLabel: string;
  statsQueued: string;
  on: string;
  off: string;
  details: string;
  haveKey: string;
  modelLabel: string;
  modelAuto: string;
  modelNow: string;
  modelHint: string;
  copy: string;
  copied: string;
  err: Record<ErrKind, string>;
}

/** A text that names the system ("start with Windows", "asks Windows for a picture") as the Mac reads it: the word is the same in the
 *  three languages, so it is swapped, not translated again (the macOS spike, docs/platform/macos.md). */
export function forSystem(text: string, mac: boolean): string {
  return mac ? text.replaceAll("Windows", "macOS") : text;
}

/** A combination ("Ctrl+Alt+P") or a text that names its keys, with the names a Mac keyboard has: Ctrl is Control, Alt is Option and Win is
 *  Command. Only what is shown changes: the saved combination and what the program is told keep one form on every system (`duo_keys.rs`). */
export function keysForSystem(text: string, mac: boolean): string {
  if (!mac) return text;
  return text.replace(/\bCtrl\b/g, "Control").replace(/\bAlt\b/g, "Option").replace(/\bWin\b/g, "Command");
}

/** The page runs on a Mac (the webview's user agent says so). */
export function onMac(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");
}

export const UI: Record<Lang, UiStrings> = {
  en: {
    settings: "Settings",
    inputHint: "I can't understand words yet",
    chatHint: "Say something…",
    brainBad: "My brain needs a new key",
    close: "Close",
    language: "Language",
    auto: "Auto",
    gentle: "Gentle tone (no sarcasm)",
    askText: "I'd love to talk with you properly. Could you give me a brain? It's free and takes about 2 minutes.",
    askYes: "Get a free brain",
    askLater: "Later",
    guideTitle: "Giving me a brain",
    step1: "Open Google AI Studio and sign in.",
    step2: "Click “Create API key”.",
    step3: "Copy the key and paste it below.",
    openStudio: "Open Google AI Studio",
    keyPlaceholder: "Paste your key here",
    connect: "Connect",
    connecting: "Checking…",
    age: "I am 18 or older (Google requires this)",
    dataNote:
      "Free keys: Google may use what you send me, and have people read it, to improve its products. Don't tell me anything sensitive. I also jot down a few lasting facts from our chats; they stay on this computer and go to Google with each chat (you can see, edit or turn this off in What the pet remembers).",
    keyNote: "Your key stays on this computer and is only sent to Google. Tip: make a key just for me so it's easy to revoke.",
    back: "Back",
    brainLabel: "Brain",
    brainOn: "connected",
    brainOff: "none yet",
    getBrain: "Get a brain",
    replaceKey: "Replace key",
    removeKey: "Remove key",
    sure: "Sure?",
    removed: "Key removed. I'm back to my few words.",
    thinking: "…",
    callBusy: ["Give it a moment, they are busy right now.", "They cannot come out just yet. Try again in a moment."],
    pawsOffline: ["Without a brain I can only say hello. The question is noted, with respect.", "No AI is on, so I cannot answer that. I can sit here properly."],
    pawsErr: {
      network: "I can't reach the internet right now, so I can't answer this one.",
      invalid_key: "The AI key no longer works. You can check it in Settings, under Brain.",
      region: "This AI service isn't available in your region yet.",
      other: "I couldn't answer this time. Please try again a little later.",
    },
    capHit: [
      "I've talked a lot today. Let's keep the rest for tomorrow.",
      "My voice is worn out for today. Come find me tomorrow?",
      "I'm all talked out. Pet me instead, we'll chat tomorrow.",
      "Shh, I'm resting my words. Tomorrow, I promise.",
    ],
    slowHint: "Google is slow right now. I'm still trying, this can take up to a minute or two.",
    copyStats: "Copy stats",
    statsCopied: "Copied",
    statsHint: "Nothing is sent automatically. Copy it and paste it to the developer if you want to share it.",
    nameAsk: "Hey, I still don't have a name. Want to give me one?",
    callMeAsk: "What should I call you?",
    nameHolder: "A name for me...",
    callMeHolder: "Your name or nickname...",
    nameOk: "Save",
    nameSkip: "Not now",
    sectionMemory: "What the pet remembers",
    memIntro: "Everything the pet knows about you is here, and only here, on this computer. Nothing of it is sent anywhere.",
    memLearn: "Remember my habits (when I show up, how often I touch it)",
    memCallMe: "Call me",
    shortcutsTitle: "Shortcuts",
    shortcutsIntro: "You can set one shortcut that opens the chat box from any program while Streakboom runs. None is set at first: click the button and press the keys (Esc cancels); “Remove the shortcut” clears it. Streakboom learns only that this combination was pressed, never any other key.",
    shortcutInvite: "To invite Paws into the chat, type “call Paws” or choose “Invite Paws in” from the tray menu. In the chat box, @Paws speaks to Paws alone.",
    shortcutBox: "Open the chat box",
    shortcutPress: "Press the keys…",
    shortcutReset: "Remove the shortcut",
    shortcutNone: "Not set",
    shortcutInBox: "In the chat box: Enter sends, Shift+Enter breaks the line, Esc clears the field and then hides the box, the up arrow brings back the last message, a name or @name in a message picks one pet (otherwise whoever is out hears), and / opens the commands.",
    shortcutNeeds: "Hold Ctrl, Alt or Win and press a letter, a digit, F1 to F12 or Space.",
    shortcutNotActive: "is not active",
    memNone: "(not set)",
    memSave: "Save",
    memDays: "Days together",
    memUsual: "Usually around",
    memParts: { morning: "the morning", afternoon: "the afternoon", evening: "the evening", night: "the night" },
    memTouches: "Pokes and scratches / chats",
    memMarks: "Shared milestones",
    memMarkNames: { "days.7": "A week together", "days.30": "30 days", "days.100": "100 days", "touch.100": "100 touches", "touch.500": "500 touches", "chat.1": "First chat", "chat.25": "25 chats" },
    memForgetHabits: "Forget habits and counts",
    memForgetAll: "Forget everything",
    memForgetNote: "Forgetting habits keeps the names. Forgetting everything also removes the names.",
    memEmpty: "Nothing yet.",
    providers: {
      gemini: {
        name: "Gemini (Google)",
        company: "Google",
        tag: "free tier",
        step1: "Open Google AI Studio and sign in.",
        step2: "Click “Create API key”.",
        step3: "Copy the key and paste it below.",
        open: "Open Google AI Studio",
        age: "I am 18 or older (Google requires this)",
        cost: "Free tier available; no card needed to start.",
        dataNote: "Free keys: Google may use what you send me, and have people read it, to improve its products. Don't tell me anything sensitive. I also jot down a few lasting facts from our chats; they stay on this computer and go to Google with each chat (you can see, edit or turn this off in Memory).",
        keyNote: "Your key stays on this computer and is only sent to Google. Tip: make a key just for me so it's easy to revoke.",
      },
      claude: {
        name: "Claude (Anthropic)",
        company: "Anthropic",
        tag: "paid",
        step1: "Open the Anthropic Console and sign in.",
        step2: "Add some credit to the account, then create an API key.",
        step3: "Copy the key and paste it below.",
        open: "Open Anthropic Console",
        age: "I am 18 or older (Anthropic requires this)",
        cost: "Paid: Anthropic bills you per use and the account needs credit. A Claude Pro or Team subscription does not include the API. I keep answers short and cap daily use (60 chats, or 120 on a day Paws joins, and 6 unprompted lines). Tip: set a low monthly spend limit in the Console.",
        dataNote: "What you send me goes to Anthropic to be answered; see Anthropic's terms for how it handles API data. Don't tell me anything sensitive. I also jot down a few lasting facts from our chats; they stay on this computer and go to Anthropic with each chat (you can see, edit or turn this off in Memory).",
        keyNote: "Your key stays on this computer and is only sent to Anthropic. Tip: make a key just for me so it's easy to revoke.",
      },
      openai: {
        name: "OpenAI (ChatGPT API)",
        company: "OpenAI",
        tag: "paid",
        step1: "Open the OpenAI Platform and sign in.",
        step2: "Add some credit or a payment method, then create an API key.",
        step3: "Copy the key and paste it below.",
        open: "Open OpenAI Platform",
        age: "I am 18 or older (OpenAI requires this)",
        cost: "Paid: OpenAI bills you per use. A ChatGPT Plus subscription does not include the API. I keep answers short and cap daily use (60 chats, or 120 on a day Paws joins, and 6 unprompted lines). Tip: set a low monthly spend limit in the platform's billing settings.",
        dataNote: "What you send me goes to OpenAI to be answered; see OpenAI's terms for how it handles API data. Don't tell me anything sensitive. I also jot down a few lasting facts from our chats; they stay on this computer and go to OpenAI with each chat (you can see, edit or turn this off in Memory).",
        keyNote: "Your key stays on this computer and is only sent to OpenAI. Tip: make a key just for me so it's easy to revoke.",
      },
    },
    brainSaved: "key saved, not in use",
    brainInUse: "in use",
    useBrain: "Use this brain",
    brainPick: "Brain",
    activateNow: "Use this brain right after connecting",
    activeLine: "Answering with: {name} · {model}",
    usageToday: "Today: {chat} / {chatCap} chats, {proactive} / {proactiveCap} unprompted lines",
    personaTitle: "What Peak is told",
    personaLead: "When a brain is connected, every answer starts from these notes about who Peak is. This is the text for your current settings, word for word. It is in English whatever language you use; the language line decides which language Peak answers in.",
    personaNote: "What you told Peak is on the Memory page and is added after this text in chats you start. The locked parts keep Peak safe and let the app act out its feelings.",
    personaShow: "Show the text",
    personaHide: "Hide the text",
    personaLocked: "locked",
    personaVoice: "Character",
    personaLanguage: "Language",
    personaCore: "Safety",
    personaVoiceJa: "Japanese voice",
    personaTone: "Tone",
    personaMood: "Feeling tag",
    personaCloseness: "How close you are",
    remarksLabel: "Let Peak add a remark after a reaction",
    remarksNote: "After a reflex such as a fall, a connected brain may write one short sentence for Peak. Only the name of the event and five numbers about how it feels are sent, nothing about your windows or screen. It counts toward the daily limit of unprompted lines.",
    groundMapLabel: "Let Peak look at where windows are before it moves",
    groundMapNote: "When it is about to move, Peak may take a coarse picture (a grid of 16 by 9 squares) of whether each square is the bare desktop, the taskbar or a window. It is kept in memory only, never saved or sent, and has no titles, names or contents. On by default. Peak uses it only to look for the top edge of a window it could hop up onto and sit on.",
    screenPictureLabel: "Let Peak look at a tiny grey picture of the screen, to move out of the way of what you see",
    screenPictureNote: "Off by default. When it is on, about every ten seconds while it is awake Peak asks Windows for a grey picture of the screen 192 squares wide (at most 216 tall, 108 on a 16:9 screen). The picture is small, but it can still hold readable text, especially large or zoomed text; Peak does not recognise text, it only looks at which squares are empty and where the brightness changes sharply. It uses that to walk or hop to a clear place when its body covers a good part of what you see, when you ask it to step aside, and before it dozes off. The picture is kept in memory for an instant, never saved, logged or sent, and Peak's own windows are left out of it. Nothing is drawn on your screen. You can turn it off at any time.",
    screenPictureMacNote: "On a Mac this needs macOS 14 or newer and the Screen Recording permission. macOS asks for it once, when you turn this on, and it shows that Streakboom may record the screen; Peak only takes the small grey picture described above.",
    screenPictureMacAsked: "macOS has asked for the Screen Recording permission. Allow Streakboom in System Settings, Privacy & Security, Screen Recording, then turn this on again (macOS may ask to reopen Streakboom).",
    screenPictureMacNo: "Turned off: Streakboom does not have the Screen Recording permission. You can allow it in System Settings, Privacy & Security, Screen Recording, then turn this on again.",
    pgGeneral: "General",
    pgPersonality: "Personality",
    pgBrain: "Brain",
    pgMemory: "Memory",
    pgPrivacy: "Privacy",
    pgAbout: "About",
    sectionPersonality: "Personality",
    updatesLabel: "Updates",
    updatesAuto: "Install automatically",
    updatesAsk: "Ask me",
    updModeOff: "Don't check",
    updatesNoteAuto: "When a new version is out and you are not busy, the pet installs it and restarts by itself.",
    updatesNoteAsk: "The pet tells you when a new version is out and installs it only if you say yes.",
    updatesNoteOff: "No automatic checks. You can still check by hand in About.",
    updatingNow: "A new version is out ({v}). Updating now; I'll be right back.",
    tourSteps: [
      "Hi! I'm your desktop pet. Drag me anywhere you like; I'll always stay on your screen. (Streakboom is made for adults, 18+.)",
      "Click me to poke me. Double-click me to open a chat bubble.",
      "Try stroking my head or my belly with your mouse, back and forth. One of them can be a trap.",
      "Want me to talk for real? Add your own Gemini key in Settings (from the tray icon). I work without it too, with fewer words.",
    ],
    tourNext: "Next",
    tourDone: "Got it",
    tourSkip: "Skip",
    tourReplay: "Show the tour again",
    autostart: "Start when I log in to Windows",
    autostartNote: "The pet appears by itself each time you turn on your computer. You can turn this off here any time.",
    autostartMove: "Move Streakboom to the Applications folder and open it from there to turn this on.",
    startupAsk: "Want me to wake up with your computer? Then I'm already here when you sit down.",
    startupYes: "Yes, start with Windows",
    startupLater: "Not now",
    startupOn: "Done. I'll be here when you log in. Change it any time in Settings.",
    memAi: "Remember things I tell it in chats",
    memAiNote: "On by default. Every chat you start sends these notes, and the days you asked it to keep, to {company} along with your message so the pet can use them, and a short extra request picks new ones out of your chat. Turn it off to stop both.",
    memFacts: "What it noted from chats",
    memFactsNone: "Nothing noted yet. Edit or delete anything here.",
    memKept: "Days Peak keeps (you told it in the chat)",
    memSeat: "Peak's usual place (say: sit here, where it stands; and: go to your spot, to send it back)",
    memSeatDefault: "Not taught yet: the right end of the floor.",
    memSeatTaught: "Taught: {pct}% of the way along the floor, from the left.",
    memForgetSeat: "Back to the default place",
    memKeptNone: "No days yet. Tell Peak in the chat, for example: remember my mum's birthday, 12 March.",
    memForgetKept: "Forget these days",
    memForgetFacts: "Forget noted facts",
    memNotice: "I jotted down something you told me. It's in Settings > What the pet remembers, where you can edit or delete it, and it goes to {company} with our chats. You can turn it off there.",
    sectionAbout: "About",
    openWebsite: "Open the website (streakboom.com)",
    trayShow: "Show / Hide",
    traySettings: "Settings…",
    trayQuiet: "Quiet mode",
    trayQuit: "Quit",
    trayInvitePaws: "Invite Paws in",
    traySendPawsHome: "See Paws out",
    pawsAccept: ["Fine. I'll shift over a little.", "All right. There's room. I can share.", "Called. It'll come trotting any second."],
    pawsRowIn: "Paws came in",
    pawsFirst: ["Hello. May I stand beside Peak?", "I'm here. I'll stand to attention in a corner.", "Paws, present. I'll take this spot, if I may."],
    pawsAlready: ["It's already here. Right next to me.", "Paws is standing right there."],
    pawsNotIn: "Paws isn't here.",
    pawsRowOut: "Paws went home",
    pawsBye: ["My shift is over. Goodbye, and goodbye, Peak.", "If you'll excuse me, I'll go home. Backing out the door."],
    pawsInviteFailed: "Paws can't be invited right now.",
    pawsIntro: "I have a dog. Its name is Paws. It only drops by when it's invited.",
    pawsIntroHint: "Type “call Paws”, or choose “Invite Paws in” from the tray menu.",
    helpTitle: "If you need help now",
    helpText: "Peak is a small program, not a helper in a crisis. If you are in danger or thinking of harming yourself, please contact your local emergency number or a person you trust now. A directory of crisis lines by country: findahelpline.com",
    brainAdult: "The brain providers' terms require the key holder to be an adult (18+).",
    versionLabel: "Version",
    previewTag: "Preview",
    checkUpdates: "Check for updates",
    checkingUpdates: "Checking…",
    upToDate: "You have the latest version.",
    updateAvailable: "A new version is available: {v}",
    updateAvailablePreview: "A new test build is available: {v}",
    updateAvailableSwitch: "A new regular version is available: {v}. You are on a test build; installing it takes you back to the regular version.",
    testBuildsLink: "Test builds...",
    testBuildsWarn: "Test builds are for people who want to try new things early. They may have rough edges and can change from one build to the next. To go back to the regular version, install it again from the website. Continue?",
    testBuildsGo: "Show test builds",
    testBuildsCancel: "Not now",
    testBuildsNone: "There is no newer test build right now.",
    updatesNoteAutoPreview: "On a test build the pet asks first instead of installing by itself.",
    updateNow: "Update now",
    updating: "Downloading the update… I will restart by myself.",
    updateFailed: "The update did not work. Try again later.",
    updatesOff: "Updates are not set up in this build.",
    updateText: "There is a new version of me ({v}). Update now? I will restart.",
    updateYes: "Update",
    updateLater: "Later",
    slowChat: "Google is slow right now. Still thinking…",
    sectionGeneral: "General",
    sectionBrain: "Brain (AI)",
    sectionPrivacy: "Privacy",
    consentText: "Can I count which steps people use in the app, and roughly how often you scratch, rub, poke and chat each day, to make me better?",
    consentNote:
      "Only step names like “opened the menu” and a few numbers per day like “3 scratches”. Never your chats, your key or anything personal, and nothing is sent anywhere. Off by default; change it any time in Settings.",
    dailyConsentText: "You already let me count steps. Can I also count a few numbers per day (scratches, rubs, pokes, messages, minutes)? Only counts, never what you write.",
    dailyLabel: "Daily activity counts",
    dailyNote: "Per day: scratches, rubs, pokes, messages sent, lines I said and you reacted to, minutes the app ran, times Quiet mode was switched on. Never any text. Turning this off deletes them.",
    consentYes: "Yes, count",
    consentNo: "No thanks",
    statsLabel: "Usage stats",
    statsQueued: "{n} step(s) recorded on this computer, not sent anywhere yet.",
    on: "On",
    off: "Off",
    details: "Details",
    haveKey: "I have my key",
    modelLabel: "Model",
    modelAuto: "Automatic (recommended)",
    modelNow: "Using",
    modelHint: "“lite” models are fastest. Newest full models are often busy.",
    copy: "Copy error",
    copied: "Copied",
    err: {
      invalid_key: "Hmm, that key doesn't work. Want to try copying it again?",
      rate_limit: "I'm a bit tired, let's chat again in a minute.",
      network: "I can't reach the internet right now.",
      region: "Google says my brain isn't available in your region yet.",
      blocked: "I can't say that one out loud.",
      empty: "I lost my words for a second. Try again?",
      server: "Google's side is having a moment. Try again soon.",
      model: "My brain model seems to have moved. Try again later.",
      storage: "I couldn't store the key safely on this computer.",
      billing: "That account has no credit left. Add credit on the provider's site, then try again.",
      unknown: "Something odd happened. Try again?",
    },
  },
  vi: {
    settings: "Cài đặt",
    inputHint: "Mình chưa hiểu chữ đâu",
    chatHint: "Nói gì đó đi…",
    brainBad: "Bộ não của mình cần key mới",
    close: "Đóng",
    language: "Ngôn ngữ",
    auto: "Tự động",
    gentle: "Giọng nhẹ nhàng (không mỉa mai)",
    askText: "Mình muốn nói chuyện với bạn cho đàng hoàng. Bạn cho mình một bộ não nhé? Miễn phí, mất khoảng 2 phút.",
    askYes: "Lấy bộ não miễn phí",
    askLater: "Để sau",
    guideTitle: "Cho mình một bộ não",
    step1: "Mở Google AI Studio và đăng nhập.",
    step2: "Bấm “Create API key”.",
    step3: "Sao chép key rồi dán vào ô bên dưới.",
    openStudio: "Mở Google AI Studio",
    keyPlaceholder: "Dán key vào đây",
    connect: "Kết nối",
    connecting: "Đang kiểm tra…",
    age: "Mình từ 18 tuổi trở lên (Google yêu cầu)",
    dataNote:
      "Key miễn phí: Google có thể dùng những gì bạn gửi cho mình, và cho người đọc, để cải thiện sản phẩm. Đừng kể điều nhạy cảm nhé. Mình cũng ghi lại vài điều lâu dài từ các cuộc trò chuyện; chúng nằm trên máy này và được gửi cho Google cùng mỗi lần chat (bạn xem, sửa hoặc tắt trong Pet nhớ gì).",
    keyNote: "Key chỉ nằm trên máy này và chỉ được gửi cho Google. Mẹo: tạo một key riêng cho mình để dễ thu hồi.",
    back: "Quay lại",
    brainLabel: "Bộ não",
    brainOn: "đã kết nối",
    brainOff: "chưa có",
    getBrain: "Lấy bộ não",
    replaceKey: "Đổi key",
    removeKey: "Xóa key",
    sure: "Chắc chứ?",
    removed: "Đã xóa key. Mình lại chỉ biết vài câu.",
    thinking: "…",
    callBusy: ["Chờ một chút nhé, bạn ấy đang bận chưa ra được.", "Bạn ấy chưa ra được lúc này. Thử lại sau một lát nhé."],
    pawsOffline: ["Chưa bật AI nên tôi chỉ chào được thôi. Câu hỏi tôi ghi nhận, trịnh trọng.", "Không có AI, tôi không trả lời được câu đó. Tôi ngồi ngay ngắn ở đây."],
    pawsErr: {
      network: "Tôi không kết nối được internet, nên câu này tôi chưa trả lời được.",
      invalid_key: "Key AI không còn dùng được nữa. Bạn xem lại trong Cài đặt, mục Bộ não nhé.",
      region: "Dịch vụ AI này chưa dùng được ở khu vực của bạn.",
      other: "Lần này tôi không trả lời được. Bạn thử lại sau một lát nhé.",
    },
    capHit: [
      "Hôm nay mình nói nhiều rồi. Phần còn lại để mai nhé.",
      "Mình hết hơi rồi, mai gặp lại nhé?",
      "Mình nói mệt rồi. Vuốt ve mình đi, mai mình kể tiếp.",
      "Suỵt, mình đang để dành lời cho ngày mai. Hứa đó.",
    ],
    slowHint: "Google đang chậm. Mình vẫn đang thử, có thể mất tới một hai phút.",
    copyStats: "Sao chép thống kê",
    statsCopied: "Đã chép",
    statsHint: "Không có gì được gửi tự động. Sao chép rồi dán cho người phát triển nếu bạn muốn chia sẻ.",
    nameAsk: "Mình vẫn chưa có tên. Bạn đặt cho mình một cái nhé?",
    callMeAsk: "Mình nên gọi bạn là gì?",
    nameHolder: "Tên cho mình...",
    callMeHolder: "Tên hoặc biệt danh của bạn...",
    nameOk: "Lưu",
    nameSkip: "Để sau",
    sectionMemory: "Pet nhớ gì",
    memIntro: "Mọi điều pet biết về bạn nằm ở đây và chỉ ở trên máy này. Không có gì được gửi đi đâu.",
    memLearn: "Nhớ thói quen của tôi (giờ tôi hay mở, số lần chạm)",
    memCallMe: "Hãy gọi tôi là",
    shortcutsTitle: "Phím tắt",
    shortcutsIntro: "Bạn có thể đặt một phím tắt để mở hộp chat từ mọi chương trình khi Streakboom đang chạy. Ban đầu chưa có phím nào: bấm vào nút rồi nhấn tổ hợp phím (Esc để hủy); “Bỏ phím tắt” để xóa. Streakboom chỉ biết tổ hợp này vừa được bấm, không biết phím nào khác.",
    shortcutInvite: "Để mời Paws vào trò chuyện, gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay. Trong khung trò chuyện, @Paws là để nói riêng với Paws.",
    shortcutBox: "Mở hộp chat",
    shortcutPress: "Nhấn tổ hợp phím…",
    shortcutReset: "Bỏ phím tắt",
    shortcutNone: "Chưa đặt",
    shortcutInBox: "Trong hộp chat: Enter để gửi, Shift+Enter xuống dòng, Esc xóa ô rồi ẩn hộp, mũi tên lên gọi lại câu trước, gõ tên hoặc @tên trong tin để chọn một con (không thì con nào đang ở ngoài cũng nghe), và / mở danh sách lệnh.",
    shortcutNeeds: "Giữ Ctrl, Alt hoặc Win rồi nhấn một chữ cái, một chữ số, F1 đến F12 hoặc Space.",
    shortcutNotActive: "chưa hoạt động",
    memNone: "(chưa đặt)",
    memSave: "Lưu",
    memDays: "Số ngày bên nhau",
    memUsual: "Thường vào khoảng",
    memParts: { morning: "buổi sáng", afternoon: "buổi chiều", evening: "buổi tối", night: "ban đêm" },
    memTouches: "Chọc và gãi / trò chuyện",
    memMarks: "Cột mốc đã chia sẻ",
    memMarkNames: { "days.7": "Một tuần bên nhau", "days.30": "30 ngày", "days.100": "100 ngày", "touch.100": "100 lần chạm", "touch.500": "500 lần chạm", "chat.1": "Lần trò chuyện đầu", "chat.25": "25 cuộc trò chuyện" },
    memForgetHabits: "Quên thói quen và số đếm",
    memForgetAll: "Quên hết",
    memForgetNote: "Quên thói quen vẫn giữ tên. Quên hết thì xóa cả tên.",
    memEmpty: "Chưa có gì.",
    providers: {
      gemini: {
        name: "Gemini (Google)",
        company: "Google",
        tag: "có bậc miễn phí",
        step1: "Mở Google AI Studio và đăng nhập.",
        step2: "Bấm “Create API key”.",
        step3: "Sao chép key rồi dán vào ô bên dưới.",
        open: "Mở Google AI Studio",
        age: "Mình từ 18 tuổi trở lên (Google yêu cầu)",
        cost: "Có bậc miễn phí; không cần thẻ để bắt đầu.",
        dataNote: "Key miễn phí: Google có thể dùng những gì bạn gửi cho mình, và cho người đọc, để cải thiện sản phẩm. Đừng kể điều nhạy cảm nhé. Mình cũng ghi lại vài điều lâu dài từ các cuộc trò chuyện; chúng nằm trên máy này và được gửi cho Google cùng mỗi lần chat (bạn xem, sửa hoặc tắt trong mục Trí nhớ).",
        keyNote: "Key chỉ nằm trên máy này và chỉ được gửi cho Google. Mẹo: tạo một key riêng cho mình để dễ thu hồi.",
      },
      claude: {
        name: "Claude (Anthropic)",
        company: "Anthropic",
        tag: "trả phí",
        step1: "Mở Anthropic Console và đăng nhập.",
        step2: "Nạp một ít tiền vào tài khoản, rồi tạo API key.",
        step3: "Sao chép key rồi dán vào ô bên dưới.",
        open: "Mở Anthropic Console",
        age: "Mình từ 18 tuổi trở lên (Anthropic yêu cầu)",
        cost: "Trả phí: Anthropic tính tiền theo lượt dùng và tài khoản cần có tiền. Gói Claude Pro hay Team không bao gồm API. Mình giữ câu trả lời ngắn và giới hạn mỗi ngày (60 lượt chat, hoặc 120 vào ngày có Paws ghé, và 6 câu tự nói). Mẹo: đặt giới hạn chi tiêu hằng tháng thấp trong Console.",
        dataNote: "Những gì bạn gửi cho mình sẽ đến Anthropic để được trả lời; xem điều khoản của Anthropic về cách họ xử lý dữ liệu API. Đừng kể điều nhạy cảm nhé. Mình cũng ghi lại vài điều lâu dài từ các cuộc trò chuyện; chúng nằm trên máy này và được gửi cho Anthropic cùng mỗi lần chat (bạn xem, sửa hoặc tắt trong mục Trí nhớ).",
        keyNote: "Key chỉ nằm trên máy này và chỉ được gửi cho Anthropic. Mẹo: tạo một key riêng cho mình để dễ thu hồi.",
      },
      openai: {
        name: "OpenAI (ChatGPT API)",
        company: "OpenAI",
        tag: "trả phí",
        step1: "Mở OpenAI Platform và đăng nhập.",
        step2: "Nạp một ít tiền hoặc thêm phương thức thanh toán, rồi tạo API key.",
        step3: "Sao chép key rồi dán vào ô bên dưới.",
        open: "Mở OpenAI Platform",
        age: "Mình từ 18 tuổi trở lên (OpenAI yêu cầu)",
        cost: "Trả phí: OpenAI tính tiền theo lượt dùng. Gói ChatGPT Plus không bao gồm API. Mình giữ câu trả lời ngắn và giới hạn mỗi ngày (60 lượt chat, hoặc 120 vào ngày có Paws ghé, và 6 câu tự nói). Mẹo: đặt giới hạn chi tiêu hằng tháng thấp trong phần thanh toán của trang đó.",
        dataNote: "Những gì bạn gửi cho mình sẽ đến OpenAI để được trả lời; xem điều khoản của OpenAI về cách họ xử lý dữ liệu API. Đừng kể điều nhạy cảm nhé. Mình cũng ghi lại vài điều lâu dài từ các cuộc trò chuyện; chúng nằm trên máy này và được gửi cho OpenAI cùng mỗi lần chat (bạn xem, sửa hoặc tắt trong mục Trí nhớ).",
        keyNote: "Key chỉ nằm trên máy này và chỉ được gửi cho OpenAI. Mẹo: tạo một key riêng cho mình để dễ thu hồi.",
      },
    },
    brainSaved: "đã lưu key, chưa dùng",
    brainInUse: "đang dùng",
    useBrain: "Dùng bộ não này",
    brainPick: "Bộ não",
    activateNow: "Dùng bộ não này ngay sau khi kết nối",
    activeLine: "Đang trả lời bằng: {name} · {model}",
    usageToday: "Hôm nay: {chat} / {chatCap} lượt chat, {proactive} / {proactiveCap} câu tự nói",
    personaTitle: "Peak được dặn gì",
    personaLead: "Khi có bộ não, mỗi câu trả lời bắt đầu từ những lời dặn này về việc Peak là ai. Đây là nguyên văn theo cài đặt hiện tại của bạn. Văn bản viết bằng tiếng Anh dù bạn dùng ngôn ngữ nào; dòng ngôn ngữ quyết định Peak trả lời bằng tiếng gì.",
    personaNote: "Những điều bạn đã kể cho Peak nằm ở trang Trí nhớ và được thêm vào sau đoạn này trong các cuộc trò chuyện bạn bắt đầu. Phần bị khóa giữ cho Peak an toàn và để ứng dụng diễn được cảm xúc.",
    personaShow: "Xem nội dung",
    personaHide: "Ẩn nội dung",
    personaLocked: "khóa",
    personaVoice: "Tính cách",
    personaLanguage: "Ngôn ngữ",
    personaCore: "An toàn",
    personaVoiceJa: "Giọng tiếng Nhật",
    personaTone: "Tông giọng",
    personaMood: "Thẻ cảm xúc",
    personaCloseness: "Độ thân thiết",
    remarksLabel: "Cho Peak nói thêm một câu sau phản ứng",
    remarksNote: "Sau một phản xạ như cú rơi, bộ não đã kết nối có thể viết thêm một câu ngắn cho Peak. Chỉ gửi tên sự kiện và năm con số về cảm xúc, không gửi gì về cửa sổ hay màn hình của bạn. Câu này tính vào giới hạn câu tự phát mỗi ngày.",
    groundMapLabel: "Cho Peak nhìn xem cửa sổ nằm đâu trước khi di chuyển",
    groundMapNote: "Khi sắp di chuyển, Peak có thể chụp một bức tranh thô (lưới 16 x 9 ô) xem mỗi ô là desktop trống, thanh taskbar hay một cửa sổ. Chỉ giữ trong bộ nhớ, không lưu, không gửi, không có tiêu đề, tên hay nội dung. Bật sẵn. Peak chỉ dùng nó để tìm mép trên của một cửa sổ mà nó có thể nhảy lên và ngồi.",
    screenPictureLabel: "Cho Peak nhìn một bức ảnh xám rất nhỏ của màn hình, để tránh che những gì bạn đang xem",
    screenPictureNote: "Mặc định tắt. Khi bật, cứ khoảng mười giây lúc đang thức, Peak xin Windows một bức ảnh xám của màn hình rộng 192 ô (cao tối đa 216 ô, 108 ô với màn 16:9). Ảnh nhỏ nhưng vẫn có thể còn chữ đọc được, nhất là chữ lớn hoặc chữ đã phóng to; Peak không nhận dạng chữ, chỉ xem ô nào đang trống và chỗ nào độ sáng đổi đột ngột. Peak dùng nó để đi bộ hoặc nhảy tới chỗ trống khi thân nó che một phần đáng kể những gì bạn thấy, khi bạn bảo nó xê ra, và trước khi nó ngủ gật. Bức ảnh chỉ nằm trong bộ nhớ trong chốc lát, không bao giờ được lưu, ghi nhật ký hay gửi đi, và các cửa sổ của chính Peak được loại ra khỏi ảnh. Không có gì được vẽ lên màn hình của bạn. Bạn có thể tắt bất cứ lúc nào.",
    screenPictureMacNote: "Trên Mac cần macOS 14 trở lên và quyền Ghi màn hình (Screen Recording). macOS chỉ hỏi một lần, lúc bạn bật mục này, và sẽ cho thấy Streakboom có thể ghi màn hình; Peak chỉ lấy bức ảnh xám nhỏ đã nói ở trên.",
    screenPictureMacAsked: "macOS đã hỏi quyền Ghi màn hình. Hãy cho phép Streakboom trong Cài đặt hệ thống, Quyền riêng tư & Bảo mật, Ghi màn hình, rồi bật lại mục này (macOS có thể yêu cầu mở lại Streakboom).",
    screenPictureMacNo: "Đã tắt: Streakboom chưa có quyền Ghi màn hình. Bạn có thể cho phép trong Cài đặt hệ thống, Quyền riêng tư & Bảo mật, Ghi màn hình, rồi bật lại mục này.",
    pgGeneral: "Chung",
    pgPersonality: "Tính cách",
    pgBrain: "Bộ não",
    pgMemory: "Trí nhớ",
    pgPrivacy: "Riêng tư",
    pgAbout: "Về app",
    sectionPersonality: "Tính cách",
    updatesLabel: "Cập nhật",
    updatesAuto: "Tự cài đặt",
    updatesAsk: "Hỏi tôi",
    updModeOff: "Không kiểm tra",
    updatesNoteAuto: "Khi có bản mới và bạn không bận, pet tự cài và tự khởi động lại.",
    updatesNoteAsk: "Pet báo khi có bản mới và chỉ cài nếu bạn đồng ý.",
    updatesNoteOff: "Không kiểm tra tự động. Bạn vẫn kiểm tra tay được trong mục Về app.",
    updatingNow: "Có bản mới ({v}). Mình cập nhật ngay, quay lại liền nhé.",
    tourSteps: [
      "Chào bạn! Mình là thú cưng trên màn hình của bạn. Kéo mình đi đâu cũng được, mình luôn ở lại trong màn hình. (Streakboom dành cho người lớn, 18+.)",
      "Bấm vào mình để chọc mình. Bấm đúp để mở khung trò chuyện.",
      "Thử vuốt đầu hoặc bụng mình bằng chuột, qua lại. Một trong hai chỗ có thể là bẫy.",
      "Muốn mình nói chuyện thật? Thêm khóa Gemini của bạn trong Cài đặt (từ biểu tượng khay). Không có khóa mình vẫn chạy, nhưng ít lời hơn.",
    ],
    tourNext: "Tiếp",
    tourDone: "Hiểu rồi",
    tourSkip: "Bỏ qua",
    tourReplay: "Xem lại hướng dẫn",
    autostart: "Tự chạy khi tôi đăng nhập Windows",
    autostartNote: "Pet tự xuất hiện mỗi lần bạn bật máy. Bạn tắt được ở đây bất cứ lúc nào.",
    autostartMove: "Hãy chuyển Streakboom vào thư mục Applications rồi mở lại từ đó để bật mục này.",
    startupAsk: "Mình tự thức dậy cùng máy tính của bạn nhé? Bạn ngồi xuống là mình đã ở đây rồi.",
    startupYes: "Có, chạy cùng Windows",
    startupLater: "Để sau",
    startupOn: "Xong. Mình sẽ có mặt khi bạn đăng nhập. Đổi lại bất cứ lúc nào trong Cài đặt.",
    memAi: "Nhớ những điều tôi kể trong lúc trò chuyện",
    memAiNote: "Bật sẵn. Mỗi cuộc trò chuyện bạn bắt đầu sẽ gửi các ghi chú này và những ngày bạn nhờ giữ cho {company} cùng tin nhắn để pet dùng, và một yêu cầu nhỏ thêm sẽ rút ý mới từ cuộc trò chuyện. Tắt đi là dừng cả hai.",
    memFacts: "Những điều đã ghi từ trò chuyện",
    memFactsNone: "Chưa ghi gì. Bạn có thể sửa hoặc xóa mọi mục ở đây.",
    memKept: "Những ngày Peak giữ (bạn đã kể trong chat)",
    memSeat: "Chỗ của Peak (nói: ngồi đây nhé, khi nó đứng ở chỗ muốn dạy; và: về chỗ đi, để gọi nó về)",
    memSeatDefault: "Chưa dạy: đầu bên phải của sàn.",
    memSeatTaught: "Đã dạy: cách đầu trái của sàn {pct}% chiều dài.",
    memForgetSeat: "Về chỗ mặc định",
    memKeptNone: "Chưa có ngày nào. Hãy kể cho Peak trong chat, ví dụ: nhớ sinh nhật mẹ mình, 12 tháng 3.",
    memForgetKept: "Quên các ngày này",
    memForgetFacts: "Quên các điều đã ghi",
    memNotice: "Mình vừa ghi lại điều bạn kể. Nó nằm ở Cài đặt > Pet nhớ gì, bạn sửa hoặc xóa được, và nó được gửi cho {company} cùng các cuộc trò chuyện. Bạn tắt được ở đó.",
    sectionAbout: "Về app",
    openWebsite: "Mở trang web (streakboom.com)",
    trayShow: "Hiện / Ẩn",
    traySettings: "Cài đặt…",
    trayQuiet: "Chế độ yên lặng",
    trayQuit: "Thoát",
    trayInvitePaws: "Mời Paws vào", // the author's words (ADR-0200 decision 2a)
    traySendPawsHome: "Tiễn Paws về",
    pawsAccept: ["Được. Mình nhích sang một tí.", "Ừ. Chỗ này rộng, chia được.", "Gọi rồi. Nó sắp lạch bạch tới."],
    pawsRowIn: "Paws vào",
    pawsFirst: ["Chào bạn. Xin phép đứng cạnh Peak.", "Tôi tới rồi. Tôi đứng nghiêm một góc.", "Paws có mặt. Chỗ này để tôi đứng nhé."],
    pawsAlready: ["Nó ở đây rồi. Ngay cạnh mình.", "Paws đang đứng kia mà."],
    pawsNotIn: "Paws có ở đây đâu.",
    pawsRowOut: "Paws về",
    pawsBye: ["Hết ca của tôi. Chào bạn, chào Peak.", "Tôi xin phép về. Tôi lùi ra cửa."],
    pawsInviteFailed: "Lúc này không mời Paws vào được.",
    pawsIntro: "Mình có một con chó, tên Paws. Nó chỉ ghé khi được mời.",
    pawsIntroHint: "Gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay.",
    helpTitle: "Nếu bạn cần giúp ngay",
    helpText: "Peak chỉ là một chương trình nhỏ, không giúp được khi bạn gặp khủng hoảng. Nếu bạn đang gặp nguy hiểm hoặc nghĩ đến việc tự làm hại mình, hãy gọi ngay số khẩn cấp ở nơi bạn sống hoặc liên lạc với một người bạn tin tưởng. Danh bạ đường dây hỗ trợ theo quốc gia: findahelpline.com",
    brainAdult: "Điều khoản của các nhà cung cấp bộ não yêu cầu người giữ khóa là người lớn (18+).",
    versionLabel: "Phiên bản",
    previewTag: "bản thử",
    checkUpdates: "Kiểm tra cập nhật",
    checkingUpdates: "Đang kiểm tra…",
    upToDate: "Bạn đang dùng bản mới nhất.",
    updateAvailable: "Có bản mới: {v}",
    updateAvailablePreview: "Có bản thử nghiệm mới: {v}",
    updateAvailableSwitch: "Có bản chính thức mới: {v}. Bạn đang dùng bản thử nghiệm; cài bản này sẽ đưa bạn về bản chính thức.",
    testBuildsLink: "Bản thử nghiệm...",
    testBuildsWarn: "Bản thử nghiệm dành cho người muốn dùng thử cái mới sớm. Chúng có thể còn trục trặc và thay đổi từ bản này sang bản khác. Muốn quay lại bản chính thức, bạn cài lại bản đó từ trang web. Tiếp tục?",
    testBuildsGo: "Xem bản thử nghiệm",
    testBuildsCancel: "Thôi",
    testBuildsNone: "Hiện chưa có bản thử nghiệm nào mới hơn.",
    updatesNoteAutoPreview: "Trên bản thử nghiệm, pet hỏi trước khi cài thay vì tự cài.",
    updateNow: "Cập nhật ngay",
    updating: "Đang tải bản mới… Mình sẽ tự khởi động lại.",
    updateFailed: "Cập nhật không được. Lát nữa thử lại nhé.",
    updatesOff: "Bản này chưa bật tính năng cập nhật.",
    updateText: "Có bản mới của mình ({v}). Cập nhật nhé? Mình sẽ khởi động lại.",
    updateYes: "Cập nhật",
    updateLater: "Để sau",
    slowChat: "Google đang chậm. Mình vẫn đang nghĩ…",
    sectionGeneral: "Chung",
    sectionBrain: "Bộ não (AI)",
    sectionPrivacy: "Riêng tư",
    consentText: "Mình đếm xem mọi người dùng app qua những bước nào, và mỗi ngày bạn gãi, xoa, chọc, chat khoảng bao nhiêu lần, để cải thiện mình, được không?",
    consentNote:
      "Chỉ ghi tên bước như “đã mở menu” và vài con số mỗi ngày như “3 lần gãi”. Không có nội dung chat, key hay thông tin cá nhân, và không gửi đi đâu cả. Mặc định là tắt, bạn đổi được bất cứ lúc nào trong Cài đặt.",
    dailyConsentText: "Bạn đã cho mình đếm các bước. Mình đếm thêm vài con số mỗi ngày (số lần gãi, xoa, chọc, tin nhắn, số phút) được không? Chỉ là số đếm, không có nội dung bạn viết.",
    dailyLabel: "Số đếm hoạt động theo ngày",
    dailyNote: "Mỗi ngày: số lần gãi, xoa, chọc, tin nhắn đã gửi, câu mình tự nói mà bạn phản hồi, số phút app chạy, số lần bật Quiet mode. Không có chữ nào. Tắt đi là xóa hết.",
    consentYes: "Đồng ý",
    consentNo: "Không, cảm ơn",
    statsLabel: "Thống kê dùng",
    statsQueued: "Đã ghi {n} bước trên máy này, chưa gửi đi đâu.",
    on: "Bật",
    off: "Tắt",
    details: "Chi tiết",
    haveKey: "Mình có key rồi",
    modelLabel: "Mô hình",
    modelAuto: "Tự động (khuyên dùng)",
    modelNow: "Đang dùng",
    modelHint: "Bản “lite” nhanh nhất. Mô hình đầy đủ mới nhất thường bị nghẽn.",
    copy: "Sao chép lỗi",
    copied: "Đã chép",
    err: {
      invalid_key: "Hmm, key này không dùng được. Bạn thử sao chép lại nhé?",
      rate_limit: "Mình hơi mệt, một phút nữa mình nói chuyện tiếp nhé.",
      network: "Giờ mình không kết nối được internet.",
      region: "Google nói bộ não của mình chưa dùng được ở khu vực của bạn.",
      blocked: "Câu đó mình không nói ra được.",
      empty: "Mình quên mất định nói gì. Thử lại nhé?",
      server: "Bên Google đang trục trặc. Lát nữa thử lại nhé.",
      model: "Mô hình của mình có vẻ đã đổi chỗ. Lát nữa thử lại nhé.",
      storage: "Mình không lưu được key an toàn trên máy này.",
      billing: "Tài khoản đó hết tiền rồi. Nạp thêm trên trang của nhà cung cấp rồi thử lại nhé.",
      unknown: "Có chuyện lạ xảy ra. Thử lại nhé?",
    },
  },
  ja: {
    settings: "設定",
    inputHint: "まだ言葉はわからないんだ",
    chatHint: "なにか話しかけてね…",
    brainBad: "脳みそに新しいキーが必要だよ",
    close: "閉じる",
    language: "言語",
    auto: "自動",
    gentle: "やさしい口調（皮肉なし）",
    askText: "ちゃんとおしゃべりしてみたいな。わたしに脳みそをくれない？無料で、2分くらいで終わるよ。",
    askYes: "無料の脳みそをもらう",
    askLater: "あとで",
    guideTitle: "脳みそをくれる？",
    step1: "Google AI Studio を開いてログインしてね。",
    step2: "「Create API key」を押してね。",
    step3: "キーをコピーして、下に貼りつけてね。",
    openStudio: "Google AI Studio を開く",
    keyPlaceholder: "ここにキーを貼りつけてね",
    connect: "つなぐ",
    connecting: "確認中…",
    age: "18歳以上です（Googleの条件）",
    dataNote:
      "無料キーだと、送った内容がGoogleの製品改善に使われたり、人に読まれたりすることがあるよ。大事なことは話さないでね。それと、おしゃべりから長く覚えておきたいことをメモするよ。メモはこのパソコンにだけ残って、チャットのたびにGoogleにも送られるんだ（「ペットの記憶」で見たり、直したり、オフにしたりできるよ）。",
    keyNote: "キーはこのパソコンにだけ残って、Googleにだけ送られるよ。ヒント：わたし専用のキーを作ると、あとで取り消しやすいよ。",
    back: "戻る",
    brainLabel: "脳みそ",
    brainOn: "つながってる",
    brainOff: "まだなし",
    getBrain: "脳みそをもらう",
    replaceKey: "キーを入れ替える",
    removeKey: "キーを削除",
    sure: "本当に？",
    removed: "キーを削除したよ。また少ない言葉に戻るね。",
    thinking: "…",
    callBusy: ["ちょっと待ってね、いまは出てこられないみたい。", "もう少ししてからもう一度呼んでね。"],
    pawsOffline: ["AIがないので、あいさつしかできません。質問は丁重に受け取りました。", "AIがオフなので答えられません。ここできちんと座っています。"],
    pawsErr: {
      network: "いまインターネットにつながらないので、これには答えられません。",
      invalid_key: "AIのキーが使えなくなっています。設定の「脳みそ」で確認してください。",
      region: "このAIサービスは、まだあなたの地域では使えません。",
      other: "今回は答えられませんでした。少し時間をおいて、もう一度ためしてください。",
    },
    capHit: [
      "今日はいっぱい話したよ。続きは明日にしようね。",
      "今日の声はもう出ないよ。明日また会いに来てくれる？",
      "話しすぎてへとへと。かわりになでてね、おしゃべりは明日。",
      "しーっ、言葉を休ませてるの。明日ね、約束。",
    ],
    slowHint: "いまGoogleが遅いみたい。まだがんばってるよ、1〜2分かかるかも。",
    copyStats: "統計をコピー",
    statsCopied: "コピーしたよ",
    statsHint: "自動では何も送らないよ。共有したいときは、コピーして開発者に貼りつけてね。",
    nameAsk: "ねえ、わたしまだ名前がないんだ。つけてくれる？",
    callMeAsk: "なんて呼んだらいい？",
    nameHolder: "わたしの名前…",
    callMeHolder: "あなたの名前かニックネーム…",
    nameOk: "保存",
    nameSkip: "いまはいいや",
    sectionMemory: "ペットの記憶",
    memIntro: "ペットがあなたについて知っていることは、すべてここにあって、このパソコンの中だけにあるよ。どこにも送られないよ。",
    memLearn: "習慣を覚える（いつ来るか、どのくらいさわるか）",
    memCallMe: "わたしの呼び方",
    shortcutsTitle: "ショートカット",
    shortcutsIntro: "Streakboomの実行中、どのプログラムからでもチャットボックスを開けるショートカットを1つ設定できます。最初は何も設定されていません。ボタンを押してからキーを押してください（Escで取り消し）。「ショートカットを解除」で消せます。Streakboomが知るのはこの組み合わせが押されたことだけで、ほかのキーは一切見ません。",
    shortcutInvite: "Pawsをチャットに呼ぶには「Pawsを呼んで」と入力するか、トレイメニューの「Pawsを呼ぶ」を選んでね。チャットボックスでは、@PawsでPawsだけに話しかけられるよ。",
    shortcutBox: "チャットボックスを開く",
    shortcutPress: "キーを押してください…",
    shortcutReset: "ショートカットを解除",
    shortcutNone: "未設定",
    shortcutInBox: "チャットボックス内：Enterで送信、Shift+Enterで改行、Escで入力欄を消し、もう一度で閉じる、↑で直前のメッセージ、名前や@名前で1匹だけに話しかけ（なければ外にいる子みんなに届く）、/でコマンド一覧。",
    shortcutNeeds: "Ctrl、Alt、Winのいずれかを押しながら、英字・数字・F1〜F12・Spaceを押してください。",
    shortcutNotActive: "は無効です",
    memNone: "（未設定）",
    memSave: "保存",
    memDays: "一緒にいた日数",
    memUsual: "いつもの時間帯",
    memParts: { morning: "朝", afternoon: "昼", evening: "夕方", night: "夜" },
    memTouches: "つつく・なでる回数 / おしゃべり",
    memMarks: "二人の記念日",
    memMarkNames: { "days.7": "一緒に一週間", "days.30": "30日", "days.100": "100日", "touch.100": "さわった回数100", "touch.500": "さわった回数500", "chat.1": "はじめてのおしゃべり", "chat.25": "おしゃべり25回" },
    memForgetHabits: "習慣と回数を忘れる",
    memForgetAll: "ぜんぶ忘れる",
    memForgetNote: "習慣を忘れても名前は残るよ。ぜんぶ忘れると、名前も消えるよ。",
    memEmpty: "まだ何もないよ。",
    providers: {
      gemini: {
        name: "Gemini（Google）",
        company: "Google",
        tag: "無料枠あり",
        step1: "Google AI Studio を開いてログインしてね。",
        step2: "「Create API key」を押してね。",
        step3: "キーをコピーして、下に貼りつけてね。",
        open: "Google AI Studio を開く",
        age: "18歳以上です（Googleの条件）",
        cost: "無料枠があるよ。始めるのにカードはいらないよ。",
        dataNote: "無料キーだと、送った内容がGoogleの製品改善に使われたり、人に読まれたりすることがあるよ。大事なことは話さないでね。それと、おしゃべりから長く覚えておきたいことをメモするよ。メモはこのパソコンにだけ残って、チャットのたびにGoogleにも送られるんだ（「記憶」で見たり、直したり、オフにしたりできるよ）。",
        keyNote: "キーはこのパソコンにだけ残って、Googleにだけ送られるよ。ヒント：わたし専用のキーを作ると、あとで取り消しやすいよ。",
      },
      claude: {
        name: "Claude（Anthropic）",
        company: "Anthropic",
        tag: "有料",
        step1: "Anthropic Console を開いてログインしてね。",
        step2: "アカウントにクレジットを入れてから、APIキーを作ってね。",
        step3: "キーをコピーして、下に貼りつけてね。",
        open: "Anthropic Console を開く",
        age: "18歳以上です（Anthropicの条件）",
        cost: "有料だよ。Anthropicが使った分だけ請求して、アカウントにクレジットが必要なんだ。ClaudeのProやTeamの契約にはAPIは入ってないよ。返事は短くして、1日の使いすぎにも上限をつけてるよ（チャット60回、Pawsが来た日は120回、自分から話すのは6回）。ヒント：Consoleで月の上限額を低めにしておいてね。",
        dataNote: "送った内容は返事のためにAnthropicに届くよ。APIデータの扱いはAnthropicの利用規約を見てね。大事なことは話さないでね。それと、おしゃべりから長く覚えておきたいことをメモするよ。メモはこのパソコンにだけ残って、チャットのたびにAnthropicにも送られるんだ（「記憶」で見たり、直したり、オフにしたりできるよ）。",
        keyNote: "キーはこのパソコンにだけ残って、Anthropicにだけ送られるよ。ヒント：わたし専用のキーを作ると、あとで取り消しやすいよ。",
      },
      openai: {
        name: "OpenAI（ChatGPT API）",
        company: "OpenAI",
        tag: "有料",
        step1: "OpenAI Platform を開いてログインしてね。",
        step2: "クレジットか支払い方法を追加してから、APIキーを作ってね。",
        step3: "キーをコピーして、下に貼りつけてね。",
        open: "OpenAI Platform を開く",
        age: "18歳以上です（OpenAIの条件）",
        cost: "有料だよ。OpenAIが使った分だけ請求するんだ。ChatGPT Plusの契約にはAPIは入ってないよ。返事は短くして、1日の使いすぎにも上限をつけてるよ（チャット60回、Pawsが来た日は120回、自分から話すのは6回）。ヒント：プラットフォームの支払い設定で月の上限額を低めにしておいてね。",
        dataNote: "送った内容は返事のためにOpenAIに届くよ。APIデータの扱いはOpenAIの利用規約を見てね。大事なことは話さないでね。それと、おしゃべりから長く覚えておきたいことをメモするよ。メモはこのパソコンにだけ残って、チャットのたびにOpenAIにも送られるんだ（「記憶」で見たり、直したり、オフにしたりできるよ）。",
        keyNote: "キーはこのパソコンにだけ残って、OpenAIにだけ送られるよ。ヒント：わたし専用のキーを作ると、あとで取り消しやすいよ。",
      },
    },
    brainSaved: "キー保存済み・未使用",
    brainInUse: "使用中",
    useBrain: "この脳みそを使う",
    brainPick: "脳みそ",
    activateNow: "つないだらすぐこの脳みそを使う",
    activeLine: "返事に使っているもの：{name} · {model}",
    usageToday: "今日：チャット {chat} / {chatCap} 回、自分から話した {proactive} / {proactiveCap} 回",
    personaTitle: "Peakに伝えていること",
    personaLead: "脳みそをつないでいると、返事のたびに、Peakがどんな子かを伝えるこのメモから始まります。いまの設定に合わせた、そのままの文章です。使う言葉に関係なく英語で書かれていて、返事の言葉は「言語」の行で決まります。",
    personaNote: "あなたがPeakに話したことは「記憶」のページにあり、自分から始めたチャットでは、この文章のあとに付け足されます。ロックされた部分は、Peakを安全に保ち、アプリが気持ちを表せるようにします。",
    personaShow: "内容を見る",
    personaHide: "内容をかくす",
    personaLocked: "ロック",
    personaVoice: "性格",
    personaLanguage: "言語",
    personaCore: "安全",
    personaVoiceJa: "日本語の話し方",
    personaTone: "口調",
    personaMood: "気持ちのタグ",
    personaCloseness: "なかよし度",
    remarksLabel: "反応のあとにひとこと足す",
    remarksNote: "落ちたときなどの反応のあとに、つないだ脳みそがPeakの短いひとことを書くことがあります。送るのはできごとの名前と、気持ちを表す5つの数字だけで、ウィンドウや画面のことは送りません。自分から話す回数の1日の上限に含まれます。",
    groundMapLabel: "動く前に、窓の場所を見てもらう",
    groundMapNote: "動く直前に、Peakは画面を16×9のマスに分け、各マスが何もないデスクトップか、タスクバーか、窓かをおおまかに調べることがあります。メモリの中だけに置かれ、保存も送信もされず、タイトルや名前や中身は含みません。初期設定ではオンです。Peakが飛び乗って座れる窓の上の縁を探すためだけに使います。",
    screenPictureLabel: "画面の小さなグレーの絵をPeakに見てもらい、見ているものをさえぎらないようにする",
    screenPictureNote: "初期設定ではオフです。オンにすると、起きている間、約10秒ごとにPeakがWindowsに画面のグレーの絵（横192マス、縦は最大216マス、16:9なら108マス）を頼みます。絵は小さいですが、とくに大きな文字や拡大した文字は読めることがあります。Peakは文字を認識せず、どのマスが空いているかと、明るさが急に変わる場所だけを見ます。体が見ているものの大部分をさえぎるとき、「どいて」と頼まれたとき、うとうとする前に、空いた場所へ歩く・跳ぶために使います。絵は一瞬だけメモリにあり、保存も記録も送信もされず、Peak自身の窓は絵から除かれます。画面には何も描かれません。いつでもオフにできます。",
    screenPictureMacNote: "Macでは、macOS 14以降と「画面収録」の許可が必要です。macOSはこれをオンにしたときに一度だけ許可を求め、Streakboomが画面を収録できることを表示します。Peakが使うのは上に書いた小さなグレーの絵だけです。",
    screenPictureMacAsked: "macOSが「画面収録」の許可を求めました。システム設定の「プライバシーとセキュリティ」→「画面収録」でStreakboomを許可してから、もう一度オンにしてください（macOSがStreakboomの再起動を求めることがあります）。",
    screenPictureMacNo: "オフにしました：Streakboomには「画面収録」の許可がありません。システム設定の「プライバシーとセキュリティ」→「画面収録」で許可してから、もう一度オンにできます。",
    pgGeneral: "一般",
    pgPersonality: "性格",
    pgBrain: "脳みそ",
    pgMemory: "記憶",
    pgPrivacy: "プライバシー",
    pgAbout: "アプリ情報",
    sectionPersonality: "性格",
    updatesLabel: "アップデート",
    updatesAuto: "自動でインストール",
    updatesAsk: "先に聞く",
    updModeOff: "確認しない",
    updatesNoteAuto: "新しいバージョンが出て、忙しくないときに、ペットが自分でインストールして再起動するよ。",
    updatesNoteAsk: "新しいバージョンが出たら教えるよ。インストールは、いいよと言ったときだけだよ。",
    updatesNoteOff: "自動では確認しないよ。「アプリ情報」から手動で確認できるよ。",
    updatingNow: "新しいバージョン（{v}）が出たよ。いまアップデート中、すぐ戻るね。",
    tourSteps: [
      "やあ！わたしはデスクトップペットだよ。好きなところにドラッグしてね。ずっと画面の中にいるからね。（Streakboomは大人、18歳以上向けだよ。）",
      "クリックするとつつかれるよ。ダブルクリックするとおしゃべりの吹き出しが開くよ。",
      "マウスでわたしの頭やおなかを左右になでてみて。どちらか片方はわなかもしれないよ。",
      "ちゃんと話してほしい？設定（トレイのアイコンから）で、自分のGeminiキーを入れてね。なくても動くよ、言葉は少ないけど。",
    ],
    tourNext: "次へ",
    tourDone: "わかった",
    tourSkip: "スキップ",
    tourReplay: "ツアーをもう一度見る",
    autostart: "Windowsにログインしたら起動する",
    autostartNote: "パソコンをつけるたびに、ペットが自分で出てくるよ。いつでもここでオフにできるよ。",
    autostartMove: "Streakboomを「アプリケーション」フォルダに移して、そこから開くとオンにできるよ。",
    startupAsk: "パソコンと一緒に起きてもいい？そうすれば、座ったときにもう待ってるよ。",
    startupYes: "うん、Windowsと一緒に起動",
    startupLater: "いまはいいや",
    startupOn: "わかった。ログインしたらここで待ってるね。設定からいつでも変えられるよ。",
    memAi: "おしゃべりで話したことを覚える",
    memAiNote: "最初からオンだよ。チャットを始めるたびに、このメモと、覚えてほしいと頼んだ日が、メッセージと一緒に{company}に送られて、ペットが使えるようになるよ。それと、短い追加リクエストで、チャットから新しいメモを選ぶんだ。オフにすると両方止まるよ。",
    memFacts: "おしゃべりからメモしたこと",
    memFactsNone: "まだメモはないよ。ここで直したり消したりできるよ。",
    memKept: "Peakが覚えている日（チャットで教えてくれた日）",
    memSeat: "Peakの定位置（立っている場所で「ここが定位置」と言うと覚えて、「席に戻って」で戻るよ）",
    memSeatDefault: "まだ教えてないよ：床の右はしだよ。",
    memSeatTaught: "教えてもらった場所：床の左から{pct}%のところ。",
    memForgetSeat: "初期の場所に戻す",
    memKeptNone: "まだ日付はないよ。チャットで教えてね。例：母の誕生日は3月12日、覚えておいて。",
    memForgetKept: "これらの日を忘れる",
    memForgetFacts: "メモしたことを忘れる",
    memNotice: "教えてもらったことをメモしたよ。設定の「ペットの記憶」にあって、直したり消したりできるし、おしゃべりのときに{company}にも送られるよ。そこでオフにもできるよ。",
    sectionAbout: "アプリ情報",
    openWebsite: "ウェブサイトを開く（streakboom.com）",
    trayShow: "表示 / 非表示",
    traySettings: "設定…",
    trayQuiet: "静かモード",
    trayQuit: "終了",
    trayInvitePaws: "Pawsを呼ぶ", // no native reader has checked the Japanese (C4's copy)
    traySendPawsHome: "Pawsを見送る",
    pawsAccept: ["いいよ。ちょっと詰めてあげる。", "うん。ここは広いし、分けてあげる。", "呼んだよ。もうすぐトコトコ来る。"],
    pawsRowIn: "Pawsが来たよ",
    pawsFirst: ["こんにちは。Peakのとなりに立たせてね。", "来たよ。すみっこで気をつけしてるね。", "Paws、到着。ここに立ってもいい？"],
    pawsAlready: ["もういるよ。わたしのすぐとなり。", "Pawsならそこにいるよ。"],
    pawsNotIn: "Pawsはいないよ。",
    pawsRowOut: "Pawsが帰ったよ",
    pawsBye: ["わたしの番はおしまい。またね、Peakも。", "そろそろ帰るね。後ろ向きで出ていくね。"],
    pawsInviteFailed: "今はPawsを呼べないよ。",
    pawsIntro: "わたしには犬がいる。名前はPaws。呼ばれたときだけ遊びに来るよ。",
    pawsIntroHint: "「Pawsを呼んで」と入力するか、トレイメニューの「Pawsを呼ぶ」を選んでね。",
    helpTitle: "いますぐ助けが必要なとき",
    helpText: "Peakは小さなプログラムで、危機のときの助けにはなれません。危険を感じているとき、自分を傷つけたい気持ちがあるときは、いますぐお住まいの地域の緊急番号か、信頼できる人に連絡してください。国ごとの相談窓口の一覧：findahelpline.com",
    brainAdult: "脳のプロバイダーの利用規約では、キーの持ち主が成人（18歳以上）であることが必要です。",
    versionLabel: "バージョン",
    previewTag: "プレビュー版",
    checkUpdates: "アップデートを確認",
    checkingUpdates: "確認中…",
    upToDate: "最新のバージョンだよ。",
    updateAvailable: "新しいバージョンがあるよ：{v}",
    updateAvailablePreview: "新しいテスト版があるよ：{v}",
    updateAvailableSwitch: "新しい正式版があるよ：{v}。今はテスト版を使っているので、入れると正式版に戻るよ。",
    testBuildsLink: "テスト版...",
    testBuildsWarn: "テスト版は、新しいものをいち早く試したい人向けだよ。まだ不具合があるかもしれないし、版ごとに変わることもあるよ。正式版に戻したいときは、ウェブサイトから入れ直してね。続ける？",
    testBuildsGo: "テスト版を見る",
    testBuildsCancel: "やめる",
    testBuildsNone: "今は、新しいテスト版はないよ。",
    updatesNoteAutoPreview: "テスト版では、勝手にインストールせず、先に聞くよ。",
    updateNow: "いまアップデート",
    updating: "アップデートをダウンロード中…自分で再起動するよ。",
    updateFailed: "アップデートがうまくいかなかったよ。あとでもう一度ためしてね。",
    updatesOff: "このビルドではアップデートは設定されていないよ。",
    updateText: "新しいバージョンのわたし（{v}）があるよ。いまアップデートする？再起動するね。",
    updateYes: "アップデート",
    updateLater: "あとで",
    slowChat: "いまGoogleが遅いみたい。まだ考え中…",
    sectionGeneral: "一般",
    sectionBrain: "脳みそ（AI）",
    sectionPrivacy: "プライバシー",
    consentText: "わたしをもっと良くするために、アプリのどの操作がよく使われるかと、1日にだいたい何回なでたり、つついたり、おしゃべりしたりするかを数えてもいい？",
    consentNote:
      "数えるのは「メニューを開いた」のような操作の名前と、「なでた回数3回」のような1日の数字だけ。おしゃべりの中身も、キーも、個人的なことも絶対に見ないし、どこにも送らないよ。最初はオフで、設定でいつでも変えられるよ。",
    dailyConsentText: "操作の数はもう数えていいって言ってくれたよね。1日の数字（なでた回数、おなかをなでた回数、つついた回数、メッセージ、分数）も数えていい？数だけで、書いた中身は見ないよ。",
    dailyLabel: "1日の活動の回数",
    dailyNote: "1日ごとの数：なでた回数、おなかをなでた回数、つついた回数、送ったメッセージ、わたしが話してあなたが反応した回数、アプリが動いた分数、静かモードをオンにした回数。文字は一切なし。オフにすると消えるよ。",
    consentYes: "うん、数えて",
    consentNo: "やめておく",
    statsLabel: "利用統計",
    statsQueued: "{n}件の操作がこのパソコンに記録されてるよ。まだどこにも送ってないよ。",
    on: "オン",
    off: "オフ",
    details: "詳細",
    haveKey: "キーを持ってる",
    modelLabel: "モデル",
    modelAuto: "自動（おすすめ）",
    modelNow: "使用中",
    modelHint: "「lite」のモデルがいちばん速いよ。いちばん新しい大きなモデルは混んでることが多いんだ。",
    copy: "エラーをコピー",
    copied: "コピーしたよ",
    err: {
      invalid_key: "うーん、そのキーは使えないみたい。もう一度コピーしてみる？",
      rate_limit: "ちょっと疲れちゃった。1分したらまたおしゃべりしよう。",
      network: "いまインターネットにつながらないよ。",
      region: "Googleによると、わたしの脳みそはまだあなたの地域では使えないんだって。",
      blocked: "それは声に出して言えないや。",
      empty: "一瞬、言葉をなくしちゃった。もう一度いい？",
      server: "Google側がちょっと調子悪いみたい。またすぐためしてね。",
      model: "脳みそのモデルが引っ越したみたい。あとでもう一度ためしてね。",
      storage: "このパソコンにキーを安全に保存できなかったよ。",
      billing: "そのアカウントにはもうクレジットがないよ。提供元のサイトでクレジットを追加して、もう一度ためしてね。",
      unknown: "なんだか変なことが起きたよ。もう一度ためしてみる？",
    },
  },
};
