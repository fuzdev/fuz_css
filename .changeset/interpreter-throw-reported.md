---
'@fuzdev/fuz_css': patch
---

fix: an interpreter that throws no longer stops the render. The class it was interpreting fails with a `class_interpreter_threw` error naming the interpreter's pattern and the thrown message, no later interpreter is tried for that class, and every other class renders. The error fails a build where `on_error` is `'throw'`, as it is on CI.
