// Android and the WebView can report the same transition in either order.
// Keep each reason independent so a late pageshow cannot wake a paused activity.
export function bindLifecycle({pause, resume, blur, back, dispose}, {
  page = document, host = globalThis,
} = {}) {
  const listeners = [];
  let hidden = page.hidden, away = false, stopped = false, paused = false;
  function listen(target, type, listener) {
    if (!target.addEventListener) return;
    target.addEventListener(type, listener);
    listeners.push(() => target.removeEventListener?.(type, listener));
  }
  function sync() {
    const next = Boolean(hidden || away || stopped);
    if (next === paused) return;
    paused = next;
    if (paused) pause();
    else resume();
  }
  function unbind() {
    for (const off of listeners.splice(0)) off();
  }
  listen(page, 'visibilitychange', () => { hidden = page.hidden; sync(); });
  listen(host, 'pagehide', event => {
    away = true;
    sync();
    if (!event.persisted) {
      unbind();
      dispose?.();
    }
  });
  listen(host, 'pageshow', () => { away = false; hidden = page.hidden; sync(); });
  // Losing focus to a picker can leave a perfectly visible game on screen.
  listen(host, 'blur', () => { if (!paused) blur?.(); });
  listen(host, 'stack-it-up:pause', () => { stopped = true; sync(); });
  listen(host, 'stack-it-up:resume', () => { stopped = false; sync(); });
  function dismiss(event) {
    if (!paused && !event.defaultPrevented && back?.()) event.preventDefault();
  }
  listen(host, 'stack-it-up:back', dismiss);
  listen(host, 'keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && !event.repeat) dismiss(event);
  });
  sync();
  return unbind;
}
