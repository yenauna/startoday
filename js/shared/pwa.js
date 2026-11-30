let pendingPwaInstall = null, configured = false, refreshing = false, hadController = false;
// 입력 중인 내용을 잃지 않도록, 열린 창이나 값이 남은 입력칸이 있으면 새로고침을 미룬다.
function safeToReload() {
  if (document.querySelector('#modal[open], dialog[open]')) return false;
  for (const field of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea')) {
    if (field.offsetParent === null || field.closest('[hidden]')) continue;
    if (String(field.value || '').trim()) return false;
  }
  return true;
}
export function setupPwa() {
  if (configured) return;
  configured = true;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pendingPwaInstall = event;
  });
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) return;
  hadController = Boolean(navigator.serviceWorker.controller);
  // 새 배포로 서비스 워커가 교체되면 옛 화면을 그대로 두지 않고 한 번만 새로 연다.
  // 화면을 보고 있을 때는 탭을 떠나는 순간에, 쓰던 내용이 남아 있으면 그때는 미룬다.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing || !hadController) return;
    refreshing = true;
    const reload = () => { if (safeToReload()) location.reload(); };
    if (document.visibilityState === 'hidden') reload();
    else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') reload(); }, { once: true });
  });
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI))
    .then(registration => { if (hadController) registration.update().catch(() => {}); })
    .catch(() => {});
}
export async function requestPwaInstall() {
  if (!pendingPwaInstall) return false;
  const event = pendingPwaInstall;
  pendingPwaInstall = null;
  await event.prompt();
  await event.userChoice;
  return true;
}
