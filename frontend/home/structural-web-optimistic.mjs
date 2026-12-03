// Pending text lives in the view only. It never becomes a local summary or
// a second network request, even when confirmation is uncertain.
export function createOptimisticStructuralSend({ render, send, timing = () => {}, now = () => performance.now() }) {
  let sequence = 0, flight = null, disposed = false;
  const pending = new Map();
  function submit(text) {
    if (disposed || flight || typeof text !== 'string' || !text.trim() || text.length > 4000) return false;
    for (const [id,row] of pending) if (row.state === 'unconfirmed') pending.delete(id);
    const id = ++sequence, started = now();
    const row = { id, text, state: 'sending' };
    pending.set(id,row);
    // Promise callbacks start after this synchronous optimistic render.
    flight = Promise.resolve().then(() => send(text)).then(result => {
      if (!result?.messageId) throw new Error('receipt-unavailable');
      if (!disposed) {
        pending.delete(id);
        timing({ state:'confirmed', echoMs, confirmationMs:Math.round(now()-started) });
      }
    }).catch(() => {
      if (!disposed) {
        row.state = 'unconfirmed';
        timing({ state:'unconfirmed', echoMs, confirmationMs:null });
      }
    }).finally(() => { flight = null; if (!disposed) render(); });
    render(); const echoMs = Math.round(now() - started);
    return true;
  }
  return {
    submit, rows: () => [...pending.values()], busy: () => Boolean(flight), drain: () => flight ?? Promise.resolve(),
    bindReceipt(messageId) {
      const current = pending.get(sequence);
      if (current?.state === 'sending' && typeof messageId === 'string') current.messageId = messageId;
    },
    dispose() { disposed = true; pending.clear(); },
  };
}
