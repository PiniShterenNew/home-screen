import { flushSync } from "react-dom";

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Changes what is on screen and lets the browser carry the old picture into the new one. A sheet slides away, anything else just changes. */
export function smoothly(update: () => void, way = "") {
  if (!document.startViewTransition || calm.matches) return update();
  document.documentElement.dataset.way = way;
  document.startViewTransition(() => flushSync(update));
}

let click: HTMLLabelElement | undefined;
/** A short tick under the finger. An iPhone gives one only for its own switch, so a hidden one is flipped. */
export function tap() {
  if (navigator.vibrate) { navigator.vibrate(12); return; }
  if (!click) {
    click = document.createElement("label");
    click.ariaHidden = "true";
    click.style.display = "none";
    click.innerHTML = '<input type="checkbox" switch>';
    document.head.append(click);
  }
  click.click();
}

/** What was sent rolls up out of the display, a line of dots at a time. */
export function rollUp(area: HTMLTextAreaElement) {
  if (calm.matches) return;
  const sent = Object.assign(document.createElement("div"), { className: "sent", textContent: area.value, ariaHidden: "true" });
  area.after(sent);
  sent.animate({ transform: ["none", `translateY(-${sent.offsetHeight + 16}px)`] }, { duration: 420, easing: "steps(12)" }).onfinish = () => sent.remove();
  area.animate({ opacity: [0, 0] }, 420);
}
