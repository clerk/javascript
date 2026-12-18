---
'@clerk/mosaic': minor
---

**Breaking:** Avatars now fill `Combobox.Media`, `Entity.Media`, `Item.Media`, `Menu.Media`, `Radio.Media`, `Section.Media` and `Select.Media` by default. Explicit avatar props still win.

| Before | After |
| --- | --- |
| `<Avatar.Root size="fit" />` | `<Avatar.Root />` |
| `<Avatar.Root />` using the default medium size | `<Avatar.Root size="md" />` |
| Defaults inherited from an outer `AvatarContext.Provider` | Set those props on the avatar or move the provider inside the media slot. |

Find affected slots with `git grep -nE '<(Combobox|Entity|Item|Menu|Radio|Section|Select)\.Media'`.
