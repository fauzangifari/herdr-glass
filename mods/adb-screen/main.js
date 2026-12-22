// The screen of one Android device, live-ish, beside the terminals. It shows the device the
// Devices panel (adb-devices) last sent here with its Screen button, or else the first one ready.
// The device can be on another machine: the picture comes through herdr-core (`hc exec --on`),
// so an emulator on the lab box shows on the laptop. Click to tap, drag to swipe, scroll to scroll.
//
// Frames are `adb exec-out screencap -p`, about one a second per slot; two slots run staggered.

import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, run, theme, window, appHome, checking, shared, setShared, layout, spaces } from "herdr";

const NODE = "screen"; // the block id in the layout
const SLOTS = 2; // captures in flight at once
const NAMES = 4; // frames kept on disk per slot
const SIZE_MS = 5000; // how often to re-read the screen size (rotation)
const TAP_SLOP = 12; // device px a press may move and still be a tap

const on = (key) => (key ? key : null);
const pick = (list, want) =>
  list.find((d) => want && d.key === want.key && d.serial === want.serial) ?? list[0] ?? null;

// Is our block hidden in the shown layout? Unknown shapes count as shown.
function hidden(node) {
  if (!node || typeof node !== "object") return null;
  if (node.id === NODE) return Boolean(node.hidden);
  for (const child of node.children ?? []) {
    const h = hidden(child);
    if (h !== null) return h || Boolean(node.hidden);
  }
  return null;
}

export default class AdbScreen extends View {
  init(_props, cx) {
    this.device = null; // {key, adb, serial, model}
    this.size = null; // {w, h} in device px, as the screen is turned now
    this.sizeAt = 0;
    this.frame = null; // path shown, relative to the app folder
    this.prev = null; // the frame before it
    this.version = 0;
    this.error = null;
    this.fails = 0;
    this.paused = false;
    this.press = null;
    this.seq = [];
    this.iid = Math.random().toString(36).slice(2, 8); // this copy's file prefix
    this.wheel = 0;
    this.wheelBusy = false;
    if (checking()) return;
    this.clearShots();
    for (let slot = 0; slot < SLOTS; slot++) {
      cx.spawn(async (cx) => {
        await cx.sleep(slot * 450);
        this.loop(cx, slot);
      });
    }
  }

  // Pictures left by earlier copies; one still being read stays until next time.
  clearShots() {
    const windows = window()?.platform === "windows";
    const dir = `${appHome()}/data/adb-screen`;
    const done = windows
      ? exec("cmd", ["/d", "/c", "del", "/q", `${dir.replace(/\//g, "\\")}\\*.png*`], { timeout: 5000 })
      : exec("sh", ["-c", 'rm -f "$1"/*.png*', "sh", dir], { timeout: 5000 });
    done.catch(() => {});
  }

  remove(name) {
    const windows = window()?.platform === "windows";
    const path = `${appHome()}/data/adb-screen/${name}`;
    (windows
      ? exec("cmd", ["/d", "/c", "del", "/q", path.replace(/\//g, "\\")], { timeout: 5000 })
      : exec("rm", ["-f", path], { timeout: 5000 })).catch(() => {});
  }

  active() {
    if (this.paused || window()?.visible === false) return false;
    return hidden(layout()) !== true;
  }

  current() {
    const list = Array.isArray(shared("adb.devices")) ? shared("adb.devices") : [];
    return pick(list, shared("adb.screen"));
  }

  // A copy that is replaced (layout reloaded, block removed) stops its capture loops here.
  async close() {
    this.closed = true;
  }

  async loop(cx, slot) {
    while (!this.closed) {
      const device = this.current();
      if (!device || !this.active()) {
        if (device?.serial !== this.device?.serial) { this.device = device; cx.notify(); }
        await cx.sleep(1000);
        continue;
      }
      if (device.key !== this.device?.key || device.serial !== this.device?.serial) {
        this.device = device;
        this.size = null;
        this.frame = null;
        this.prev = null;
        cx.notify();
      }
      if (Date.now() - this.sizeAt > SIZE_MS) {
        this.sizeAt = Date.now();
        this.readSize(device).then((size) => { if (size) { this.size = size; cx.notify(); } });
      }
      // Every frame gets a new file name: Herdr keeps a picture per path and doesn't look at
      // the file again, and Windows won't replace a picture while it is being read.
      const seq = (this.seq[slot] = (this.seq[slot] ?? 0) + 1);
      const name = `${this.iid}-${slot}-${seq}.png`;
      const ok = await this.capture(device, name);
      if (ok) {
        this.prev = this.frame; // stays drawn under the new one while it loads: no flicker
        this.frame = `data/adb-screen/${name}`;
        this.fails = 0;
        if (seq > NAMES) this.remove(`${this.iid}-${slot}-${seq - NAMES}.png`);
        this.version++;
        this.error = null;
      } else if (++this.fails > NAMES * SLOTS) {
        this.error = "No picture from the device";
        await cx.sleep(1500);
      }
      cx.notify();
    }
  }

  // `cur=1080x2400` from the window manager: the size as the screen is turned right now.
  async readSize(d) {
    try {
      const r = await exec(d.adb, ["-s", d.serial, "shell", "dumpsys window displays | grep -o 'cur=[0-9]*x[0-9]*' | head -1"],
        { on: on(d.key), timeout: 8000 });
      const m = r.stdout.match(/cur=(\d+)x(\d+)/);
      return m ? { w: Number(m[1]), h: Number(m[2]) } : null;
    } catch {
      return null;
    }
  }

  async capture(d, name) {
    const windows = window()?.platform === "windows";
    const sep = windows ? "\\" : "/";
    const dir = [appHome(), "data", "adb-screen"].join(sep);
    const out = `${dir}${sep}${name}`;
    const grab = d.key
      ? ["hc", "exec", "--on", d.key, d.adb, "-s", d.serial, "exec-out", "screencap", "-p"]
      : [d.adb, "-s", d.serial, "exec-out", "screencap", "-p"];
    try {
      const r = windows
        ? await exec("cmd", ["/d", "/c", `${appHome()}\\mods\\adb-screen\\capture.cmd`.replace(/\//g, "\\"), out.replace(/\//g, "\\"), ...grab], { timeout: 20000 })
        : await exec("sh", ["-c", 'out=$1; shift; mkdir -p "$(dirname "$out")" && "$@" > "$out.part" && [ -s "$out.part" ] && mv "$out.part" "$out"', "sh", out, ...grab], { timeout: 20000 });
      return r.code === 0;
    } catch {
      return false;
    }
  }

  // A smooth live window (scrcpy) in its own tab on this computer: scrcpy runs here and reaches a
  // device on another machine through ssh. This panel pauses meanwhile; ▶ resumes it.
  live(cx) {
    const d = this.device;
    if (!d) return;
    const windows = window()?.platform === "windows";
    const title = d.model || d.serial;
    const argv = windows
      ? ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
         `${appHome()}/mods/adb-screen/live.ps1`.replace(/\//g, "\\"),
         "-Serial", d.serial, "-Machine", d.key || "", "-Title", title]
      : ["sh", `${appHome()}/mods/adb-screen/live.sh`, d.serial, d.key || "", title];
    const name = `live ${title}`;
    const all = spaces();
    const space = all.find((s) => s.active && !s.machine) ?? all.find((s) => !s.machine);
    if (space) run("tab.new", { space: space.id, name, argv });
    else run("space.new", { name: "adb", tab: name, argv });
    this.paused = true;
    cx.notify();
  }

  input(args, cx) {
    const d = this.device;
    if (!d) return;
    cx.spawn(async () => {
      try { await exec(d.adb, ["-s", d.serial, "shell", "input", ...args.map(String)], { on: on(d.key), timeout: 10000 }); } catch {}
    });
  }

  // Window point → device px, through the picture's contain fit inside the element.
  toDevice(point, origin, bounds) {
    if (!this.size || !bounds) return null;
    const { w, h } = this.size;
    const scale = Math.min(bounds.width / w, bounds.height / h);
    const ox = (bounds.width - w * scale) / 2;
    const oy = (bounds.height - h * scale) / 2;
    const x = Math.round((point.x - origin.x - ox) / scale);
    const y = Math.round((point.y - origin.y - oy) / scale);
    return x < 0 || y < 0 || x > w || y > h ? null : { x, y };
  }

  down(e) {
    if (e.button !== "left" || !e.local_position || !e.bounds) return;
    const origin = { x: e.position.x - e.local_position.x, y: e.position.y - e.local_position.y };
    const at = this.toDevice(e.position, origin, e.bounds);
    if (at) this.press = { at, origin, bounds: e.bounds, time: Date.now() };
  }

  up(e, cx) {
    const p = this.press;
    this.press = null;
    if (!p || e.button !== "left") return;
    const end = this.toDevice(e.position, p.origin, p.bounds) ?? p.at;
    const moved = Math.hypot(end.x - p.at.x, end.y - p.at.y);
    const held = Date.now() - p.time;
    if (moved < TAP_SLOP && held < 450) this.input(["tap", p.at.x, p.at.y], cx);
    else this.input(["swipe", p.at.x, p.at.y, end.x, end.y, Math.max(80, Math.min(held, 1500))], cx);
  }

  // Wheel and trackpad: gathered for a moment, then sent as one swipe from the middle.
  scroll(e, cx) {
    if (!this.size) return;
    this.wheel += e.delta.y;
    if (this.wheelBusy) return;
    this.wheelBusy = true;
    cx.spawn(async (cx) => {
      await cx.sleep(120);
      const { w, h } = this.size;
      const dy = Math.max(-h * 0.6, Math.min(h * 0.6, this.wheel * 3));
      this.wheel = 0;
      this.wheelBusy = false;
      if (Math.abs(dy) < 4) return;
      const x = Math.round(w / 2), y = Math.round(h / 2);
      this.input(["swipe", x, y - Math.round(dy / 2), x, y + Math.round(dy / 2), 150], cx);
    });
  }

  button(t, id, label, action, active = false) {
    return div().id(id).px(7).h(22).flex().items_center().justify_center().rounded(6).text_size(11.5)
      .text_color(active ? t.foreground : t.muted)
      .when(active, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click(action).child(label);
  }

  render(cx) {
    const t = theme();
    const d = this.device ?? this.current();
    const list = Array.isArray(shared("adb.devices")) ? shared("adb.devices") : [];
    const name = d ? `${d.model || d.serial}${d.key ? ` · ${d.key}` : ""}` : "No device";
    const next = () => {
      if (list.length < 2 || !d) return;
      const i = list.findIndex((x) => x.key === d.key && x.serial === d.serial);
      const n = list[(i + 1) % list.length];
      setShared("adb.screen", { key: n.key, serial: n.serial });
    };

    const screen = this.frame
      ? div().id("frame").size_full().relative()
          .when(Boolean(this.prev), (el) => el.child(image(this.prev).absolute().inset_0().size_full()))
          .child(image(this.frame).absolute().inset_0().size_full())
          .on_mouse_down("left", (e) => this.down(e))
          .on_window_mouse_up("left", (e, cx) => this.up(e, cx))
          .on_scroll_wheel((e, cx) => this.scroll(e, cx))
      : div().size_full().flex().items_center().justify_center().text_size(12).text_color(t.dim)
          .child(!d ? "No device ready. Plug one in or start an emulator." : this.paused ? "Paused" : "Waiting for the first picture…");

    return v_flex().size_full().rounded(10).overflow_hidden().border_1().border_color(t.border).bg(t.canvas)
      .child(h_flex().h(30).px(6).gap(2).items_center().border_b_1().border_color(t.border)
        .child(div().id("device").flex_1().min_w(0).px(4).text_size(12).text_color(t.muted).truncate()
          .when(list.length > 1, (el) => el.hover((s) => s.text_color(t.foreground)).on_click(next))
          .child(name))
        .when(Boolean(d), (el) => el.child(this.button(t, "live", "Live ↗", (_e, cx) => this.live(cx))))
        .child(this.button(t, "pause", this.paused ? "▶" : "❚❚", (_e, cx) => { this.paused = !this.paused; cx.notify(); }, this.paused))
        .child(this.button(t, "close", "✕", () => run("layout.hide", { id: NODE }))))
      .child(div().flex_1().min_h(0).p(8).child(screen))
      .when(Boolean(this.error), (el) => el.child(div().px(10).pb(4).text_size(10.5).text_color(t.blocked).child(this.error)))
      .child(h_flex().h(34).gap(4).items_center().justify_center().border_t_1().border_color(t.border)
        .child(this.button(t, "back", "◀ Back", (_e, cx) => this.input(["keyevent", 4], cx)))
        .child(this.button(t, "home", "● Home", (_e, cx) => this.input(["keyevent", 3], cx)))
        .child(this.button(t, "recents", "■ Apps", (_e, cx) => this.input(["keyevent", 187], cx))));
  }
}
