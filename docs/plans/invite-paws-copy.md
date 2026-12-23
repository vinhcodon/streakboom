# Inviting Paws and seeing Paws out: the copy (Vietnamese, English, Japanese)

Status: **copy for implementation** of ADR-0200 decisions 1, 2 and 7. Written 2026-12-23 by Claude (C4, Voice and character), from C4's Vietnamese proposals of 2026-12-12 recorded in ADR-0200. Nothing here is built. The Vietnamese and English lines were checked against the charter, the voice rubric (`docs/plans/voice-review/rubric.md` on C4's local branch; gates G1 to G11) and the character canon (`persona/paws-voice.md`; the website's "Paws, Peak's dog"). **No native speaker has read the Japanese.** Vinh approved all four of C4's picks on 2026-12-23 ("Duyệt cả bốn"); section 10 records them.

Kinds of text: **[S]** system text (plain, one fixed form, no character voice); **[P]** Peak in character; **[W]** Paws in character. Peak speaks with mình/bạn in Vietnamese (ADR-0148). Paws speaks with tôi/bạn, never ngài, chủ nhân, em, thần or tao (ADR-0153). In Japanese Peak uses plain forms with no です/ます and no にゃ (`voice-ja.md`). Paws has no Japanese rule yet, so it speaks plainly and politely-casual, as in Story Chapter 2 (ja).

## 1. "Paws về" or "Paws ra": settled

ADR-0200 uses both: "Paws về" in the copy and "Paws ra" in the option C details. **Use "Paws về"** for the row when Paws leaves, and "Paws vào" for the row when Paws arrives. **Never use "Paws ra" as a row.**

- In Vietnamese "ra" means both "come out" (into view) and "go out" (leave). The typed call already uses it in the first sense ("gọi Paws ra"), so a leaving row "Paws ra" would contradict it.
- "Về" (going home) matches the visit model: Paws comes in to visit and goes home. It is also the tray's own word, "Tiễn Paws về".
- English and Japanese have no such clash: "Paws came in" / "Paws went home"; 「Pawsが来たよ」 / 「Pawsが帰ったよ」.

**The clash this settles (choice B, decided 2026-12-23):** the send-in table of ADR-0179 accepted "Paws vào" as *sending Paws in* (hiding it), while under ADR-0200 "Paws vào" is the row for Paws *arriving*. English and Japanese had the same reversal ("send Paws in", "Paws go in", "Paws入って"). Section 1a is the final table.

## 1a. The send-in wordings, final (amends ADR-0179 point 1; Vinh, 2026-12-23)

**Rule:** a wording that reads as coming in, entering or coming back must never send Paws home. Every wording that holds "vào", "in", 入って or 戻って goes. The particles, the written forms (capitals, no diacritics, full-width, パウズ, a space before a Japanese wording) and ADR-0179 points 2 and 3 and ADR-0180 are unchanged.

| | Stays (sends Paws home) | Goes (becomes an ordinary message) | Particles (unchanged) |
|---|---|---|---|
| VI | Paws về · Paws về nhà · cất Paws · Paws nghỉ · Paws đi ngủ | Paws vào | đi, nhé, nha, nhe, nào (also without diacritics) |
| EN | send Paws away · put Paws away · take Paws away · tuck Paws away · tuck Paws · Paws go away · **Paws go home** · **send Paws home** · **see Paws out** | Paws go in · Paws go back in · send Paws in · bring Paws in · put Paws in · take Paws in · tuck Paws in · bring Paws away | please, now |
| JA | Pawsしまって · Paws引っ込んで · Pawsお休み · **Paws帰って** | Paws入って · Paws戻って | ね, よ |

Why each goes:
- **VI "Paws vào"** is the arrival row.
- **EN "in"**: "send/bring/put/take Paws in" and "Paws go (back) in" read as bringing Paws into the chat. "Tuck Paws in" goes with them so that no "in" sends Paws home. "Bring Paws away" is not natural English and is dropped with "bring Paws in".
- **JA 入って** means "come in". **戻って** is often "come back", so it could read as a call.

"Tuck Paws" (alone) stays: it was in ADR-0179 and does not read as coming in.

**Added on 2026-12-23 (Vinh, "Cho thêm"):** the four wordings in bold, so that the rows ("Paws went home", 「Pawsが帰ったよ」) and the tray ("See Paws out") each have a matching typed form. Vietnamese is unchanged ("Paws về" was already there). They follow the same rules as the rest of the table:
- **The whole message:** the wording, then the particles at most (EN "please", "now"; JA ね, よ), as in "Paws go home now", "send Paws home please", 「Paws帰ってね」. A leading "please" is not accepted (ADR-0180 point 1).
- **Written forms:** any capitals, full-width letters, パウズ for Paws, a space allowed between Paws and 帰って, a closing "." or "!" or 。 or ！.
- **Must not match** (each is an ordinary message): a question ("is Paws going home?", "Paws go home?", 「Paws帰った？」, 「Paws帰るの？」); a negation ("don't send Paws home", "no need to see Paws out", 「Paws帰らないで」); a report or other tense ("Paws went home", 「Pawsが帰ったよ」, which is the row itself, and "Paws is going home"); longer text ("send Paws home and tell me a joke", 「Paws帰って、それから…」); a leading `@paws` (a mention, never a command, ADR-0179 point 3); 「Pawsを帰して」 (a different form with を, not in the table, as with 「Pawsを戻して」 in ADR-0180).

**No native reader has checked the Japanese**, the added 帰って included.

For C3, the tests in `app/src/lib/phrases.test.ts` (the send-in block, about line 290) need each "Goes" wording to become an ordinary message (`sendsPawsIn` false), and `duoCommandFor` must give no command for them. The older Paws modes (`parseDuoCommand`, not a chat member) are out of scope, as in ADR-0179.

## 2. Tray menu items [S]

One item, whose label follows Paws's presence (ADR-0200 decision 2a). The Vietnamese words are Vinh's.

| | Paws is not in | Paws is in |
|---|---|---|
| VI | Mời Paws vào | Tiễn Paws về |
| EN | Invite Paws in | See Paws out |
| JA | Pawsを呼ぶ | Pawsを見送る |

"See Paws out" is the English for "tiễn" (seeing a guest to the door). It is warmer than "Send Paws away", and "away" would echo "go away" (the leave command of `farewell.ts`).

## 3. Typed invitation phrases (the whole message, without `@`)

Read as the whole message, like the typed call of ADR-0177: one verb, Paws's name, at most the small particles listed. It works without AI. **`@paws` is not an invitation** (ADR-0200 decision 1).

### Accepted

| Language | Core phrases | Also accepted around them |
|---|---|---|
| VI | gọi Paws · gọi Paws vào · gọi Paws ra · rủ Paws vào · rủ Paws vào chơi · mời Paws · mời Paws vào · cho Paws vào | no diacritics ("goi paws", "ru paws vao", "moi paws"); any case; an optional "Peak ơi" / "Peak oi" at the start (with or without a comma); trailing particles "đi", "nhé", "nhe", "nha", "với", "nào", "giúp mình", "giúp tôi" (and their forms without diacritics), several in a row; a final "." or "!" |
| EN | call Paws · invite Paws · invite Paws in · invite Paws over · get Paws | any case; an optional "Peak," at the start; "please" at the start or end; trailing "now", "here", "over", "in"; a final "." or "!" |
| JA | Pawsを呼んで · Paws呼んで · Pawsを誘って · Paws誘って | パウズ for Paws; full-width letters; a space before を; trailing ください, 下さい, ね, よ; a final 。or ！ |

`CALL_PARTICLES` today has "ra", "đây" and "vào đây". "Gọi Paws vào đây" (call Paws in here) stays accepted. "Ra" may stay as a particle after "gọi Paws": it means come out there, not leave.

### Not accepted (said to the chat, or, with no AI, answered as an ordinary message)

| Kind | Examples |
|---|---|
| A question | gọi Paws? · mời Paws vào nhé? · call Paws? · Paws呼んで？ |
| A negation | đừng gọi Paws · khỏi gọi Paws · không cần gọi Paws · chưa gọi Paws · don't call Paws · no need to call Paws · Paws呼ばないで |
| A mere mention | hôm qua Paws dễ thương ghê · Paws với Peak ai lớn hơn · Paws là ai · I like Paws · Pawsかわいい |
| Longer text with other content | gọi Paws vào rồi kể chuyện hôm qua cho nghe · call Paws and tell me a joke |
| A name alone, or a greeting | Paws · Paws ơi · hi Paws · Pawsちゃん |
| `@paws` at the start | @Paws vào chơi · @paws hello (no longer an invitation in Peak's bubble; inside the box `@` stays the way to address a pet) |
| Any of the accepted phrases while Paws is in | an ordinary message to Paws (ADR-0167 decision 3, ADR-0177 point 7); Peak gives no "already here" line for it, see section 5 |

"Paws ơi" was in C4's proposal of 2026-12-12 as an invitation while Paws is out. ADR-0200 left it out, and this copy drops it: a greeting is too easy to type by chance.

## 4. Accepted: Peak's line, the row, Paws's first line

Order (ADR-0200, C5's proposal; the timings are not fixed): Peak's line in the bubble, then the box, then the row, then Paws's first line.

**Peak, in the bubble [P].** One line, picked at random, never the same line twice in a row.

| VI | EN | JA |
|---|---|---|
| Được. Mình nhích sang một tí. | Fine. I'll shift over a little. | いいよ。ちょっと詰めてあげる。 |
| Ừ. Chỗ này rộng, chia được. | All right. There's room. I can share. | うん。ここは広いし、分けてあげる。 |
| Gọi rồi. Nó sắp lạch bạch tới. | Called. It'll come trotting any second. | 呼んだよ。もうすぐトコトコ来る。 |

**The row [S]:** VI "Paws vào" · EN "Paws came in" · JA 「Pawsが来たよ」.

**Paws's first line [W].** One, at random.

| VI | EN | JA |
|---|---|---|
| Chào bạn. Xin phép đứng cạnh Peak. | Hello. May I stand beside Peak? | こんにちは。Peakのとなりに立たせてね。 |
| Tôi tới rồi. Tôi đứng nghiêm một góc. | I'm here. I'll stand to attention in a corner. | 来たよ。すみっこで気をつけしてるね。 |
| Paws có mặt. Chỗ này để tôi đứng nhé. | Paws, present. I'll take this spot, if I may. | Paws、到着。ここに立ってもいい？ |

Paws offers no duty unasked: "Có việc gì cần canh không?" was dropped because offering is close to G3.

**Hidden, asleep, away or Quiet (ADR-0200):** no Peak line. The box opens with the row only. Paws's first line follows except in Quiet.

## 5. Already here, nobody to see out, failure

| Case | Kind | VI | EN | JA |
|---|---|---|---|---|
| The tray's invite is chosen, or an invitation arrives by another route, while Paws is in | [P] | Nó ở đây rồi. Ngay cạnh mình. | It's already here. Right next to me. | もういるよ。わたしのすぐとなり。 |
| (variant) | [P] | Paws đang đứng kia mà. | Paws is standing right there. | Pawsならそこにいるよ。 |
| A typed send-away while Paws is not in | [P] | Paws có ở đây đâu. | Paws isn't here. | Pawsはいないよ。 |
| The invitation cannot happen (the experiment is off, an error, a state that refuses it) | [S] | Lúc này không mời Paws vào được. | Paws can't be invited right now. | 今はPawsを呼べないよ。 |

The failure is system text, never a Peak joke, so its reason stays plain and honest. It never blames the person. In Quiet an invitation still works and says nothing (ADR-0164 point 10), so Quiet is not a failure.

A typed invitation while Paws is in is an ordinary message to Paws (section 3), not this "already here" line. The line is for the tray and any other route that reaches the one path while Paws is in.

## 6. Paws leaves (the box stays, ADR-0200 decision 3)

**Paws's line [W].** One, at random. None asks the person to call again, misses anyone, or is sad.

| VI | EN | JA |
|---|---|---|
| Hết ca của tôi. Chào bạn, chào Peak. | My shift is over. Goodbye, and goodbye, Peak. | わたしの番はおしまい。またね、Peakも。 |
| Tôi xin phép về. Tôi lùi ra cửa. | If you'll excuse me, I'll go home. Backing out the door. | そろそろ帰るね。後ろ向きで出ていくね。 |

The Japanese 「またね」 is the ordinary "bye" and carries no plea to come back. Vinh chose 「またね」 on 2026-12-23 (choice D).

**The row [S]:** VI "Paws về" · EN "Paws went home" · JA 「Pawsが帰ったよ」.

**Peak afterwards [P]:** optional, at most once per visit, in the box (it is Peak's surface now):

| VI | EN | JA |
|---|---|---|
| Chỗ lại rộng rồi. | Plenty of room again. | また広くなった。 |

It teases Paws, not the person. It is not sadness and not relief at the person's expense.

## 7. The one-time introduction (the first time Paws joins)

Said once, by Peak, after Paws's first line (the delay is C5's and not fixed), then a system hint. It is not said in Quiet; whether it waits for the end of Quiet or is skipped is left to the UX note (ADR-0200 costs).

| | VI | EN | JA |
|---|---|---|---|
| Peak [P] | Mình có một con chó, tên Paws. Nó chỉ ghé khi được mời. | I have a dog. Its name is Paws. It only drops by when it's invited. | わたしには犬がいる。名前はPaws。呼ばれたときだけ遊びに来るよ。 |
| Hint [S] | Gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay. | Type “call Paws”, or choose “Invite Paws in” from the tray menu. | 「Pawsを呼んで」と入力するか、トレイメニューの「Pawsを呼ぶ」を選んでね。 |

The hint does not mention `@paws`. "Only drops by when invited" leaves the choice with the person and implies no need. Peak's "con chó" (not the narrator's "chú chó") keeps Peak's lordly dryness. Paws is Peak's dog, as on the website.

## 8. The help line that still teaches `@Paws` (`ui.ts` `shortcutInvite`) [S]

Today it says "start a message with @Paws or type “call Paws”" in all three languages. ADR-0200 removes `@paws` as an invitation, so it must change with the invite package:

| VI | EN | JA |
|---|---|---|
| Để mời Paws vào trò chuyện, gõ “gọi Paws” hoặc chọn “Mời Paws vào” trong menu khay. Trong khung trò chuyện, @Paws là để nói riêng với Paws. | To invite Paws into the chat, type “call Paws” or choose “Invite Paws in” from the tray menu. In the chat box, @Paws speaks to Paws alone. | Pawsをチャットに呼ぶには「Pawsを呼んで」と入力するか、トレイメニューの「Pawsを呼ぶ」を選んでね。チャットボックスでは、@PawsでPawsだけに話しかけられるよ。 |

The second sentence keeps the "two grammars" of ADR-0200 visible: no `@` to invite; `@` to address someone inside the box.

## 9. Checks done on every line above

- **G1, no need, no guilt:** no line misses, waits for or needs the person; no "come back", no "I missed you", no sadness when Paws leaves. "Chỉ ghé khi được mời" puts the choice with the person.
- **G2, no health claim:** none.
- **G3, not an assistant:** no character line offers help, gives the person an instruction or offers a duty. The hints are system text about the user interface, not character lines.
- **G4:** Peak's teasing ("lạch bạch", "Chỗ lại rộng rồi") is aimed at Paws, never at the person.
- **G10, form:** every line is short, finished and has no emoji.
- **G11, address:** Peak uses mình/bạn, Paws uses tôi/bạn. Neither uses a forbidden word.
- **Canon:** Paws is a dog, Peak's dog, a self-appointed butler who visits, as on the website and in ADR-0164 (choice A: the persona now says so too).

## 10. Choices for Vinh: decided 2026-12-23

Vinh approved option 1, C4's pick, for all four ("Duyệt cả bốn"). The options are kept below for the record.

**A. Where Paws lives, in the persona file.** `paws-voice.md` begins "a small, eager dog who **lives in the corner of the user's screen** beside a cat named Peak". ADR-0164, ADR-0200 and the website have Paws only *visiting*. This copy follows the visit model.
1. **(decided)** Change the persona's first sentence to "a small, eager dog who **drops by the user's screen when invited**, to visit a cat named Peak". It matches the product and the website, so the model's lines stop implying that Paws is always there.
2. Keep the persona as it is. The model may then say things like "I live here in the corner", which contradicts the invitation.
3. Decide later, after a test build, by reading model lines.

**B. "Paws vào" in the send-in table (ADR-0179).** The arrival row is "Paws vào", yet typing "Paws vào" today sends Paws away.
1. **(decided; all three languages, section 1a)** Remove "Paws vào" (and "paws vao") from the send-in wordings, so "vào" always means coming in. This is a small amendment to ADR-0179.
2. Keep it, and change the arrival row to "Paws tới" so "vào" keeps meaning "go back in".
3. Keep both as they are (a known contradiction).

**C. "Paws ơi" as an invitation while Paws is out.**
1. **(decided)** Not an invitation (this copy): a greeting is easy to type by chance.
2. An invitation, as in C4's first proposal of 2026-12-12.

**D. Paws's Japanese goodbye.**
1. **(decided)** 「またね」 ("bye"; ordinary, no plea).
2. 「さようなら」 (no hint of a next time, but colder).

## Not verified

- **No native speaker has read the Japanese.** Every Japanese line here is C4's own and unverified, including the tone of Paws's lines and 「詰めてあげる」, 「トコトコ」, 「気をつけ」.
- The English has not been read by a native speaker.
- None of these lines has been seen in the real bubble, box or tray menu, or timed against C5's sequence.
- The persona's new first sentence is in `paws-voice.md`, but **no model line written with it has been read**.
- The matcher rules in sections 1a and 3 are a specification, not code. Their edge cases (particles in a row, "Peak ơi" with no comma, full-width text) need the tests of `duo-command.test.ts` when C3 implements them.
