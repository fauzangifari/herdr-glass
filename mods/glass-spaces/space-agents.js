// Local addition: each space's agents, as sub-rows under the space's row.
// Top-level agents only: a sub-agent (delegate) whose parent is live stays in the Agents list.
// Names and statuses read as they do in the Agents list (tab-names.js and waiting.js are
// copies of glass-agents' own).

import { div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, terminals, panes, spaces, run } from "herdr";
import { leadPanes, title } from "./tab-names.js";
import { agentsWithWaitingAsIdle } from "./waiting.js";

// Lines up the agent's icon under the space's name: the row's 8px padding, the 18px tile, its 9px gap.
const INDENT = 8 + 18 + 9;
const ROW_HEIGHT = 28;

// Agents by space id, each with the name it has in the Agents list. Read once per render.
export function agentsBySpace() {
  const all = terminals();
  const live = new Set(all.filter((t) => t.state === "live").map((t) => t.address));
  const parentOf = new Map(all.map((t) => [t.address, t.parent]));
  const list = agentsWithWaitingAsIdle(agents(), all).filter((a) => !live.has(parentOf.get(a.address)));
  const names = agentNames(list);
  const out = new Map();
  for (const a of list) {
    if (!out.has(a.space)) out.set(a.space, []);
    out.get(a.space).push({ ...a, label: names.get(a.address) });
  }
  return out;
}

// A tab someone named or the agent's own title; an automatic tab number reads as the program's name.
function agentNames(list) {
  const perTab = new Map();
  for (const a of list) perTab.set(a.tab, (perTab.get(a.tab) ?? 0) + 1);
  const leads = leadPanes(panes());
  const tabs = new Map(spaces().flatMap((s) => s.tabs).map((tab) => [tab.id, tab]));
  return new Map(list.map((a) => {
    const tab = tabs.get(a.tab);
    const many = perTab.get(a.tab) > 1;
    const named = tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : a.title;
    const label = !named || /^\d+$/.test(named) ? a.program?.name || a.title || "agent" : named;
    return [a.address, label];
  }));
}

function icon(p, size) {
  if (!p?.icon) return div().size(size).flex_none();
  return p.tint ? svg(p.icon).size(size).flex_none() : image(p.icon).w(size).h(size).flex_none();
}

// The same marks as the Agents list: a fading dot while working, "Needs you" when blocked,
// a steady dot when done, an empty slot when idle so rows stay aligned.
function status(t, s) {
  if (s === "working") return div().size(7).mx(3).flex_none().rounded(4).bg(t.working).loop("opacity", { from: 0.25, to: 1, period: 1700 });
  if (s === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
  if (s === "done") return div().size(7).mx(3).flex_none().rounded(4).bg(t.done);
  return div().size(7).mx(3).flex_none();
}

// `indent`: where the icon starts; a worktree space's agents line up under its name, past the branch icon.
export function agentRow(t, a, indent = INDENT) {
  const on = a.focused;
  const bright = on || a.status === "blocked" || a.status === "done";
  return h_flex()
    .id(`space-agent-${a.address}`)
    .h(ROW_HEIGHT)
    .flex_none()
    .pl(indent)
    .pr(8)
    .gap(8)
    .items_center()
    .rounded(8)
    .text_size(13)
    .text_color(bright ? t.foreground : t.muted)
    .cursor_pointer()
    .when(on, (el) => el.bg(t.raised))
    .hover((s) => s.bg(t.hover))
    .on_click(() => run("pane.focus", { pane: a.pane }))
    .child(icon(a.program, 14))
    .child(div().flex_1().min_w(0).truncate().child(a.label))
    .child(status(t, a.status));
}
