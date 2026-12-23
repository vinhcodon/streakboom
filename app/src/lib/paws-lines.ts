// ADR-0200 decisions 3 and 7: the words of Paws's coming and going, from docs/plans/invite-paws-copy.md (C4, sections 4 to 6; approved by the author
// 2026-12-23). No native speaker has read the Japanese.
export type Lang = "vi" | "en" | "ja";
export interface PawsLines {
  /** Peak, in the bubble, before the box opens. */
  accept: string[];
  /** The system rows. */
  cameIn: string;
  wentHome: string;
  /** Paws's first line and last line. */
  hello: string[];
  bye: string[];
  /** Peak: the tray's invite while Paws is in; a typed send-in while Paws is not. */
  already: string[];
  notHere: string;
}
export const PAWS_LINES: Record<Lang, PawsLines> = {
  vi: {
    accept: ["Được. Mình nhích sang một tí.", "Ừ. Chỗ này rộng, chia được.", "Gọi rồi. Nó sắp lạch bạch tới."],
    cameIn: "Paws vào",
    wentHome: "Paws về",
    hello: ["Chào bạn. Xin phép đứng cạnh Peak.", "Tôi tới rồi. Tôi đứng nghiêm một góc.", "Paws có mặt. Chỗ này để tôi đứng nhé."],
    bye: ["Hết ca của tôi. Chào bạn, chào Peak.", "Tôi xin phép về. Tôi lùi ra cửa."],
    already: ["Nó ở đây rồi. Ngay cạnh mình.", "Paws đang đứng kia mà."],
    notHere: "Paws có ở đây đâu.",
  },
  en: {
    accept: ["Fine. I'll shift over a little.", "All right. There's room. I can share.", "Called. It'll come trotting any second."],
    cameIn: "Paws came in",
    wentHome: "Paws went home",
    hello: ["Hello. May I stand beside Peak?", "I'm here. I'll stand to attention in a corner.", "Paws, present. I'll take this spot, if I may."],
    bye: ["My shift is over. Goodbye, and goodbye, Peak.", "If you'll excuse me, I'll go home. Backing out the door."],
    already: ["It's already here. Right next to me.", "Paws is standing right there."],
    notHere: "Paws isn't here.",
  },
  ja: {
    accept: ["いいよ。ちょっと詰めてあげる。", "うん。ここは広いし、分けてあげる。", "呼んだよ。もうすぐトコトコ来る。"],
    cameIn: "Pawsが来たよ",
    wentHome: "Pawsが帰ったよ",
    hello: ["こんにちは。Peakのとなりに立たせてね。", "来たよ。すみっこで気をつけしてるね。", "Paws、到着。ここに立ってもいい？"],
    bye: ["わたしの番はおしまい。またね、Peakも。", "そろそろ帰るね。後ろ向きで出ていくね。"],
    already: ["もういるよ。わたしのすぐとなり。", "Pawsならそこにいるよ。"],
    notHere: "Pawsはいないよ。",
  },
};
export const pawsLines = (lang: string): PawsLines => PAWS_LINES[lang as Lang] ?? PAWS_LINES.en;

/** One line at random, never the one said last from the same list. */
export function pickOther(list: readonly string[], last: string, rnd: () => number = Math.random): string {
  const rest = list.length > 1 ? list.filter((l) => l !== last) : list;
  return rest[Math.floor(rnd() * rest.length)] ?? "";
}
