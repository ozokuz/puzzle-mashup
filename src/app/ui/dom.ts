export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

/**
 * Runs when the mouse really moves over an element. The browser also reports a move when the page shifts under a
 * resting mouse, and that must not take the focus from someone using a keyboard or controller.
 */
export function onPointerMoved(element: HTMLElement, run: () => void): void {
  element.addEventListener("pointermove", ({ movementX, movementY }) => {
    if (movementX !== 0 || movementY !== 0) run();
  });
}
