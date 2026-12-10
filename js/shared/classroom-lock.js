import { store } from './state.js';

// 교실화면 잠금은 교실 공용 PC에서 새로고침(F5)해도 풀리지 않아야 하므로
// 브라우저에 남긴다. 잠금은 같은 학급 범위에서만 되살린다.
const LOCK_KEY = 'startoday-classroom-lock-v1';
const lockScope = () => `${store.mode}:${store.classId || ''}:${store.user?.id || ''}`;
export function lockClassroom() {
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify({ locked: true, scope: lockScope(), time: Date.now() }));
  } catch {}
}
export function releaseClassroomLock() {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {}
}
// 잠금을 건 뒤에 새로 열린 화면(새로고침·새 탭)에서만 되살린다.
// 이미 열려 있던 탭의 작업 화면을 도중에 가로채지 않기 위해서다.
// 체험 모드(demo)는 둘러보기용이라, 이전에 남은 잠금을 되살려 교실화면으로
// 빠지지 않고 로그인 화면에서 연 교사 화면으로 바로 들어가게 한다.
export function classroomLocked() {
  if (store.mode === 'demo') return false;
  try {
    const saved = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null');
    if (saved?.locked !== true || saved.scope !== lockScope()) return false;
    return Number.isFinite(saved.time) ? performance.timeOrigin > saved.time : true;
  } catch {
    return false;
  }
}
