// Serial recipient-mailbox delivery. A failed local save/decrypt is never ACKed:
// re-subscribe to replay the still-pending server envelope after backoff.
export function watchRetryingInbox({ listen, onEnvelope, ready, failed,
  schedule = setTimeout, cancel = clearTimeout, baseDelayMs = 500,
  maxDelayMs = 30000, isRetryable = () => true }) {
  if ([listen, onEnvelope, ready, failed, schedule, cancel, isRetryable]
    .some(value => typeof value !== 'function') || baseDelayMs < 1 || maxDelayMs < baseDelayMs)
    throw new TypeError('invalid-inbox-adapter');
  let stopped = false, generation = 0, unsubscribe = null, retryTimer = null;
  let failures = 0, pending = Promise.resolve();

  const stopListener = () => {
    const stop = unsubscribe;
    unsubscribe = null;
    stop?.();
  };
  const restartAfterFailure = error => {
    if (stopped) return;
    generation += 1;
    stopListener();
    failed(error);
    if (!isRetryable(error) || retryTimer !== null) return;
    const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.min(failures, 16));
    failures += 1;
    retryTimer = schedule(() => {
      retryTimer = null;
      // Never process one envelope concurrently in two listener generations.
      void pending.then(() => { if (!stopped) start(); });
    }, delay);
  };
  const start = () => {
    if (stopped) return;
    const current = ++generation;
    let stop;
    try {
      stop = listen(items => {
        if (stopped || current !== generation) return;
        for (const item of items) {
          pending = pending.then(async () => {
            if (stopped || current !== generation) return;
            await onEnvelope(item);
            failures = 0;
          }).catch(error => {
            if (!stopped && current === generation) restartAfterFailure(error);
          });
        }
      }, () => {
        if (!stopped && current === generation) ready();
      }, error => {
        if (!stopped && current === generation) restartAfterFailure(error);
      });
    } catch (error) {
      if (!stopped && current === generation) restartAfterFailure(error);
      return;
    }
    if (typeof stop !== 'function') {
      if (!stopped && current === generation)
        restartAfterFailure(new TypeError('invalid-inbox-unsubscribe'));
      return;
    }
    if (stopped || current !== generation) stop();
    else unsubscribe = stop;
  };

  start();
  return () => {
    if (stopped) return;
    stopped = true;
    generation += 1;
    if (retryTimer !== null) cancel(retryTimer);
    retryTimer = null;
    stopListener();
  };
}
