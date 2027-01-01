# Checking VEX Hub without a dev server
> How to test data code and screens when no dev server may be started, or the running one hangs.

<!-- toc -->
<!-- /toc -->

---
- Data code for real: esbuild bundle of a small script (`--platform=node --format=cjs --alias:@=$PWD/src --external:next`), run with `.env.local` loaded and `NODE_PATH=node_modules`. Background work uses `afterResponse()` (`src/lib/supabase-rest.ts`), which also runs outside a request.
- Never call `/api/cron/push` to test the warm-up: it sends real pushes. Run `warmCache()` from a script.
- Screens in headless Chrome: replace `requestAnimationFrame` with `setTimeout`, or the page stays on the loader.
- Asking for every team in a row gets this computer's address blocked (429, error 1015) for minutes. That is also the best moment to test "stored data still opens".
- All local APIs hanging together = the dev server itself (Turbopack at 100% CPU after several `next build` runs on a loaded computer), not the code. `sample <pid>` shows it; the owner restarts it.
