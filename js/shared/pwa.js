let pendingPwaInstall = null, configured = false, refreshing = false, hadController = false;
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
  // 입력 중인 화면을 끊지 않도록, 화면을 보고 있을 때는 탭을 떠나는 순간에 새로고침한다.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing || !hadController) return;
    refreshing = true;
    if (document.visibilityState === 'hidden') location.reload();
    else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') location.reload(); }, { once: true });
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
