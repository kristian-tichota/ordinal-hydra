import { UPDATES } from "../../config";
import { h, put } from "../dom";
import { type View, section } from "../kit";

/** Creates the Updates view: each released version with its date and notes. */
export function updatesView(): View {
  const root = h("div", "updates");
  for (const u of UPDATES) {
    const sec = section(root, u.version);
    sec.value.textContent = u.date;
    put(sec.box, put(h("ul"), ...u.notes.map((n) => h("li", "", n))));
  }
  return { root, update: () => undefined };
}
