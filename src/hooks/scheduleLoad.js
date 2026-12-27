// Return a cleanup for the effect. Skip duplicate network requests when
// StrictMode remounts a view or its inputs change before the request starts.
export function scheduleLoad(load) {
  let active = true;
  queueMicrotask(() => {
    if (active) load();
  });
  return () => { active = false; };
}
