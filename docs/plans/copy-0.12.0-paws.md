# Texts for 0.12.0 (Paws on for everyone): drafts

Status: **drafts** for ADR-0205 and ADR-0204. Written 2026-12-25 by Claude (C4, Voice and character). Section 1 is applied by C2 in `32c01b1`; the coordinator places sections 2 to 4 when the release is prepared. Re-read on 2026-12-25 against C2's final commit `f16b820` and corrected.

- Every statement in sections 2 and 3 was checked against the code of `claude/t4-integration` at `f16b820` (read only), not against the ADRs (first read at `34f49e9`).
- **The Japanese has not been read by a native speaker.** Nor has the English.
- No line makes a health claim, needs the person, or promises what is not built.

## 1. In-app lines (sent to C2; key names, old and new; applied in `32c01b1`)

### 1a. The daily cap, in the brain's cost text

Six strings: `providers.claude.cost` and `providers.openai.cost` in English, Vietnamese and Japanese. Only the bracket changes; the rest of each string stays as it is. Gemini's cost text has no cap and does not change.

| Language | Old (inside the string) | New |
|---|---|---|
| EN | (60 chats, 6 unprompted lines) | (60 chats, or 120 on a day Paws joins, and 6 unprompted lines) |
| VI | (60 lượt chat, 6 câu tự nói) | (60 lượt chat, hoặc 120 vào ngày có Paws ghé, và 6 câu tự nói) |
| JA | （チャット60回、自分から話すのは6回） | （チャット60回、Pawsが来た日は120回、自分から話すのは6回） |

"One counter for both" is left out of the bracket on purpose: the text is short, and "a day Paws joins" already says that the day's count is shared. The changelog says it in full (section 3).

### 1b. The shortcut (Settings, General, Shortcuts)

The card was shown only with the experiment. Under ADR-0205 it shows for everyone, and no shortcut is set until the person sets one.

| Key | Language | Old | New |
|---|---|---|---|
| `shortcutsIntro` | EN | One shortcut works from any program while Streakboom runs: it opens the chat box. Streakboom learns only that this combination was pressed, never any other key. Press the keys to change it; Esc cancels. | You can set one shortcut that opens the chat box from any program while Streakboom runs. None is set at first: click the button and press the keys (Esc cancels); “Remove the shortcut” clears it. Streakboom learns only that this combination was pressed, never any other key. |
| | VI | Một phím tắt hoạt động từ mọi chương trình khi Streakboom đang chạy: nó mở hộp chat. Streakboom chỉ biết tổ hợp này vừa được bấm, không biết phím nào khác. Nhấn tổ hợp mới để đổi; Esc để hủy. | Bạn có thể đặt một phím tắt để mở hộp chat từ mọi chương trình khi Streakboom đang chạy. Ban đầu chưa có phím nào: bấm vào nút rồi nhấn tổ hợp phím (Esc để hủy); “Bỏ phím tắt” để xóa. Streakboom chỉ biết tổ hợp này vừa được bấm, không biết phím nào khác. |
| | JA | Streakboomの実行中は、どのプログラムからでも使えるショートカットが1つあります。チャットボックスを開きます。Streakboomが知るのはこの組み合わせが押されたことだけで、ほかのキーは一切見ません。変えるにはキーを押してください。Escで取り消し。 | Streakboomの実行中、どのプログラムからでもチャットボックスを開けるショートカットを1つ設定できます。最初は何も設定されていません。ボタンを押してからキーを押してください（Escで取り消し）。「ショートカットを解除」で消せます。Streakboomが知るのはこの組み合わせが押されたことだけで、ほかのキーは一切見ません。 |
| `shortcutReset` | EN | Back to the defaults | Remove the shortcut |
| | VI | Về mặc định | Bỏ phím tắt |
| | JA | 初期設定に戻す | ショートカットを解除 |
| `shortcutNone` (new) | EN | (none) | Not set |
| | VI | | Chưa đặt |
| | JA | | 未設定 |

- `shortcutReset`: with no shortcut as the default, "back to the defaults" means removing it, so the button says that. This holds only if `duo_keys_reset` returns to no shortcut. If C2 keeps another default, keep the old words.
- `shortcutNone` is the label of the key button while nothing is set (today it shows `k.combo`, which would be empty).

### 1c. The help on inviting Paws (`shortcutInvite`)

**No change to the words.** They are already final: C4's copy section 8, which does not teach `@Paws` as an invitation. Only the code comment "shown with the experiment only" becomes untrue.

### 1d. Noted for C2, no new words

- `trayShow` ("Show / Hide", "Hiện / Ẩn", 「表示 / 非表示」) leaves the menu (ADR-0205 point 4). C2 kept the key: the menu still has it with `STREAKBOOM_DUO=0`.
- Outside `ui.ts`, "60 chat turns" also appears in `docs/features.md` line 9, `spec/03-naive-pet-design.md` and `spec/14-adaptive-peak.md`. These are for the coordinator, not for C2's strings.

### 1e. Paws says a failed request (added 2026-12-25; Vinh: it must be said in words)

When: Paws is in the chat, Peak is tucked away, the person wrote something, and the request failed. When Peak is out, Peak says it with its `err` lines, unchanged. The voice is that of `pawsOffline`: tôi/bạn in Vietnamese, short, earnest, a little formal; Japanese in です/ます, as `pawsOffline` is.

| Kind (`ErrKind`) | VI | EN | JA |
|---|---|---|---|
| 1. `network` | Tôi không kết nối được internet, nên câu này tôi chưa trả lời được. | I can't reach the internet right now, so I can't answer this one. | いまインターネットにつながらないので、これには答えられません。 |
| 2. `invalid_key` | Key AI không còn dùng được nữa. Bạn xem lại trong Cài đặt, mục Bộ não nhé. | The AI key no longer works. You can check it in Settings, under Brain. | AIのキーが使えなくなっています。設定の「脳みそ」で確認してください。 |
| 4. `region` (added on C2's question) | Dịch vụ AI này chưa dùng được ở khu vực của bạn. | This AI service isn't available in your region yet. | このAIサービスは、まだあなたの地域では使えません。 |
| 3. anything else | Lần này tôi không trả lời được. Bạn thử lại sau một lát nhé. | I couldn't answer this time. Please try again a little later. | 今回は答えられませんでした。少し時間をおいて、もう一度ためしてください。 |

- Each line says what is wrong and nothing else. None says that Paws will retry, blames the person, apologises at length, names a provider, or asks for a key in the chat. Line 2 sends the person to the place where keys are kept, using the page names in `ui.ts` (`traySettings`, `pgBrain`: Cài đặt / Bộ não, Settings / Brain, 設定 / 脳みそ).
- **How C2 mapped the rest (2026-12-25):** these lines are shown as Paws speaking (Paws's bubble and row). `region` uses line 4, because Peak's `err.region` names Google and says my brain, in Peak's voice. `billing` uses Peak's `err.billing`, which has no pronoun and no provider name. Everything else uses line 3. `storage` cannot happen on a chat request.
- **No native speaker has read the Japanese.**

## 2. `docs/privacy.md`: the new bullet (draft)

Insert after the bullet on chats and `memory.json`. Each sentence below says where in the code it was checked.

> - **Paws, a second character, only when you invite it (from 0.12.0).** Paws is a small dog that comes into the chat box when you choose Invite Paws in from the tray menu or type call Paws. Without a key it says a few scripted lines, and nothing is sent. With a key, each pet's reply in a visit is its own request to the brain you chose, with the key you set for Peak (the app has no place to give Paws a separate key). Paws's request holds its character text, your local time and date (as for Peak), a short note on who is in the room, the name you asked to be called (if you set one), and the last lines Paws heard in this visit (at most 8: your messages to it or to both, its own lines, and Peak's lines said to it). It never holds the facts Peak noted about you, the days you asked Peak to keep, or anything Peak notices around it. Peak's request in a visit is as in a chat with Peak alone (with the noted facts if that switch is on), plus the same note on who is in the room and Peak's lines from Paws; the days you asked to keep are not sent during a visit. The talk of a visit (its last 40 lines) is kept in memory only and is gone when Streakboom closes. On your computer, `duo.json` records which pets are out, and `memory.json` records whether Peak has already introduced Paws (yes or no). The day's chat count is shared by Peak and Paws: 60, or 120 on a day Paws has joined; for that, `pet.json` also keeps the date of the day Paws last joined. The duo's test notes (a log and a command file) belong to the test build only. Paws reads nothing on your computer: it has no senses of its own.

Where each statement was checked (`claude/t4-integration` at `f16b820`):

| Statement | Code |
|---|---|
| Separate requests, the same brain, Peak's key | `lib.rs` `brain_chat`, the `pet == "paws"` branch (around line 1359): `active(&state)` and `brain::load_key_for_paws`. That reads a Paws entry `<provider>-paws` first, but `brain_paws_store_key` is called from no page, so a person cannot store one. |
| Paws: character, time, situation, history; no notes, no kept days | the same branch: `persona_paws` + `with_clock` + `with_situation` and `history`. `known`, `kept_days` and `remind` are not used there. |
| The situation holds the pets' names, who is spoken to, the language and `callMe` | `lib/conversation.ts` `situation()`. The pet profiles it reads (name, species, note) are fixed files in the app (`lib/pets.ts` `loadProfiles`), not the person's data. |
| At most 8 lines heard | `lib/conversation.ts` `heard(room, pet, limit = 8)`, called by `Conversation` before each model call |
| Peak in a visit: noted facts, no kept days | `routes/+page.svelte` around line 2720: `known: pet === "peak" ? knownFor(mem, lang)`. No `keptDays` is passed in the group call. |
| The room in memory, 40 turns | `lib/conversation.ts` `KEEP = 40`. I found no code that writes the room to a file. |
| `duo.json`, `memory.pawsIntroduced` | `src-tauri/src/duo.rs` (the `duo.json` path); `lib/memory.ts` (`pawsIntroduced`) |
| The cap: 60, 120 on the day Paws joined, the date in `pet.json` | `lib/state.ts` `chatCap`, `AI_CHAT_DAILY_CAP_PAWS = 120`, the new field `ai.pawsDay` (saved with the rest of `pet.json`) |
| Test notes in the test build only | `src-tauri/src/duo.rs` `test_build`; ADR-0205 point 5. Proven by tests; **not seen in a build with a release identifier (V-255)**, so the bullet says "belong to", not that it was seen. |
| Without a key: scripted lines | `ui.ts` `pawsOffline` (a line without a brain, issue 17); `pawsHello` and `pawsHi` were removed by T6 after 0.12.0, because nothing said them since ADR-0200 |

**Changed on the re-read at `f16b820`:** the cap is built, so the bullet now names the date it keeps in `pet.json`, and the sentence on the test notes is added. Everything else held.

**One thing for Vinh to read himself:** "the name you asked to be called" goes to Paws too. It is the same name Peak already sends, but Paws is a second character receiving it.

## 3. CHANGELOG entry for 0.12.0 (draft; Paws only; no double quotes)

```markdown
## 0.12.0 (date)
- **Paws, Peak's dog, can come to visit.** Choose Invite Paws in from the tray menu, or type call Paws (gọi Paws, Pawsを呼んで) as a whole message. Paws joins the chat box beside Peak, talks with the brain and the key you already set for Peak, and goes home when you choose See Paws out or type Paws go home (Paws về). Without a key Paws says a few scripted lines. Peak introduces Paws once, the first time.
- When Paws goes home, the chat box stays until you close it.
- The daily chat limit is 60, or 120 on a day when Paws has joined; Peak and Paws share one count.
- The tray menu has no Show / Hide item any more. A click on the tray icon still shows or hides Peak while the chat box is closed; with the box open, the click closes the box first.
- You can set a shortcut that opens the chat box from any program (Settings, General, Shortcuts). None is set until you choose one.
- With Paws visiting, or the chat box open, Streakboom uses more memory: about 180 MB, with short peaks up to about 215 MB, back to Peak's usual range about a minute after the box is closed.
- During a visit, when the AI cannot be reached, Peak or Paws now tells you in words: no internet, a key that no longer works, or a problem to try again later.
- Not checked yet: Paws with real replies from a model (the tests used canned replies), any computer but one laptop, long sessions, and battery use. The Japanese is not read by a native speaker.
```

- The first line describes only what ADR-0200 and ADR-0205 built; the typed send-home phrases are in `SEND_HOME_WORDINGS` at `f16b820`. Peak's optional line after Paws leaves (the invite copy's section 6) is not in 0.12.0, and the entry does not mention it.
- The tray line was checked at `f16b820`: the menu with Paws is Paws's item, Settings, Quiet mode and Quit (`lib.rs` `build_tray`); a click on the icon goes to `duo::tray_single`, which routes the press (`press.rs` `route`, `duo.rs` `visit_open`): with the box closed and Paws out it shows or hides Peak; with the box open, with or without Paws, it shows or hides the box. Its code comment still cites ADR-0160 ("a click opens the chat"); the code itself no longer does that.
- The shortcut card shows on Settings, General whenever the duo is on (`settings/+page.svelte`, `duoOn && keys`). Nothing is promised beyond.
- No line says what changed for visits (the fade, the box): no Stable user has had a visit before.
- The memory line follows ADR-0204 point 2 and its sources. "About a minute" is ADR-0204's "at least 60 s after the last close, box destroyed (ADR-0203)".
- **For Vinh to read himself:** the "Not checked yet" line. Shipping straight to Stable with these unchecked is his choice, and the line says so openly.

## 4. The README lines on memory (from ADR-0204)

Two lines say "about 100 to 120 MB".

- **Line 34 (the stack):** "…about 100 to 120 MB across its processes, …" becomes "…about 100 to 120 MB across its processes with Peak alone (about 180 MB while Paws visits), …"
- **Line 67 (Light on your computer):** "About 100 to 120 MB of memory across its processes." becomes "About 100 to 120 MB of memory across its processes with Peak alone. While Paws visits, or the chat box is open, about 180 MB, with short peaks up to about 215 MB; it comes back to Peak's range after the box is closed. Measured on one laptop."

The README status line (line 89) and the tray wording are the coordinator's at release time.

## Not verified

- No text here has been seen in the app, the Settings card, the tray or the release page.
- The privacy draft follows the code at `f16b820`. If a later commit changes what is sent or saved, it must be read again.
- V-255: that the test notes stay off in a release build is shown by tests only, not seen.
- No native speaker has read the Japanese or the English.
