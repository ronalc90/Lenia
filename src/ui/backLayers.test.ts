import { describe, expect, it } from 'vitest';
import { BACK_Z, BackLayers } from './backLayers';

// Gremlin 2 #7: «back» closes what Escape closes, the top layer first (src/platform/backTrap.ts drives it).
describe('the layers back closes (Gremlin 2 #7)', () => {
  const layer = (open: boolean) => {
    const l = { open, closed: 0 };
    return { l, isOpen: () => l.open, close: () => ((l.open = false), l.closed++) };
  };

  it('nothing open: nothing to close, back may leave', () => {
    const ls = new BackLayers();
    const a = layer(false);
    ls.add(BACK_Z.modal, a.isOpen, a.close);
    expect(ls.anyOpen()).toBe(false);
    expect(ls.closeTop()).toBe(false);
    expect(a.l.closed).toBe(0);
  });

  it('the highest open layer closes first: the Tree sheet before the Tree, a modal before the drawer', () => {
    const ls = new BackLayers();
    const tree = layer(true);
    const sheet = layer(true);
    const drawer = layer(true);
    const modal = layer(true);
    ls.add(BACK_Z.tree, tree.isOpen, tree.close);
    ls.add(BACK_Z.treeSheet, sheet.isOpen, sheet.close);
    ls.add(BACK_Z.drawer, drawer.isOpen, drawer.close);
    ls.add(BACK_Z.modal, modal.isOpen, modal.close);
    expect(ls.closeTop()).toBe(true);
    expect(modal.l.open).toBe(false);
    expect(ls.closeTop()).toBe(true);
    expect(sheet.l.open).toBe(false);
    expect(tree.l.open).toBe(true);
    ls.closeTop();
    ls.closeTop();
    expect(ls.anyOpen()).toBe(false);
  });

  it('same level: the one opened last closes first (the store over Settings)', () => {
    const ls = new BackLayers();
    const settings = layer(true);
    const store = layer(true);
    ls.add(BACK_Z.modal, settings.isOpen, settings.close);
    ls.add(BACK_Z.modal, store.isOpen, store.close);
    ls.closeTop();
    expect(store.l.open).toBe(false);
    expect(settings.l.open).toBe(true);
  });

  it('a layer that refuses to close says so (back must not trap the player on it)', () => {
    const ls = new BackLayers();
    ls.add(BACK_Z.modal, () => true, () => {});
    expect(ls.closeTop()).toBe(false);
  });

  it('stacked modals count one each, and back closes them one at a time (code review v0.029 #2)', () => {
    const ls = new BackLayers();
    const stack = ['settings', 'journal'];
    ls.add(BACK_Z.modal, () => stack.length > 0, () => void stack.pop(), () => stack.length);
    expect(ls.openCount()).toBe(2);
    // The modal layer stays open after the first press: still a closed layer, not «would not close».
    expect(ls.closeTop()).toBe(true);
    expect(ls.openCount()).toBe(1);
    expect(ls.closeTop()).toBe(true);
    expect(ls.openCount()).toBe(0);
  });

  it('a sheet inside a modal is a layer of its own: the store\'s detail closes before the store', () => {
    const ls = new BackLayers();
    const store = layer(true);
    const detail = layer(true);
    ls.add(BACK_Z.modal, store.isOpen, store.close);
    ls.add(BACK_Z.modalInner, () => store.l.open && detail.l.open, detail.close);
    expect(ls.openCount()).toBe(2);
    expect(ls.closeTop()).toBe(true);
    expect(store.l.open).toBe(true);
    expect(ls.closeTop()).toBe(true);
    expect(ls.anyOpen()).toBe(false);
  });

  it('a removed layer is forgotten', () => {
    const ls = new BackLayers();
    const a = layer(true);
    const off = ls.add(BACK_Z.sheet, a.isOpen, a.close);
    off();
    expect(ls.anyOpen()).toBe(false);
  });
});
