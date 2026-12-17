// Screen ownership survives pauses. A loading tab cannot start drawing until
// navigation confirms the selection, even when it finishes in the background.
export function createScreenHost(screens, {
  request = callback => requestAnimationFrame(callback),
  cancel = id => globalThis.cancelAnimationFrame?.(id),
} = {}) {
  let selected, active, frame, paused = false, disposed = false;
  function invalidate() {
    if (!active?.draw || frame != null) return;
    const pending = {};
    frame = pending;
    pending.id = request(() => {
      if (frame !== pending) return;
      frame = undefined;
      if (active?.draw()) invalidate();
    });
  }
  function stop() {
    const old = active;
    active = undefined;
    if (frame) cancel(frame.id);
    frame = undefined;
    old?.pause();
  }
  function start() {
    if (disposed || paused || !selected || active) return;
    active = screens[selected];
    try { active.open(); }
    catch (error) { active = undefined; selected = undefined; throw error; }
    invalidate();
  }
  return {
    invalidate,
    cancelGesture: () => Boolean(active?.cancelGesture?.()),
    get paused() { return paused; },
    isActive: screen => !!active && selected === screen,
    selecting(next) {
      if (next === selected) return;
      selected = undefined;
      stop();
    },
    selected(screen) {
      if (disposed) return;
      selected = screen;
      start();
    },
    pause() { paused = true; stop(); },
    resume() { paused = false; start(); },
    dispose() {
      if (disposed) return;
      disposed = paused = true;
      stop();
      // Family Explorer and Solver share their catalog and renderer owner.
      for (const owner of new Set(Object.values(screens))) owner.dispose?.();
    },
  };
}
