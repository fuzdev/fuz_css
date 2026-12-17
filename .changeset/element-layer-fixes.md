---
'@fuzdev/fuz_css': patch
---

fix: gaps in the element styles - a focused `contenteditable` no longer rings the links and controls inside it, `summary` takes the theme's focus ring, a lone `code` in a `pre` is one scrolling box instead of a background per line, `dl` and `figure` get a flow margin, links in headings keep the heading's weight, `small` scales in headings and is never larger than the text around it, a selected `.menuitem` keeps its accent edge on hover, and text in a shadow root using `style.css` no longer renders at 62.5%
