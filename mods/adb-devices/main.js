// ADB devices on every machine Herdr knows: this computer and each machine added with
// `hc machine add` (a lab box over ssh, say). Each machine runs its own `adb devices -l`
// through herdr-core, so a phone or emulator plugged into the lab shows up here on the laptop.
// Logcat and Shell open a tab in a space on the device's machine, so they run where the device is.

import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, machines, spaces, run, theme, window, home, checking, shared, setShared } from "herdr";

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

  actionButton(t, id, label, action) {
    return div().id(id).px(6).h(20).flex().items_center().rounded(5).text_size(11).text_color(t.muted)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click(action).child(label);
  }

  deviceRow(t, key, d) {
    const ok = d.state === "device";
    const color = ok ? t.done : d.state === "unauthorized" ? t.blocked : t.dim;
    const label = d.model || d.serial;
    const note = d.state === "unauthorized" ? "allow USB debugging on the device" : d.state !== "device" ? d.state : d.emulator ? "emulator" : d.usb ? "usb" : "wi-fi";
    const id = `${key}-${d.serial}`;
    // Name and note on top, the actions on a line of their own so a narrow sidebar keeps the name.
    return v_flex().id(`row-${id}`).px(8).py(4).gap(2).rounded(6).hover((s) => s.bg(t.hover))
      .child(h_flex().gap(8).items_center()
        .child(div().size(7).flex_none().rounded(4).bg(color))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(12.5).text_color(ok ? t.foreground : t.muted).truncate().child(label))
          .child(div().text_size(10.5).text_color(t.dim).truncate().child(`${d.serial} · ${note}`))))
      .when(ok, (el) => el.child(h_flex().pl(9).gap(2).items_center()
        .child(this.actionButton(t, `screen-${id}`, "Screen", () => this.screen(key, d)))
        .child(this.actionButton(t, `logcat-${id}`, "Logcat", () => this.open(key, d, ["logcat"], `logcat ${label}`)))
        .child(this.actionButton(t, `shell-${id}`, "Shell", () => this.open(key, d, ["shell"], `shell ${label}`)))));
  }

  render(cx) {
    const t = theme();
    const keys = this.machineKeys().filter((k) => this.adb[k]);
    const total = keys.reduce((n, k) => n + (this.devices[k]?.length ?? 0), 0);
    const grouped = keys.length > 1;
    const body = keys.flatMap((key) => {
      const list = this.devices[key] ?? [];
      const header = grouped
        ? [h_flex().px(8).pt(6).pb(2).gap(6).items_center().text_size(11).text_color(t.dim)
            .child(div().child(key === LOCAL ? "This computer" : key))
            .when(this.down[key], (el) => el.child(div().text_color(t.blocked).child("unreachable")))]
        : [];
      const rows = list.length
        ? list.map((d) => this.deviceRow(t, key, d))
        : [div().px(8).py(4).text_size(11.5).text_color(t.dim).child("No devices")];
      return [...header, ...rows];
    });
    const looking = this.machineKeys().some((k) => this.adb[k] === undefined);
    return v_flex().size_full().bg(t.chrome).pt(6).pb(4).px(6).gap(1).overflow_y_scrollbar()
      .child(h_flex().px(8).h(24).gap(6).items_center()
        .child(div().text_size(12).text_color(t.muted).child("Devices"))
        .child(div().text_size(11).text_color(t.dim).child(total ? String(total) : ""))
        .child(div().flex_1())
        .child(this.actionButton(t, "refresh", "↻", (_e, cx) => { this.adb = Object.fromEntries(Object.entries(this.adb).filter(([, v]) => v)); this.refresh(cx); })))
      .when(keys.length === 0, (el) => el.child(div().px(8).py(4).text_size(11.5).text_color(t.dim)
        .child(looking ? "Looking for adb…" : "adb not found on any machine")))
      .children(body);
  }
}
