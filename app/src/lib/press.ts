// T3b1 (issue 28): the page's part of a press with the group chat. The native side decides where a press goes (src-tauri/src/press.rs); when it goes to Peak's
// solo input the page is told (`duo-solo-input`) and does what is decided here. Pure, so that it is tested without the page.

export type SoloAct = "wake" | "keyboard" | "close" | "open";

/** What the page does for a press routed to Peak's solo input (ADR-0166 row 26, ADR-0167 decision 4):
 *  - Quiet: nothing (a double click does nothing in Quiet without the experiment either, and no bubble shows in Quiet);
 *  - a double click: as without the experiment, it closes an open panel, else it opens the input;
 *  - the shortcut: a sleeping Peak wakes first; the chat already open is given the keyboard again (the shortcut never hides, ADR-0159), another panel gives way
 *    to the input, else the input opens. */
export function soloInputAct(press: string, s: { quiet: boolean; dozing: boolean; panel: string | null }): SoloAct[] {
  if (s.quiet) return [];
  if (press === "double click") return s.panel ? ["close"] : ["open"];
  const out: SoloAct[] = [];
  if (s.dozing) out.push("wake");
  if (s.panel === "chat") out.push("keyboard");
  else { if (s.panel) out.push("close"); out.push("open"); }
  return out;
}

/** Whether a new message may bring up the box's ambient log: always in the older duo modes; with the group chat only in a visit (Paws a member) or an entry,
 *  because in solo the talk is Peak's bubble and the box is never opened (row 26). */
export function boxAmbientNow(pawsMode: string, pawsOut: boolean, entering: boolean): boolean {
  return pawsMode !== "chat" || pawsOut || entering;
}
