// Read-only CDP probe for the isolated local Qwen smoke-test page.
const targets = await fetch('http://127.0.0.1:9224/json').then(response => response.json());
const target = targets.find(item => item.type === 'page' &&
  item.url === 'http://127.0.0.1:5518/tools/qa/qwen-browser-smoke.html');
if (!target) throw new Error('qwen-smoke-tab-not-found');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let requestId = 0;
const pending = new Map();
const externalRequests = new Set();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.method === 'Network.requestWillBeSent') {
    const url = message.params?.request?.url;
    if (url && /^https?:/u.test(url) && !url.startsWith('http://127.0.0.1:5518/'))
      externalRequests.add(new URL(url).origin);
  }
  if (message.method === 'Runtime.exceptionThrown')
    console.error('Browser exception:', message.params?.exceptionDetails?.text);
  if (message.method === 'Log.entryAdded' && message.params?.entry?.level === 'error')
    console.error('Browser log:', message.params.entry.text);
  if (message.method === 'Network.loadingFailed')
    console.error('Browser network:', message.params?.errorText);
  if (!pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
});
const command = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++requestId;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});

try {
  await command('Runtime.enable');
  await command('Log.enable');
  await command('Network.enable');
  if (process.argv.includes('--reload')) {
    await command('Page.reload', { ignoreCache: true });
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  const deadline = Date.now() + 300000;
  let text = 'LOADING';
  while (Date.now() < deadline) {
    const result = await command('Runtime.evaluate', {
      expression: "document.getElementById('result')?.textContent || 'MISSING'",
      returnByValue: true,
    });
    text = result.result?.value || 'MISSING';
    if (text !== 'LOADING') break;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  console.log(text);
  if (externalRequests.size) console.error('Unexpected external origins:', [...externalRequests].join(', '));
  if (!text.startsWith('PASS:') || externalRequests.size) process.exitCode = 1;
} finally {
  socket.close();
}
