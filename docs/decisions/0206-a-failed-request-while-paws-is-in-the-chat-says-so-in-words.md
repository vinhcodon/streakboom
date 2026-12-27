# ADR-0206: A failed request while Paws is in the chat says so in words

- **Status:** accepted on 2026-12-25 for 0.12.0. It amends row 14d of ADR-0167 only.
- **Date:** 2026-12-25
- **Decided by:** Vinh (author): "Sửa trước" (fix it before 0.12.0).

## Context
By row 14d of ADR-0167 a request that fails in the group chat ends as a gesture of that pet. Peak alone says an error line. In the live release check the chat showed the person's message and nothing else, so nobody could tell that the request had failed, or why.

## Decision
1. When a request made for the person's own message fails (first, second or relayed) and **the turn gets no answer**, the turn shows **one** error line, as a normal row, delivered as other lines are. The gestures stay as they were. Two failures give one line, with the kind of the first.
2. If one pet answers and the other's request fails, the answer stands, the other makes its gesture and there is no error line. This holds in both orders.
3. **Peak says it whenever Peak is out**, with its existing words for that kind (the same as alone), also when the message was for Paws. If Peak is tucked away, Paws says it: its own words for no network, a bad key, the region and anything else (`docs/plans/copy-0.12.0-paws.md`, 1e; Peak's region line is in Peak's own voice), and Peak's words for billing, where "try again later" would not be true.
4. No line: in Quiet or away, for a cancelled turn, when the pet whose request failed has been sent in meanwhile, and for a request that was never issued (the charge could not be saved, ADR-0170, or it was no longer wanted). Lines nobody asked for stay silent on failure. The held words of an invitation are the person's message and count.
5. A rejected key marks the brain bad, as alone, so the field's text then tells the truth, also if the turn had been cancelled.
6. The error line is the program's own words: no pet hears it or remembers it, so it is never sent to the model.
7. Charges, the cooldown and row 14c stay as they are. No retry, no setting, no new data field.

## Alternatives considered
- **One line for each failed pet:** says the same thing twice.
- **A line also when the other pet answered:** an error beside an answer reads as if the answer were wrong.
- **Each pet its own words for every kind:** more copy, and Peak is the one who already says these.

## Consequences
- The person learns why nothing came. The line stays in the chat box like any other row until it is cleared.
- Not verified: the line seen with a real failure, in a build (V-256). The Japanese has had no native reader.

## Sources
C1's brief c1-c2-box-110 with Vinh's decision; C4's copy (branch `claude/copy-0.12`, 0365ac1); ADR-0167 row 14d; ADR-0170.
