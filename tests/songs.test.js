import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const stamp = '2026-11-30T09:00:00Z',
  day = '2026-11-30';
function fixture() {
  const d = C.initialDB();
  d.students = [1, 2, 3].map(no => ({
    id: 's' + no,
    no,
    name: '학생' + no
  }));
  return d;
}
const track = (id, name, artist = '가수', adultAuthYn = 'N', playTime = '03:10') => ({
  id,
  name,
  artistList: [{
    name: artist
  }],
  representationArtist: {
    name: artist
  },
  playTime,
  adultAuthYn,
  album: {
    imgList: [{
      size: 75,
      url: 'https://cdn.music-flo.com/image/small.jpg'
    }, {
      size: 200,
      url: 'https://cdn.music-flo.com/image/mid.jpg'
    }, {
      size: 1000,
      url: 'https://cdn.music-flo.com/image/big.jpg'
    }]
  }
});
const payload = tracks => ({
  code: '2000000',
  data: {
    list: tracks.map((list, index) => ({
      type: 'TRACK',
      style: index ? 'ETC' : 'DEFAULT',
      list
    }))
  }
});
const request = (d, studentId, row, time = stamp, date = day) => C.applyOps(d, C.songOps(d, studentId, 'request', row, time, date));
const song = (id, title = '밤편지', artist = '아이유') => ({
  trackId: id,
  title,
  artist,
  playTime: '04:27',
  albumImage: 'https://cdn.music-flo.com/image/album.jpg'
});
test('음원 검색 주소는 정해진 검색 조건을 담고 검색어를 그대로 넘긴다', () => {
  const url = new URL(C.songSearchUrl('  아이유  밤편지 '));
  assert.equal(url.origin + url.pathname, C.SONG_SEARCH_API);
  assert.equal(url.searchParams.get('keyword'), '아이유 밤편지');
  assert.equal(url.searchParams.get('searchType'), 'TRACK');
  assert.equal(url.searchParams.get('sortType'), 'ACCURACY');
  assert.equal(url.searchParams.get('size'), String(C.SONG_SEARCH_SIZE));
  assert.equal(url.searchParams.get('page'), '1');
  assert.throws(() => C.songSearchUrl('   '), /곡명이나 가수/);
  assert.throws(() => C.songSearchKeyword('ㄱ'.repeat(61)), /60자/);
});
test('검색 결과는 19금 곡을 빼고, 앨범 커버·곡명·가수·재생시간만 남긴다', () => {
  const rows = C.songResults(payload([[track(1, '밤편지', '아이유'), track(2, '성인곡', '가수', 'Y')], [track(3, '좋은 날', '아이유')]]));
  assert.deepEqual(rows.map(row => row.trackId), ['1', '3']);
  assert.equal(rows[0].title, '밤편지');
  assert.equal(rows[0].artist, '아이유');
  assert.equal(rows[0].playTime, '03:10');
  assert.equal(rows[0].albumImage, 'https://cdn.music-flo.com/image/mid.jpg');
  assert.equal(rows[0].songKey, C.songKey('밤편지', '아이유'));
  assert.deepEqual(C.songResults(payload([[track(1, '밤편지')], [track(1, '밤편지')]])).length, 1);
  assert.deepEqual(C.songResults({}), []);
  assert.deepEqual(C.songResults(payload([[{id: 'x', name: '', adultAuthYn: 'N'}]])), []);
  assert.deepEqual(C.songResults(payload([[track(9, '이미지 없음')].map(row => ({
    ...row,
    album: {
      imgList: []
    }
  }))]))[0].albumImage, '');
});
test('같은 곡 판단은 괄호·띄어쓰기·문장부호를 지운 곡명과 가수로 한다', () => {
  assert.equal(C.songKey('삐그덕 (Feat. 아이유)', 'Crush'), C.songKey('삐그덕', 'Crush'));
  assert.equal(C.songKey('밤 편지', '아이유'), C.songKey('밤편지', '아이유'));
  assert.notEqual(C.songKey('밤편지', '아이유'), C.songKey('밤편지', '다른가수'));
});
test('교사용 곡 열기 주소는 가수와 곡명 순서로 만든다', () => {
  assert.equal(C.youtubeMusicUrl('밤편지', '아이유'), 'https://music.youtube.com/search?q=' + encodeURIComponent('아이유 밤편지'));
});
test('학생은 하루 3곡까지 신청하고 남은 곡 수가 줄어든다', () => {
  let d = fixture();
  assert.equal(C.songStudentBoard(d, 's1', day).remaining, C.SONG_DAILY_LIMIT);
  d = request(d, 's1', song(1, '밤편지', '아이유'));
  d = request(d, 's1', song(2, '좋은 날', '아이유'));
  assert.equal(C.songStudentBoard(d, 's1', day).remaining, 1);
  d = request(d, 's1', song(3, '팔레트', '아이유'));
  assert.equal(C.songStudentBoard(d, 's1', day).remaining, 0);
  assert.throws(() => request(d, 's1', song(4, '하루 끝', '아이유')), /3곡까지/);
  assert.equal(C.songStudentBoard(d, 's2', day).remaining, 3);
});
test('오늘 우리 반이 신청한 곡은 다른 학생도 다시 신청할 수 없다', () => {
  let d = request(fixture(), 's1', song(7, '밤편지', '아이유'));
  assert.throws(() => request(d, 's2', song(7, '밤편지', '아이유')), /이미 신청한 곡/);
  assert.throws(() => request(d, 's2', song(8, '밤 편지', '아이유')), /이미 신청한 곡/);
  d = request(d, 's2', song(9, '밤편지', '다른가수'));
  assert.equal(d.song_requests.length, 2);
  assert.equal(C.songStudentBoard(d, 's2', day).remaining, 2);
});
test('다음 날에는 같은 곡을 다시 신청할 수 있다', () => {
  const d = request(request(fixture(), 's1', song(7), stamp, day), 's1', song(7), stamp, C.addDays(day, 1));
  assert.equal(d.song_requests.length, 2);
});
test('신청 곡은 검색 결과에서 고른 트랙 번호와 곡명·가수를 요구한다', () => {
  const d = fixture();
  assert.throws(() => C.songOps(d, 's1', 'request', {
    trackId: 'abc',
    title: '밤편지',
    artist: '아이유'
  }, stamp, day), /검색 결과에서/);
  assert.throws(() => C.songOps(d, 's1', 'request', {
    trackId: '1',
    title: '',
    artist: '아이유'
  }, stamp, day), /곡명과 가수/);
  assert.throws(() => C.songOps(d, 'nope', 'request', song(1), stamp, day), /다시 확인/);
  assert.deepEqual(C.songOps(d, 's1', 'refresh', {}, stamp, day), []);
});
test('학생 화면에는 오늘 곡과 내 신청만 보이고 거절한 곡은 빠진다', () => {
  let d = request(fixture(), 's1', song(1, '밤편지'), '2026-11-30T09:00:00Z');
  d = request(d, 's2', song(2, '좋은 날'), '2026-11-30T09:01:00Z');
  let board = C.songStudentBoard(d, 's1', day);
  assert.deepEqual(board.today.map(row => row.studentId), ['s1', 's2']);
  assert.deepEqual(board.mine.map(row => row.trackId), ['1']);
  assert.equal(board.today[1].studentNo, 2);
  assert.equal(board.today[1].studentName, '학생2');
  assert.equal(board.today[0].mine, true);
  assert.equal(board.today[1].mine, false);
  d = C.applyOps(d, C.songReviewOps(d, 'rejected', {
    id: board.today[1].id
  }, stamp));
  board = C.songStudentBoard(d, 's1', day);
  assert.deepEqual(board.today.map(row => row.studentId), ['s1']);
  assert.equal(C.songTeacherBoard(d).rejected, 1);
});
test('교사는 신청곡을 재생 완료·대기·거절로 바꿀 수 있다', () => {
  let d = request(fixture(), 's1', song(1, '밤편지'));
  const id = d.song_requests[0].id;
  d = C.applyOps(d, C.songReviewOps(d, 'played', {
    id
  }, stamp));
  assert.equal(d.song_requests[0].status, 'played');
  assert.equal(C.songTeacherBoard(d).played, 1);
  d = C.applyOps(d, C.songReviewOps(d, 'pending', {
    id
  }, stamp));
  assert.equal(d.song_requests[0].status, 'pending');
  assert.throws(() => C.songReviewOps(d, 'played', {
    id: C.uid()
  }), /찾지 못했습니다/);
  assert.throws(() => C.songReviewOps(d, 'delete', {
    id
  }), /처리 작업/);
});
test('클라우드 교사 스냅샷의 songRequests도 같은 목록으로 읽는다', () => {
  const d = fixture();
  d.songRequests = [{
    id: C.uid(),
    studentId: 's1',
    trackId: '42',
    title: '밤편지',
    artist: '아이유',
    songKey: C.songKey('밤편지', '아이유'),
    status: 'pending',
    date: day,
    createdAt: stamp
  }];
  const board = C.songTeacherBoard(d);
  assert.equal(board.pending, 1);
  assert.equal(board.requests[0].title, '밤편지');
  assert.equal(C.songStudentBoard(d, 's2', day).today.length, 1);
  assert.equal(C.songRequesterLabel(d, 's1'), '1. 학생1');
  assert.equal(C.songRequesterLabel(d, 'nope'), '(나간 학생)');
});
test('노래 신청 오류 코드는 학생에게 짧은 안내로 바뀐다', () => {
  assert.equal(C.songMessage(Error('SONG_LIMIT')), '오늘은 3곡까지 신청할 수 있어요.');
  assert.equal(C.songMessage(Error('SONG_DUPLICATE')), '오늘 우리 반이 이미 신청한 곡이에요. 다른 곡을 골라 주세요.');
  assert.match(C.songMessage({
    code: 'PGRST202',
    message: 'Could not find the function'
  }), /schema\.sql/);
  assert.equal(C.songMessage(Error('다른 문제')), '다른 문제');
});
