# Gremlin tests

Black-box tests written by the adversarial QA pass of v0.028 (the "Gremlin": played the deployed game without
reading the source, CLAUDE.md rule 9). One script per bug it found; each looks only at the screen and taps like a
finger, so it runs against any production build. A script prints `PASS` (exit 0) when its bug is gone, `FAIL`
(exit 1) while it exists, and `INCONCLUSIVE` (exit 2) when the simulation gave it nothing to check.

```bash
npm run build && node tests/e2e/gremlin/run.mjs            # all but the two slow ones, against dist/
node tests/e2e/gremlin/run.mjs --dist dist-e2e 02 07        # only these
node tests/e2e/gremlin/run.mjs --slow                       # also 14 and 15 (7–8 sessions each)
node tests/e2e/gremlin/run.mjs --url https://bioluma-xi.vercel.app   # the live site
```

`06` was a sighting it could not reproduce (it passes); it stays as a guard.
