// Row 32 (ADR-0167; T2b, ADR-0175): in the bubble's chat input, Enter confirms a word being composed (an input method) before anything is sent. Only with the
// experiment: with it off, the bubble sends on Enter as it does on `main`. The box has its own guard (routes/chatbox: `e.isComposing`); this is the same test.

/** Whether this key press sends the bubble's chat message: Enter, and with the experiment only when no word is being composed. */
export function bubbleEnterSends(e: { key: string; isComposing: boolean }, experiment: boolean): boolean {
  if (e.key !== "Enter") return false;
  return !(experiment && e.isComposing);
}
