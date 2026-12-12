import * as Notices from '../js/components/student-notifications.js';
import {icon,LOGO_STAR_PATH} from '../js/components/icons.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as C from '../js/core.js';
import * as Auth from '../js/shared/student-auth.js';
import * as StudentTabs from '../js/shared/student-tabs.js';
function fixture() {
  const source = C.initialDB();
  Object.assign(source.settings[0], {
    schoolName: '체험초등학교',
    grade: 5,
    classGroup: '1',
    defaultStudentPassword: '13579'
  });
  source.students = [{
    id: 'one',
    no: 1,
    name: '가온',
    password: '푸른바람7',
    passwordChanged: true
  }, {
    id: 'two',
    no: 2,
    name: '다온'
  }];
  const buttons = [];
  let dialog;
  const state = {
      viewMode: 'teacher'
    },
    store = {
      db: source,
      mode: 'demo'
    };
  const fieldsDOM=new Map();
  function fieldNode(selector){if(!fieldsDOM.has(selector))fieldsDOM.set(selector,{value:'',dataset:{},hidden:true,textContent:'',attributes:{},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},focus(){},addEventListener(){},querySelector(){return fieldNode('meter-label');}});return fieldsDOM.get(selector);}
  const memory={
    saved:null,
    remembered:[],
    forgotten:0
  };
  const context = {
    C,
    constellationHero:()=>'',
    ...Notices,icon,
    ...Auth,
    ...StudentTabs,
    setTimeout:()=>0,
    studentPraiseView:()=>'',
    bindPraiseDraft:()=>{},
    praiseStudentMode:()=>'',
    document: {
      querySelector: selector => /newPassword|student-password-strength|name=password|name=name|student-login-error/.test(selector)?fieldNode(selector):null
    },
    koreanPasswordField: () => '',
    bindKoreanPasswordFields: () => {},
    schoolPickerFields: () => '',
    bindSchoolPicker: () => {},
    recentStudentSchool: () => ({}),
    rememberStudentSchool: () => {},
    savedStudentLogin: () => memory.saved,
    rememberStudentLogin: value => memory.remembered.push(value),
    forgetStudentLogin: () => { memory.forgotten += 1; },
    toast: () => {},
    // 옷장 화면(studentAvatarView)이 쓰는 points를 vm 안에 넣어 준다.
    points: value => C.esc(C.formatPoints(value, store.db?.settings?.[0])),
    state,
    store,
    render() {},
    studentBooksView: () => '<section class="student-books-card">책방</section>',
    resetStudentBooks() {},
    openBookRegistration(act,search){dialog={title:'책 등록',act,search};},
    booksMessage: error => error.message,
    closeModal() {},
    esc: C.esc,
    input: () => '',
    btn(label, callback, cls = '', attrs = '') {
      buttons.push({
        label,
        callback,
        cls
      });
      return cls ? `<button class="${cls}" ${attrs}>${label}</button>` : `<button>${label}</button>`;
    },
    modal(title, body, submit) {
      dialog = {
        title,
        body,
        submit
      };
    }
  };
  store.commit = async ops => {
    store.db = C.applyOps(store.db, typeof ops==='function' ? ops(store.db) : ops);
  };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../js/tabs/student-view.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replaceAll('export ', ''), context);
  return {
    source,
    fieldsDOM,
    memory,
    state,
    store,
    context,
    buttons,
    get dialog() {
      return dialog;
    }
  };
}
test('학생 홈은 승인 권수와 두 바로가기만 남기고 전체 책방은 우리 반에 그린다',()=>{
 const f=fixture();f.source.book_logs=[{id:'approved',studentId:'one',title:'함께 읽는 책',authors:'김작가',status:'approved',summary:'가'.repeat(85),reflection:'나'.repeat(130),createdAt:C.now(),reviewedAt:C.now()}];
 f.context.previewStudent('one');const home=f.context.renderStudentShell();
 assert(home.includes('student-books-shortcut'));assert(home.includes('승인 <strong>1</strong>권'));assert(!home.includes('student-books-card'));
 assert(!home.includes('student-tasks-card'));assert(home.includes('student-today-tasks-card'));assert(!home.includes('student-calendar-card'));assert(home.indexOf('student-profile-card')<home.indexOf('student-today-tasks-card'));assert(home.indexOf('student-today-tasks-card')<home.indexOf('student-books-shortcut'));
 f.buttons.find(b=>b.label==='책 등록').callback();assert.equal(f.dialog.title,'책 등록');assert.equal(typeof f.dialog.act,'function');assert.equal(typeof f.dialog.search,'function');
 f.buttons.find(b=>b.label==='책장 보기').callback();const square=f.context.renderStudentShell();assert(square.includes('data-square-section="books"'));assert(square.includes('student-books-card'));assert(!square.includes('student-books-shortcut'));
});
test('학생 projection은 본인의 칭찬 허용 필드만 반환하고 점수 계산은 기존 로직과 동일', () => {
  const f = fixture(),
    date = C.today();
  f.source.records = [{
    id: 'p',
    studentIds: ['one'],
    kind: '칭찬',
    date,
    text: '좋은 행동',
    areas: ['생활'],
    action: 'PRIVATE_ACTION'
  }, {
    id: 'a',
    studentIds: ['one'],
    kind: '지도',
    date,
    text: 'SECRET_ADVICE',
    areas: ['생활']
  }, {
    id: 'i',
    studentIds: ['one'],
    kind: '추가기록',
    extraType: '사건',
    date,
    text: 'SECRET_INCIDENT'
  }, {
    id: 'o',
    studentIds: ['two'],
    kind: '칭찬',
    date,
    text: 'OTHER_STUDENT'
  }];
  f.source.assignments = [{
    id: 'a',
    title: '수학',
    date,
    target: 'all',
    repeat: {
      type: 'none'
    }
  }];
  f.source.assignmentStates = [{
    id: C.stateId('a', date, 'one'),
    assignmentId: 'a',
    studentId: 'one',
    status: '완료',
    memo: 'SECRET_TASK_MEMO'
  }];
  f.source.records.push({
    id: 'auto',
    studentIds: ['one'],
    kind: '칭찬',
    date,
    text: '수학 완료 · SECRET_TASK_MEMO',
    autoRef: C.stateId('a', date, 'one'),
    areas: ['과제']
  });
  const result = f.context.studentSnapshot(f.source, f.source.students[0], date),
    serialized = JSON.stringify(result);
  assert.equal(result.praise.length, 2);
  assert(result.praise.some(r => r.text === '수학 완료'));
  assert.equal(result.score.total, C.scores(f.source, 'one', '', date).total);
  assert.equal(result.tasks[0].status, '완료');
  for (const secret of ['SECRET_', 'OTHER_STUDENT', 'PRIVATE_ACTION', 'password', 'secret']) assert(!serialized.includes(secret));
  f.state.studentUser = result.student;
  f.state.studentSnapshot = result;
  result.praise.push({
    kind: '지도',
    date,
    text: 'INJECTED_ADVICE'
  });
  assert(!f.context.renderStudentShell().includes('INJECTED_ADVICE'));
});
test('학교·학년·반·번호 로그인은 잘못된 비밀번호를 거부하고 세션에 비밀번호를 남기지 않음', async () => {
  const f = fixture();
  f.context.studentLoginDialog();
  const fields = new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '가온'], ['password', 'wrong']]);
  await assert.rejects(f.dialog.submit(fields));
  fields.set('password','틀린암호7');await f.dialog.submit(fields);
  assert.equal(f.fieldsDOM.get('#student-login-error').hidden,false);
  assert.match(f.fieldsDOM.get('#student-login-error').textContent,/이름이나 비밀번호가 맞지/);
  assert.notEqual(f.state.viewMode,'student');
  fields.set('password', '푸른바람7');
  await f.dialog.submit(fields);
  assert.equal(f.state.viewMode, 'student');
  assert.equal(f.state.studentUser.id, 'one');
  assert.equal(f.state.studentUser.password, undefined);
  f.context.leaveStudentView();
  assert.equal(f.state.studentUser, null);
  assert.equal(f.store.db, null);
});
test('이름이 다른 학생으로는 로그인되지 않고, 기억하기를 체크하면 이름·비밀번호 없이 학교·학년·반·번호만 남긴다', async () => {
  const f = fixture();
  f.context.studentLoginDialog();
  assert.match(f.dialog.body, /name="rememberLogin"/);
  assert.match(f.dialog.body, /학교·학년·반·번호 기억하기/);
  assert(!f.dialog.body.includes('name="rememberLogin" checked'));
  const fields = new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '다온'], ['password', '푸른바람7']]);
  await f.dialog.submit(fields);
  assert.equal(f.state.viewMode, 'teacher');
  assert.match(f.fieldsDOM.get('#student-login-error').textContent, /이름이나 비밀번호가 맞지/);
  fields.set('name', ' 가온 ');
  fields.set('rememberLogin', 'on');
  await f.dialog.submit(fields);
  assert.equal(f.state.viewMode, 'student');
  assert.deepEqual(JSON.parse(JSON.stringify(f.memory.remembered)), [{
    schoolName: '체험초등학교',
    schoolCode: '',
    grade: '5',
    classGroup: '1',
    no: 1
  }]);
  assert.equal(f.memory.forgotten, 0);
  assert(!JSON.stringify(f.memory.remembered).includes('가온'));
  assert(!JSON.stringify(f.memory.remembered).includes('푸른바람7'));
  assert.equal(f.state.studentUser.name, '가온');
});
test('기억하기를 체크하지 않고 로그인하면 저장된 학교·학년·반·번호를 지운다', async () => {
  const f = fixture();
  f.memory.saved = {
    schoolName: '체험초등학교',
    schoolCode: '',
    grade: '5',
    classGroup: '1',
    no: 1
  };
  f.context.studentLoginDialog();
  assert.match(f.dialog.body, /name="rememberLogin" checked/);
  const fields = new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '가온'], ['password', '푸른바람7']]);
  await f.dialog.submit(fields);
  assert.equal(f.state.viewMode, 'student');
  assert.equal(f.memory.forgotten, 1);
  assert.equal(f.memory.remembered.length, 0);
});
test('이름을 비우면 제출 전에 막고 학생 화면을 열지 않는다', async () => {
  const f = fixture();
  f.context.studentLoginDialog();
  await assert.rejects(f.dialog.submit(new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '   '], ['password', '푸른바람7']])), /이름을 입력해 주세요/);
  assert.equal(f.state.viewMode, 'teacher');
  assert.equal(f.memory.remembered.length + f.memory.forgotten, 0);
});
test('대리 접속 복귀는 교사 DB와 모드를 유지하고 학생 로그아웃은 로그인 화면으로 복귀', () => {
  const f = fixture();
  f.context.previewStudent('one');
  assert.equal(f.state.impersonatingStudentId, 'one');
  assert(f.context.renderStudentShell().includes('선생님 대리 접속 모드'));
  f.context.leaveStudentView();
  assert.equal(f.state.viewMode, 'teacher');
  assert.equal(f.store.db, f.source);
  assert.equal(f.store.mode, 'demo');
});
test('클라우드 인증 실패나 RPC 미설치 시 체험 자료로 우회하거나 학생 세션을 열지 않음', async () => {
  const f = fixture();
  f.store.mode = 'none';
  f.store.db = null;
  f.store.client = {
    rpc: async () => ({
      error: {
        code: 'PGRST202'
      }
    })
  };
  f.store.demo = () => {
    throw Error('must not load demo');
  };
  f.context.studentLoginDialog();
  await assert.rejects(f.dialog.submit(new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '가온'], ['password', '13579']])), /schema.sql/);
  assert.equal(f.state.viewMode, 'teacher');
  assert.equal(f.state.studentUser, undefined);
  assert.equal(f.store.db, null);
});
test('초기 비밀번호 로그인은 대시보드 데이터 없이 변경 모달로 이동하고 문자 비밀번호 저장 후 진입', async () => {
  const f = fixture();
  delete f.source.students[0].password;
  delete f.source.students[0].passwordChanged;
  f.context.studentLoginDialog();
  await f.dialog.submit(new Map([['schoolName', '체험초등학교'], ['schoolCode', ''], ['grade', '5'], ['classGroup', '1'], ['no', '1'], ['name', '가온'], ['password', '13579']]));
  assert.equal(f.state.studentPasswordPending, true);
  assert.equal(f.state.studentUser, null);
  assert.equal(f.state.studentSnapshot, null);
  assert(!f.context.renderStudentShell().includes('내 별 점수'));
  await assert.rejects(f.dialog.submit(new Map([['newPassword', '24680'], ['confirmPassword', '24680']])));
  await f.dialog.submit(new Map([['newPassword', '별빛123'], ['confirmPassword', '별빛123']]));
  assert.equal(f.state.studentPasswordPending, false);
  assert.equal(f.state.viewMode, 'student');
  assert.equal(f.store.db.students[0].passwordChanged, true);
});
test('학생 식별은 학교·학년·반·번호를 모두 비교하며 이름이나 임의 코드는 사용하지 않음', () => {
  const f = fixture(),
    student = f.source.students[0],
    config = f.source.settings[0],
    identity = {
      name: '가온',
      school: '체험초등학교',
      grade: '5',
      classGroup: '1',
      no: 1
    };
  assert(Auth.studentIdentityMatches(student, config, identity));
  for (const patch of [{
    school: '다른초등학교'
  }, {
    grade: '6'
  }, {
    classGroup: '오'
  }, {
    no: 2
  }, {
    name: '다온'
  }, {
    name: ''
  }]) assert(!Auth.studentIdentityMatches(student, config, {
    ...identity,
    ...patch
  }));
  assert(Auth.studentIdentityMatches(student, config, {
    ...identity,
    name: ' 가온 '
  }));
  assert(!Auth.studentIdentityMatches({
    ...student,
    deletedAt: 'today'
  }, config, identity));
});
test('개인 비밀번호는 반 공통 초기값 변경 시 유지되고 초기화 학생은 현재 초기값을 적용', () => {
  const config = {
    defaultStudentPassword: '13579'
  };
  assert.equal(Auth.studentPasswordInfo({
    id: 'new'
  }, config).password, '13579');
  const changed = {
    password: '나의별7',
    passwordChanged: true
  };
  assert.equal(Auth.studentPasswordInfo(changed, {
    defaultStudentPassword: '24680'
  }).password, '나의별7');
  assert.equal(Auth.studentPasswordInfo({
    ...changed,
    passwordChanged: false,
    passwordResetRequired: true
  }, {
    defaultStudentPassword: '24680'
  }).password, '24680');
  assert.equal(Auth.studentPasswordInfo({
    password: '12345'
  }, config).mustChangePassword, true);
});
test('반 공통 초기 비밀번호에는 내장 기본값이 없고 저장된 값만 쓰인다', () => {
  const empty = Auth.studentPasswordInfo({ id: 'new' }, {});
  assert.equal(empty.initial, '');
  assert.equal(empty.password, '');
  assert.equal(empty.mustChangePassword, true);
  const unset = Auth.studentPasswordInfo({ id: 'new' }, undefined);
  assert.equal(unset.initial, '');
  assert.equal(unset.mustChangePassword, true);
  assert.equal(Auth.studentPasswordInfo({ id: 'new' }, { defaultStudentPassword: '우리반별빛7' }).password, '우리반별빛7');
  assert.equal(Auth.studentPasswordInfo({ password: '나의별빛7', passwordChanged: true }, {}).password, '나의별빛7');
  assert.equal(Auth.studentPasswordInfo({ password: '나의별빛7', passwordChanged: true }, {}).mustChangePassword, false);
});
test('새 비밀번호는 완성된 한글과 숫자만 5자 이상이며 초기값과 이전값 재사용 금지', () => {
  for (const value of ['12345', '바람12', '행복5', 'ㄱㄴㄷ123', '바람abc123', 'Star77', '바람!123', '바람 123']) {
    assert.throws(() => Auth.validateStudentPassword(value, '초기암호1', '이전암호1'), value);
  }
  assert.throws(() => Auth.validateStudentPassword('초기암호1', '초기암호1', '이전암호1'));
  assert.throws(() => Auth.validateStudentPassword('이전암호1', '초기암호1', '이전암호1'));
  for (const value of ['바람123', '행복한5반', '새로운별빛', '별빛123']) assert.doesNotThrow(() => Auth.validateStudentPassword(value, '초기암호1', '이전암호1'));
});

test('학생 달력은 본인 과제 상태와 공개 일정만 표시하고 당일 공개 수업 메모와 다른 비공개 필드를 구분',()=>{
 const f=fixture(),date=C.today();f.source.assignments=[{id:'own',title:'내 과제',target:{studentIds:['one']},date,repeat:{type:'none'}},{id:'other',title:'OTHER_TASK_SECRET',target:{studentIds:['two']},date,repeat:{type:'none'}}];
 f.source.assignmentStates=[{assignmentId:'own',studentId:'one',date,status:'완료',memo:'PRIVATE_STATUS'}];f.source.events=[{id:'event',date,title:'공개 일정',description:'운동장\n모이기',privateMemo:'PRIVATE_EVENT'}];
 f.source.timetables=[{date,period:1,subjectCode:'국어',publicMemo:'준비물\n태블릿',privateMemo:'당일 수업 안내'}];
 const data=f.context.studentSnapshot(f.source,f.source.students[0],date),json=JSON.stringify(data);assert.equal(data.timetable[0].publicMemo,'준비물\n태블릿');assert.equal(data.timetable[0].privateMemo,'당일 수업 안내');assert(!JSON.stringify(data.calendar).includes('당일 수업 안내'));assert(!json.includes('PRIVATE_'));assert(!json.includes('OTHER_TASK_SECRET'));
 const items=f.context.studentCalendarItems(data.calendar,date);assert.equal(items.length,3);assert.equal(items.find(item=>item.kind==='task').status,'완료');assert.equal(f.context.studentCalendarItems(data.calendar,C.addDays(date,1)).length,0);
});

test('학생 일정은 종일 행사와 D-day를 포함하고 확인자 전용 카드는 지정 학생만 노출',()=>{

 const f=fixture(),date=C.today();f.source.assignments=[{id:'check',title:'검사할 과제',date,repeat:{type:'none'},target:'all',checkerStudentId:'one'}];f.source.events=[{id:'today',date,title:'오늘 행사',period:null},{id:'dday',date:C.addDays(date,7),title:'소풍',isDday:true}];// 오늘 홈이 오늘의 일정을 맡는다. 할 일 탭은 도전·과제·달력만 그린다.
 f.context.previewStudent('one');let html=f.context.renderStudentShell();assert(html.includes('오늘의 일정'));assert(html.includes('오늘 행사'));assert(html.includes('소풍 D-7'));assert(html.includes('내가 확인할 친구 과제: 검사할 과제'));f.buttons.find(b=>b.label.includes('<span>할 일</span>')).callback();html=f.context.renderStudentShell();assert(!html.includes('오늘의 일정'));assert(html.includes('과제·일정 달력'));f.context.previewStudent('two');html=f.context.renderStudentShell();assert(!html.includes('내가 확인할 친구 과제'));assert(html.includes('오늘의 일정'));
});
test('학생 할 일 탭은 오늘의 과제·매일 챙기기·도전을 한곳에 모은다',()=>{
 const f=fixture(),date=C.today();f.source.assignments=[{id:'q',title:'도전 과제',date,repeat:{type:'none'},target:'all',isQuest:true,questGoal:3}];f.source.routines=[{id:'r',title:'책상 정리',target:'all'}];f.context.previewStudent('one');let html=f.context.renderStudentShell();assert(!html.includes('student-tasks-card'));f.buttons.find(b=>b.label.includes('<span>할 일</span>')).callback();html=f.context.renderStudentShell();assert(html.includes('student-tasks-card'));assert(html.includes('오늘 할 일'));assert(html.includes('매일 챙기기'));assert(html.includes('책상 정리'));assert(html.includes('<span>도전</span>'));assert(html.includes('도전 과제'));
});
test('학생 할 일 탭은 제출 과제를 따로 보여주고 제출 상태와 다시 보내기 버튼을 노출한다',()=>{
 const f=fixture(),date=C.today();
 f.source.assignments=[
   {id:'check',title:'오늘 과제',date,repeat:{type:'none'},target:'all'},
   {id:'mission',title:'우리 동네 자랑하기',date,repeat:{type:'none'},target:'all',submissionMode:'text',shareSubmissions:true}
 ];
 f.source.assignmentStates=[{id:C.stateId('mission',date,'one'),assignmentId:'mission',date,studentId:'one',status:'진행중',submission:{text:'우리 동네 공원이 좋아요.',link:''},submissionStatus:'submitted',reviewComment:'',submittedAt:C.now()}];
 const snapshot=f.context.studentSnapshot(f.source,f.source.students[0],date);
 const missionTask=snapshot.tasks.find(t=>t.id==='mission');
 assert.equal(missionTask.submissionMode,'text');
 assert.equal(missionTask.submissionStatus,'submitted');
 assert.equal(missionTask.submission.text,'우리 동네 공원이 좋아요.');
 assert.equal(snapshot.tasks.find(t=>t.id==='check').submissionMode,'check');
 assert.equal(snapshot.tasks.find(t=>t.id==='check').submissionStatus,'none');
 f.context.previewStudent('one');f.context.renderStudentShell();f.buttons.find(b=>b.label.includes('<span>할 일</span>')).callback();
 const html=f.context.renderStudentShell();
 assert(html.includes('오늘 할 일'));assert(html.includes('제출 과제'));assert(html.includes('우리 동네 자랑하기'));
 assert(html.includes('선생님이 보고 있어요'));assert(html.includes('우리 동네 공원이 좋아요.'));
 assert(f.buttons.some(b=>b.label==='다시 보내기'));
});
test('학생 달력 상세는 처음엔 접히고 날짜를 직접 선택했을 때만 표시',()=>{
 const f=fixture(),date=C.today();f.source.assignments=[{id:'a',title:'오늘 과제',date,repeat:{type:'none'},target:'all'}];f.context.previewStudent('one');let html=f.context.renderStudentShell();assert(!html.includes('날짜를 선택하면 해당 일자의 과제와 일정을 볼 수 있어요'));f.buttons.find(b=>b.label.includes('<span>할 일</span>')).callback();html=f.context.renderStudentShell();assert(html.includes('날짜를 선택하면 해당 일자의 과제와 일정을 볼 수 있어요'));assert(!html.includes('<div class="student-calendar-detail"><h3>'));/* 학생 달력은 월~금만 그리므로 오늘이 주말이면 오늘 칸이 없다. 첫 평일 칸을 눌러 상세가 열리는지 본다. */f.buttons.find(b=>/^<strong>\d+\.\d+<\/strong>/.test(b.label)).callback();html=f.context.renderStudentShell();assert(html.includes('<div class="student-calendar-detail"><h3>'));
});

test('클라우드 칭호 변경은 학생 인증 RPC만 사용하고 교사 저장·비밀번호 노출 없이 안전한 화면을 갱신',async()=>{
 const f=fixture(),date=C.today();f.source.records=Array.from({length:15},(_,i)=>({id:'k'+i,date,kind:'칭찬',studentIds:['one'],text:'독서',areas:['학습'],createdAt:C.now()}));
 const snapshot=f.context.studentSnapshot(f.source,f.source.students[0],date),requests=[],signals=[];
 f.context.kingdomCards=()=>'';f.store.mode='none';f.store.db=null;f.store.signalChange=(...args)=>signals.push(args);f.store.commit=()=>{throw Error('teacher write forbidden');};
 f.store.client={rpc:async(method,args)=>{requests.push({method,args});if(method==='startoday_student_login')return{data:{...snapshot,mustChangePassword:false}};assert.equal(method,'startoday_student_title_set');assert.equal(args.p_password,'푸른바람7');assert.equal(args.p_title,'learning:1');return{data:{classId:'class',revision:7,snapshot:{...snapshot,student:{...snapshot.student,equippedTitle:'learning:1'}}}};}};
 f.context.studentLoginDialog();await f.dialog.submit(new Map([['schoolName','체험초등학교'],['schoolCode',''],['grade','5'],['classGroup','1'],['no','1'],['name','가온'],['password','푸른바람7']]));
 await f.context.equipStudentTitle('learning:1');assert.equal(f.state.studentSnapshot.student.equippedTitle,'learning:1');assert.equal(requests.length,2);assert.equal(signals[0][0],'cloud');assert.equal(signals[0][2],7);assert(!JSON.stringify(f.state.studentSnapshot).includes('password'));assert.equal(f.store.db,null);
});
test('교사 대리 접속 칭호 변경은 기존 저장 경로를 사용하고 미획득 칭호는 차단',async()=>{const f=fixture(),date=C.today();f.context.kingdomCards=()=>'';f.context.localStorage={getItem:()=>null};f.source.records=Array.from({length:15},(_,i)=>({id:'r'+i,date,kind:'칭찬',studentIds:['one'],text:'청소',areas:['생활']}));f.context.previewStudent('one');await f.context.equipStudentTitle('life:1');assert.equal(f.store.db.students[0].equippedTitle,'life:1');assert.equal(f.state.impersonatingStudentId,'one');await assert.rejects(f.context.equipStudentTitle('learning:3'),/획득/);assert.equal(f.store.db.students[0].equippedTitle,'life:1');});

test('클라우드 별명 변경은 본인 인증 RPC만 호출하고 새 안전한 프로필을 반영',async()=>{const f=fixture(),snapshot=f.context.studentSnapshot(f.source,f.source.students[0]),calls=[];f.store.mode='none';f.store.db=null;f.store.signalChange=()=>{};f.store.commit=()=>{throw Error('teacher write forbidden');};f.store.client={rpc:async(method,args)=>{calls.push({method,args});return method==='startoday_student_login'?{data:{...snapshot,mustChangePassword:false}}:{data:{classId:'c',revision:9,snapshot:{...snapshot,student:{...snapshot.student,nickname:'반짝별'}}}};}};f.context.studentLoginDialog();await f.dialog.submit(new Map([['schoolName','체험초등학교'],['schoolCode',''],['grade','5'],['classGroup','1'],['no','1'],['name','가온'],['password','푸른바람7']]));await f.context.saveStudentNickname('반짝별');assert.equal(calls[1].method,'startoday_student_nickname_set');assert.equal(calls[1].args.p_nickname,'반짝별');assert.equal(calls[1].args.p_password,'푸른바람7');assert.equal(f.state.studentUser.nickname,'반짝별');assert.equal(f.store.db,null);});

test('칭찬 편지함 기간은 전체/30일/7일/이번 달로 필터링하고 점수·칭호·안전 필터는 유지',()=>{
 const f=fixture(),date='2026-11-12';
 f.source.records=Array.from({length:65},(_,i)=>({id:'letter-'+i,date:C.addDays(date,-i),kind:'칭찬',studentIds:['one'],text:'편지 '+i,areas:['학습'],createdAt:C.now()}));
 f.source.records.push({id:'private',date,kind:'지도',studentIds:['one'],text:'PRIVATE_ADVICE',areas:['관계'],createdAt:C.now()},{id:'future',date:C.addDays(date,1),kind:'칭찬',studentIds:['one'],text:'FUTURE_PRAISE',areas:['학습'],createdAt:C.now()},{id:'other',date,kind:'칭찬',studentIds:['two'],text:'OTHER_PERSON',areas:['학습'],createdAt:C.now()});
 const baseline=f.context.studentSnapshot(f.source,f.source.students[0],date);
 for(const [period,count] of [['all',65],['30d',30],['7d',7],['month',12]]){
  f.source.settings[0].studentPraisePeriod=period;const data=f.context.studentSnapshot(f.source,f.source.students[0],date);assert.equal(data.praise.length,count);assert.equal(data.score.total,baseline.score.total);assert.deepEqual(data.titleCounts,baseline.titleCounts);assert(data.praise.every(r=>r.kind==='칭찬'));assert(!JSON.stringify(data.praise).includes('PRIVATE_'));assert(!JSON.stringify(data.praise).includes('OTHER_PERSON'));assert(!JSON.stringify(data.praise).includes('FUTURE_PRAISE'));
 }
 delete f.source.settings[0].studentPraisePeriod;assert.equal(f.context.studentSnapshot(f.source,f.source.students[0],date).praise.length,65);
});
test('일반 안내도 수업이 없는 교시에 등록되면 학생 오늘 일정 타임라인에 표시',()=>{
 const f=fixture(),date=C.today();f.source.events=[{id:'normal',date,period:6,title:'6교시 일반 안내',description:'준비물 확인',isImportant:false}];
 const snapshot=f.context.studentSnapshot(f.source,f.source.students[0],date),html=f.context.studentDaySchedule(snapshot);assert(html.includes('6교시 일반 안내'));assert(html.includes('준비물 확인'));assert(html.includes('6교시'));assert.equal(snapshot.calendar.events[0].isImportant,false);
});

test('클라우드 공동구매 기여는 본인 인증·금액 RPC로 보내고 최신 안전 snapshot으로 갱신',async()=>{
 const f=fixture();let d=f.source;
 d.shop_items=[{id:C.uid(),name:'학급 파티',price:100,stock:null,isGroupBuy:true,groupGoal:100,groupCollected:0,isFunded:false,isUsed:false}];
 Object.assign(d,C.applyOps(d,C.teacherBalanceAdjustOps(d,'one',50)));
 let snapshot=f.context.studentSnapshot(d,d.students[0]);const calls=[];
 f.store.mode='none';f.store.db=null;f.store.signalChange=()=>{};
 f.store.client={rpc:async(method,args)=>{
   calls.push({method,args});
   if(method==='startoday_student_login')return {data:{...snapshot,mustChangePassword:false}};
   assert.equal(method,'startoday_shop_fund_group_buy');assert.equal(args.p_student_id,'one');assert.equal(args.p_password,'푸른바람7');assert.equal(args.p_amount,10);
   d=C.applyOps(d,C.shopFundGroupBuyOps(d,'one',d.shop_items[0].id,args.p_amount));
   snapshot=f.context.studentSnapshot(d,d.students[0]);return{data:{classId:'c',revision:4,snapshot}};
 }};
 f.context.studentLoginDialog();await f.dialog.submit(new Map([['schoolName','체험초등학교'],['schoolCode',''],['grade','5'],['classGroup','1'],['no','1'],['name','가온'],['password','푸른바람7']]));
 await f.context.studentEconomyAct('fund',d.shop_items[0].id,'',10);
 assert.equal(f.state.studentSnapshot.economy.balance,40);
 assert.equal(f.state.studentSnapshot.economy.items[0].groupCollected,10);
 assert.equal(f.store.db,null);
 await f.context.studentEconomyAct('refresh');
 assert.equal(calls.at(-1).method,'startoday_student_login');
 assert.equal(f.state.studentSnapshot.economy.items[0].contributors[0].amount,10);
});

test('recent3 편지함은 최신 칭찬 3건만 반환하고 장기과제는 달력에서 분리',()=>{
 const f=fixture(),date=C.today();f.source.settings[0].studentPraisePeriod='recent3';
 f.source.records=Array.from({length:5},(_,i)=>({id:'r'+i,kind:'칭찬',studentIds:['one'],date,text:'칭찬 '+i,areas:['학습'],createdAt:`${date}T0${i}:00:00Z`}));
 f.source.assignments=[{id:'long',title:'장기과제만',date,repeat:{type:'none'},target:'all',isQuest:true,questGoal:10,questTitle:'꾸준한 탐험가'}];
 const snapshot=f.context.studentSnapshot(f.source,f.source.students[0]);
 assert.deepEqual(Array.from(snapshot.praise,r=>r.text),['칭찬 4','칭찬 3','칭찬 2']);
 assert.equal(snapshot.tasks.find(t=>t.id==='long').isQuest,true);
 assert.equal(snapshot.calendar.assignments.length,0);
 const items=f.context.studentCalendarItems({assignments:f.source.assignments},date);
 assert.equal(items.length,0);
});

test('학생 화면 프로필 카드에는 기본 별 마스코트가 보이고 옷장 진입점이 있다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  const html = f.context.renderStudentShell();
  assert(html.includes('오늘 할 일'));
  assert(html.includes('새 소식'));
  assert(html.includes('소식'));
  for (const present of ['student-character-scene', 'student-avatar-stage', 'assets/avatar/mascot_star_anim.webp', 'student-wardrobe-open', '내 옷장']) assert(html.includes(present), present);
  // 학생 화면에는 '아바타' 탭을 따로 두지 않는다.
  assert(!html.includes('아바타'));
  assert(!html.includes('character-default.webp'));
  // 학생 대시보드(home)에서는 기본 별이 투명 배경의 움직이는 WebP로 보인다.
  // mp4는 투명 배경을 담을 수 없어 애니메이션 WebP로 바꿨다.
  for (const present of ['student-profile-moving', 'assets/avatar/mascot_star_anim.webp']) assert(html.includes(present), present);
  assert(!html.includes('<video'));
  assert(!html.includes('mascot_star.mp4'));
});
test('학생 화면에는 아바타 탭이 따로 없고 옷장에서만 옷 가게에 들어갔다 나온다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  f.context.renderStudentShell();
  assert.deepEqual(f.context.STUDENT_MAIN_TABS.map(tab => tab.label), ['오늘', '할 일', '모으기', '우리 반']);
  f.buttons.find(b => b.label === '내 옷장').callback();
  let html = f.context.renderStudentShell();
  assert(html.includes('<h1>내 옷장</h1>'));
  assert(!html.includes('아바타'));
  assert(html.includes('옷 가게 가기'));
  f.buttons.find(b => b.label === '옷 가게 가기').callback();
  html = f.context.renderStudentShell();
  assert(html.includes('내 옷장으로 돌아가기'));
  assert(html.includes('캐릭터'));
  f.buttons.find(b => b.label === '← 내 옷장으로 돌아가기').callback();
  html = f.context.renderStudentShell();
  assert(html.includes('<h1>내 옷장</h1>'));
  assert(html.includes('옷 가게 가기'));
});
test('옷 가게 미리보기는 구매·장착 없이 무대에 임시로만 보여 주고 끄면 원래 모습으로 돌아간다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '내 옷장').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '옷 가게 가기').callback();
  f.context.renderStudentShell();
  const firstCharacter = C.AVATAR_CATALOG.find(item => item.category === '캐릭터');
  f.buttons.find(b => b.label === '미리보기').callback();
  let html = f.context.renderStudentShell();
  assert(html.includes(`data-preview-item="${firstCharacter.id}"`));
  assert(html.includes('data-avatar-preview="true"'));
  assert(html.includes('미리보기 중'));
  assert(html.includes('미리보기 끄기'));
  // 미리보기만으로는 잔액·소유·거래 기록이 전혀 바뀌지 않는다.
  assert.equal(f.source.economy_tx.length, 0);
  assert.deepEqual(f.source.students[0].avatarOwned || [], []);
  f.buttons.find(b => b.label === '미리보기 끄기').callback();
  html = f.context.renderStudentShell();
  assert(!html.includes('data-preview-item='));
  assert(!html.includes('미리보기 중'));
  assert(html.includes('assets/avatar/mascot_star.webp'));
});
test('옷 가게 배경 미리보기는 마스코트 뒤 무대에 임시로만 보여 주고 끄면 원래 모습으로 돌아간다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '내 옷장').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '옷 가게 가기').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '배경').callback();
  // buttons 배열은 렌더할 때마다 쌓이므로, 배경 카테고리로 바꾼 뒤의
  // 최신 렌더에서 새로 생긴 미리보기 버튼만 골라야 한다.
  const mark = f.buttons.length;
  f.context.renderStudentShell();
  const fresh = f.buttons.slice(mark);
  const firstBackground = C.AVATAR_CATALOG.find(item => item.category === '배경');
  fresh.find(b => b.label === '미리보기').callback();
  let html = f.context.renderStudentShell();
  assert(html.includes(`data-preview-item="${firstBackground.id}"`));
  assert(html.includes('data-avatar-preview="true"'));
  assert(html.includes('avatar-layer-배경'));
  assert(html.includes('assets/background/bg_pastel_meadow.webp'));
  assert(html.includes('미리보기 중'));
  // 미리보기만으로는 잔액·소유·거래 기록이 전혀 바뀌지 않는다.
  assert.equal(f.source.economy_tx.length, 0);
  assert.deepEqual(f.source.students[0].avatarOwned || [], []);
  f.buttons.find(b => b.label === '미리보기 끄기').callback();
  html = f.context.renderStudentShell();
  assert(!html.includes('data-preview-item='));
  assert(!html.includes('미리보기 중'));
  assert(!html.includes('data-avatar-preview="true"'));
});
test('장착한 배경은 학생 프로필 캐릭터 무대 뒤에 보인다', () => {
  const f = fixture();
  f.source.students[0].avatarOwned = ['mascot_bunny', 'bg_night_sky'];
  f.source.students[0].avatarEquipped = {'캐릭터': 'mascot_bunny', '배경': 'bg_night_sky'};
  const snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  const html = f.context.renderStudentShell();
  assert(html.includes('student-avatar-background'));
  assert(html.includes('avatar-layer-배경'));
  assert(html.includes('assets/background/bg_night_sky.webp'));
  assert(html.includes('assets/avatar/mascot_bunny.webp'));
});
test('학생 프로필 카드는 정보 패널과 캐릭터 정사각형으로 나뉘고 점수는 한 줄을 유지한다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  const html = f.context.renderStudentShell();
  const infoIndex = html.indexOf('student-profile-info-panel');
  const stageIndex = html.indexOf('student-avatar-stage', infoIndex);
  assert(infoIndex !== -1 && stageIndex > infoIndex);
  assert(html.includes('student-profile-areas'));
  const css = readFileSync(new URL('../css/common.css', import.meta.url), 'utf8');
  assert(css.includes('.student-home-village .student-profile-info-panel'));
  assert(css.includes('.student-avatar-manager .student-avatar-stage{aspect-ratio:1/1'));
  assert(css.includes('@media (min-width:641px) and (orientation:landscape)'));
  assert(css.includes('.student-home-village .student-avatar-stage{order:-1'));
  assert(css.includes('min-height:44px'));
});
test('터치 환경 버튼은 44px 토큰을 쓰고 눌림 피드백과 비활성 커서가 정의되어 있다', () => {
  const css = readFileSync(new URL('../css/common.css', import.meta.url), 'utf8');
  assert(css.includes('@media(pointer:coarse){:root{--control-height:44px'));
  assert(css.includes('@media (hover: none)'));
  assert(css.includes('transform: scale(.98)'));
  assert(!css.includes('cursor:wait'));
  assert(css.includes('cursor:not-allowed'));
  assert(css.includes('box-shadow: inset 0 0 0 1.5px var(--st-selected-border)'));
});
test('로고는 투명 배경 WebP/PNG를 쓰고 옛 JPG를 참조하지 않는다', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert(html.includes('assets/logo-icon.png'));
  assert(!html.includes('assets/logo-icon.jpg'));
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert(sw.includes('assets/logo-icon.webp') && sw.includes('assets/logo-icon.png'));
  assert(!sw.includes('assets/logo-icon.jpg'));
  assert(sw.includes("startoday-static-v10"));
  const header = readFileSync(new URL('../js/components/header.js', import.meta.url), 'utf8');
  assert(header.includes('assets/logo-icon.webp'));
  const webp = readFileSync(new URL('../assets/logo-icon.webp', import.meta.url));
  assert.equal(webp.subarray(0, 4).toString(), 'RIFF');
  assert.equal(webp.subarray(8, 12).toString(), 'WEBP');
  assert(webp.length > 1000);
  const png = readFileSync(new URL('../assets/logo-icon.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert(png.length > 1000);
});
test('옷 가게 미리보기는 스크롤 키를 바꾸고 미리보기 중 무대가 상단에 고정된다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '내 옷장').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '옷 가게 가기').callback();
  f.context.renderStudentShell();
  const before = f.context.studentViewScrollKey();
  f.buttons.find(b => b.label === '미리보기').callback();
  assert.notEqual(f.context.studentViewScrollKey(), before);
  const html = f.context.renderStudentShell();
  assert(html.includes('data-preview-item='));
  const css = readFileSync(new URL('../css/common.css', import.meta.url), 'utf8');
  assert(css.includes('.student-avatar-manager .student-avatar-stage[data-preview-item]{position:sticky;top:0'));
  f.buttons.find(b => b.label === '미리보기 끄기').callback();
  assert.equal(f.context.studentViewScrollKey(), before);
});
test('옷 가게 머리·옷 카테고리에서는 사람용 옛 파츠가 팔리지 않는다', () => {
  const f = fixture(),
    snapshot = f.context.studentSnapshot(f.source, f.source.students[0]);
  f.state.studentUser = snapshot.student;
  f.state.studentSnapshot = snapshot;
  f.state.viewMode = 'student';
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '내 옷장').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '옷 가게 가기').callback();
  f.context.renderStudentShell();
  f.buttons.find(b => b.label === '머리').callback();
  let html = f.context.renderStudentShell();
  assert(!html.includes('동글 밤톨머리'));
  assert(html.includes('아직 준비 중'));
  f.buttons.find(b => b.label === '옷').callback();
  html = f.context.renderStudentShell();
  assert(!html.includes('첫걸음 교복'));
  assert(html.includes('아직 준비 중'));
});
test('달력은 공개 메모 수업·일정·일반 과제만 표시하고 메모2/3·빈 수업·루틴·장기과제는 제외',()=>{
 const f=fixture(),date=C.today(),calendar={
 timetables:[{date,period:1,subject:'국어',publicMemo:'준비물'},{date,period:2,subject:'수학',publicMemo:''},{date,period:3,subject:'체육',sameDayMemo:'당일',privateMemo:'메모2',teacherMemo:'메모3'},{date,period:4,subject:'사회',publicMemo:'   '}],
 events:[{date,title:'일반 일정',isImportant:false}],
 assignments:[{id:'normal',date,title:'일반 과제',repeat:{type:'none'}},{id:'quest',date,title:'장기과제',isQuest:true,repeat:{type:'none'}}],
 routines:[{id:'routine',title:'루틴'}]};
 const items=f.context.studentCalendarItems(calendar,date);assert.deepEqual(Array.from(items,item=>item.kind),['lesson','event','task']);assert.deepEqual(Array.from(items,item=>item.title),['1교시 국어','일반 일정','일반 과제']);
});

test('학생 달력 별은 과제가 있을 때만 표시하고 완료·늦게완료·면제를 모두 끝낸 상태로 본다',()=>{
 const {context}=fixture(),reference='2026-12-09';
 for(const statuses of [[],['진행중'],['안함'],[undefined],['완료','진행중'],['늦게완료','면제','안함']]){
  const items=[{kind:'event',title:'일정',status:'완료'},{kind:'lesson',title:'수업'},...statuses.map(status=>({kind:'task',status}))];
  const state=context.studentCalendarDayState(items,'2026-12-07',reference);
  assert.equal(state.complete,false,JSON.stringify(statuses));assert.equal(state.late,false);assert.equal(state.visibleItems,items);
 }
 for(const statuses of [['완료'],['면제'],['완료','면제'],['늦게완료'],['완료','늦게완료','면제']]){
  const state=context.studentCalendarDayState(statuses.map(status=>({kind:'task',status})),reference,reference);
  assert.equal(state.complete,true);assert.equal(state.late,statuses.includes('늦게완료'));assert.equal(state.visibleItems.length,0);
 }
});

test('별이 뜬 지나간 날은 모든 알약을 숨기고 오늘·미래에는 일정·수업 메모만 남긴다',()=>{
 const {context}=fixture(),reference='2026-12-09';
 for(const status of ['완료','늦게완료','면제']){
  const items=[{kind:'task',title:'과제',status},{kind:'event',title:'일정'},{kind:'lesson',title:'수업 메모'}],before=JSON.stringify(items);
  for(const date of ['2026-12-08',reference,'2026-12-10']){
   const result=context.studentCalendarDayState(items,date,reference);
   assert.equal(result.complete,true);assert.deepEqual(Array.from(result.visibleItems,item=>item.title),date<reference?[]:['일정','수업 메모']);
  }
  assert.equal(JSON.stringify(items),before);
 }
});

test('학생 달력 기준일을 생략하면 오늘을 사용하고 과제가 없는 일정은 과거에도 숨기지 않는다',()=>{
 const {context}=fixture(),today=C.today(),event={kind:'event',title:'과제 없는 날 일정'},lesson={kind:'lesson',title:'공개 수업 메모'};
 const items=[{kind:'task',status:'완료'},event,lesson];
 assert.equal(context.studentCalendarDayState(items,C.addDays(today,-1)).visibleItems.length,0);
 assert.deepEqual(Array.from(context.studentCalendarDayState(items,today).visibleItems,item=>item.title),[event.title,lesson.title]);
 const noTasks=context.studentCalendarDayState([event,lesson],C.addDays(today,-1));
 assert.equal(noTasks.complete,false);assert.equal(noTasks.visibleItems.length,2);
});

test('학생 달력 월간·주간은 같은 로고 별 규칙을 쓰고 날짜 상세에는 숨긴 과제·일정·메모도 남긴다',()=>{
 const f=fixture(),reference='2026-12-09',dates=['2026-12-07','2026-12-08',reference,'2026-12-10','2026-12-11'];
 const calendar={
  assignments:dates.map((date,i)=>({id:'calendar-task-'+i,date,title:'과제 '+date,repeat:{type:'none'}})),
  states:dates.map((date,i)=>({assignmentId:'calendar-task-'+i,date,status:['완료','늦게완료','면제','늦게완료','진행중'][i]})),
  events:dates.map(date=>({date,title:'일정 '+date,isImportant:false,description:'일정 설명'})),
  timetables:dates.map(date=>({date,period:1,subject:'국어',publicMemo:'수업 메모 '+date}))
 },data={date:reference,calendar},before=JSON.stringify(calendar);
 for(const mode of ['month','week']){
  let start=f.buttons.length;
  f.context.studentCalendarView(data,'calendar-student');
  if(mode==='week'){
   f.buttons.slice(start).find(button=>button.label==='주간').callback();
   start=f.buttons.length;f.context.studentCalendarView(data,'calendar-student');
  }
  const cells=f.buttons.slice(start).filter(button=>button.cls.includes('student-calendar-day'));
  if(mode==='week')assert.equal(cells.length,5);
  for(const [i,date] of dates.entries()){
   const day=cells.find(button=>button.label.startsWith(`<strong>12.${Number(date.slice(-2))}</strong>`));
   assert(day);assert.equal(day.label.includes(LOGO_STAR_PATH),i<4);
   assert.equal(day.label.includes('늦었지만 끝냄!'),i===1||i===3);
   assert.equal(day.label.includes('과제 '+date),i===4);
   assert.equal(day.label.includes('일정 '+date),i>=2);
   assert.equal(day.label.includes('1교시 국어'),i>=2);
   day.callback();
   const detail=f.context.studentCalendarView(data,'calendar-student').split('<div class="student-calendar-detail">')[1];
   for(const title of ['과제 '+date,'일정 '+date,'수업 메모 '+date])assert(detail.includes(title),`${mode} ${date} ${title}`);
  }
 }
 assert.equal(JSON.stringify(calendar),before);
});

test('다가오는 과제는 7일 안의 미완료 일반 과제만 가장 가까운 날짜 한 건씩 모은다',()=>{
 const f=fixture(),today='2026-11-30';
 const calendar={
  excludedDates:['2026-12-02'],
  assignments:[
   {id:'tomorrow',date:'2026-12-01',title:'받아쓰기 연습',repeat:{type:'none'}},
   {id:'later',date:'2026-12-04',title:'과학 관찰 기록',repeat:{type:'none'}},
   {id:'daily',date:'2026-11-30',endDate:'2026-12-20',title:'매일 독서',repeat:{type:'daily'}},
   {id:'done',date:'2026-12-02',title:'이미 끝낸 과제',repeat:{type:'none'}},
   {id:'exempt',date:'2026-12-02',title:'제외된 날 과제',repeat:{type:'none'}},
   {id:'far',date:'2026-12-08',title:'너무 먼 과제',repeat:{type:'none'}},
   {id:'quest',date:'2026-12-01',title:'장기과제',isQuest:true,repeat:{type:'none'}},
   {id:'deleted',date:'2026-12-01',title:'지운 과제',deletedAt:'x',repeat:{type:'none'}}
  ],
  states:[
   {assignmentId:'done',date:'2026-12-02',status:'완료'},
   {assignmentId:'daily',date:'2026-11-30',status:'완료'}
  ]};
 const rows=f.context.upcomingCalendarAssignments(calendar,today);
 // 매일 과제는 12-01(오늘은 완료)에 한 번만, 7일 밖·완료·제외일·장기과제·지운 과제는 빠진다.
 assert.deepEqual(Array.from(rows,row=>row.id),['daily','tomorrow','later']);
 assert.deepEqual(Array.from(rows,row=>row.date),['2026-12-01','2026-12-01','2026-12-04']);
});

test('다가오는 과제가 없으면 구역을 그리지 않고, 있으면 날짜·D-day·제목을 보여 준다',()=>{
 const f=fixture(),data={date:'2026-11-30',calendar:{assignments:[],states:[],excludedDates:[]}};
 assert.equal(f.context.studentUpcomingAssignments(data),'');
 data.calendar.assignments=[{id:'a',date:'2026-12-01',title:'받아쓰기 연습',repeat:{type:'none'}}];
 const html=f.context.studentUpcomingAssignments(data);
 assert.ok(html.includes('다가오는 과제'));
 assert.ok(html.includes('12.1 (화)'));
 assert.ok(html.includes('내일 · D-1'));
 assert.ok(html.includes('받아쓰기 연습'));
 assert.ok(!html.includes('D-0'));
});


test('클라우드 책방 제출·조회와 검색 프록시는 이름을 포함한 학생 인증을 POST 본문으로 전달한다',async()=>{
 const f=fixture(),snapshot=f.context.studentSnapshot(f.source,f.source.students[0]),calls=[];
 f.store.mode='cloud';f.store.signalChange=()=>{};
 f.store.client={rpc:async(name,args)=>{calls.push({name,args});return{data:{classId:'class',revision:1,books:C.bookProjection(f.source,'one')}};},functions:{invoke:async(name,args)=>{calls.push({name,args});return{data:{books:[],hasMore:false}};}}};
 f.context.enterStudent(snapshot,{school:'체험초등학교',grade:5,classGroup:'1',no:1,name:'가온'},'푸른바람7');
 await f.context.studentBooksAct('list',{targetId:'two'});
 assert.equal(calls[0].name,'startoday_student_books');assert.equal(calls[0].args.p_name,'가온');assert.equal(calls[0].args.p_password,'푸른바람7');assert.equal(calls[0].args.p_payload.targetId,'two');
 await f.context.searchStudentBooks('새 책',1);
 assert.equal(calls[1].name,'kakao-book-search');assert.equal(calls[1].args.body.identity.p_name,'가온');assert.equal(calls[1].args.body.identity.p_password,'푸른바람7');assert.equal(calls[1].args.body.query,'새 책');
 assert(!JSON.stringify(f.state.studentSnapshot).includes('푸른바람7'));
});
