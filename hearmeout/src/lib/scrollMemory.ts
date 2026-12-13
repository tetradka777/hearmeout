'use client';

import { Component, type ReactNode } from 'react';

const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);

// Snapshot at commit, while the outgoing page still has its original height.
// The outlet itself stays mounted, so switching pages preserves local state.
export class ScrollMemory extends Component<{ pageKey: string; children: ReactNode }> {
  private positions = new Map<string, number>();
  private cancelRestore?: () => void;
  private previousRestoration?: ScrollRestoration;

  componentDidMount() {
    this.previousRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
  }

  getSnapshotBeforeUpdate(previous: Readonly<{ pageKey: string }>) {
    if (previous.pageKey === this.props.pageKey) return null;
    if (!this.cancelRestore) this.positions.set(previous.pageKey, Math.max(0, window.scrollY));
    return this.positions.get(this.props.pageKey) ?? 0;
  }

  componentDidUpdate(_previous: Readonly<{ pageKey: string }>, _state: unknown, target: number | null) {
    if (target === null) return;
    this.cancelRestore?.();
    window.scrollTo({ top: target, behavior: 'instant' });
    if (target < 2 || window.scrollY >= target - 2) return;
    const content = document.querySelector<HTMLElement>('.shell59screen:not([hidden])');
    if (!content) return;
    const observer = new ResizeObserver(() => {
      const scroller = document.scrollingElement;
      if (!scroller || scroller.scrollHeight - scroller.clientHeight < target - 2) return;
      window.scrollTo({ top: target, behavior: 'instant' });
      this.cancelRestore?.();
    });
    const onKey = (event: KeyboardEvent) => { if (SCROLL_KEYS.has(event.key)) this.cancelRestore?.(); };
    const onInput = () => this.cancelRestore?.();
    const timeout = window.setTimeout(onInput, 1500);
    this.cancelRestore = () => {
      observer.disconnect();
      window.clearTimeout(timeout);
      window.removeEventListener('wheel', onInput);
      window.removeEventListener('pointerdown', onInput);
      window.removeEventListener('touchstart', onInput);
      window.removeEventListener('keydown', onKey);
      this.cancelRestore = undefined;
    };
    observer.observe(content);
    window.addEventListener('wheel', onInput, { passive: true });
    window.addEventListener('pointerdown', onInput, { passive: true });
    window.addEventListener('touchstart', onInput, { passive: true });
    window.addEventListener('keydown', onKey);
  }

  componentWillUnmount() {
    this.cancelRestore?.();
    if (this.previousRestoration) history.scrollRestoration = this.previousRestoration;
  }

  render() {
    return this.props.children;
  }
}
