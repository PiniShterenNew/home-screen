import { flushSync } from "react-dom";

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Changes what is on screen and lets the browser carry the old picture into the new one. Way says where a page comes from. */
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

/** The paper just written on flies up into the television. */
export function fly(paper: HTMLElement, screen: HTMLElement) {
  if (calm.matches) return;
  const a = paper.getBoundingClientRect(), b = screen.getBoundingClientRect(), copy = paper.cloneNode(true) as HTMLElement;
  copy.querySelector("textarea")!.value = paper.querySelector("textarea")!.value;
  copy.className += " flying";
  Object.assign(copy.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(copy);
  // it lands where the television puts its note: the right end of the row of cards
  const scale = (b.width * 0.32) / a.width, x = b.left + b.width * 0.79 - (a.left + a.width / 2), y = b.top + b.height * 0.68 - (a.top + a.height / 2);
  copy.animate([
    { transform: "none", offset: 0, easing: "cubic-bezier(.3,0,.5,1)" },
    { transform: `translate(${x * 0.15}px, ${y * 0.3 - 26}px) scale(.86) rotate(-2.5deg)`, offset: 0.38, easing: "cubic-bezier(.5,0,.2,1)" },
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 1, offset: 0.88 },
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0, offset: 1 },
  ], { duration: 760, fill: "forwards" }).onfinish = () => copy.remove();
  paper.animate([{ transform: "translateY(22px) scale(.95)", opacity: 0 }, { transform: "translateY(22px) scale(.95)", opacity: 0, offset: 0.35 }, { transform: "none", opacity: 1 }], { duration: 620, easing: "cubic-bezier(.2,.9,.3,1)" });
  screen.animate([{ transform: "none" }, { transform: "none", offset: 0.55 }, { transform: "scale(1.02)", offset: 0.75 }, { transform: "none" }], { duration: 980, easing: "ease-out" });
}
