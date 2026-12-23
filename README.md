# herdr-mobile-dev

A frosted-glass [Herdr App](https://herdr.dev) layout for mobile development: blurred, translucent dark window, smoked-glass sidebar, clear pane cards with a blue focus ring, Plus Jakarta Sans for the UI, each space's agents listed right under it, plus your Android devices: a Devices list in the sidebar and the device's screen beside the terminals. Devices plugged into another machine (a lab box you reach over `hc machine add`) show up too.

![Glass](preview.png)

Its sidebar, agent jump list and pane headers are modified copies of [Coordinator](https://github.com/petekp/coordinator) by Pete Petrash (MIT), renamed `glass-*` so they never replace an installed Coordinator. See `NOTICE`.

## Install

Ask your agent:

```
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/fauzangifari/herdr-mobile-dev
```

Or by hand:

```sh
cp layouts/glass.json layouts/glass.svg ~/.config/herdr-app/layouts/
cp -r mods/glass mods/glass-* mods/adb-* ~/.config/herdr-app/mods/
# merge keys.json's "layout:glass" section into ~/.config/herdr-app/keys.json
herdr-app do layout.switch '{"name":"glass"}'
```

Restart Herdr once so it loads the font (and, on Windows, turns on window transparency). `ctrl-shift-l` switches back to your other layouts.

What the mods run: `hc` and `git` (spaces, branches, agent labels), `scutil`/`hostname` (machine tag in pane headers), and `adb` (device list every 4s, screenshots while the screen panel shows (`frame.py` through `python`, when there is one), taps and keys you send), on this computer and through `hc exec --on` on other machines. On Windows the screen panel saves frames through `cmd` (`capture.cmd`). The Live button runs `scrcpy` in a tab (`live.ps1` / `live.sh`), and for a device on another machine an `ssh` tunnel to it. No internet services: commands for another machine travel over herdr-core's own connection to it.

For the Android parts you need `adb` (Android SDK platform-tools; found on PATH or in the usual SDK folder) on each machine with devices, and [scrcpy](https://github.com/Genymobile/scrcpy) on this computer for Live (`winget install Genymobile.scrcpy`, `brew install scrcpy`). Without them the panels just say so.

## Android devices

- **Devices** (sidebar, under Spaces): every device `adb devices` sees, under a header per machine when more than one has adb. A green dot is ready, amber means allow USB debugging on the phone. Click a device to show it in the screen panel; hover it for **Logcat** and **Shell**, which open a tab running there, on the device's machine.
- **Screen panel** (right of the terminals, 380px, resizable): the device's screen (`adb exec-out screencap`). With Python on this computer (Pillow optional), each frame is shrunk to the panel's size and saved as a ~40 KB JPEG on the device's machine, and unchanged frames are skipped: one to two frames a second even over a slow link, near nothing sent while the screen sits still. Without Python it falls back to the phone's full PNG. Click to tap, drag to swipe, scroll to scroll; Back, Home and Apps along the bottom. Click the device name to switch devices, ❚❚ pauses, ✕ hides it (Screen shows it again).
- **Live ↗**: a smooth scrcpy window on the right of the screen, always on top. For a device on another machine it first opens `ssh -L 5038:localhost:5037 -R 27183:localhost:27183 <machine>`; if ssh asks you to log in, the tab shows where.

## Keys

- `ctrl-shift-j`: agent jumper.
- `ctrl-shift-b`: fold the sidebar.

## Files

- `layouts/glass.json`: the layout and its colors.
- `layouts/glass.svg`: its picture in Settings.
- `keys.json`: the layout's keys.
- `mods/glass/`: carries [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) (SIL OFL 1.1). Draws nothing.
- `mods/glass-topbar`, `glass-spaces`, `glass-pane`: the panels. `glass-agents`: the agent jump list on Ctrl+Shift+J.
- `mods/adb-devices`: the Devices list. `mods/adb-screen`: the screen panel, `capture.cmd` (Windows frame saving), `frame.py` (small frames), `live.ps1` / `live.sh` (Live).
- `RECIPE.md`: the brief an agent can rebuild it from.

## Tuning

The look is the `colors` block at the root of `layouts/glass.json`. Lower the alpha of `background` for more see-through, raise `chrome` to keep the sidebar readable. See `RECIPE.md` → Watch out.

## License

MIT (`LICENSE`); the `glass-*` panels also carry Coordinator's MIT notice (`licenses/coordinator-LICENSE.txt`). Font: SIL Open Font License 1.1 (`mods/glass/fonts/OFL.txt`).
