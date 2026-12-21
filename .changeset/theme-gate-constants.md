---
'@fuzdev/fuz_css': minor
---

break: two of `theme_gates.ts`'s gate constants change

- `GATE_SUBTLE_TEXT` is renamed `GATE_DISABLED_TEXT`, for the disabled text it gates - import the new name, the threshold is the same
- `GATE_GAMUT_TOLERANCE` is private - read a gamut entry's `threshold` for the tolerance it was measured against
