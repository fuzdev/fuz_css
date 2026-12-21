---
'@fuzdev/fuz_css': patch
---

fix: `exclude_elements` now applies under `additional_elements: 'all'`, which shipped every base style rule and ignored the exclude list: a rule is left out when every element it targets is excluded and it targets no class, as a detected element set leaves it out, and the theme variables only those rules read drop with them.
