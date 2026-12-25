# ADR-0192: No 8-hour runs for 0.12.0; a long run is segments of at most 85 minutes, or it is not done

- **Status:** accepted on 2026-12-06. It decides what the live scripts may ask for; it authorises no run, push, release, key use or art. It adds a limit to ADR-0190's lock and does not change the 90-minute cap.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author): "tập trung cho bản 0.12, nhưng tại sao lại phải có phiên chạy dài 8h, tôi không muốn có bản chạy dài như vậy" (no 8-hour runs). Recorded by Claude (the coordinator, C1).

## Context
Core (C3) built the lock preflight for the shared laptop (ADR-0190, ADR-0191) and found that two live scripts, `soak-log` (the 8-hour soak of V-5) and `day-run`, cannot finish under a lease capped at 90 minutes. It offered three ways: a chain of leases, a night slot with a longer cap, or segments of at most 85 minutes. The 8-hour runs come from older work (V-5, the soak behind PR-9); the author asked why they are needed and does not want them.

## Decision
1. **No 8-hour or night run is booked** for 0.12.0 or for the duo. The lease cap stays at 90 minutes; there is no long lease and no chain of leases.
2. If a measurement needs more than a short look, it is run as **segments of at most 85 minutes**, each with its own booked slot and lease, and the figures are reported per segment (a sum is shown only with the number of segments). A trend that only shows after hours is **not claimed**.
3. `soak-log` and `day-run` keep stopping at the end of the lease; nobody changes that to run longer.
4. V-5 (the 8-hour soak) is **not a condition of 0.12.0**. It stays in `verification-debt.md` as not verified, with the note that the author does not want it run as one piece.

## Alternatives considered
- A chain of leases renewed by the coordinator: data with gaps and one coordinator turn per lease.
- A night slot (for example 22:00 to 06:00) with a named long lease: the laptop is unusable for everyone overnight, and the module would need an exception.

## Consequences
- Memory growth or timer drift that appears only after hours will not be measured; releases say so instead of claiming it.
- The CPU method (#9, ADR-0191) measures per segment.
- Not verified: no segmented run has been done yet.
