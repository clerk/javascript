---
'@clerk/mosaic': minor
---

**Breaking:** Move `align` from `Field.Description` to `Field.Root`. The label, description, feedback messages (error, hint, success) and the boxes of an `Otp` inside the field all follow it, so an error under a centered code now centers too. The sign-in and sign-up code steps now center their error under the code. Values and default (`'start'`) are unchanged. `data-align` moves from `.cl-field-description` to `.cl-field-root`, and the `FieldDescriptionAlign` type is now `FieldAlign`.

| Before                                  | After                            |
| --------------------------------------- | -------------------------------- |
| `<Field.Description align='center'>`    | `<Field.Root align='center'>`    |
| `.cl-field-description[data-align]`     | `.cl-field-root[data-align]`     |
| `FieldDescriptionAlign`                 | `FieldAlign`                     |

Find usages with `git grep -nE "Field.Description[^>]*align|FieldDescriptionAlign|field-description\[data-align"`.
