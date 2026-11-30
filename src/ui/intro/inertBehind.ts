/**
 * A dialog that owns the screen keeps the keyboard and the screen reader's cursor inside it (Gremlin 2: during the intro,
 * Tab left its dialog and reached the game's buttons behind it: Luz, Bitácora, Silenciar). Every sibling of `el` and of
 * each of its ancestors below `top` (the page's <body>) gets `inert` while it is open: no focus, no clicks, not read.
 * Returns the restorer, which gives back exactly what it took (what was already inert stays so); a second call does
 * nothing.
 */
export function inertBehind(el: HTMLElement, top: HTMLElement): () => void {
  const changed: HTMLElement[] = [];
  for (let node: HTMLElement = el; node !== top && node.parentElement; node = node.parentElement) {
    for (const sib of Array.from(node.parentElement.children) as HTMLElement[]) {
      if (sib === node || sib.inert) continue;
      sib.inert = true;
      changed.push(sib);
    }
  }
  return () => {
    for (const n of changed.splice(0)) n.inert = false;
  };
}
