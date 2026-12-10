/** Creates an element with an optional class and text. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

export function put<T extends HTMLElement>(parent: T, ...kids: (Node | string | null | false)[]): T {
  for (const k of kids) if (k) parent.append(k);
  return parent;
}

export function button(label: string, onClick: () => void, cls = "", title = ""): HTMLButtonElement {
  const b = h("button", cls);
  b.type = "button";
  b.innerHTML = label;
  if (title) b.title = title;
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
}

const svg = (body: string): string => `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const ICON = {
  play: svg('<path d="M4 2.5v11l9-5.5z"/>'),
  pause: svg('<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/>'),
  prev: svg('<path d="M12 2.5v11L5 8zM3 2.5h2v11H3z"/>'),
  next: svg('<path d="M4 2.5v11L11 8zM11 2.5h2v11h-2z"/>'),
  back: svg('<path d="M14 2.5v11L8 8zM8 2.5v11L2 8z"/>'),
  forward: svg('<path d="M2 2.5v11L8 8zM8 2.5v11L14 8z"/>'),
  replay: svg('<path d="M8 2a6 6 0 1 1-5.6 3.9l1.9.7A4 4 0 1 0 8 4v2L4.5 3 8 0z"/>'),
  full: svg('<path d="M2 2h5v2H4v3H2zM9 2h5v5h-2V4H9zM2 9h2v3h3v2H2zM12 9h2v5H9v-2h3z"/>'),
  soundOn: svg('<path d="M2 6h3l4-3.5v11L5 10H2z"/><path d="M11 5.2a4 4 0 0 1 0 5.6l-1-1a2.6 2.6 0 0 0 0-3.6zM12.6 3.6a6.3 6.3 0 0 1 0 8.8l-1-1a4.9 4.9 0 0 0 0-6.8z"/>'),
  soundOff: svg('<path d="M2 6h3l4-3.5v11L5 10H2z"/><path d="M10.5 5.5l1-1L13 6l1.5-1.5 1 1L14 7l1.5 1.5-1 1L13 8l-1.5 1.5-1-1L12 7z"/>'),
  moon: svg('<path d="M13 10.5A6 6 0 0 1 5.5 3a6 6 0 1 0 7.5 7.5z"/>'),
  sun: svg('<circle cx="8" cy="8" r="3"/><path d="M7.3 0h1.4v2.5H7.3zM7.3 13.5h1.4V16H7.3zM0 7.3h2.5v1.4H0zM13.5 7.3H16v1.4h-2.5zM2.2 3.2l1-1 1.8 1.8-1 1zM11 12l1-1 1.8 1.8-1 1zM11 4l1.8-1.8 1 1L12 5zM2.2 12.8 4 11l1 1-1.8 1.8z"/>'),
  fold: svg('<path d="M2 2h2v12H2zM12.5 3.5 8 8l4.5 4.5-1.4 1.4L5.2 8l5.9-5.9z"/>'),
  unfold: svg('<path d="M2 2h2v12H2zM6.5 3.5 11 8l-4.5 4.5 1.4 1.4L13.8 8 7.9 2.1z"/>'),
  note: svg('<path d="M3 2h10v8l-4 4H3zM9 10v3l3-3z"/>'),
};

let toastEl: HTMLElement | null = null;
let toastTimer = 0;

export function toast(text: string): void {
  if (!toastEl) document.body.append((toastEl = h("div", "toast")));
  toastEl.textContent = text;
  toastEl.classList.add("shown");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl?.classList.remove("shown"), 2200);
}

/** Grows a text area to fit its text. */
export function fit(t: HTMLTextAreaElement): void {
  t.style.height = "auto";
  t.style.height = `${t.scrollHeight + 2}px`;
}

export function ago(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString();
}
