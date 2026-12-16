// Real connections on the profile page (server callable connectionsV1).
import { app } from '../login/firebase-config.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';

const en = () => window.LanguageProvider?.currentLang === 'en';
const t = (ro, english) => en() ? english : ro;
let callable = null;
async function call(data) {
  callable ??= httpsCallable(getFunctions(app, 'us-central1'), 'connectionsV1', { timeout: 12000 });
  return (await callable(data)).data;
}

export async function connectionStatus(targetUid) {
  try { return (await call({ action: 'state', targetUid })).status; } catch { return null; }
}

// Visitor profile: Connect / Cancel / Accept + Decline / Connected + Remove.
export function bindVisitorConnection({ primary, secondary, targetUid, setActionButton, isCurrent, initialStatus = null }) {
  let status = initialStatus, busy = false, failed = false;
  const wide = 'action-btn-wide', main = 'action-btn-wide action-btn-wide--primary';
  async function run(action, confirmText = null) {
    if (busy || !isCurrent()) return;
    if (confirmText && !window.confirm(confirmText)) return;
    busy = true; failed = false; render();
    try { status = (await call({ action, targetUid })).status; }
    catch { failed = true; }
    finally { busy = false; if (isCurrent()) render(); }
  }
  function render() {
    if (!primary || !isCurrent()) return;
    primary.disabled = busy;
    if (secondary) { secondary.style.display = 'none'; secondary.disabled = busy; secondary.onclick = null; }
    primary.style.display = 'inline-flex';
    if (failed || status === null) {
      setActionButton(primary, 'fa-solid fa-rotate-right', failed ? t('Încearcă din nou', 'Try again') : t('Se încarcă…', 'Loading…'), main);
      primary.onclick = () => void refresh();
      return;
    }
    if (status === 'self' || status === 'unavailable') { primary.style.display = 'none'; return; }
    if (status === 'none') {
      setActionButton(primary, 'fa-solid fa-user-plus', t('Conectează-te', 'Connect'), main);
      primary.onclick = () => void run('request');
    } else if (status === 'outgoing') {
      setActionButton(primary, 'fa-solid fa-clock', t('Cerere trimisă · Anulează', 'Request sent · Cancel'), `${wide} request-sent-mode`);
      primary.onclick = () => void run('cancel');
    } else if (status === 'incoming') {
      setActionButton(primary, 'fa-solid fa-user-check', t('Acceptă cererea', 'Accept request'), main);
      primary.onclick = () => void run('accept');
      if (secondary) {
        setActionButton(secondary, 'fa-solid fa-xmark', t('Refuză', 'Decline'), wide);
        secondary.style.display = 'inline-flex'; secondary.onclick = () => void run('decline');
      }
    } else if (status === 'connected') {
      setActionButton(primary, 'fa-solid fa-user-check', t('Conectați', 'Connected'), `${wide} request-sent-mode`);
      primary.onclick = null;
      if (secondary) {
        setActionButton(secondary, 'fa-solid fa-user-minus', t('Elimină', 'Remove'), wide);
        secondary.style.display = 'inline-flex';
        secondary.onclick = () => void run('remove', t('Elimini această conexiune?', 'Remove this connection?'));
      }
    }
  }
  async function refresh() {
    busy = true; failed = false; render();
    const next = await connectionStatus(targetUid);
    busy = false; if (!isCurrent()) return;
    if (next === null) failed = true; else status = next;
    render();
  }
  render();
  if (status === null) void refresh();
}

// Own profile: incoming requests with Accept / Decline, and the request pill.
export function mountConnectionInbox({ anchor, pill, isCurrent, openProfile }) {
  if (!anchor) return;
  let box = anchor.parentElement?.querySelector('.profile-connection-inbox');
  if (!box) {
    box = document.createElement('div'); box.className = 'profile-connection-inbox';
    box.style.cssText = 'display:grid;gap:8px;margin-top:12px;';
    anchor.after(box);
  }
  async function load() {
    let incoming = [];
    try { incoming = (await call({ action: 'inbox' })).incoming ?? []; } catch { incoming = []; }
    if (!isCurrent()) return;
    box.replaceChildren();
    if (pill) {
      pill.hidden = incoming.length === 0;
      pill.textContent = incoming.length ? t(`${incoming.length} ${incoming.length === 1 ? 'cerere nouă' : 'cereri noi'}`,
        `${incoming.length} new request${incoming.length === 1 ? '' : 's'}`) : '';
    }
    for (const person of incoming) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--border-color, rgba(128,128,128,.3));border-radius:12px;';
      const who = document.createElement('button'); who.type = 'button';
      who.style.cssText = 'flex:1;min-width:120px;text-align:left;background:none;border:0;color:inherit;font:inherit;cursor:pointer;';
      who.textContent = person.username ? `${person.name} · @${person.username}` : person.name;
      who.onclick = () => openProfile?.(person.uid);
      const act = (label, action) => {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
        button.style.cssText = 'padding:6px 10px;border-radius:9px;border:1px solid var(--border-color, rgba(128,128,128,.4));background:none;color:inherit;font:inherit;cursor:pointer;';
        button.onclick = async () => {
          row.querySelectorAll('button').forEach(item => { item.disabled = true; });
          try { await call({ action, targetUid: person.uid }); } catch { /* reload shows the real state */ }
          void load();
        };
        return button;
      };
      row.append(who, act(t('Acceptă', 'Accept'), 'accept'), act(t('Refuză', 'Decline'), 'decline'));
      box.append(row);
    }
  }
  void load();
  return { refresh: load };
}
