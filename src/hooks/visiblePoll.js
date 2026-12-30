// One in-flight call, no background-tab polling, and no catch-up bursts.
export function visiblePoll(work, interval = 30000) {
  let stopped = false;
  let busy = false;
  let timer;
  const run = async () => {
    if (stopped || busy || document.visibilityState === 'hidden') return;
    clearTimeout(timer);
    busy = true;
    try { await work(); } catch { /* The caller retains its last successful view. */ }
    finally {
      busy = false;
      if (!stopped) timer = setTimeout(run, interval);
    }
  };
  const onVisibility = () => {
    clearTimeout(timer);
    if (document.visibilityState !== 'hidden') run();
  };
  document.addEventListener('visibilitychange', onVisibility);
  run();
  return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
}
