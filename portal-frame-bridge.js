async function portalRefreshJson(url, signal) {
  const requestSignal = signal || AbortSignal.timeout?.(16000);
  const response = await fetch(url, { cache: 'no-store', signal: requestSignal });
  if (!response.ok) {
    const error = new Error('Could not update page data');
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  if (requestSignal?.aborted) throw requestSignal.reason;
  return data;
}

async function portalRefreshAll(requests) {
  const results = await Promise.allSettled(requests);
  const failure = results.find(result => result.status === 'rejected' && result.reason?.status === 401) ||
    results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results.map(result => result.value);
}

(function () {
  if (window.parent === window) return;
  document.documentElement.style.overscrollBehaviorY = 'none';
  document.body.style.overscrollBehaviorY = 'none';

  let start = null;
  let armed = false;
  let pulling = false;

  function send(type, extra) {
    window.parent.postMessage({ type: 'pull-refresh-' + type, ...extra }, location.origin);
  }

  function reset() {
    start = null;
    armed = false;
    pulling = false;
  }

  function atTop(target) {
    if (Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop) > 2) return false;
    for (let element = target; element && element !== document.body; element = element.parentElement) {
      if (element.scrollTop > 2 || element.matches?.(
        'input, select, textarea, button, canvas, [contenteditable], [role="dialog"], [data-no-pull-refresh]'
      )) return false;
    }
    return true;
  }

  window.addEventListener('touchstart', function (event) {
    if (start || event.touches.length !== 1 || typeof window.portalRefresh !== 'function' || !atTop(event.target)) return;
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });

  window.addEventListener('touchmove', function (event) {
    if (!start) return;
    const touch = event.touches[0];
    const dy = touch.clientY - start.y;
    const dx = touch.clientX - start.x;
    if (event.touches.length !== 1 || dy < -8 || Math.abs(dx) > Math.max(12, dy * 0.75)) {
      if (pulling) send('reset');
      reset();
      return;
    }
    if (!pulling && dy < 8) return;
    if (event.cancelable) event.preventDefault();
    pulling = true;
    armed = dy >= 72;
    send('progress', { progress: Math.max(0, Math.min(1, dy / 96)), armed });
  }, { passive: false });

  window.addEventListener('touchend', function () {
    if (pulling) send(armed ? 'start' : 'reset');
    reset();
  }, { passive: true });

  window.addEventListener('touchcancel', function () {
    if (pulling) send('reset');
    reset();
  }, { passive: true });
})();
