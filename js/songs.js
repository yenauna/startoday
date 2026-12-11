import * as C from './core.js';

// 미술 시간 배경 음악 신청: 학생은 검색만 하고, 교사가 목록을 보고 재생합니다.
// 재생·미리듣기·외부 음원 링크는 학생 화면에 두지 않습니다.
export const SONG_TABLES = ['song_requests'];
export const SONG_DAILY_LIMIT = 3;
export const SONG_SEARCH_SIZE = 10;
export const SONG_STATUS = {
  pending: '대기',
  played: '재생 완료',
  rejected: '거절'
};
export const SONG_NOTICE = '배경 음악으로 듣고 싶은 곡을 하루 3곡까지 신청할 수 있어요. 같은 곡은 우리 반에서 하루에 한 번만 신청됩니다.';
export const SONG_RESULT_NOTICE = '곡명과 가수를 보고 신청하세요. 연주는 선생님이 확인한 뒤 교실에서 합니다.';
// 설정 > 학사·과목의 교시별 시작·끝 시간을 그대로 읽어, 지금이 수업 시간이면 학생 신청을 잠근다.
// 쉬는 시간·점심시간·방과 후·아침, 주말과 자율휴업일에는 연다. 서버(startoday_song_window_open)도 같은 규칙이다.
export const SONG_LESSON_NOTICE = '지금은 수업 시간이라 신청할 수 없어요. 쉬는 시간·점심시간·방과 후에 신청해 주세요.';
export function songRequestWindow(settings = {}, now = new Date()) {
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'}).format(now);
  const dow = C.weekday(day);
  if (dow === 0 || dow === 6) return {open: true, day, period: '', reason: ''};
  const holidays = Array.isArray(settings?.academicCalendar?.holidays) ? settings.academicCalendar.holidays : [];
  if (holidays.includes(day)) return {open: true, day, period: '', reason: ''};
  const period = C.periodAtTime(settings, now);
  const closed = /^[1-6]교시$/.test(period);
  return {open: !closed, day, period, reason: closed ? SONG_LESSON_NOTICE : ''};
}

// 검색은 공개 음원 검색 API를 브라우저에서 바로 부릅니다. 운영체제·브라우저와 무관하게
// 같은 결과를 쓰도록 주소와 응답 해석을 이 파일 한 곳에 모아 둡니다.
export const SONG_SEARCH_API = 'https://www.music-flo.com/api/search/v2/search';
export const SONG_IMAGE_HOST = 'cdn.music-flo.com';

export function songSearchUrl(keyword) {
  const url = new URL(SONG_SEARCH_API);
  url.searchParams.set('keyword', songSearchKeyword(keyword));
  url.searchParams.set('searchType', 'TRACK');
  url.searchParams.set('sortType', 'ACCURACY');
  url.searchParams.set('size', String(SONG_SEARCH_SIZE));
  url.searchParams.set('page', '1');
  return url.toString();
}
export function songSearchKeyword(value) {
  const keyword = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!keyword) throw Error('찾을 곡명이나 가수를 입력해 주세요.');
  if (keyword.length > 60) throw Error('검색어는 60자 이내로 입력해 주세요.');
  return keyword;
}
// 19금 표시 곡은 검색 결과에서 빼고, 같은 트랙이 여러 번 오면 한 번만 남깁니다.
export function songResults(payload) {
  const groups = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  const tracks = groups.flatMap(group => (Array.isArray(group?.list) ? group.list : []));
  const seen = new Set();
  const rows = [];
  for (const track of tracks) {
    if (!track || track.adultAuthYn === 'Y') continue;
    const trackId = String(track.id ?? '').trim();
    if (!/^[0-9]{1,20}$/.test(trackId) || seen.has(trackId)) continue;
    const title = String(track.name ?? '').trim();
    const artist = String(track.representationArtist?.name ?? track.artistList?.[0]?.name ?? '').trim();
    if (!title || !artist) continue;
    seen.add(trackId);
    rows.push({
      trackId,
      title: title.slice(0, 200),
      artist: artist.slice(0, 200),
      playTime: /^[0-9]{2}:[0-9]{2}$/.test(String(track.playTime ?? '')) ? String(track.playTime) : '',
      albumImage: songAlbumImage(track),
      songKey: songKey(title, artist)
    });
    if (rows.length >= SONG_SEARCH_SIZE) break;
  }
  return rows;
}
function songAlbumImage(track) {
  const images = Array.isArray(track.album?.imgList) ? track.album.imgList : [];
  const usable = images
    .filter(image => typeof image?.url === 'string' && /^https:\/\/cdn\.music-flo\.com\//.test(image.url))
    .sort((a, b) => Number(a.size) - Number(b.size));
  const pick = usable.find(image => Number(image.size) >= 140) || usable.at(-1);
  return pick ? pick.url.slice(0, 500) : '';
}
// 같은 곡 판단: 괄호 안 부가 정보와 띄어쓰기·문장부호를 지운 곡명 + 가수.
export function songKey(title, artist) {
  const clean = value => String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[(（\[{][^)）\]}]*[)）\]}]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return (clean(title) + '|' + clean(artist)).slice(0, 400);
}
export function youtubeMusicUrl(title, artist) {
  return 'https://music.youtube.com/search?q=' + encodeURIComponent(`${String(artist || '').trim()} ${String(title || '').trim()}`.trim());
}
export async function searchSongs(keyword, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw Error('이 브라우저에서는 음원 검색을 쓸 수 없어요.');
  let response;
  try {
    response = await fetchImpl(songSearchUrl(keyword), {headers: {Accept: 'application/json'}, credentials: 'omit'});
  } catch {
    throw Error('음원 검색에 연결하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.');
  }
  if (!response.ok) throw Error('음원 검색이 잠시 멈췄어요. 잠시 뒤 다시 시도해 주세요.');
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw Error('음원 검색 결과를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
  return songResults(payload);
}

// 체험·로컬은 song_requests, 클라우드 교사 자료는 스냅샷의 songRequests를 쓴다.
const songRowsOf = database => {
  const rows = Array.isArray(database?.song_requests) ? database.song_requests : [];
  if (rows.length) return rows;
  return Array.isArray(database?.songRequests) ? database.songRequests : [];
};
const songSort = rows => [...rows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)));
const songRowShape = row => ({
  id: row.id,
  studentId: row.studentId,
  trackId: String(row.trackId ?? ''),
  title: String(row.title ?? ''),
  artist: String(row.artist ?? ''),
  playTime: String(row.playTime ?? ''),
  albumImage: String(row.albumImage ?? ''),
  songKey: String(row.songKey ?? songKey(row.title, row.artist)),
  status: SONG_STATUS[row.status] ? row.status : 'pending',
  date: row.date,
  createdAt: row.createdAt,
  handledAt: row.handledAt || null
});
// 학생 화면에 필요한 만큼만: 오늘 우리 반 신청곡(거절 제외), 내 신청, 남은 곡 수.
export function songStudentBoard(database, studentId, date = C.today()) {
  const rows = songRowsOf(database).filter(row => row.date === date).map(songRowShape);
  const mine = songSort(rows.filter(row => row.studentId === studentId));
  const today = rows
    .filter(row => row.status !== 'rejected')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)))
    .map(row => {
      const student = C.activeStudents(database).find(item => item.id === row.studentId);
      return {
        ...row,
        studentNo: student ? student.no : null,
        studentName: student ? student.name : '나간 학생',
        mine: row.studentId === studentId
      };
    });
  return {
    date,
    limit: SONG_DAILY_LIMIT,
    remaining: Math.max(0, SONG_DAILY_LIMIT - mine.length),
    ...songRequestWindow(database?.settings?.[0]),
    mine,
    today
  };
}
export function songTeacherBoard(database) {
  const requests = songSort(songRowsOf(database)).map(songRowShape);
  return {
    requests,
    pending: requests.filter(row => row.status === 'pending').length,
    played: requests.filter(row => row.status === 'played').length,
    rejected: requests.filter(row => row.status === 'rejected').length
  };
}
export function songPendingCount(database) {
  return songTeacherBoard(database).pending;
}
function songRequester(database, id) {
  return C.activeStudents(database).find(student => student.id === id) || database?.students?.find(student => student.id === id) || null;
}
// 학생 신청: 하루 3곡, 같은 날 같은 곡(트랙 번호 또는 곡명+가수)은 한 번만.
export function songOps(database, studentId, action, payload = {}, stamp = C.now(), date = C.today()) {
  const student = C.activeStudents(database).find(row => row.id === studentId);
  if (!student) throw Error('학생 로그인을 다시 확인해 주세요.');
  if (action === 'refresh') return [];
  if (action !== 'request') throw Error('노래 신청 작업을 확인해 주세요.');
  const trackId = String(payload.trackId ?? '').trim();
  const title = String(payload.title ?? '').trim().slice(0, 200);
  const artist = String(payload.artist ?? '').trim().slice(0, 200);
  const key = String(payload.songKey || songKey(title, artist)).trim().slice(0, 400);
  if (!/^[0-9]{1,20}$/.test(trackId)) throw Error('신청할 곡을 검색 결과에서 다시 골라 주세요.');
  if (!title || !artist || !key) throw Error('곡명과 가수를 확인해 주세요.');
  const rows = songRowsOf(database).filter(row => row.date === date);
  if (rows.filter(row => row.studentId === studentId).length >= SONG_DAILY_LIMIT) throw Error(`오늘은 ${SONG_DAILY_LIMIT}곡까지 신청할 수 있어요.`);
  if (rows.some(row => String(row.trackId) === trackId || (row.songKey || songKey(row.title, row.artist)) === key)) throw Error('오늘 우리 반이 이미 신청한 곡이에요. 다른 곡을 골라 주세요.');
  const id = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(payload.id || '')) ? String(payload.id) : C.uid();
  const playTime = /^[0-9]{2}:[0-9]{2}$/.test(String(payload.playTime ?? '')) ? String(payload.playTime) : '';
  const albumImage = /^https:\/\/cdn\.music-flo\.com\//.test(String(payload.albumImage ?? '')) ? String(payload.albumImage) : '';
  return [{
    table: 'song_requests',
    id,
    data: {
      id,
      studentId,
      trackId,
      title,
      artist,
      playTime,
      albumImage,
      songKey: key,
      status: 'pending',
      date,
      createdAt: stamp,
      handledAt: null
    }
  }];
}
// 교사 처리: 대기 / 재생 완료 / 거절. 거절한 곡은 학생 목록에서 빠지고 교사 화면에만 남습니다.
export function songReviewOps(database, action, payload = {}, stamp = C.now()) {
  if (!['played', 'pending', 'rejected'].includes(action)) throw Error('노래 신청 처리 작업을 확인해 주세요.');
  const row = songRowsOf(database).find(item => item.id === payload.id);
  if (!row) throw Error('신청곡을 찾지 못했습니다.');
  return [{
    table: 'song_requests',
    id: row.id,
    data: {
      ...songRowShape(row),
      status: action,
      handledAt: stamp
    }
  }];
}
export function songRequesterLabel(database, id) {
  const student = songRequester(database, id);
  if (!student) return '(나간 학생)';
  return `${student.no}. ${student.name}${student.deletedAt ? ' (나간 학생)' : ''}`;
}
export function songMessage(error) {
  const text = error?.message || '';
  const known = Object.entries({
    SONG_AUTH_REQUIRED: '학생 로그인 정보를 다시 확인해 주세요.',
    SONG_FORBIDDEN: '이 작업을 할 권한이 없습니다.',
    SONG_LIMIT: `오늘은 ${SONG_DAILY_LIMIT}곡까지 신청할 수 있어요.`,
    SONG_DUPLICATE: '오늘 우리 반이 이미 신청한 곡이에요. 다른 곡을 골라 주세요.',
    SONG_INVALID_TRACK: '신청할 곡을 검색 결과에서 다시 골라 주세요.',
    SONG_INVALID_TEXT: '곡명과 가수를 확인해 주세요.',
    SONG_INVALID_DATA: '신청 내용을 확인해 주세요.',
    SONG_NOT_FOUND: '신청곡을 찾지 못했습니다.',
    SONG_INVALID_ACTION: '노래 신청 처리 작업을 확인해 주세요.',
    SONG_CLOSED: SONG_LESSON_NOTICE
  }).find(([code]) => text.includes(code));
  if (known) return known[1];
  if (['PGRST202', '42883'].includes(error?.code) || text.includes('PGRST202')) return '노래 신청 기능을 쓰려면 선생님이 최신 schema.sql을 적용해야 합니다.';
  return text || '노래 신청 작업을 마치지 못했습니다.';
}
