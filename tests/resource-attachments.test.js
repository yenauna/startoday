import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/resources.js';
import * as C from '../js/core.js';

function fixture() {
  const db = C.initialDB();
  db.students = [{id: 's1', no: 1, name: '가온'}, {id: 's2', no: 2, name: '나래'}];
  db.resource_options = [{id: 'main', allowStudentPosts: true, boards: [{id: 'main', name: '모두의 자료'}]}];
  return db;
}
const image = (over = {}) => ({
  id: 'f1', kind: 'image', name: '칠판.jpg', size: 2048, type: 'image/jpeg',
  path: 'a1b2c3d4-0000-0000-0000-000000000000/post-1/f1.jpg',
  url: 'https://example.supabase.co/storage/v1/object/sign/startoday-resources/a.jpg?token=t',
  ...over
});

test('사진·파일 첨부는 6개까지, 경로·크기·주소를 검사해 글에 담는다', () => {
  const content = R.resourceContent({title: '수업 사진', body: '', links: [], attachments: [image()]});
  assert.equal(content.attachments.length, 1);
  assert.equal(content.attachments[0].kind, 'image');
  assert.equal(content.attachments[0].name, '칠판.jpg');
  assert.throws(() => R.resourceContent({title: 't', body: '', links: [], attachments: Array.from({length: 7}, (_, i) => image({id: 'f' + i}))}), /6개까지/);
  assert.throws(() => R.resourceContent({title: 't', body: '', links: [], attachments: [image({path: '../escape/f1.jpg'})]}), /경로/);
  assert.throws(() => R.resourceContent({title: 't', body: '', links: [], attachments: [image({url: 'javascript:alert(1)'})]}), /주소/);
  assert.throws(() => R.resourceContent({title: 't', body: '', links: [], attachments: [image({size: 20 * 1024 * 1024})]}), /크기/);
  assert.throws(() => R.resourceContent({title: 't', body: '', links: [], attachments: []}), /링크·사진·파일/);
  // 체험 모드의 줄인 사진(data URL)은 경로 없이 허용한다.
  const local = R.resourceContent({title: 't', body: '', links: [], attachments: [{id: 'f9', kind: 'image', name: '사진.jpg', size: 1000, type: 'image/jpeg', url: 'data:image/jpeg;base64,AAAA'}]});
  assert.equal(local.attachments[0].url.startsWith('data:image/'), true);
});

test('글을 고쳐도 첨부와 댓글은 지워지지 않고, 댓글은 쓴 사람 이름과 함께 보인다', () => {
  let db = fixture();
  db = C.applyOps(db, R.resourceOps(db, null, 'post_save', {id: 'p1', title: '글', body: '내용', links: [], attachments: [image()], version: undefined}, true));
  db = C.applyOps(db, R.resourceOps(db, 's1', 'comment_add', {postId: 'p1', id: 'c1', text: '좋아요'}));
  db = C.applyOps(db, R.resourceOps(db, null, 'comment_add', {postId: 'p1', text: '선생님 댓글'}, true));
  const view = R.resourceProjection(db, 's2');
  const post = view.posts.find(row => row.id === 'p1');
  assert.equal(post.comments.length, 2);
  assert.deepEqual(post.comments.map(comment => comment.authorName), ['1. 가온', '선생님']);
  assert.equal(post.attachments.length, 1);
  const edited = C.applyOps(db, R.resourceOps(db, null, 'post_save', {id: 'p1', title: '고친 글', body: '새 내용', links: [], attachments: [image()], version: 1}, true));
  const after = R.resourceProjection(edited, 's2').posts.find(row => row.id === 'p1');
  assert.equal(after.comments.length, 2, '본문을 고쳐도 댓글은 유지된다');
  assert.equal(after.version, 2);
});

test('댓글은 같은 반 학생이면 달 수 있고, 지우기는 쓴 사람과 선생님만 된다', () => {
  let db = fixture();
  db = C.applyOps(db, R.resourceOps(db, null, 'post_save', {id: 'p1', title: '글', body: '내용', links: [], version: undefined}, true));
  db = C.applyOps(db, R.resourceOps(db, 's1', 'comment_add', {postId: 'p1', id: 'c1', text: '가온 댓글'}));
  assert.throws(() => R.resourceOps(db, 's2', 'comment_delete', {postId: 'p1', commentId: 'c1'}), /권한/);
  assert.throws(() => R.resourceOps(db, 's1', 'comment_add', {postId: 'p1', text: '   '}), /댓글 내용/);
  assert.throws(() => R.resourceOps(db, 's1', 'comment_add', {postId: 'p1', text: '가'.repeat(501)}), /500자/);
  const removed = C.applyOps(db, R.resourceOps(db, 's1', 'comment_delete', {postId: 'p1', commentId: 'c1'}));
  assert.equal(R.resourceProjection(removed, 's1').posts[0].comments.length, 0);
});

test('첨부·댓글이 들어간 글도 백업 검증을 통과한다', () => {
  let db = fixture();
  db = C.applyOps(db, R.resourceOps(db, null, 'post_save', {id: 'p1', title: '글', body: '내용', links: [], attachments: [image()], pinned: false, version: undefined}, true));
  db = C.applyOps(db, R.resourceOps(db, 's1', 'comment_add', {postId: 'p1', id: 'c1', text: '댓글'}));
  assert.doesNotThrow(() => R.validateResources(db));
  const broken = structuredClone(db);
  broken.resource_posts[0].comments[0].text = '가'.repeat(501);
  assert.throws(() => R.validateResources(broken), /댓글 형식/);
});
