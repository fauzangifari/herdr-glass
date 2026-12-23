# Glass

A frosted-glass Herdr App layout: the desktop shows through a blurred, dark, translucent window. The sidebar and bars are a denser smoked glass, the panes are clear cards with thin white edges and a blue focus ring, and the UI is set in Plus Jakarta Sans. In the sidebar each space lists its own agents right under it, and a second Agents list groups them by space. For mobile work, a Devices list shows every Android device adb sees, on this computer or another Herdr machine, and the chosen device's screen sits right of the terminals. Built on the Coordinator layout's panels (petekp/coordinator, MIT), renamed `glass-*`.

![Glass](preview.png)

## What you see

Left to right, top to bottom. Opacities are what the window really paints (measured with `herdr-app shot`, alpha channel), with blur behind them.

- **Sidebar**, 268px, not resizable (min 44, max 480; narrower than 160px the mods draw a compact rail). About 85% opaque.
  - Top row, 46px (`glass-topbar`): no logo or name, just search and the sidebar toggle at the right. Dragging it moves the window. While the tab bar is hidden (a pinned agent's tab) and the system draws no window buttons (Windows, Linux), it draws minimize, maximize and close after a thin divider.
  - Spaces (`glass-spaces`), weight 1, min 31px: grouped by machine ("This computer" first). Each space is a letter tile and name, its git branch when it has one; under it, one 28px sub-row per top-level agent (program icon, tab or agent name, status). 3px between a space and its agents and between agents, 6px below each group. The focused agent's row is on `raised`. A click on an agent focuses its pane.
  - Agents (`glass-agents`, props `tabBarBlock: "tabs"`), weight 1, min 90px: all agents grouped by space, sub-agents indented under their coordinator, with a sort menu and a new-agent button in the heading.
  - Devices (`adb-devices`), weight 0.5, min 60px, styled like Agents: 1px `border` on top, a 41px heading ("Devices" in 11.5px medium `dim`, the count in a small bordered badge, a ↻ icon at the right). When more than one machine has adb, rows sit under a 26px machine header as in Spaces (monitor or server icon, name, "unreachable", a 6px `ansi2`/`dim` connection dot, a fold caret; folding is remembered). A 32px row per device, radius 8, gap 9, 14px text: a 16px phone icon, the model (or serial) in `muted` with "serial · emulator/usb/wi-fi/state" in 9.5px `dim` under it, and a 7px dot at the end (`ansi2` ready, `blocked` unauthorized, `dim` otherwise). The device in the screen panel is on `selected`. Click shows the screen; on hover the dot gives way to Logcat (file) and Shell (terminal) icon buttons. On the rail, each device is a phone icon with the dot as a badge. Background `chrome`.
  - Footer, 69px (`workspace-chrome` with `footer: true`): Settings and Add machine.
- **Tab bar**, 42px (`tabs`), drags the window. On Windows and Linux it draws the window buttons. `glass-agents` hides it while the shown tab holds a pinned agent.
- **Work area**, padding 8, gap 8, about 65% opaque:
  - The shown tab's panes as cards: transparent fill, radius 10, 1px `border` (`#ffffff1a`), 1px `accent` focus ring, gap 8, framed even when alone, a 30px header on top (`glass-pane`: program icon, name, a filled machine tag, folder, status; split, zoom and close buttons).
  - The screen panel (`adb-screen`), 380px (min 240, max 800), right of the panes: a card with radius 10, 1px `border`, `canvas` fill. A 30px header: device name (and machine), Live ↗, ❚❚ (pause) and ✕ (hide). The device's screen fills the middle with 8px padding, fitted whole. A 34px footer: ◀ Back, ● Home, ■ Apps.
  - A right panel, 368px (min 280, max 900), hidden until opened: a stack of Files (`files`) and Changes (`changes`).
- **Status bar**, 28px (`workspace-status`).

Everywhere: dividers 1px `border`, terminal padding 14 × 12, no system title bar, terminals fully see-through (`terminal_opacity: 0`).

Palette: base theme `graphite` (dark), with these overrides in the layout's `colors`:

| name | value | role |
|---|---|---|
| `background` | `#1117208f` | the base Herdr fills the whole window with |
| `canvas` | `#0e131b33` | root fill, adds a light tint under everything |
| `chrome` | `#0c101692` | sidebar, tab bar and status bar glass |
| `selected` | `#ffffff1f` | selected row |
| `hover` | `#ffffff0f` | hovered row |
| `border` | `#ffffff1a` | dividers, pane edges |

## How it behaves

- Agent status, the same under a space and in Agents: working is a 7px `working` dot fading 0.25 → 1 every 1.7s; blocked is a "Needs you" pill (`blocked` text on `blocked` at 15%); done is a steady `done` dot; idle leaves the slot empty so rows stay aligned. Agents sorts its groups Needs you, Done, Working, Idle. A sub-agent's question goes to its coordinator, so a blocked sub-agent gets a plain dot, never "Needs you".
- Clicking a space shows it; clicking an agent (under a space or in Agents) focuses its pane; a machine header folds it.
- `ctrl-shift-j` opens the agent jumper (a popup with a search field, listing top-level agents plus blocked or searched sub-agents; jump to one or peek at it). `ctrl-shift-b` folds the sidebar, `ctrl-shift-l` switches to the next layout.
- Files and Changes in the tab bar toggle the right panel.
- Pane headers show which machine a terminal runs on once Herdr knows another machine. Name and color them in `settings.json` under `layouts.glass.machines`, keyed by host name: `{ "Example-Host": { "name": "Studio", "color": "ansi5" } }`.

- Devices refreshes every 4s (skipped while the window is hidden) by running `adb devices -l` on this computer and on every machine `machines()` lists, through `exec(..., {on})`. adb is found on PATH, else in the usual SDK folder (`~/AppData/Local/Android/Sdk`, `~/Library/Android/sdk`, `~/Android/Sdk`, `$ANDROID_HOME`, `$ANDROID_SDK_ROOT`). Ready devices are published as shared `adb.devices` ({key, adb, serial, model}; key "" is this computer).
- A click on a device sets shared `adb.screen` and shows the `screen` block; the panel otherwise shows the first ready device. Logcat and Shell open a tab running `adb -s <serial> logcat|shell` in a space on the device's machine (the shown one, else the first, else a new "adb" space there).
- The screen panel captures while it is shown, unpaused and the window visible. With Python on this computer (`python3`, `python` or `py`), `frame.py` runs `adb exec-out screencap` (raw, so the phone does no PNG work), scales it to 1.5× the panel's width and writes a JPEG at quality 75 (Pillow), or a quick PNG without Pillow. For another machine the same code runs there through `hc exec --on <machine> sh -c … python3 -c …`, so only the small picture crosses the network (about 40 KB instead of 0.3–1.4 MB). It keeps a CRC of the last raw frame (`/tmp/adb-screen-*.crc` there, `data/adb-screen/*.crc` here) and answers "unchanged" (exit 3) without a picture. It also prints the screen size, so rotation follows. Without Python: `screencap -p` through `capture.cmd` / `sh`, and the size from `dumpsys window displays` every 5s.
- Pacing: two staggered loops while the screen changes; after 4s without change or input, one loop looks every second; a tap, swipe or key wakes it at once. A click under 12 device px and 450ms is `input tap`; longer is `input swipe` with the drag's duration; the wheel is gathered for 120ms and sent as one swipe from the middle.
- Live ↗ pauses the panel and opens a tab on this computer running `live.ps1` (Windows) or `live.sh`: scrcpy with `--always-on-top --no-audio` (this computer: 1600px, 8 Mbit/s; another machine: 1024px, 2 Mbit/s, 30 fps), its window on the right edge of the screen at nearly full height. For a device on another machine it first opens `ssh -N -L 5038:localhost:5037 -R 27183:localhost:27183 <machine>` and points scrcpy at it with `ADB_SERVER_SOCKET=tcp:localhost:5038`; closing the scrcpy window ends the tunnel.

## Built from

- `layouts/glass.json`: root `row` → `sidebar` column (`brand`, `sidebar-lists` column [`spaces`, `agents`, `devices`], `sidebar-footer`) and `work` column (`tabs`, `work-body` row [`main` tab block, `screen` block, `panel` column with a `panel-body` stack [`files`, `changes`]], `status`). Root fields: `title`, `preview`, `theme: "graphite"`, `ui_font: "Plus Jakarta Sans"`, `window_blur: true`, `terminal_opacity: 0`, `colors`, `background: "canvas"`, `divider`, `terminal_padding`, `titlebar: "none"`, `traffic_lights`.
- `layouts/glass.svg`: the picture Settings shows.
- `keys.json`: `"layout:glass": { "ctrl-shift-j": "mod.open:glass-agents" }`. Merge into the person's own.
- `mods/glass/`: draws nothing; its `fonts/` folder carries Plus Jakarta Sans (Regular, Medium, SemiBold, Bold, Italic; SIL OFL 1.1), which Herdr loads at start.
- `mods/glass-topbar`, `glass-spaces`, `glass-agents`, `glass-pane`: modified copies of petekp/coordinator's `coordinator-*` mods (MIT, see `NOTICE`). `glass-spaces/space-agents.js` draws the agents under each space; its `tab-names.js` and `waiting.js` are copies of `glass-agents`' so names and statuses match the Agents list.
- `mods/adb-devices`: the Devices list. `mods/adb-screen`: the screen panel, with `capture.cmd` (Windows: runs the capture with its output in `<frame>.part`, then moves it into place), `frame.py`, `live.ps1` and `live.sh`.
- Shipped by Herdr: `workspace-chrome`, `tabs`, `files`, `changes`, `workspace-status`, `picker`, and icons from `workspace-chrome`, `tabs` and `pane`.
- Programs the mods run: `hc` (`glass-spaces`: `machine ls`, space and worktree commands; `glass-agents`: `label` to keep agent colors and order), `git` (`glass-spaces`: branch and ahead/behind per space), `scutil` / `hostname` (`glass-pane`: the host name for the machine tag), `adb` (`adb-devices`, `adb-screen`; directly or through `hc exec --on <machine>`), `python` (`frame.py`, optional), `cmd` (Windows frame saving and clean-up), `powershell` or `sh` with `scrcpy` and `ssh` (Live). No internet services: commands for another machine travel over herdr-core's own connection to it, and Live opens one ssh tunnel.

## Watch out

- The glass only shows if the window background is translucent: Herdr fills the whole window with the theme's `background` first. While that is opaque, no blur shows whatever `canvas` and `chrome` say.
- The layers stack: work area ≈ `background` + `canvas`; sidebar and bars ≈ `background` + `canvas` + `chrome`. Lowering `background` thins everything, so raise `chrome` to keep the sidebar readable.
- On Windows, window transparency turned on only after one app restart. Fonts also load only at start: restart Herdr once after installing.
- Rounded `corners` are ignored with blur, so panes use `radius` instead.
- The tints are dark only. In a light appearance they would clash, so the layout pins `graphite` rather than a light/dark pair. The theme picker still overrides it.
- Agent rows under a space are drawn inside the space's row element, so `activeAt` scrolling still counts one child per space. Delegates (agents with a live parent) stay out of the space rows; they show indented in Agents.
- `cmd-k` from upstream is a Mac key; Win+K belongs to Windows, hence `ctrl-shift-j`.
- The `fleet.role` / `coordinator.*` terminal labels keep Coordinator's names, so Coordinator scripts still group their sub-agents here.

- Screen frames go to `~/.config/herdr-app/data/adb-screen/`, never into a mod folder: any file written inside a mod's folder makes Herdr reload that mod, and every reload started another set of capture loops.
- Herdr keeps a picture per path and doesn't read a changed file again, so every frame gets a new name (`<copy id>-<slot>-<n>.png`; the last 4 per slot are kept). The previous frame is drawn under the new one while it loads; without that the panel flickers.
- Windows won't replace a file another process is reading, hence `.part` files and new names rather than overwriting.
- A copy's `close()` stops its capture loops; a copy started at load clears old frames.
- Without Python, expect about one frame a second at best: a phone takes 1–1.5s to encode a full-size PNG, and a 1 MB frame over a relayed link takes longer still. Big frames also crowd the link enough to slow every other command to that machine.
- A Tailscale link relayed through DERP (no direct path, as behind a carrier NAT) adds ~80 ms per round trip and caps bandwidth. That is why frames are shrunk on the far side and why Live to another machine uses 1024px, 2 Mbit/s, 30 fps. Live (scrcpy) is the smooth view.
- scrcpy's own adb must speak the same protocol as the other machine's adb server (both "1.0.41"), or it may restart that server through the tunnel.

## Done when

- `herdr-app check` passes for `glass`, `glass-topbar`, `glass-spaces`, `glass-agents`, `glass-pane`, `adb-devices` and `adb-screen`, and `herdr-app status` shows no errors after `layout.switch {"name":"glass"}`.
- After a restart, the sidebar and tab labels render in Plus Jakarta Sans.
- The desktop shows through the window, blurred; the sidebar is visibly denser than the work area.
- Each space with agents lists them right under it; clicking one focuses its pane.
- `ctrl-shift-j` opens the agent jumper.
- With a phone or emulator connected, Devices lists it with a green dot, the screen panel shows its screen and follows taps within a couple of seconds, and Live opens a smooth scrcpy window.
