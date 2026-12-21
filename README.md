# Glass for Herdr

A frosted-glass layout for the [Herdr App](https://herdr.dev): blurred, translucent dark window, smoked-glass sidebar, clear pane cards with a blue focus ring, Plus Jakarta Sans for the UI, and each space's agents listed right under it.

![Glass](preview.png)

Its sidebar, agents list and pane headers are modified copies of [Coordinator](https://github.com/petekp/coordinator) by Pete Petrash (MIT), renamed `glass-*` so they never replace an installed Coordinator. See `NOTICE`.

## Install

Ask your agent:

```
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/fauzangifari/herdr-glass
```

Or by hand:

```sh
cp layouts/glass.json layouts/glass.svg ~/.config/herdr-app/layouts/
cp -r mods/glass mods/glass-* ~/.config/herdr-app/mods/
# merge keys.json's "layout:glass" section into ~/.config/herdr-app/keys.json
herdr-app do layout.switch '{"name":"glass"}'
```

Restart Herdr once so it loads the font (and, on Windows, turns on window transparency). `ctrl-shift-l` switches back to your other layouts.

What the mods run: `hc` and `git` (spaces, branches, agent labels) and `scutil`/`hostname` (machine tag in pane headers). Nothing reaches the network.

## Keys

- `ctrl-shift-j`: agent jumper.
- `ctrl-shift-b`: fold the sidebar.

## Files

- `layouts/glass.json`: the layout and its colors.
- `layouts/glass.svg`: its picture in Settings.
- `keys.json`: the layout's keys.
- `mods/glass/`: carries [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) (SIL OFL 1.1). Draws nothing.
- `mods/glass-topbar`, `glass-spaces`, `glass-agents`, `glass-pane`: the panels.
- `RECIPE.md`: the brief an agent can rebuild it from.

## Tuning

The look is the `colors` block at the root of `layouts/glass.json`. Lower the alpha of `background` for more see-through, raise `chrome` to keep the sidebar readable. See `RECIPE.md` → Watch out.

## License

MIT (`LICENSE`); the `glass-*` panels also carry Coordinator's MIT notice (`licenses/coordinator-LICENSE.txt`). Font: SIL Open Font License 1.1 (`mods/glass/fonts/OFL.txt`).
