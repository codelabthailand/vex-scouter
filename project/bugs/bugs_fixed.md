# Bugs fixed
> Symptom → root cause → fix. Newest on top. Grep, never read whole.

<!-- toc -->
**Contents** (3)
- 2027-01-01 — Awards missing or "—" for some teams and events
- 2027-01-01 — Screens with stored data still hung > 60 s while events.vex.com limited us
- 2027-01-01 — Season tab showed "0 awards / Skills —" for a team that had them
<!-- /toc -->

---

## 2027-01-01 — Awards missing or "—" for some teams and events
- iSTEMn (17–20 Dec) listed awards without winners for 11 days (3883X Create Award missing); 3883C and 3883Y never got an award count.
- Cause: zod refused the whole answer: `division: {id: null}` on event-wide awards, `individualWinners` sent as `{"1": …}` instead of a list. The refresh failed only in the server log.
- Fix: nullable division (ccb920b), `list()` helper in `src/lib/robotevents/schemas.ts` (f294706).

## 2027-01-01 — Screens with stored data still hung > 60 s while events.vex.com limited us
- Cause: the current season was asked live before reading the stored row; client retried at once on `retry-after: 0`.
- Fix: season + roster stored too, back-off with max 2 retries on 429 (ccb920b).

## 2027-01-01 — Season tab showed "0 awards / Skills —" for a team that had them
- Cause: a failed part was returned as an empty list. Fix: failed = null → "—", `partial` answers never stored (96fe72a, ccb920b).
