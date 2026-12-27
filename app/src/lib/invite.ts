// The invite package's page-side helpers (ADR-0200 decisions 1, 2 and 7; C4's copy `docs/plans/invite-paws-copy.md`): pure, or with their effects passed
// in, so they are tested here and the page (C2's) only calls them. The entry and leave paths themselves are C2's (`invitePaws`, `sendPawsHome` in the page,
// `paws_invite`, `paws_leave` in duo.rs); the words come from `ui.ts`.

import { introductionDue } from "./duo-command.ts";
import type { Memory } from "./memory.ts";

/** One line of a list at random, never the same line twice in a row (C4's copy section 4). `last` is the line said last time, or null. */
export function pickLine(lines: readonly string[], last: string | null, rnd: () => number = Math.random): string {
  if (lines.length === 0) return "";
  const pool = lines.length > 1 && last !== null ? lines.filter((l) => l !== last) : [...lines];
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
}

export interface IntroDeps {
  memory: () => Memory;
  save: (m: Memory) => void | Promise<void>;
  quiet: () => boolean;
  /** Peak's line, as a visit line in the box ([P]). */
  peakSays: (text: string) => void | Promise<void>;
  /** The system hint after it ([S]). */
  hint: (text: string) => void | Promise<void>;
  u: { pawsIntro: string; pawsIntroHint: string };
}

/**
 * ADR-0200 decision 2c and C4's copy section 7: the page calls this where `invitePaws` returns "entered" (by any route: the tray or a typed phrase). The
 * first time, and not in Quiet, Peak says its introduction of Paws, then the hint, and `memory.pawsIntroduced` is saved as true; otherwise it does nothing.
 * The mark is saved before the lines are said, so a second entry during them cannot say it twice. Returns whether it was said. The delay after Paws's
 * first line is C5's and not fixed here (decision 6): the caller waits as it chooses before calling.
 */
export async function introducePawsOnce(d: IntroDeps): Promise<boolean> {
  const m = d.memory();
  if (!introductionDue(m, true, d.quiet())) return false;
  await d.save({ ...m, pawsIntroduced: true });
  await d.peakSays(d.u.pawsIntro);
  await d.hint(d.u.pawsIntroHint);
  return true;
}
