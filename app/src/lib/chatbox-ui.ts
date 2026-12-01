// The words of the chat box and of the Shortcuts card, in the language the person chose in Settings (Vietnamese, English, Japanese). The names Peak and
// Paws are never translated. The main page tells the box the language with every view.

import type { SlashItem } from "./chatbox.ts";

export type BoxLang = "vi" | "en" | "ja";

export interface BoxStrings {
  today: string;
  you: string;
  keepOpen: string;
  send: string;
  commands: string;
  everyoneNote: string; // beside @everyone in the list of mentions
  restingNote: string; // beside a pet that is in
  members: string; // #17: the label of the group indicator, for a screen reader ("In this chat")
  nextTo: string; // #17: before the names of who will hear the next message ("to")
  joined: string; // #17: "{name} joined", shown once when Paws joins
  waiting: string; // #19: under a message sent while an answer is in flight: it is handled after it
  say: string; // the placeholder of the field: one line, whoever is out (ADR-0147; who hears is shown by the pets on the screen)
  sayInvite: string; // ADR-0177: the placeholder while Paws is not in the group, the hint that Paws can be invited
  bothResting: string; // both pets are in: a message that is not a command is not sent
  noBrain: string;
  empty: string;
  emptyNoBrain: string;
  hintName: string; // the part before the command; the page adds /name and the closing part
  hintNameAfter: string;
  writing: string; // "{name} is writing"
  locale: string;
  slash: { outPaws: string; outPeak: string; inPaws: string; inPeak: string; pin: string; unpin: string; clear: string; callMe: string }; // callMe has {name}
}

export const BOX_UI: Record<BoxLang, BoxStrings> = {
  en: {
    today: "Today", you: "You", keepOpen: "Keep open", send: "Send", everyoneNote: "everyone who is out", restingNote: "comes out", members: "In this chat", nextTo: "to", joined: "{name} joined", waiting: "waiting", commands: "Commands",
    say: "Say something…", sayInvite: "Say something… or @Paws to invite Paws", bothResting: "Both are resting: type / to call one out",
    noBrain: "No brain connected: commands only",
    empty: "Say something to Peak or Paws.",
    emptyNoBrain: "No brain is connected. Commands such as “call Paws out” still work.",
    hintName: "Tell Peak and Paws what to call you: type", hintNameAfter: "and your name.",
    writing: "{name} is writing", locale: "en-GB",
    slash: { outPaws: "Call Paws out", outPeak: "Call Peak out", inPaws: "Send Paws in", inPeak: "Send Peak in", pin: "Keep the box open", unpin: "Let the box fade away", clear: "Clear this chat", callMe: "Call me {name}" },
  },
  vi: {
    today: "Hôm nay", you: "Bạn", keepOpen: "Giữ hộp luôn mở", send: "Gửi", everyoneNote: "tất cả đang ở ngoài", restingNote: "sẽ ra", members: "Trong cuộc trò chuyện", nextTo: "gửi tới", joined: "{name} đã vào nhóm", waiting: "đang chờ", commands: "Lệnh",
    say: "Nói gì đó đi…", sayInvite: "Nói gì đó đi… hoặc gõ @Paws để mời Paws", bothResting: "Cả hai đang nghỉ: gõ / để gọi ra",
    noBrain: "Chưa có bộ não: chỉ dùng được lệnh",
    empty: "Nói gì đó với Peak hoặc Paws đi.",
    emptyNoBrain: "Chưa có bộ não nào. Các lệnh như “gọi Paws ra” vẫn dùng được.",
    hintName: "Cho Peak và Paws biết nên gọi bạn là gì: gõ", hintNameAfter: "rồi tên của bạn.",
    writing: "{name} đang viết", locale: "vi-VN",
    slash: { outPaws: "Gọi Paws ra", outPeak: "Gọi Peak ra", inPaws: "Cho Paws vào", inPeak: "Cho Peak vào", pin: "Giữ hộp luôn mở", unpin: "Cho hộp tự mờ đi", clear: "Xóa cuộc trò chuyện này", callMe: "Hãy gọi tôi là {name}" },
  },
  ja: {
    today: "今日", you: "あなた", keepOpen: "開いたままにする", send: "送信", everyoneNote: "外にいる全員", restingNote: "出てくる", members: "このチャットにいる", nextTo: "宛先", joined: "{name}が参加しました", waiting: "待機中", commands: "コマンド",
    say: "なにか話しかけてね…", sayInvite: "なにか話しかけてね…@PawsでPawsも呼べるよ", bothResting: "ふたりとも休み中：/ で呼び出せます",
    noBrain: "ブレインが未接続です：コマンドのみ",
    empty: "PeakかPawsに話しかけてみよう。",
    emptyNoBrain: "ブレインが未接続です。「Pawsを呼んで」などのコマンドは使えます。",
    hintName: "PeakとPawsに呼び名を伝えるには、", hintNameAfter: "と名前を入力してね。",
    writing: "{name}が入力中", locale: "ja-JP",
    slash: { outPaws: "Pawsを呼ぶ", outPeak: "Peakを呼ぶ", inPaws: "Pawsを戻す", inPeak: "Peakを戻す", pin: "ボックスを開いたままにする", unpin: "ボックスを自動で消えるようにする", clear: "このチャットを消す", callMe: "{name}と呼んで" },
  },
};

export function boxStrings(lang: string | undefined): BoxStrings {
  return BOX_UI[lang === "vi" || lang === "ja" ? lang : "en"];
}

/** The label of an item of the slash list in the chosen language (the item itself carries the English one). */
export function slashLabel(s: BoxStrings, it: SlashItem): string {
  switch (it.act.kind) {
    case "out": return it.act.target === "paws" ? s.slash.outPaws : s.slash.outPeak;
    case "in": return it.act.target === "paws" ? s.slash.inPaws : s.slash.inPeak;
    case "pin": return it.id === "unpin" ? s.slash.unpin : s.slash.pin;
    case "clear": return s.slash.clear;
    case "name": return s.slash.callMe.replace("{name}", it.act.value);
  }
}
