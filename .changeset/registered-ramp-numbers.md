---
'@fuzdev/fuz_css': minor
---

perf: register the private ramp numbers with `@property`, so the browser computes each one once instead of once per color that reads it - about a fifth off the first style calculation of a bundled page, for about 0.25KB more compressed CSS. Browsers without `@property` render the same colors as before.
