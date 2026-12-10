# Notice

Masa — Copyright (C) 2026 Ömer Bayram

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License, version 3, as published by the Free Software Foundation (see [LICENSE](LICENSE)). It is distributed in the
hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
FOR A PARTICULAR PURPOSE.

Up to version 3.87.1 Masa was released under the MIT license; those releases stay available under MIT. From 3.88.0
Masa is GPL-3.0 because it includes Nectar.

## Nectar

The notch (`nectar/`, built into `ui/nectar/`) is [Nectar](https://github.com/kua8/Nectar) by kua8, GPL-3.0-only,
taken from version 1.12.1 (commit e4f7763). Changes made for Masa:

- Tauri APIs are replaced by `nectar/shim/`, which talks to Masa's main process (`main/notch.js`, `preload-notch.js`)
  instead of Nectar's Rust backend.
- Public asset paths are relative (`./mascot/`, `./sounds/`, `./nectar.png`) so the page loads from Masa's files.
- `nectar/masa-entry.ts` turns off Nectar's own first-run tour and starts with a 24-hour clock.
- Remote font imports are removed at build time (`tools/nectar/build.js`).
