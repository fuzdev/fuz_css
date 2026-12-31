---
'@fuzdev/fuz_css': patch
---

fix: an `.intent_X` colors the text of an element that is itself a `.dark` or `.light` section, as it does any other element that isn't a button or a form field. A `label.selected` or `label.disabled` that is a section takes its state's color
