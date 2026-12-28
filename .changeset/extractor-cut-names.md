---
'@fuzdev/fuz_css': patch
---

fix: the extractor drops a class name that an expression cuts, like `hover:p_` in `class="hover:p_{size}"`, which could draw a false `class_property_unknown` error
