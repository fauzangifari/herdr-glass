// The sidebar's top row without Herdr's logo and name: search and the sidebar toggle.
// The icons are the shipped workspace-chrome mod's. Where the system draws no window buttons
// (Windows, Linux) they live in the tab bar, which glass-agents hides in a pinned agent's tab:
// this row draws them while the tab bar is hidden.
// From coordinator-topbar (petekp/coordinator, MIT), without its GitHub update check.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, run, window, shared, setShared, layout } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

export default class Topbar extends View {
  button(id, label, action) {
    const t = theme();
    return div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  windowButtons(t) {
    const w = window();
    const win = w?.platform === "windows";
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
    return [
      button("minimize", win ? svg("mods/tabs/win-min.svg").size(16) : "\u2212", () => run("window.minimize")),
      button("maximize", win ? svg(`mods/tabs/${w?.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "\u25a1", () => run("window.maximize")),
      button("close-window", win ? svg("mods/tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close")),
    ];
  }
  render() {
    const t = theme();
    const collapsed = narrow();
    const tabBarHidden = Boolean(find(layout(), "tabs")?.hidden);
    const showWindowButtons = Boolean(window()?.buttons) && tabBarHidden && !collapsed;
    return h_flex().size_full().bg(t.chrome).pl(collapsed ? 6 : 14).pr(10).gap(4).items_center().text_size(13.5)
      .when(window()?.platform === "macos" && !window()?.fullscreen && !collapsed, el => el.pl(76))
      .when(!collapsed, el => el.child(div().flex_1()))
      .when(!collapsed, el => el.child(this.button("search", svg("mods/workspace-chrome/search.svg").size(15), () => run("mod.open", { name: "picker" }))))
      // On the macOS rail the traffic lights fill the row; the agents list's » unfolds it.
      .when(!(collapsed && window()?.platform === "macos"), el => el.child(this.button("sidebar-toggle", svg("mods/workspace-chrome/sidebar.svg").size(15), toggleSidebar)))
      .when(showWindowButtons, el => el.child(div().w(1).h(16).mx(2).flex_none().bg(t.border)).children(this.windowButtons(t)));
  }
}
