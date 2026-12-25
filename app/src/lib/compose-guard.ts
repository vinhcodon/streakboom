// ADR-0167 row 32 and #30: the solo chat input respects IME confirmation even with the experiment off.

export type CompositionKey = Pick<KeyboardEvent, "key" | "isComposing" | "keyCode">;

/** Chromium may clear isComposing before the IME confirmation keydown. */
export function chatKeyBelongsToIme(event: CompositionKey): boolean {
  return event.isComposing || event.keyCode === 229;
}

export function chatEnterSends(event: CompositionKey): boolean {
  return event.key === "Enter" && !chatKeyBelongsToIme(event);
}
