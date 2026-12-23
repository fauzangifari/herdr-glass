// ADB devices on every machine Herdr knows: this computer and each machine added with
// `hc machine add` (a lab box over ssh, say). Each machine runs its own `adb devices -l`
// through herdr-core, so a phone or emulator plugged into the lab shows up here on the laptop.
// Logcat and Shell open a tab in a space on the device's machine, so they run where the device is.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, machines, spaces, run, theme, window, home, checking, shared, setShared, layout } from "herdr";

const POLL_MS = 4000;
const LOCAL = ""; // key for this computer

// Where adb usually lives when it isn't on PATH. Remote machines are asked through `sh`.
const LOCAL_CANDIDATES = {
  windows: ["AppData/Local/Android/Sdk/platform-tools/adb.exe"],
  macos: ["Library/Android/sdk/platform-tools/adb"],
  linux: ["Android/Sdk/platform-tools/adb"],
};
const FIND_ADB_SH =
  'for p in "$ANDROID_HOME" "$ANDROID_SDK_ROOT" "$HOME/Android/Sdk" "$HOME/Library/Android/sdk"; do ' +
  '[ -n "$p" ] && [ -x "$p/platform-tools/adb" ] && echo "$p/platform-tools/adb" && exit 0; done; exit 1';

const PHONE = "mods/adb-devices/smartphone.svg";
const REFRESH = "mods/adb-devices/refresh.svg";
const LOGCAT = "mods/workspace-chrome/file-text.svg";
const SHELL = "mods/workspace-chrome/terminal.svg";
const RAIL_CELL = 32;

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}
// The sidebar shrunk to its rail, the same test the Spaces and Agents lists use.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

const on = (key) => (key === LOCAL ? null : key);

async function works(path, key) {
  try {
    return (await exec(path, ["version"], { on: on(key), timeout: 8000 })).code === 0;
  } catch {
    return false;
  }
}

// The adb to run on a machine, or null when it has none.
async function findAdb(key) {
  if (await works("adb", key)) return "adb";
  if (key === LOCAL) {
    const platform = window()?.platform ?? "linux";
    for (const rel of LOCAL_CANDIDATES[platform] ?? []) {
      const path = `${home()}/${rel}`;
      if (await works(path, key)) return path;
    }
    if (platform === "windows") return null;
  }
  try {
    const r = await exec("sh", ["-c", FIND_ADB_SH], { on: on(key), timeout: 8000 });
    const path = r.code === 0 ? r.stdout.trim() : "";
    return path && (await works(path, key)) ? path : null;
  } catch {
    return null;
  }
}

// `adb devices -l` → [{serial, state, model, usb}]
function parseDevices(stdout) {
  return stdout
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [serial, state, ...rest] = line.split(/\s+/);
      const info = Object.fromEntries(rest.filter((w) => w.includes(":")).map((w) => w.split(/:(.*)/s).slice(0, 2)));
      const model = (info.model ?? info.product ?? "").replace(/_/g, " ");
      return { serial, state, model, usb: Boolean(info.usb), emulator: serial.startsWith("emulator-") };
    })
    .filter((d) => d.serial && d.state);
}

export default class AdbDevices extends View {
  init(_props, cx) {
    this.adb = {}; // machine key → adb path, null (none), or undefined (not looked yet)
    this.devices = {}; // machine key → device list
    this.down = {}; // machine key → true when unreachable
    this.busy = false;
    this.hovered = null; // row under the pointer
    try { this.folded = new Set(JSON.parse(localStorage.getItem("devices.folded") ?? "[]")); } catch { this.folded = new Set(); }
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(POLL_MS, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx);
    });
  }

  machineKeys() {
    return [LOCAL, ...machines().map((m) => m.name).filter((n) => n !== null)];
  }

  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      await Promise.all(
        this.machineKeys().map(async (key) => {
          try {
            if (this.adb[key] === undefined) this.adb[key] = await findAdb(key);
            if (!this.adb[key]) return;
            const r = await exec(this.adb[key], ["devices", "-l"], { on: on(key), timeout: 10000 });
            this.devices[key] = r.code === 0 ? parseDevices(r.stdout) : [];
            this.down[key] = false;
          } catch {
            // Unreachable machine: keep its adb path, look again next round.
            this.down[key] = true;
            this.devices[key] = [];
          }
        }),
      );
      this.busy = false;
      this.publish();
      cx.notify();
    });
  }

  // Ready devices for the screen panel (adb-screen), only when the list changes.
  publish() {
    const ready = this.machineKeys().flatMap((key) =>
      (this.devices[key] ?? []).filter((d) => d.state === "device" && this.adb[key])
        .map((d) => ({ key, adb: this.adb[key], serial: d.serial, model: d.model })));
    const text = JSON.stringify(ready);
    if (text !== JSON.stringify(shared("adb.devices") ?? [])) setShared("adb.devices", ready);
  }

  // Shows the device in the screen panel beside the terminals.
  screen(key, d) {
    setShared("adb.screen", { key, serial: d.serial });
    try { run("layout.show", { id: "screen" }); } catch {}
  }

  // A tab running adb on the device's machine: in the shown space if it lives there, else the
  // first space on that machine, else a new "adb" space there.
  open(key, device, args, name) {
    const argv = [this.adb[key], "-s", device.serial, ...args];
    const machine = on(key);
    const all = spaces();
    const space = all.find((s) => s.active && s.machine === machine) ?? all.find((s) => s.machine === machine);
    if (space) run("tab.new", { space: space.id, name, argv });
    else run("space.new", { name: "adb", tab: name, argv, machine: key });
  }

  // Small icon button on a row, like the ones on agent and space rows.
  iconButton(t, id, icon, tip, action) {
    return div().id(id).size(22).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((e, cx) => { cx.stop_propagation(); action(e, cx); })
      .tooltip(tip)
      .child(svg(icon).size(13));
  }

  // A device, drawn like an agent row: icon, name over a small second line, state at the end.
  // Click shows its screen; hovered, Logcat and Shell take the place of the state dot.
  deviceRow(t, key, d, collapsed) {
    const ok = d.state === "device";
    const id = `${key}-${d.serial}`;
    const shown = shared("adb.screen");
    const on = ok && shown?.key === key && shown?.serial === d.serial;
    const color = ok ? t.ansi2 : d.state === "unauthorized" ? t.blocked : t.dim;
    const label = d.model || d.serial;
    const note = d.state === "unauthorized" ? "allow USB debugging" : !ok ? d.state : d.emulator ? "emulator" : d.usb ? "usb" : "wi-fi";
    const pic = svg(PHONE).size(16).flex_none().text_color(on || this.hovered === id ? t.foreground : t.muted);
    const tip = `${label} · ${d.serial} · ${note}`;
    if (collapsed) {
      return h_flex().flex_none().justify_center().child(h_flex().id(`row-${id}`).relative().w(RAIL_CELL).h(26).rounded(6)
        .justify_center().items_center().cursor_pointer()
        .when(on, (el) => el.bg(t.selected))
        .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
        .tooltip(tip)
        .when(ok, (el) => el.on_click(() => this.screen(key, d)))
        .child(pic)
        .child(div().absolute().right(6).bottom(4).size(6).rounded(3).border_1().border_color(t.chrome).bg(color)));
    }
    const hovered = this.hovered === id;
    return h_flex().id(`row-${id}`).px(8).h(32).flex_none().rounded(8).items_center().gap(9).text_size(14)
      .when(on, (el) => el.bg(t.selected))
      .when(ok, (el) => el.cursor_pointer().on_click(() => this.screen(key, d)))
      .hover((s) => s.bg(t.hover))
      .on_hover((h, cx) => {
        if (h) this.hovered = id;
        else if (this.hovered === id) this.hovered = null;
        cx.notify();
      })
      .tooltip(tip)
      .child(pic)
      .child(v_flex().flex_1().min_w(0).justify_center()
        .child(div().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(label))
        .child(div().mt(-3).text_size(9.5).text_color(t.dim).truncate().child(`${d.serial} · ${note}`)))
      .when(ok && hovered, (el) => el.child(h_flex().flex_none().gap(1).items_center()
        .child(this.iconButton(t, `logcat-${id}`, LOGCAT, "Logcat", () => this.open(key, d, ["logcat"], `logcat ${label}`)))
        .child(this.iconButton(t, `shell-${id}`, SHELL, "Shell", () => this.open(key, d, ["shell"], `shell ${label}`)))))
      .when(!(ok && hovered), (el) => el.child(div().size(7).mx(3).flex_none().rounded(4).bg(color)));
  }

  // A machine's header, as in the Spaces list: icon, name, connection dot, fold caret.
  machineHeader(t, key, count, collapsed, cx) {
    const folded = this.folded.has(key);
    const icon = svg(`mods/workspace-chrome/${key === LOCAL ? "monitor" : "server"}.svg`).size(13).flex_none();
    const up = !this.down[key];
    return h_flex().id(`machine-${key || "local"}`).h(26).flex_none().px(collapsed ? 0 : 8).gap(7).items_center()
      .text_size(11).text_color(t.dim).rounded(6).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        folded ? this.folded.delete(key) : this.folded.add(key);
        try { localStorage.setItem("devices.folded", JSON.stringify([...this.folded])); } catch {}
        cx.notify();
      })
      .when(collapsed, (el) => el.mt(4).w(RAIL_CELL).justify_center().tooltip(key === LOCAL ? "This computer" : key).child(icon))
      .when(!collapsed, (el) => el.child(icon)
        .child(div().flex_1().truncate().child(key === LOCAL ? "This computer" : key))
        .when(!up, (el) => el.child(div().flex_none().text_color(t.blocked).child("unreachable")))
        .when(folded && count > 0, (el) => el.child(div().flex_none().child(String(count))))
        .child(div().size(6).rounded(3).flex_none().bg(up ? t.ansi2 : t.dim))
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
  }

  render(cx) {
    const t = theme();
    const collapsed = narrow();
    const keys = this.machineKeys().filter((k) => this.adb[k]);
    const total = keys.reduce((n, k) => n + (this.devices[k]?.length ?? 0), 0);
    const grouped = keys.length > 1;
    const body = keys.flatMap((key) => {
      const list = this.devices[key] ?? [];
      const header = grouped ? [this.machineHeader(t, key, list.length, collapsed, cx)] : [];
      if (grouped && this.folded.has(key)) return header;
      const rows = list.length
        ? list.map((d) => this.deviceRow(t, key, d, collapsed))
        : collapsed ? [] : [h_flex().h(28).flex_none().px(8).items_center().text_size(12).text_color(t.dim).child("No devices")];
      return [...header, ...rows];
    });
    const looking = this.machineKeys().some((k) => this.adb[k] === undefined);
    const refresh = (_e, cx) => {
      this.adb = Object.fromEntries(Object.entries(this.adb).filter(([, v]) => v));
      this.refresh(cx);
    };
    return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13)
      .child(h_flex().h(41).pt(14).pb(5).flex_none().px(collapsed ? 0 : 16).items_center()
        .when(collapsed, (el) => el.justify_center())
        .when(!collapsed, (el) => el.justify_between()
          .child(h_flex().gap(6).items_center()
            .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Devices"))
            .when(total > 0, (el) => el.child(div().flex_none().px(4).h(14).rounded(4).border(1).border_color(t.border)
              .text_size(10.5).text_color(t.dim).flex().items_center().child(String(total))))))
        .child(div().id("refresh").text_color(t.dim).hover((s) => s.text_color(t.foreground))
          .tooltip("Look for devices again").on_click(refresh)
          .child(svg(REFRESH).size(14).flex_none())))
      .when(keys.length === 0 && !collapsed, (el) => el.child(div().px(16).py(4).text_size(12).text_color(t.dim)
        .child(looking ? "Looking for adb…" : "adb not found on any machine")))
      .child(v_flex().id("dev-list").flex_1().min_h(0).px(collapsed ? 0 : 8).pb(8).overflow_y_scrollbar().children(body));
  }
}
