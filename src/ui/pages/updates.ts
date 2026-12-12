import { UPDATES } from "../../config";
import { h } from "../dom";
import { prose } from "../format";
import { type View, section } from "../kit";

/** Creates the Updates view: each released version with its date and notes. */
export function updatesView(): View {
  const root = h("div", "updates");
  for (const u of UPDATES) {
    const sec = section(root, u.version);
    sec.value.textContent = u.date;
    const list = sec.box.appendChild(h("ul"));
    for (const n of u.notes) list.appendChild(h("li")).innerHTML = prose(n);
  }
  return { root, update: () => undefined };
}
