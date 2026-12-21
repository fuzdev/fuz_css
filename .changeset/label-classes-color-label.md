---
'@fuzdev/fuz_css': minor
---

break: `label.selected` and `label.disabled` set the label's `color` instead of `--text_color`, so the controls inside keep their own colors: text typed into a field in a selected label is no longer accent, a control in a disabled label no longer takes the disabled color under its own disabled opacity, and a checkbox or radio mark keeps its color. A `code` inside either label keeps the body color, as it does under an intent. A selected label with an `.intent_X` takes the intent's color, and a disabled one stays disabled. Styles that read `--text_color` inside these labels to follow their state read `currentcolor` instead.
