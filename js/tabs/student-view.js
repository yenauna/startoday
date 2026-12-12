import {resourcesView} from '../components/resources-view.js';
import {studentBooksView,openBookRegistration,booksMessage,resetStudentBooks} from '../components/books-view.js';
import {studentConstitutionView} from '../components/constitution-view.js';
import {jobsMessage} from '../components/jobs-view.js';
import {meetingView,meetingMessage} from '../components/meeting-view.js';
import {icon} from '../components/icons.js';
import {notificationStorageKey,unreadNotifications,acknowledgeNotification} from '../components/student-notifications.js';
import {constellationHero} from '../components/constellation.js';
import {studentSurveyView} from './surveys.js';
import {studentPraiseView, bindPraiseDraft, praiseStudentMode} from '../components/praise-view.js';
import {studentSongView} from '../components/song-view.js';
import {STUDENT_MAIN_TABS, squareTabs, firstSquareTab, isSquareTab,revealSelectedSquareTab} from '../shared/student-tabs.js';
import { studentEconomyView, economyMessage } from './economy.js';
import { kingdomCards } from '../components/kingdom.js';
import { render } from '../app.js';
import { closeModal, modal } from '../components/modal.js';
import * as C from '../core.js';
import { state, store } from '../shared/state.js';
import { btn, esc, input, textarea, toast, run } from '../shared/ui.js';
import { koreanPasswordField, bindKoreanPasswordFields } from '../components/korean-password.js';
import { schoolPickerFields, bindSchoolPicker, recentStudentSchool, rememberStudentLogin, forgetStudentLogin, savedStudentLogin } from '../components/school-picker.js';
import { studentPasswordInfo, studentIdentityMatches, validateStudentPassword, studentPasswordStrength } from '../shared/student-auth.js';
import { burstFromEvent } from '../shared/particle-burst.js';
import { points } from '../shared/data.js';

// Credentials stay in this module's memory only, cleared on logout; never in DOM/storage/channels.
let checkerCredentials = null;
let studentEconomyTab = 'assets',
  studentEconomyCategory = '전체',
  studentSection = 'home',
  studentEconomyScope = '',
  studentEconomySaving = false,
  studentSquareTab = 'meetings';
let avatarTab = 'closet', avatarCategory = '캐릭터', avatarSaving = false;
// 옷 가게 미리보기: 상점에서 누른 물건을 무대에 임시로만 올려 본다. 카테고리별로 하나씩
// 동시에 미리볼 수 있어 배경을 눌러도 캐릭터·머리·옷 미리보기가 풀리지 않는다.
// 구매·장착·잔액에 전혀 손대지 않는 화면 상태라 store/db에는 저장하지 않는다.
let avatarPreview = {};
function avatarPreviewItem(category) {
  const id = category ? avatarPreview[category] : null;
  return id ? C.AVATAR_CATALOG.find(item => item.id === id) || null : null;
}
function avatarPreviewItems() {
  return Object.entries(avatarPreview).map(([category, id]) => C.AVATAR_CATALOG.find(item => item.id === id && item.category === category)).filter(Boolean);
}
function clearAvatarPreview() {
  avatarPreview = {};
}

export function studentViewScrollKey() {
  return [state.impersonatingStudentId || state.studentUser?.id || 'login', studentSection, studentSquareTab, praiseStudentMode(), studentEconomyTab, studentEconomyCategory, avatarTab, avatarCategory, JSON.stringify(avatarPreview)].join(':');
}
function openStudentBooks(){
  resetStudentBooks();
  studentSection='square';studentSquareTab='books';render();
  globalThis.scrollTo?.(0,0);
  document.querySelector('.student-square [data-square-tab="books"]')?.focus({preventScroll:true});
}
function studentBooksShortcut(data){
  const count=data.books?.shelf?.books?.length||0;
  return `<section class="student-card student-books-shortcut" aria-label="내 책방 바로가기"><div class="book-shortcut-summary">${icon('book')}<strong>내 책방</strong><span>승인 <strong>${count}</strong>권</span></div><div class="book-shortcut-actions">${btn('책 등록',()=>openBookRegistration(studentBooksAct,searchStudentBooks),'','data-book-home-register')}${btn('책장 보기',openStudentBooks,'','data-book-open')}</div></section>`;
}
// 아바타: 기본 캐릭터는 크림별이다. 마스코트를 장착하면 그 마스코트가
// 프로필 카드와 무대의 초상화가 된다. 사람용 머리·옷 레이어는 동물
// 마스코트에는 맞지 않으므로 마스코트를 장착한 무대에서는 효과 레이어만 올린다.
function avatarViewState(data) {
  return C.avatarSnapshot({avatarOwned:data.avatar?.owned,avatarEquipped:data.avatar?.equipped});
}
function avatarLayer(data, category) {
  const preview = avatarPreviewItem(category);
  if (preview) return `<img src="${esc(preview.image)}" class="avatar-layer avatar-layer-${category}" alt="" draggable="false" data-avatar-item="${esc(preview.id)}" data-avatar-preview="true">`;
  const avatar = avatarViewState(data);
  const item = C.AVATAR_CATALOG.find(item => item.category === category && avatar.owned.includes(item.id) && avatar.equipped[category] === item.id);
  return item ? `<img src="${esc(item.image)}" class="avatar-layer avatar-layer-${category}" alt="" draggable="false" data-avatar-item="${esc(item.id)}">` : '';
}
function studentAvatarScene(data, options = {}) {
  const avatar = avatarViewState(data), mascot = C.avatarMascotItem(avatar),
    preview = avatarPreviewItems(),
    characterPreview = avatarPreviewItem('캐릭터'),
    // 미리보기 중인 머리·옷은 마스코트를 장착했어도 무대에 올려 본다.
    layers = preview.some(item => item.category === '머리' || item.category === '옷') ? ['옷', '머리', '효과'] : mascot ? ['효과'] : ['옷', '머리', '효과'],
    // 미리보기 중에는 움직이는 버전을 멈추고 미리보는 물건을 정적으로 크게 보여 준다.
    // 학생화면 대시보드(home)에서는 기본 별을 투명 배경의 움직이는 WebP로 보여 준다.
    // 마스코트를 장착했으면 움직이는 버전은 없고 그 마스코트의 정적 이미지가 나온다.
    // 옷장 화면은 정적 WebP만 쓴다. 교사 대시보드에는 캐릭터가 없고,
    // 교실화면 학생 카드는 정적 WebP만 쓴다.
    moving = !preview.length && options.moving ? C.avatarMascotMoving(avatar) : null,
    portrait = characterPreview
      ? `<img src="${esc(characterPreview.image)}" alt="" class="student-profile-image" draggable="false" data-avatar-preview="true">`
      : moving
      // 애니메이션 WebP 자체가 투명 배경이라 흰 네모가 보이지 않는다. 소리는 없다.
      ? `<img src="${esc(moving)}" alt="" class="student-profile-image student-profile-moving" draggable="false">`
      : `<img src="${esc(C.avatarMascotImage(avatar))}" alt="" class="student-profile-image" draggable="false">`;
  return `<div class="student-character-scene"><div class="student-avatar-background" data-character-slot="background">${avatarLayer(data,'배경')}</div><div class="student-avatar-objects" data-character-slot="objects"></div><span class="student-character-shadow" aria-hidden="true"></span>${btn(`${portrait}<span class="student-character-equipment" data-character-slot="equipment" aria-hidden="true">${layers.map(category=>avatarLayer(data,category)).join('')}</span><span class="student-character-greeting" aria-hidden="true"></span>`, bounceStudentCharacter, 'student-character-layers', 'aria-label="캐릭터 인사" title="눌러서 캐릭터와 인사해요"')}</div>`;
}
let avatarViewData = null;
function studentAvatarView(data) {
  avatarViewData = data;
  const avatar=avatarViewState(data);
  const balance=Number.isFinite(data.economy?.balance)?data.economy.balance:0;
  const previews=avatarPreviewItems();
  const list=C.AVATAR_CATALOG.filter(item=>avatarTab==='closet' ? avatar.owned.includes(item.id) : item.category===avatarCategory && !item.shopHidden);
  // 학생 화면에는 '아바타' 탭을 따로 두지 않고 '내 옷장'만 둔다. 옷 가게는
  // 옷장 안의 버튼으로만 들어갔다가 '내 옷장으로 돌아가기'로 돌아온다.
  return `<main class="student-avatar-manager student-home-village" data-avatar-tab="${avatarTab}"><h1>내 옷장</h1><p>보유 ${points(balance)}</p><div class="student-avatar-stage"${previews.length?` data-preview-item="${esc(previews.map(item=>item.id).join(','))}"`:''}>${studentAvatarScene(data)}</div><p id="student-avatar-preview-note" class="student-avatar-preview-note" ${previews.length?'':'hidden'}>${previews.length?`미리보기 중: ${esc(previews.map(item=>item.category+' '+item.name).join(' · '))} <span class="muted">아직 구매하지 않았어요</span>${btn('미리보기 모두 끄기',()=>{clearAvatarPreview();refreshAvatarPreview();},'student-preview-close','data-avatar-preview-clear aria-label="미리보기 모두 끄기"')}`:''}</p>${avatarTab==='closet'?btn('옷 가게 가기',()=>{avatarTab='shop';clearAvatarPreview();render();},'student-shop-open','aria-label="옷 가게 가기"'):`<div class="student-avatar-shop-actions">${btn('← 내 옷장으로 돌아가기',()=>{avatarTab='closet';clearAvatarPreview();render();},'student-closet-back','aria-label="내 옷장으로 돌아가기"')}</div><nav class="economy-subtabs">${['캐릭터','머리','옷','효과','배경'].map(category=>btn(category,()=>{avatarCategory=category;render();},avatarCategory===category?'active':'',`aria-pressed="${avatarCategory===category}"`)).join('')}</nav>`}<div class="avatar-catalog">${list.map(item=>{
    const owned=avatar.owned.includes(item.id),equipped=avatar.equipped[item.category]===item.id,action=avatarTab==='closet'?'equip':'buy',previewing=avatarPreview[item.category]===item.id;
    return `<article class="avatar-item${previewing?' is-previewing':''}" data-avatar-id="${esc(item.id)}" data-avatar-category="${esc(item.category)}"><div class="avatar-item-thumb"><img src="${esc(item.image)}" alt="${esc(item.name)}" draggable="false"></div><h3>${esc(item.name)}</h3><small>${esc(item.category)} · ${points(item.price)}</small><p>${esc(item.description || '')}</p>${btn(avatarTab==='closet'?(equipped?'장착 해제':'장착'):(owned?'보유 중':'구매'),()=>studentAvatarAct(action,item.id),'',avatarSaving || avatarTab==='shop'&&(owned || balance<item.price)?'disabled':'')}${avatarTab==='shop'?btn(previewing?'미리보기 끄기':'미리보기',()=>toggleAvatarPreview(data,item),'student-preview-toggle',`aria-pressed="${previewing}" aria-label="${previewing?'미리보기 끄기':'미리보기'}: ${esc(item.name)}"`):''}</article>`;
  }).join('') || `<p class="muted">${avatarTab==='closet'?'옷 가게에서 나만의 물건을 골라 보세요.':'이 카테고리는 아직 준비 중이에요.'}</p>`}</div></main>`;
}
// 미리보기 버튼은 전체 화면을 다시 그리지 않고 무대와 버튼만 바꾼다(스크롤이 튀지 않게).
function toggleAvatarPreview(data, item) {
  if (avatarPreview[item.category] === item.id) delete avatarPreview[item.category];
  else avatarPreview[item.category] = item.id;
  refreshAvatarPreview();
}
function refreshAvatarPreview() {
  const data = avatarViewData;
  if (!data || typeof document.querySelector !== 'function') return;
  const stage = document.querySelector('.student-avatar-manager .student-avatar-stage');
  if (stage) {
    stage.innerHTML = studentAvatarScene(data);
    const ids = avatarPreviewItems().map(item => item.id);
    if (ids.length) stage.dataset.previewItem = ids.join(','); else delete stage.dataset.previewItem;
  }
  const items = avatarPreviewItems(), note = typeof document.getElementById === 'function' ? document.getElementById('student-avatar-preview-note') : null;
  if (note) {
    note.hidden = !items.length;
    note.innerHTML = items.length ? `미리보기 중: ${esc(items.map(item => item.category + ' ' + item.name).join(' · '))} <span class="muted">아직 구매하지 않았어요</span>${btn('미리보기 모두 끄기',()=>{clearAvatarPreview();refreshAvatarPreview();},'student-preview-close','data-avatar-preview-clear aria-label="미리보기 모두 끄기"')}` : '';
  }
  if (typeof document.querySelectorAll !== 'function') return;
  for (const article of document.querySelectorAll('.avatar-item[data-avatar-id]')) {
    const item = C.AVATAR_CATALOG.find(row => row.id === article.dataset.avatarId),
      on = !!item && avatarPreview[item.category] === item.id;
    article.classList.toggle('is-previewing', on);
    const button = article.querySelector('.student-preview-toggle');
    if (button) {
      button.textContent = on ? '미리보기 끄기' : '미리보기';
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', `${on ? '미리보기 끄기' : '미리보기'}: ${item?.name || ''}`);
    }
  }
}
async function studentAvatarAct(action,itemId) {
  if (avatarSaving) return;
  const id=state.impersonatingStudentId || state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;
  avatarSaving=true;
  let rendered=false;
  try {
    if (preview || ['demo','local'].includes(store.mode)) {
      if (!preview) {
        const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));
        const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);
        if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');
      }
      await store.commit(latest=>C.avatarOps(latest,id,itemId,action));
      if (!preview && credentials===checkerCredentials && id===state.studentUser?.id) state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
    } else {
      if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
      const {data,error}=await store.client.rpc('startoday_avatar_'+action,{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_item_id:itemId});
      if(error)throw Error(['PGRST202','42883'].includes(error.code)?'캐릭터 기능을 사용하려면 Supabase에서 최신 schema.sql을 실행해 주세요.':economyMessage(error));
      if(credentials!==checkerCredentials||id!==state.studentUser?.id)return;
      if(!data?.snapshot?.student)throw Error('캐릭터 정보를 확인하지 못했습니다.');
      state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
    }
    if(id!==(state.impersonatingStudentId || state.studentUser?.id))return;
    if(action==='buy'){avatarTab='closet';clearAvatarPreview();}
    avatarSaving=false;
    render();rendered=true;toast(action==='buy'?'옷장에 담았어요.':'장착 상태를 저장했어요.');
  } finally {
    avatarSaving=false;
    if(!rendered && studentSection==='avatar' && id===(state.impersonatingStudentId || state.studentUser?.id))render();
  }
}
const STUDENT_GREETINGS=['👋 안녕!','✨ 반가워!','🌟 오늘도 화이팅!','😊 좋은 하루!'];
const studentGreetingTimers=new WeakMap();
function bounceStudentCharacter(event){
  const character=event.target.closest?.('.student-avatar-stage .student-character-layers,.student-character-scene .student-character-layers');
  if(!character)return;
  clearTimeout(studentGreetingTimers.get(character));
  const scene=character.closest?.('.student-character-scene');
  character.classList.remove('is-bouncing');scene?.classList.remove('is-bouncing');
  const greeting=character.querySelector('.student-character-greeting');
  if(greeting)greeting.textContent=STUDENT_GREETINGS[Math.floor(Math.random()*STUDENT_GREETINGS.length)];
  void character.offsetWidth;character.classList.add('is-bouncing');scene?.classList.add('is-bouncing');
  studentGreetingTimers.set(character,setTimeout(()=>{character.classList.remove('is-bouncing');scene?.classList.remove('is-bouncing');if(greeting)greeting.textContent='';studentGreetingTimers.delete(character);},900));
}
// Some browsers keep :focus-visible when an already keyboard-focused button is touched.
// Mark pointer focus explicitly, then restore the existing ring on keyboard navigation.
document.addEventListener?.('pointerdown',event=>{
  event.target.closest?.('.student-avatar-stage .student-character-layers')?.classList.add('is-pointer-focused');
});
document.addEventListener?.('keydown',event=>{
  if(event.key==='Tab')document.querySelectorAll?.('.student-avatar-stage .is-pointer-focused')?.forEach(character=>character.classList.remove('is-pointer-focused'));
  else event.target.closest?.('.student-avatar-stage .student-character-layers')?.classList.remove('is-pointer-focused');
});
// Only this allow-listed projection crosses into the student shell. Never pass
// teacher records, private state memos, credentials or the class snapshot to its markup.
export function studentSnapshot(source, student, date = C.today()) {
  const score = C.scores(source, student.id, '', date);
  const praiseRange = C.studentPraiseRange(source.settings[0], date);
  const excluded = C.excluded(source, student.id, date);
  const automaticPraise = record => {
    const status = source.assignmentStates.find(row => row.id === record.autoRef && row.studentId === student.id);
    const assignment = source.assignments.find(row => row.id === status?.assignmentId);
    return assignment && status?.status === '완료' ? assignment.title + (status.status === '늦게완료' ? ' 늦게 완료' : ' 완료') : null;
  };
  return {
    student: {
      id: student.id,
      no: student.no,
      name: student.name,
      nickname: student.nickname || null,
      rewardTitles: C.studentRewardTitles(student),
      equippedTitle: student.equippedTitle || null
    },
    books: C.bookProjection(source,student.id),
    resources: C.resourceProjection(source,student.id),
    survey: C.surveySnapshot(source,student.id),
    meeting: C.meetingSnapshot(source,student.id),
    square: C.praiseStudentBoard(source, student.id, date),
    songs: C.songStudentBoard(source, student.id, date),
    // 우리 반 '노래 신청' 사용 여부. 선생님이 설정에서 끄면 학생 화면에서도 구역을 숨긴다.
    songRequestsEnabled: C.isSongRequestsEnabled(source.settings[0]),
    classConstitution: C.classConstitution(source.settings[0]),
    classScore: C.classScoreStudentSnapshot(source.settings[0],date),
    economy: C.studentEconomySnapshot(source, student.id),
    avatar: C.avatarSnapshot(student),
    schoolName: source.settings[0]?.schoolName || '',
    className: source.settings[0]?.className || '우리반',
    date,
    lunchAfterPeriod: C.lunchPosition(source.settings[0]),
    titleCounts: C.kingdomCounts(source, student.id, date),
    titleConfig: C.kingdomConfig(source),
    checkingAssignments: C.checkerAssignments(source, student.id, date),
    calendar: C.studentCalendarData(source, student.id),
    score: {
      total: score.total,
      areas: score.areas
    },
    tasks: [...source.assignments.filter(a => !a.deletedAt && C.targeted(a, student.id) && C.occurs(a, date)).map(assignment => ({
      assignment,
      date
    })), ...C.pending(source, student.id, date).filter(item => item.date < date)].map(({
      assignment: a,
      date: due
    }) => {
      const assignmentState = source.assignmentStates.find(row => row.assignmentId === a.id && row.date === due && row.studentId === student.id);
      return {
        id: a.id,
        title: a.title,
        isQuest: !!a.isQuest,
        ...(a.isQuest ? { ...C.questProgress(source, a, student.id), startDate: a.date, endDate: a.endDate || null } : {}),
        date: due,
        overdue: due < date,
        ...C.assignmentPublicInfo(source, a),
        // 미션 제출 상태만 학생에게 보여준다. 교사 메모(state.memo)는 넘기지 않는다.
        submission: assignmentState?.submission || null,
        submissionStatus: assignmentState?.submissionStatus || 'none',
        reviewComment: assignmentState?.reviewComment || '',
        submittedAt: assignmentState?.submittedAt || null,
        status: !a.isQuest && due === date && excluded ? '면제' : C.assignmentStatus(source, a.id, due, student.id)
      };
    }),
    routines: source.routines.filter(r => !r.deletedAt && C.targeted(r, student.id)).map(r => ({
      id: r.id,
      title: r.title,
      status: excluded ? '면제' : C.routineStatus(source, r.id, date, student.id)
    })),
    timetable: source.timetables.filter(t => t.date === date && t.period >= 1 && t.period <= 6).sort((a, b) => a.period - b.period).map(t => {
      const rule = source.subject_rules.find(row => row.code === t.subjectCode);
      return {
        period: t.period,
        periodTime: source.settings[0]?.periodTimes?.[t.period - 1] || C.DEFAULT_PERIOD_TIMES[t.period - 1],
        subject: t.subjectCode,
        location: t.locationOverride || rule?.location || '',
        publicMemo: date === C.today() ? t.publicMemo ?? t.memo ?? '' : '',
        privateMemo: C.sameDayMemo(t, date),
        color: rule?.color,
        accentColor: rule?.accentColor,
        colorSource: rule?.colorSource,
        defaultColorValue: rule?.defaultColorValue
      };
    }),
    praise: source.records.filter(r => r.kind === '칭찬' && r.studentIds.includes(student.id) && r.date >= praiseRange.from && r.date <= praiseRange.to && (!r.autoRef || automaticPraise(r) !== null)).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '') || String(b.id).localeCompare(String(a.id))).slice(0, praiseRange.limit ?? Infinity).map(r => ({
      kind: '칭찬',
      date: r.date,
      period: C.recordPeriod(r.period),
      text: r.autoRef ? automaticPraise(r) : r.text,
      areas: C.recordAreas(r)
    }))
  };
}
function studentRpcError(error) {
  if (error?.code === 'PGRST202' || error?.code === '42883') throw Error('학생 로그인을 준비 중입니다. 선생님이 최신 schema.sql을 적용해야 합니다.');
  if (!error) return;
  if (error.message?.includes('INITIAL_PASSWORD_REVOKED')) throw Error('반 공통 초기 비밀번호는 처음 한 번만 쓸 수 있습니다. 지금 쓰는 개인 비밀번호를 입력해 주세요.');
  throw Error(error.message?.includes('INVALID_STUDENT_PASSWORD') ? '새 비밀번호는 초기 비밀번호와 다르게, 완성된 한글을 포함해 5자 이상 입력하세요.' : '학생 로그인에 연결하지 못했습니다. 잠시 후 다시 시도하세요.');
}
function studentRpcIdentity(identity) {
  return {
    p_school: identity.school,
    p_grade: String(identity.grade),
    p_class: identity.classGroup,
    p_no: identity.no
  };
}
function localStudentMatch(identity) {
  const config = store.db.settings[0];
  const matches = C.activeStudents(store.db).filter(student => studentIdentityMatches(student, config, identity));
  return matches.length === 1 ? matches[0] : null;
}
export async function authenticateStudent(identity, password) {
  if (!/^[가-힣0-9]+$/.test(password)) throw Error('비밀번호는 한글과 숫자로만 입력할 수 있습니다');
  if (store.client && !['demo', 'local'].includes(store.mode)) {
    const {
      data,
      error
    } = await store.client.rpc('startoday_student_login', {
      ...studentRpcIdentity(identity),
      p_password: password,
      p_name: String(identity.name || '')
    });
    studentRpcError(error);
    return data;
  }
  if (!store.db) store.demo();
  const student = localStudentMatch(identity);
  if (!student) return null;
  const info = studentPasswordInfo(student, store.db.settings[0]);
  if (info.password !== password) return null;
  return info.mustChangePassword ? {
    mustChangePassword: true
  } : {
    ...studentSnapshot(store.db, student),
    mustChangePassword: false
  };
}
export async function changeStudentPassword(identity, previous, password) {
  if (store.client && !['demo', 'local'].includes(store.mode)) {
    const {
      data,
      error
    } = await store.client.rpc('startoday_student_change_password', {
      ...studentRpcIdentity(identity),
      p_old_password: previous,
      p_new_password: password,
      p_name: String(identity.name || '')
    });
    studentRpcError(error);
    return data;
  }
  const student = localStudentMatch(identity);
  if (!student) return null;
  const info = studentPasswordInfo(student, store.db.settings[0]);
  if (info.password !== previous) return null;
  // 체험·로컬 모드에서도 반 공통 초기 비밀번호는 아직 비밀번호가 없는 학생에게만 쓰입니다.
  if (!info.mustChangePassword && info.initial && previous === info.initial) throw Error('이미 바꾼 비밀번호는 반 공통 초기 비밀번호로 다시 변경할 수 없습니다. 지금 쓰는 개인 비밀번호를 입력하세요.');
  validateStudentPassword(password, info.initial, previous);
  await store.commit([{
    table: 'students',
    id: student.id,
    data: {
      ...student,
      password,
      passwordChanged: true,
      passwordResetRequired: false,
      passwordChangedAt: C.now()
    }
  }]);
  return {
    ...studentSnapshot(store.db, store.db.students.find(s => s.id === student.id)),
    mustChangePassword: false
  };
}
function enterStudent(snapshot, identity, password) {
  if (!snapshot?.student || snapshot.mustChangePassword) throw Error('학생 로그인 정보 또는 비밀번호가 올바르지 않습니다.');
  checkerCredentials = {
    identity: {
      ...identity
    },
    password
  };
  state.studentPasswordPending = false;
  state.studentUser = snapshot.student;
  state.studentSnapshot = snapshot;
  state.impersonatingStudentId = null;
  state.viewMode = 'student';
  state.selected = [];
  closeModal();
  render();
}
function requireStudentPassword(identity, previous) {
  state.studentPasswordPending = true;
  state.studentUser = null;
  state.studentSnapshot = null;
  render();
  modal('새 비밀번호 설정', `<p>처음 로그인했거나 비밀번호가 초기화되었습니다. 새 비밀번호를 설정해야 내 화면에 들어갈 수 있어요.</p>${koreanPasswordField('새 비밀번호', 'newPassword', '', 'required minlength="5" autocomplete="new-password"')}<div id="student-password-strength" class="password-strength" data-level="weak" role="status" aria-live="polite"><span class="password-strength-track" aria-hidden="true"></span><small>약함(사용 불가)</small></div>${koreanPasswordField('새 비밀번호 확인', 'confirmPassword', '', 'required autocomplete="new-password"')}<p class="muted">완성된 한글을 포함해 5자 이상 입력하세요. 한글과 숫자만 사용할 수 있고, 초기 비밀번호는 다시 사용할 수 없습니다. 예: 우리반별빛7</p>`, async f => {
    const password = f.get('newPassword');
    validateStudentPassword(password, previous);
    if(!studentPasswordStrength(password,previous).usable)throw Error('단순 반복 대신 다른 한글과 숫자를 섞어 주세요.');
    if (password !== f.get('confirmPassword')) throw Error('새 비밀번호 확인이 일치하지 않습니다.');
    const snapshot = await changeStudentPassword(identity, previous, password);
    enterStudent(snapshot, identity, password);
    toast('비밀번호를 변경했습니다.');
  }, '변경하고 시작하기');
  bindKoreanPasswordFields(document.querySelector('#modal-form'));
  const field=document.querySelector('[name=newPassword]'),meter=document.querySelector('#student-password-strength');
  field.setAttribute('aria-describedby','student-password-strength');
  const update=()=>{const strength=studentPasswordStrength(field.value,previous);meter.dataset.level=strength.level;meter.querySelector('small').textContent=strength.label;};
  field.addEventListener('input',update);field.addEventListener('compositionend',()=>setTimeout(update,0));update();
}
export function studentLoginDialog() {
  const demo = !store.client || ['demo', 'local'].includes(store.mode);
  let config = store.db?.settings?.[0] || {};
  if (demo && !store.db) {
    try {
      config = JSON.parse(localStorage.getItem('startoday-demo-v1'))?.settings?.[0] || {};
    } catch {}
  }
  // '기억하기'는 학교·학년·반·번호만 이 기기에 남긴다. 이름·비밀번호는 저장하지 않고 매번 직접 입력한다.
  const saved = savedStudentLogin(),
    recent = recentStudentSchool(),
    remember = {
      schoolName: saved?.schoolName || recent.name || (demo ? config.schoolName || '체험초등학교' : ''),
      schoolCode: saved?.schoolCode || recent.code || (demo ? config.schoolCode || '' : ''),
      grade: saved?.grade || (demo ? config.grade || 5 : ''),
      classGroup: saved?.classGroup || (demo ? config.classGroup || '1' : ''),
      no: saved?.no || ''
    };
  modal('학생 로그인', `<div class="student-login-fields">${btn('가상 명단(1~20번) 번호로 즉시 로그인 준비', () => {
    store.demo();
    const form = document.querySelector('#modal-form'),
      config = store.db.settings[0];
    form.elements.schoolName.value = config.schoolName;
    form.elements.schoolCode.value = config.schoolCode || '';
    form.elements.grade.value = config.grade;
    form.elements.classGroup.value = config.classGroup;
    form.elements.password.value = config.defaultStudentPassword || C.DEMO_INITIAL_PASSWORD;
  })}${schoolPickerFields(remember.schoolName, remember.schoolCode)}<div class="formgrid">${input('학년', 'grade', remember.grade, 'number', 'required min="1" max="6"')}${input('반', 'classGroup', remember.classGroup, 'text', 'required maxlength="40"')}${input('번호', 'no', remember.no, 'number', 'required min="1" step="1" inputmode="numeric"')}${input('이름', 'name', '', 'text', 'required maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="이름" aria-describedby="student-login-error"')}<div class="student-login-password">${koreanPasswordField('비밀번호', 'password', '', 'required autocomplete="current-password" aria-describedby="student-login-error"')}</div><p id="student-login-error" class="field-error" role="alert" hidden></p></div><label class="student-login-remember"><input type="checkbox" name="rememberLogin" ${saved ? 'checked' : ''}><span class="student-login-remember-copy"><strong>학교·학년·반·번호 기억하기</strong><small>이 기기에만 저장하고, 이름과 비밀번호는 저장하지 않아요.</small></span></label><p class="muted">반 공통 초기 비밀번호는 선생님께 확인하세요. 새 체험 명단의 초기 비밀번호는 ${C.DEMO_INITIAL_PASSWORD}입니다. 기존 영문 비밀번호는 선생님께 초기화를 요청하세요.</p></div>`, async f => {
    const identity = {
      name: String(f.get('name') || '').trim(),
      school: String(f.get('schoolCode') || f.get('schoolName') || '').trim(),
      grade: String(Number(f.get('grade'))),
      classGroup: String(f.get('classGroup') || '').trim(),
      no: Number(f.get('no'))
    };
    if (!identity.name) throw Error('이름을 입력해 주세요.');
    if (!identity.school || !identity.classGroup || !Number.isInteger(identity.no) || identity.no < 1 || !/^[1-6]$/.test(identity.grade)) throw Error('학교, 학년, 반, 번호를 확인하세요.');
    const password = f.get('password'),
      snapshot = await authenticateStudent(identity, password);
    if (!snapshot) {
      const field=document.querySelector('#modal [name=password]'),error=document.querySelector('#student-login-error');
      error.textContent='이름이나 비밀번호가 맞지 않거나 로그인 정보가 올바르지 않습니다. 학교·학년·반·번호와 이름도 확인해 주세요.';error.hidden=false;field.setAttribute('aria-invalid','true');field.focus();return;
    }
    if (f.get('rememberLogin')) rememberStudentLogin({
      schoolName: String(f.get('schoolName') || '').trim(),
      schoolCode: String(f.get('schoolCode') || ''),
      grade: identity.grade,
      classGroup: identity.classGroup,
      no: identity.no
    }); else forgetStudentLogin();
    if (snapshot.mustChangePassword) {
      requireStudentPassword(identity, password);
      return;
    }
    enterStudent(snapshot, identity, password);
  }, '로그인');
  const loginPassword = document.querySelector('#modal [name=password]'),
    loginName = document.querySelector('#modal [name=name]');
  const clearLoginError = () => {
    loginPassword?.removeAttribute('aria-invalid');
    document.querySelector('#student-login-error')?.setAttribute('hidden', '');
  };
  loginPassword?.addEventListener('input', clearLoginError);
  loginName?.addEventListener('input', clearLoginError);
  bindSchoolPicker(document.querySelector('#modal-form'));
  bindKoreanPasswordFields(document.querySelector('#modal-form'));
}
export function previewStudent(id) {
  if (!store.db?.students.some(s => s.id === id && !s.deletedAt)) return;
  state.impersonatingStudentId = id;
  state.viewMode = 'student';
  state.selected = [];
  closeModal();
  render();
}
export function leaveStudentView() {
  resetStudentBooks();
  checkerCredentials = null;
  studentSection = 'home';
  studentEconomyScope = '';
  closeModal();
  state.actions?.clear();
  studentCalendarScope = '';
  const preview = !!state.impersonatingStudentId;
  state.studentUser = null;
  state.studentPasswordPending = false;
  state.studentSnapshot = null;
  state.impersonatingStudentId = null;
  state.viewMode = 'teacher';
  if (!preview) {
    // Students never sign in to Supabase Auth. Discard the in-memory demo
    // snapshot on logout; preserve its existing local storage for teachers.
    store.db = null;
    store.mode = 'none';
  }
  render();
}
// 할 일 목록은 '오늘' 홈이 아니라 '할 일' 탭에서 그린다. 매일 챙기기는 점수·검사가 아니라
// 스스로 챙기는 항목이라 '매일 챙기기'로 부른다. 도전도 할 일 탭에 둔다.
const taskList = (list, routine = false) => list.map(task => {
  const done = ['완료', '늦게완료', '면제'].includes(task.status);
  return `${routine ? `<button type="button" class="student-task student-routine-toggle ${done ? 'is-complete' : 'is-pending'}" data-routine-id="${esc(task.id || '')}" ${task.status === '면제' || !task.id ? 'disabled' : ''} aria-pressed="${done}">` : `<div class="student-task ${task.overdue ? 'is-overdue ' : ''}${done ? 'is-complete' : 'is-pending'}">`}<div><strong class="${routine ? 'student-routine-title' : ''}">${esc(task.title)}</strong>${task.isQuest && task.startDate ? `<small>${esc(C.formatDate(task.startDate))} ~ ${task.endDate ? esc(C.formatDate(task.endDate)) : '무기한'}</small>` : task.date ? `<small>${esc(C.formatDate(task.date))}</small>` : ''}${!routine && task.memo ? `<p class="assignment-public-memo">${esc(task.memo)}</p>` : ''}${!routine && checkerLabel(task.checkerName) ? `<small class="assignment-checker">🔍 확인 : ${checkerLabel(task.checkerName)}</small>` : ''}</div><span>${task.isQuest ? `${task.status === '면제' ? '면제 · ' : ''}🏅 ${task.stamps}/${task.goal}` : (done ? '✓ ' : '') + esc(task.status)}</span>${task.isQuest ? questStampBoard(task.stamps, task.goal) + studentQuestSubtasks(task) : ''}${routine ? '</button>' : '</div>'}`;
}).join('') || '<p class="muted">오늘 할 일이 없습니다.</p>';
// 글·사진 제출 과제는 '오늘 할 일'(체크만 하는 과제)과 따로 '제출 과제'로 보여준다.
// 학생이 고를 것은 [글 보내기] 누르기뿐이다. 보상은 교사가 정한다.
const missionTaskList = list => list.map(task => {
  const approved = task.submissionStatus === 'approved',
    submitted = task.submissionStatus === 'submitted',
    redo = task.submissionStatus === 'redo',
    statusText = approved ? '승인됐어요' : submitted ? '선생님이 보고 있어요' : redo ? '다시 보내 주세요' : '아직 안 보냈어요';
  return `<div class="student-task student-mission-task ${approved ? 'is-complete' : 'is-pending'}"><div><strong>${esc(task.title)}</strong>${task.date ? `<small>${esc(C.formatDate(task.date))}</small>` : ''}${task.memo ? `<p class="assignment-public-memo">${esc(task.memo)}</p>` : ''}<p class="student-mission-status">${esc(statusText)}${(redo || submitted) && task.reviewComment ? ` · 선생님: ${esc(task.reviewComment)}` : ''}</p>${task.submission?.text ? `<p class="student-mission-submitted">내가 보낸 글: ${esc(task.submission.text)}</p>` : ''}${task.submission?.link ? `<p class="student-mission-submitted">내가 보낸 링크: <a href="${esc(task.submission.link)}" target="_blank" rel="noreferrer">${esc(task.submission.link)}</a></p>` : ''}</div><span>${approved ? '✓ 승인' : ''}</span>${approved ? '' : `<div class="row">${btn(redo || submitted ? '다시 보내기' : '글 보내기', () => submitMission(task), 'primary student-mission-submit')}</div>`}</div>`;
}).join('') || '<p class="muted">보낼 과제가 없습니다.</p>';
let missionSaving = false;
export async function submitMission(task) {
  const id = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials;
  if (!id) throw Error('학생 로그인을 확인하세요.');
  if (missionSaving) return;
  if (!['text', 'photo'].includes(task.submissionMode)) throw Error('보낼 과제를 확인하세요.');
  modal(task.title + ' · 과제 보내기', `<p class="muted">${esc(task.submissionMode === 'photo' ? '사진은 링크로 보내요. 사진 파일로 바로 보내는 것은 다음에 열려요.' : '글을 보내면 선생님이 보고 승인하거나 다시 보내 달라고 할 수 있어요.')}</p>${textarea('보낼 글', 'missionText', task.submission?.text || '')}${input('링크 · 선택', 'missionLink', task.submission?.link || '', 'url', 'placeholder="https://"')}`, async f => {
    const payload = {text: f.get('missionText') || '', link: f.get('missionLink') || ''};
    missionSaving = true;
    try {
      if (state.impersonatingStudentId || ['demo', 'local'].includes(store.mode)) {
        const assignment = store.db.assignments.find(a => a.id === task.id);
        if (!assignment) throw Error('보낼 과제를 확인하세요.');
        if (['demo', 'local'].includes(store.mode)) {
          const raw = localStorage.getItem('startoday-demo-v1');
          if (raw) store.db = C.normalizeDB(JSON.parse(raw));
        }
        if (!state.impersonatingStudentId) {
          const student = credentials && localStudentMatch(credentials.identity),
            info = student && studentPasswordInfo(student, store.db.settings[0]);
          if (student?.id !== id || !info || info.mustChangePassword || info.password !== credentials.password) throw Error('다시 로그인해 주세요.');
        }
        await store.commit(C.missionSubmissionOps(store.db, assignment, task.date, id, payload));
        if (!state.impersonatingStudentId) state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === id));
      } else {
        if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
        const {data, error} = await store.client.rpc('startoday_student_mission_submit', {
          ...studentRpcIdentity(credentials.identity),
          p_password: credentials.password,
          p_assignment: task.id,
          p_date: task.date,
          p_text: payload.text,
          p_link: payload.link
        });
        if (credentials !== checkerCredentials || id !== state.studentUser?.id) throw Error('학생 화면이 변경되었습니다.');
        studentRpcError(error);
        if (!data) throw Error('과제를 보내지 못했습니다. 선생님께 확인하세요.');
        state.studentSnapshot = data.snapshot;
        store.signalChange('cloud', data.classId, data.revision);
      }
      closeModal();
      if (state.viewMode === 'student') render();
      toast('과제를 보냈어요. 선생님이 보고 있어요.');
    } finally {
      missionSaving = false;
    }
  });
}
function studentSplitTasks(data) {
  const missions = data.tasks.filter(task => !task.isQuest && ['text', 'photo'].includes(task.submissionMode)),
    checkTasks = data.tasks.filter(task => !task.isQuest && !['text', 'photo'].includes(task.submissionMode));
  return {missions, checkTasks};
}
// '오늘' 홈: 오늘 바로 체크할 일과 매일 챙기기를 먼저 보여 준다.
function studentTodayTasksCard(data) {
  const {missions, checkTasks} = studentSplitTasks(data),
    all = [...checkTasks, ...data.routines],
    done = all.filter(task => ['완료', '늦게완료', '면제'].includes(task.status)).length;
  return `<section class="student-card student-today-tasks-card" aria-labelledby="student-today-tasks-title"><h2 class="student-card-title" id="student-today-tasks-title">${icon('assignments')}<span>오늘 할 일</span><small>${done}/${all.length}</small></h2><h3 class="student-section-heading">과제</h3>${taskList(checkTasks)}<h3 class="student-section-heading">매일 챙기기</h3>${taskList(data.routines, true)}${(data.checkingAssignments || []).map(a => btn('🔍 내가 확인할 친구 과제: ' + esc(a.title), () => openCheckerChecklist(a.id), 'peer-checker-card')).join('')}${missions.length ? `<p class="student-today-missions">보낼 과제 ${missions.length}개 ${btn('할 일에서 보내기', () => { studentSection = 'tasks'; render(); }, 'student-today-missions-open')}</p>` : ''}</section>`;
}
function studentTimetableCard(data) {
  return `<section class="student-card student-timetable-card"><h2 class="student-card-title">${icon('calendar')}<span>오늘의 일정</span></h2><div class="student-today-events">${studentTodayEvents(data)}</div>${studentDaySchedule(data)}</section>`;
}
function studentCalendarCard(data, student) {
  return `<section class="student-card student-calendar-card"><h2 class="student-card-title">${icon('calendar')}<span>과제·일정 달력</span></h2>${studentCalendarView(data, student.id)}</section>`;
}
// '할 일' 탭: 도전을 먼저 두고, 오늘 할 일·미션·매일 챙기기 전체와 날짜별 달력을 함께 둔다.
// 오늘의 일정·다가오는 과제·책장·칭찬편지함은 '오늘' 홈에 있다.
function studentTasksView(data, student) {
  const {missions, checkTasks} = studentSplitTasks(data);
  return `<main class="student-tasks-page"><section class="student-card student-long-assignments"><h2 class="student-card-title">${icon('book')}<span>도전</span></h2>${studentLongAssignments(data.tasks.filter(task => task.isQuest))}</section><section class="student-card student-tasks-card"><h2 class="student-card-title">${icon('assignments')}<span>과제</span></h2><h3 class="student-section-heading">오늘 할 일</h3>${taskList(checkTasks)}<h3 class="student-section-heading">제출 과제</h3>${missionTaskList(missions)}<h3 class="student-section-heading">매일 챙기기</h3>${taskList(data.routines, true)}</section>${studentCalendarCard(data, student)}</main>`;
}
export function renderStudentShell() {
  if (state.studentPasswordPending) return `<main class="student-shell"><section class="student-card"><h2>새 비밀번호를 설정해 주세요</h2><p>비밀번호 변경을 완료해야 학생 화면을 볼 수 있습니다.</p>${btn('로그인으로 돌아가기', leaveStudentView)}</section></main>`;
  const student = state.impersonatingStudentId ? store.db?.students.find(s => s.id === state.impersonatingStudentId && !s.deletedAt) : state.studentUser;
  if (!student) return `<main class="student-shell"><p>학생 정보를 확인할 수 없습니다.</p>${btn('돌아가기', leaveStudentView)}</main>`;
  const data = state.impersonatingStudentId ? studentSnapshot(store.db, student) : state.studentSnapshot;
  if (!data) return `<main class="student-shell">${btn('다시 로그인', leaveStudentView)}</main>`;
  if(state.impersonatingStudentId&&store.mode==='cloud'&&store.meetingPreview?.studentId===student.id)data.meeting=store.meetingPreview.meeting;
  const scopeEconomy = store.mode + ':' + store.classId + ':' + student.id;
  if (scopeEconomy !== studentEconomyScope) {
    studentEconomyScope = scopeEconomy;
    studentSection = 'home';
    studentSquareTab = 'meetings';
    studentEconomyTab = 'assets';
    studentEconomyCategory = '전체';
    avatarTab = 'closet';
    avatarCategory = '캐릭터';
    clearAvatarPreview();
  }
  const economyNavigation = `<nav class="economy-subtabs" aria-label="학생 화면">${STUDENT_MAIN_TABS.map(({key,label,icon:tabIcon})=>btn(icon(tabIcon)+`<span>${label}</span>`,()=>{studentSection=key;render();if(key==='economy')studentFinanceAct('refresh').catch(error=>toast(economyMessage(error)));},studentSection===key?'active':'',`aria-pressed="${studentSection===key}"`)).join('')}</nav>`;
  const economyContent = () => studentEconomyView(data.economy, studentEconomyTab, studentEconomyCategory, tab => {
    studentEconomyTab = tab;
    render();
    if(tab==='jobs')studentJobsAct('refresh').catch(error=>toast(jobsMessage(error)));
    if(['bank','stocks'].includes(tab))studentFinanceAct('refresh').catch(error=>toast(economyMessage(error)));
  }, category => {
    studentEconomyCategory = category;
    render();
  }, studentEconomyAct, studentFinanceAct, studentJobsAct, ()=>{studentSection='avatar';avatarTab='closet';clearAvatarPreview();render();});
  const titleButton = () => btn(C.kingdomBadge(data.student, data.titleCounts, data.titleConfig)||'칭호도감', openKingdomCodex, 'kingdom-title-button', 'aria-label="칭호도감 열기"');
  const profileAreas = Object.fromEntries(C.areaScoreEntries(data.score.areas || {}));
  const progress=C.studentTodayProgress(data);
  const routineDone=data.routines.filter(r=>['완료','늦게완료','면제'].includes(r.status)).length;
  const newsCount=unreadNotifications(data,studentNotificationScope(data)).length;
  const profileHeading=`<div class="student-profile-info"><small class="student-profile-class">${esc(data.className)}</small><div class="student-profile-topline"><h1 class="student-profile-name">${esc(student.no)}번 ${esc(student.name)}</h1><div class="student-profile-score" aria-label="누적 별 ${esc(data.score.total)}개"><span class="student-profile-star" aria-hidden="true">${C.scoreStar()}</span><strong>${esc(data.score.total)}</strong></div></div><div class="student-profile-nickname"><span>${esc(data.student.nickname || '별명 설정')}</span>${btn('✎',studentNicknameDialog,'student-nickname-open student-profile-edit','aria-label="별명 설정" title="별명 설정"')}</div></div>`;
  // 프로필 카드: 왼쪽은 히어로(별자리·이름·별 개수) + 칭호·옷장 버튼 + 영역별
  // 점수를 합친 정사각형 정보 패널, 오른쪽은 캐릭터 무대 정사각형 프레임.
  // 태블릿 가로에서는 나란히, 세로·좁은 화면에서는 캐릭터가 위로 쌓인다.
  // 오늘 홈: 다가오는 과제(7일 이내)는 카드 하나로 묶어 오늘 할 일 바로 아래에 둔다.
  const upcomingBody = studentUpcomingAssignments(data);
  const upcomingCard = upcomingBody ? `<section class="student-card student-upcoming-card">${upcomingBody}</section>` : '';
  const profileCard = `<section class="student-card student-growth student-profile-card" aria-label="내 프로필"><div class="student-profile-main"><div class="student-profile-info-panel">${constellationHero('오늘 내 별자리',progress.done,progress.total,'개',{content:profileHeading,className:'student-profile-header'})}<div class="student-profile-controls">${titleButton()}${btn('내 옷장',()=>{studentSection='avatar';avatarTab='closet';clearAvatarPreview();render();},'student-wardrobe-open','aria-label="내 옷장 열기"')}</div><div class="student-profile-areas" aria-label="영역별 별 개수">${C.KINGDOM_DOMAINS.map(domain => {
    const label = data.titleConfig?.labels?.[domain.id] || domain.label;
    return `<div><span>${esc(label)}</span><strong>${esc(profileAreas[label] || 0)}</strong></div>`;
  }).join('')}</div><div class="student-profile-today-lines" role="status">${data.routines.length?`<span>오늘 챙기기 ${routineDone}/${data.routines.length}개</span>`:''}<span>새 소식 ${newsCount}건</span></div></div><div class="student-avatar-stage">${studentAvatarScene(data, {moving:true})}</div></div></section>`;
  return `<div class="student-shell">${state.impersonatingStudentId ? `<aside class="student-preview-banner">👁️ 선생님 대리 접속 모드${btn('교사 화면으로 돌아가기', leaveStudentView)}</aside>` : ''}<div class="student-home-topbar"><header class="student-header"><strong class="student-site-name"><img class="student-brand-logo" src="assets/logo-icon.webp" alt="" width="30" height="30">오늘의 별</strong><small class="student-header-class">${esc(data.schoolName || recentStudentSchool().name || '')} ${esc(data.className)}</small><div class="student-header-actions">${studentNotificationBell(data)}${state.impersonatingStudentId ? '' : btn('로그아웃', leaveStudentView, 'student-logout')}</div></header>${economyNavigation}</div>${studentSection === 'square' ? studentSquareView(data,student) : studentSection === 'economy' ? `<main class="student-economy">${economyContent()}</main>` : studentSection === 'tasks' ? studentTasksView(data, student) : studentSection === 'avatar' ? studentAvatarView(data) : `<main class="student-dashboard student-home-village">${profileCard}${studentTimetableCard(data)}${studentTodayTasksCard(data)}${upcomingCard}${studentBooksShortcut(data)}<section class="student-card student-praise-card"><h2 class="student-card-title">${icon('medal')}<span>선생님의 칭찬 편지함</span></h2>${(data.praise || []).filter(r => r.kind === '칭찬').map(r => `<article class="student-praise"><small>${esc(C.formatDate(r.date))}${r.period ? ' ' + esc(r.period) : ''}</small><div class="record-content-line">${C.recordAreas(r).map(area => `<span class="badge">${esc(area)}</span>`).join('')}<span class="body">${esc(r.text)}</span></div></article>`).join('') || '<p class="student-empty">선생님의 따뜻한 칭찬이 여기에 차곡차곡 쌓여요! 오늘도 힘내요 ⭐</p>'}</section></main>`}</div>`;
}
function studentSquareView(data, student) {
  setTimeout(()=>revealSelectedSquareTab(document.querySelector('.student-square>.square-subtabs')),0);
  // 설정을 끈 학급은 '노래 신청' 구역을 숨기고, 그 구역에 남아 있던 경우 첫 구역으로 돌려보낸다.
  const songRequestsOn = data?.songRequestsEnabled !== undefined ? data.songRequestsEnabled !== false : C.isSongRequestsEnabled(store.db?.settings?.[0]);
  if (!isSquareTab(studentSquareTab, songRequestsOn)) studentSquareTab = firstSquareTab(songRequestsOn);
  const nav = `<nav class="economy-subtabs square-subtabs" aria-label="우리 반 구역">${squareTabs(songRequestsOn).map(({key,label})=>btn(label,()=>{studentSquareTab=key;render();},studentSquareTab===key?'active':'',`aria-pressed="${studentSquareTab===key}" data-square-tab="${key}"`)).join('')}</nav>`;
  const scope = store.mode + ':' + store.classId;
  const body = studentSquareTab === 'resources' ? resourcesView(data.resources,studentResourcesAct,render,scope+':'+(data.className||'')) : studentSquareTab === 'books' ? studentBooksView(data.books,studentBooksAct,searchStudentBooks,scope+':'+student.id,render,loadStudentBookPalettes) : studentSquareTab === 'constitution' ? studentConstitutionView(data.classConstitution || C.DEFAULT_CLASS_CONSTITUTION,render,scope) : studentSquareTab === 'songs' ? studentSongView(data.songs, student, studentSongAct, render) : studentSquareTab === 'survey' ? `<div class="row">${btn('설문 새로고침',()=>studentEconomyAct('refresh'))}</div>${studentSurveyView(data.survey, student.id, submitStudentSurvey)}` : studentSquareTab === 'praise' ? studentPraiseView(data.square, student, studentPraiseAct, render) : meetingView(data.meeting, studentMeetingAct, render, scope, '');
  setTimeout(bindPraiseDraft, 0);
  return `<main class="student-square" data-square-section="${esc(studentSquareTab)}">${nav}<div class="student-square-body">${body}</div></main>`;
}
globalThis.addEventListener?.('resize',()=>revealSelectedSquareTab(document.querySelector('.student-square>.square-subtabs')),{passive:true});
let studentCalendarScope = '',
  studentCalendarDate = '',
  studentCalendarMode = 'month',
  studentCalendarExpanded = false;
// 앞으로 7일 안에 마무리해야 할 일반 과제를 날짜별로 모은다. 같은 과제가 여러 날 걸치면
// 가장 가까운 미완료 예정일 한 건만 보여 주어 목록이 반복으로 넘치지 않게 한다.
export function upcomingCalendarAssignments(calendar, today) {
  const coming = new Map();
  for (let step = 1; step <= 7; step++) {
    const date = C.addDays(today, step);
    if ((calendar.excludedDates || []).includes(date)) continue;
    for (const assignment of calendar.assignments || []) {
      if (assignment.isQuest || assignment.deletedAt || coming.has(assignment.id)) continue;
      if (!C.occurs(assignment, date)) continue;
      const status = calendar.states?.find(row => row.assignmentId === assignment.id && row.date === date)?.status || '진행중';
      if (['완료', '늦게완료', '면제'].includes(status)) continue;
      coming.set(assignment.id, { id: assignment.id, title: assignment.title, date, memo: assignment.memo || '', status });
    }
  }
  return [...coming.values()].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'ko'));
}
export function studentUpcomingAssignments(data) {
  const rows = upcomingCalendarAssignments(data.calendar || {}, data.date);
  if (!rows.length) return '';
  return `<h3 class="student-section-heading student-upcoming-heading">다가오는 과제 <small>7일 이내</small></h3><ul class="student-upcoming-list">${rows.map(row => {
    const step = Math.round((Date.parse(row.date + 'T12:00:00Z') - Date.parse(data.date + 'T12:00:00Z')) / 86400000),
      label = `${Number(row.date.slice(5, 7))}.${Number(row.date.slice(8, 10))} (${'일월화수목금토'[C.weekday(row.date)]})`;
    return `<li class="student-upcoming-item" data-upcoming-assignment="${esc(row.id)}"><span class="student-upcoming-when"><strong>${esc(label)}</strong><span class="badge">${step === 1 ? '내일 · D-1' : 'D-' + step}</span></span><span class="student-upcoming-title">${esc(row.title)}</span></li>`;
  }).join('')}</ul>`;
}
export function studentCalendarItems(calendar, date) {
  const tasks = (calendar.assignments || []).filter(assignment => !assignment.isQuest && C.occurs(assignment, date)).map(assignment => ({
    title: assignment.title,
    memo: assignment.memo || '',
    checkerName: assignment.checkerName || '',
    status: (calendar.excludedDates || []).includes(date) ? '면제' : calendar.states?.find(row => row.assignmentId === assignment.id && row.date === (assignment.isQuest ? assignment.date : date))?.status || '진행중',
    kind: 'task'
  }));
  const events = (calendar.events || []).filter(event => event.date === date).map(event => ({
    title: event.title,
    description: event.description || '',
    isImportant: event.isImportant !== false,
    kind: 'event'
  }));
  const order = (a, b) => a.title.localeCompare(b.title, 'ko') || (a.status || a.description || '').localeCompare(b.status || b.description || '', 'ko');
  const lessons = (calendar.timetables || []).filter(slot => slot.date === date && typeof slot.publicMemo === 'string' && slot.publicMemo.trim()).sort((a, b) => a.period - b.period).map(slot => ({ title: `${slot.period}교시 ${slot.subject || ''}`, description: slot.publicMemo, kind: 'lesson' }));
  return [...lessons, ...events.sort(order), ...tasks.sort(order)];
}
export function studentCalendarDayState(items, date, referenceDate = C.today()) {
  const tasks = items.filter(item => item.kind === 'task'),
    complete = tasks.length > 0 && tasks.every(item => ['완료', '늦게완료', '면제'].includes(item.status)),
    late = complete && tasks.some(item => item.status === '늦게완료');
  return {
    complete,
    late,
    visibleItems: complete ? date < referenceDate ? [] : items.filter(item => item.kind === 'event' || item.kind === 'lesson') : items
  };
}
function studentCalendarView(data, id) {
  if (!data.calendar) return '<p class="muted">달력 정보를 아직 불러오지 못했어요. 선생님께 알려주세요.</p>';
  const scope = store.mode + ':' + store.classId + ':' + id,
    referenceDate = data.date || C.today();
  if (scope !== studentCalendarScope) {
    studentCalendarScope = scope;
    studentCalendarDate = referenceDate;
    studentCalendarMode = 'month';
    studentCalendarExpanded = false;
  }
  // 학생 달력은 주말을 빼고 월~금만 보여 준다. 달력은 항상 그 주의 월요일에서 시작한다.
  const weekStart = date => C.addDays(date, -((C.weekday(date) + 6) % 7));
  const first = studentCalendarDate.slice(0, 7) + '-01';
  const lead = (C.weekday(first) + 6) % 7; // 0=월 … 6=일
  // 1일이 토·일이면 그 주에는 이 달의 평일이 없으므로 다음 월요일부터 그린다.
  const monthStart = lead >= 5 ? C.addDays(first, 7 - lead) : C.addDays(first, -lead);
  const start = studentCalendarMode === 'month' ? monthStart : weekStart(studentCalendarDate);
  // 그 달의 평일이 걸친 주만 그린다. 6주가 필요한 달은 30칸, 5주면 25칸이다.
  const daysInMonth = Number(C.addDays(C.addDays(first, 31).slice(0, 7) + '-01', -1).slice(-2));
  const weeksInMonth = Math.ceil(((lead >= 5 ? 0 : lead) + daysInMonth) / 7);
  const cellCount = studentCalendarMode === 'month' ? weeksInMonth * 5 : 5;
  const move = step => {
    if (studentCalendarMode === 'week') studentCalendarDate = C.addDays(studentCalendarDate, step * 7);else {
      const date = new Date(first + 'T12:00Z');
      date.setUTCMonth(date.getUTCMonth() + step);
      studentCalendarDate = date.toISOString().slice(0, 10);
    }
    studentCalendarExpanded = false;
    render();
  };
  const detail = studentCalendarItems(data.calendar, studentCalendarDate);
  return `<div class="row student-calendar-controls">${btn('‹', () => move(-1), '', 'aria-label="이전 학생 달력"')}<strong>${esc(studentCalendarDate.slice(0, 7).replace('-', '.'))}</strong>${btn('›', () => move(1), '', 'aria-label="다음 학생 달력"')}${btn('오늘', () => {
    studentCalendarDate = C.today();
    studentCalendarExpanded = false;
    render();
  })}${['month', 'week'].map(mode => btn(mode === 'month' ? '월간' : '주간', () => {
    studentCalendarMode = mode;
    render();
  }, studentCalendarMode === mode ? 'primary' : '', `aria-pressed="${studentCalendarMode === mode}"`)).join('')}</div><div class="student-calendar-grid ${studentCalendarMode}">${['월', '화', '수', '목', '금'].map(day => `<div class="weekday">${day}</div>`).join('')}${Array.from({
    length: cellCount
  }, (_, index) => {
    // 5칸씩 끊어 세므로 금요일 다음 칸은 다음 주 월요일이다.
    const date = C.addDays(start, index + Math.floor(index / 5) * 2),
      items = studentCalendarItems(data.calendar, date),
      {complete, late, visibleItems} = studentCalendarDayState(items, date, referenceDate),
      completionLabel = complete ? late ? '늦었지만 끝냄!' : '과제 모두 완료' : '',
      star = complete ? `<span class="student-calendar-completion${late ? ' is-late' : ''}" aria-hidden="true">${C.scoreStar()}${late ? '<span class="student-calendar-completion-label">늦었지만 끝냄!</span>' : ''}</span>` : '';
    return btn(`<strong>${Number(date.slice(5, 7))}.${Number(date.slice(-2))}</strong>${star}${visibleItems.map(item => `<span title="${esc(item.title)}" class="student-calendar-pill ${item.kind === 'task' && !['완료', '늦게완료', '면제'].includes(item.status) ? 'has-incomplete' : ''}">${esc(item.title)}</span>`).join('')}`, event => {
      event?.preventDefault();
      studentCalendarExpanded = !(studentCalendarExpanded && studentCalendarDate === date);
      studentCalendarDate = date;
      render();
    }, 'student-calendar-day' + (date === studentCalendarDate ? ' selected' : '') + (date === referenceDate ? ' is-today' : '') + (date.slice(0, 7) !== first.slice(0, 7) ? ' faded' : ''), `data-calendar-date="${date}" aria-label="${esc(C.formatDate(date) + (completionLabel ? ' · ' + completionLabel : ''))}" aria-pressed="${date === studentCalendarDate}"`);
  }).join('')}</div><div class="student-calendar-detail">${studentCalendarExpanded ? `<h3>${esc(C.formatDate(studentCalendarDate))}</h3>${detail.map(item => `<div class="student-task ${item.status ? ['완료', '늦게완료', '면제'].includes(item.status) ? 'is-complete' : 'is-pending' : ''}"><div><strong>${esc(item.title)}</strong>${item.description ? `<small>${esc(item.description)}</small>` : ''}${item.kind === 'task' && item.memo ? `<p class="assignment-public-memo">${esc(item.memo)}</p>` : ''}${item.kind === 'task' && checkerLabel(item.checkerName) ? `<small class="assignment-checker">🔍 확인 : ${checkerLabel(item.checkerName)}</small>` : ''}</div>${item.status ? `<span>${esc(item.status)}</span>` : ''}</div>`).join('') || '<p class="muted">등록된 과제와 일정이 없습니다.</p>'}` : '<p class="muted">날짜를 선택하면 해당 일자의 과제와 일정을 볼 수 있어요</p>'}</div>`;
}
function studentTodayEvents(data) {
  return (data.calendar?.events || []).filter(e => e.date === data.date && C.eventTimePeriod(e) == null || e.isDday).map(e => `<div class="student-day-event"><span class="badge">${esc(e.title)}${e.isDday ? ' ' + esc(C.dday(e.date, data.date)) : ''}</span>${e.description ? `<small>${esc(e.description)}</small>` : ''}</div>`).join('');
}
async function checkerRequest(assignmentId, targetId = null, completed = false) {
  const checkerId = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials;
  if (!checkerId) throw Error('학생 로그인을 확인하세요.');
  if (state.impersonatingStudentId || ['demo', 'local'].includes(store.mode)) {
    if (['demo', 'local'].includes(store.mode)) {
      const raw = localStorage.getItem('startoday-demo-v1');
      if (raw) store.db = C.normalizeDB(JSON.parse(raw));
    }
    if (!state.impersonatingStudentId) {
      if (!checkerCredentials) throw Error('다시 로그인해 주세요.');
      const student = localStudentMatch(checkerCredentials.identity),
        info = student && studentPasswordInfo(student, store.db.settings[0]);
      if (student?.id !== checkerId || !info || info.mustChangePassword || info.password !== checkerCredentials.password) throw Error('다시 로그인해 주세요.');
    }
    if (targetId !== null) await store.commit(C.checkerStateOps(store.db, checkerId, assignmentId, targetId, completed));
    if (!state.impersonatingStudentId) state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === checkerId));
    return C.checkerChecklist(store.db, checkerId, assignmentId);
  }
  if (!checkerCredentials || !store.client) throw Error('다시 로그인해 주세요.');
  const {
    data,
    error
  } = await store.client.rpc(targetId === null ? 'startoday_student_checker_list' : 'startoday_student_checker_set', {
    ...studentRpcIdentity(checkerCredentials.identity),
    p_password: checkerCredentials.password,
    p_assignment: assignmentId,
    ...(targetId === null ? {} : {
      p_student: targetId,
      p_completed: completed
    })
  });
  if (credentials !== checkerCredentials || checkerId !== (state.impersonatingStudentId || state.studentUser?.id)) throw Error('학생 화면이 변경되었습니다.');
  studentRpcError(error);
  if (!data) throw Error('오늘 확인할 수 있는 과제가 아니거나 로그인이 만료되었습니다.');
  if (targetId !== null) {
    store.signalChange('cloud', data.classId, data.revision);
    if (data.snapshot) state.studentSnapshot = data.snapshot;
  }
  return data;
}
export async function openCheckerChecklist(assignmentId, scrollTop = 0) {
  const list = await checkerRequest(assignmentId);
  // An RPC may finish after the student has logged out or closed the screen.
  if (state.viewMode !== 'student') return;
  showCheckerChecklist(assignmentId, list, scrollTop);
}
function showCheckerChecklist(assignmentId, list, scrollTop) {
  modal('🔍 ' + list.assignment.title, `<p class="muted">친구의 과제를 확인하고 완료에 체크하세요.</p><div class="peer-checklist">${list.students.map(student => `<label class="peer-check-row"><span>${esc(student.no)}. ${esc(student.name)}${student.excluded ? ' <small>제외</small>' : ''}</span><input type="checkbox" data-peer-student="${esc(student.id)}" ${student.completed ? 'checked' : ''} ${student.excluded ? 'disabled' : ''} aria-label="${esc(student.no)}번 ${esc(student.name)} 완료"></label>`).join('')}</div>`);
  const body = document.querySelector('#modal .dialog-body');
  body.scrollTop = scrollTop;
  body.querySelectorAll('[data-peer-student]').forEach(input => input.onchange = () => run(async () => {
    const old = input.checked,
      top = body.scrollTop,
      disabled = new Map([...body.querySelectorAll('input')].map(el => [el, el.disabled]));
    body.querySelectorAll('input').forEach(el => el.disabled = true);
    try {
      const updated = await checkerRequest(assignmentId, input.dataset.peerStudent, old);
      if (body.isConnected && document.querySelector('#modal').open && state.viewMode === 'student') {
        render();
        showCheckerChecklist(assignmentId, updated, top);
      }
    } catch (error) {
      if (input.isConnected) {
        input.checked = !old;
        disabled.forEach((value, el) => el.disabled = value);
      }
      throw error;
    }
  }));
}
let studentRoutineSaving = false;
export async function toggleStudentRoutine(routineId) {
  if (studentRoutineSaving) return;
  const id = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials;
  if (!id) throw Error('학생 로그인을 확인하세요.');
  const snapshot = state.impersonatingStudentId ? studentSnapshot(store.db, store.db.students.find(s => s.id === id)) : state.studentSnapshot;
  const routine = snapshot?.routines.find(r => r.id === routineId);
  if (!routine || routine.status === '면제') throw Error('체크할 매일 챙기기를 확인하세요.');
  studentRoutineSaving = true;
  try {
    const completed = routine.status !== '완료';
    if (state.impersonatingStudentId || ['demo', 'local'].includes(store.mode)) {
      if (['demo', 'local'].includes(store.mode)) {
        const raw = localStorage.getItem('startoday-demo-v1');
        if (raw) store.db = C.normalizeDB(JSON.parse(raw));
      }
      if (!state.impersonatingStudentId) {
        const student = credentials && localStudentMatch(credentials.identity),
          info = student && studentPasswordInfo(student, store.db.settings[0]);
        if (student?.id !== id || !info || info.mustChangePassword || info.password !== credentials.password) throw Error('다시 로그인해 주세요.');
      }
      await store.commit(C.studentRoutineOps(store.db, id, routineId, completed));
      if (!state.impersonatingStudentId) state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === id));
    } else {
      if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
      const {
        data,
        error
      } = await store.client.rpc('startoday_student_routine_set', {
        ...studentRpcIdentity(credentials.identity),
        p_password: credentials.password,
        p_routine: routineId,
        p_completed: completed
      });
      if (credentials !== checkerCredentials || id !== state.studentUser?.id) throw Error('학생 화면이 변경되었습니다.');
      studentRpcError(error);
      if (!data) throw Error('오늘 체크할 수 있는 매일 챙기기가 아니거나 로그인이 만료되었습니다.');
      state.studentSnapshot = data.snapshot;
      store.signalChange('cloud', data.classId, data.revision);
    }
    if (state.viewMode === 'student') render();
  } finally {
    studentRoutineSaving = false;
  }
}
document.addEventListener?.('click', event => {
  const routine = event.target.closest?.('[data-routine-id]');
  if (routine && !routine.disabled) {
    // 완료로 바뀌는 긍정 동작에서만 누른 자리에 별빛이 터진다(되돌리기에는 터뜨리지 않는다).
    if (routine.classList.contains('is-pending')) burstFromEvent(event);
    run(() => toggleStudentRoutine(routine.dataset.routineId));
  }
  if (state.viewMode === 'student' && studentCalendarExpanded && !event.target.closest?.('.student-calendar-card')) {
    studentCalendarExpanded = false;
    const detail = document.querySelector('.student-calendar-detail');
    if (detail) detail.innerHTML = '<p class="muted">날짜를 선택하면 해당 일자의 과제와 일정을 볼 수 있어요</p>';
  }
});
function checkerLabel(value) {
  const label = String(value || '').replace(/^\d+\.\s*/, '').trim();
  return label && !/^선생님(?:$|\s)/.test(label) ? esc(label) : '';
}
function studentDaySchedule(data) {
  const timeline = C.dayTimeline({
    settings: [{
      lunchAfterPeriod: data.lunchAfterPeriod
    }],
    events: data.calendar?.events || []
  }, data.date);
  return timeline.map(part => {
    if (part.type === 'event') return part.events.length ? `<div class="timeline-slot timeline-${part.period}" data-timeline-period="${part.period}"><strong>${{
      0: '아침',
      7: '점심',
      8: '방과후'
    }[part.period]}</strong>${part.events.map(e => `<span class="timeline-event">${esc(e.title)}${e.description ? `<small class="slot-public-memo">${esc(e.description)}</small>` : ''}</span>`).join('')}</div>` : '';
    const t = data.timetable.find(t => t.period === part.period);
    const events = (data.calendar?.events || []).filter(e => e.date === data.date && C.eventTimePeriod(e) === part.period);
    if (!t) return events.length ? `<div class="timeline-slot" data-timeline-period="${part.period}"><strong>${part.period}교시</strong>${events.map(e => `<span class="timeline-event">${esc(e.title)}${e.description ? `<small class="slot-public-memo">${esc(e.description)}</small>` : ''}</span>`).join('')}</div>` : '';
    return `<div class="student-task subject-color subject-stripe" style="${C.subjectColorStyle({
      code: t.subject,
      color: t.color,
      accentColor: t.accentColor,
      colorSource: t.colorSource,
      defaultColorValue: t.defaultColorValue
    })}"><div class="slot-period-row"><span class="slot-time">${esc(t.period)}교시</span><small class="slot-clock">${esc(C.formatTimeRange(t.periodTime || C.DEFAULT_PERIOD_TIMES[t.period - 1]))}</small></div><div class="slot-subject-row"><strong class="subject-title">${esc(t.subject)}</strong><div class="slot-memos">${data.date === C.today() && t.publicMemo ? `<span class="slot-public-memo">${esc(t.publicMemo)}</span>` : ''}${C.sameDayMemo(t, data.date) ? `<span class="slot-same-day-memo">${esc(C.sameDayMemo(t, data.date))}</span>` : ''}${events.map(e => `<span class="slot-public-memo">${esc(e.title)}${e.description ? ' ' + esc(e.description) : ''}</span>`).join('')}</div></div></div>`;
  }).join('') || '<p class="muted">오늘 등록된 수업이 없습니다.</p>';
}
let studentTitleSaving = false;
export function openKingdomCodex() {
  const id = state.impersonatingStudentId || state.studentUser?.id;
  const student = state.impersonatingStudentId ? store.db?.students.find(s => s.id === id) : state.studentSnapshot?.student;
  const snapshot = state.impersonatingStudentId && student ? studentSnapshot(store.db, student) : state.studentSnapshot;
  if (!student || !snapshot) throw Error('학생 로그인을 확인하세요.');
  const equipped = C.kingdomEquipped(student, snapshot.titleCounts, snapshot.titleConfig);
  modal('칭호도감', `<p>같은 분야의 칭찬 ${C.titleThresholds(snapshot.titleConfig).join('회 · ')}회, 승인된 독서 15·30·45권마다 칭호를 얻어요.</p><div class="kingdom-current">${C.kingdomBadge(student, snapshot.titleCounts, snapshot.titleConfig)}${equipped.id ? btn('칭호 해제', () => equipStudentTitle(null)) : ''}</div>${kingdomCards(snapshot.titleCounts, equipped.id, equipStudentTitle, snapshot.titleConfig, student)}`);
}
export async function equipStudentTitle(titleId) {
  if (studentTitleSaving) return;
  const id = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials,
    preview = state.impersonatingStudentId;
  if (!id) throw Error('학생 로그인을 확인하세요.');
  studentTitleSaving = true;
  try {
    if (preview || ['demo', 'local'].includes(store.mode)) {
      if (['demo', 'local'].includes(store.mode)) {
        const raw = localStorage.getItem('startoday-demo-v1');
        if (raw) store.db = C.normalizeDB(JSON.parse(raw));
      }
      if (!preview) {
        const student = credentials && localStudentMatch(credentials.identity),
          info = student && studentPasswordInfo(student, store.db.settings[0]);
        if (student?.id !== id || !info || info.mustChangePassword || info.password !== credentials.password) throw Error('다시 로그인해 주세요.');
      }
      await store.commit(C.studentTitleOps(store.db, id, titleId));
      if (!preview && credentials === checkerCredentials && state.studentUser?.id === id) {
        state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === id));
        state.studentUser = state.studentSnapshot.student;
      }
    } else {
      if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
      const {
        data,
        error
      } = await store.client.rpc('startoday_student_title_set', {
        ...studentRpcIdentity(credentials.identity),
        p_password: credentials.password,
        p_title: titleId || null
      });
      if (credentials !== checkerCredentials || id !== state.studentUser?.id) throw Error('학생 화면이 변경되었습니다.');
      studentRpcError(error);
      if (!data) throw Error('획득한 칭호만 장착할 수 있습니다. 로그인을 확인하세요.');
      state.studentSnapshot = data.snapshot;
      state.studentUser = data.snapshot.student;
      store.signalChange('cloud', data.classId, data.revision);
    }
    if (state.viewMode === 'student' && (preview ? state.impersonatingStudentId === preview : state.studentUser?.id === id)) {
      render();
      openKingdomCodex();
      toast('대표 칭호를 변경했어요.');
    }
  } finally {
    studentTitleSaving = false;
  }
}
export function studentNicknameDialog() {
  const student = state.impersonatingStudentId ? store.db?.students.find(s => s.id === state.impersonatingStudentId) : state.studentSnapshot?.student;
  if (!student) throw Error('학생 로그인을 확인하세요.');
  modal('별명 설정', `<p>공백 없이 완성된 한글 1~8자로 지어 주세요. 영문·숫자·특수문자는 사용할 수 없습니다.</p>${input('별명', 'nickname', student.nickname || '', 'text', 'required maxlength="8" pattern="[가-힣]{1,8}" autocomplete="off"')}${student.nickname ? btn('별명 지우기', () => saveStudentNickname(null), 'danger') : ''}`, f => saveStudentNickname(C.validateStudentNickname(f.get('nickname'))));
  const field = document.querySelector('#modal input[name=nickname]');
  if (field) {
    const filter = event => {
      if (event?.isComposing) return;
      const next = field.value.replace(/[^가-힣]/g, '').slice(0, 8);
      if (next !== field.value) {
        field.value = next;
        toast('별명은 공백 없이 한글 1~8자로 입력하세요.');
      }
    };
    field.oninput = filter;
    field.oncompositionend = filter;
  }
}
export async function saveStudentNickname(nickname) {
  if (studentTitleSaving) return;
  const id = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials,
    preview = state.impersonatingStudentId;
  if (!id) throw Error('학생 로그인을 확인하세요.');
  studentTitleSaving = true;
  try {
    if (preview || ['demo', 'local'].includes(store.mode)) {
      if (['demo', 'local'].includes(store.mode)) {
        const raw = localStorage.getItem('startoday-demo-v1');
        if (raw) store.db = C.normalizeDB(JSON.parse(raw));
      }
      if (!preview) {
        const student = credentials && localStudentMatch(credentials.identity),
          info = student && studentPasswordInfo(student, store.db.settings[0]);
        if (student?.id !== id || !info || info.mustChangePassword || info.password !== credentials.password) throw Error('다시 로그인해 주세요.');
      }
      await store.commit(C.studentNicknameOps(store.db, id, nickname));
      if (!preview && credentials === checkerCredentials && state.studentUser?.id === id) {
        state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === id));
        state.studentUser = state.studentSnapshot.student;
      }
    } else {
      if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
      const {
        data,
        error
      } = await store.client.rpc('startoday_student_nickname_set', {
        ...studentRpcIdentity(credentials.identity),
        p_password: credentials.password,
        p_nickname: nickname
      });
      if (credentials !== checkerCredentials || id !== state.studentUser?.id) throw Error('학생 화면이 변경되었습니다.');
      studentRpcError(error);
      if (!data) throw Error('별명을 저장하지 못했습니다. 다시 로그인해 주세요.');
      state.studentSnapshot = data.snapshot;
      state.studentUser = data.snapshot.student;
      store.signalChange('cloud', data.classId, data.revision);
    }
    if (state.viewMode === 'student' && (preview ? state.impersonatingStudentId === preview : state.studentUser?.id === id)) {
      render();
      closeModal();
      toast('별명을 저장했어요.');
    }
  } finally {
    studentTitleSaving = false;
  }
}
function questStampBoard(stamps, goal) {
  return `<div class="quest-stamp-board" aria-label="스탬프 ${stamps}/${goal}">${Array.from({
    length: Math.min(goal, 30)
  }, (_, i) => `<span class="${i < stamps ? 'is-stamped' : ''}" aria-hidden="true">${i < stamps ? '★' : '☆'}</span>`).join('')}${goal > 30 ? `<small>${stamps}/${goal}</small>` : ''}</div>`;
}
let studentBooksSaving=false;
async function studentBooksAct(action,payload={}){
 if(studentBooksSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;studentBooksSaving=true;
 try{
  let books;
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.booksAction(action,payload,id);
   books=store.mode==='cloud'?store.booksPreview:C.bookProjection(store.db,id,payload.targetId||id);
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
   const {data,error}=await store.client.rpc('startoday_student_books',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_name:String(credentials.identity.name||''),p_action:action,p_payload:payload});
   if(error)throw error;if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');if(!data?.books)throw Error('다시 로그인해 주세요.');
   books=data.books;if(data.snapshot?.student)state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  if(action!=='list')render();return books;
 }catch(error){throw Error(booksMessage(error));}finally{studentBooksSaving=false;}
}
async function requestStudentBooks(body){
 const credentials=checkerCredentials,id=state.impersonatingStudentId||state.studentUser?.id,preview=!!state.impersonatingStudentId;
 if(!store.client||!preview&&!credentials)throw Error('SEARCH_NOT_CONFIGURED');
 const {data,error}=await store.client.functions.invoke('kakao-book-search',{body:{...body,...(preview?{classId:store.classId}:{identity:{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_name:String(credentials.identity.name||'')}})}});
 if(error)throw error;if(id!==(state.impersonatingStudentId||state.studentUser?.id)||!preview&&credentials!==checkerCredentials)throw Error('화면이 변경되었습니다.');
 return data;
}
async function searchStudentBooks(query,page=1){return requestStudentBooks({query,page});}
async function loadStudentBookPalettes(thumbnails){return requestStudentBooks({action:'palette',thumbnails});}
let studentJobsSaving=false;
async function studentJobsAct(action,payload={},background=false){
 if(studentJobsSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;studentJobsSaving=true;
 try{
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.jobsAction(action,payload,id);
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');const {data,error}=await store.client.rpc('startoday_student_jobs',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_action:action,p_payload:payload});if(error)throw error;if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');if(!data?.snapshot?.student)throw Error('다시 로그인해 주세요.');state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  if(!background||!document.querySelector('#modal[open]'))render();
 }catch(error){throw Error(jobsMessage(error));}finally{studentJobsSaving=false;}
}

let studentMeetingSaving=false;
async function studentMeetingAct(action,payload={},background=false){
 if(studentMeetingSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;studentMeetingSaving=true;
 try{
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.meetingAction(action,payload,id);
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');const {data,error}=await store.client.rpc('startoday_student_meeting',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_action:action,p_payload:payload});if(error)throw error;if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');if(!data?.snapshot?.student)throw Error('다시 로그인해 주세요.');state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  if(!background||!document.querySelector('#modal[open]'))render();
 }catch(error){throw Error(meetingMessage(error));}finally{studentMeetingSaving=false;}
}
let studentPraiseSaving=false;
async function studentPraiseAct(action,payload={}){
 if(studentPraiseSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;studentPraiseSaving=true;
 try{
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   if(preview&&store.mode==='cloud')await store.praiseAction(action,payload,id);
   else await store.commit(latest=>C.praiseOps(latest,id,action,payload));
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
   const {data,error}=await store.client.rpc('startoday_student_praise',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_action:action,p_payload:payload});
   if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');
   if(error)throw Error(C.praiseMessage(error));
   if(!data?.snapshot?.student)throw Error('다시 로그인해 주세요.');
   state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  render();
  toast(action==='praise'?'칭찬요청을 보냈어요. 선생님이 확인한 뒤 칭찬으로 남겨요.':'신고를 보냈어요. 선생님만 확인할 수 있어요.');
 }finally{studentPraiseSaving=false;}
}
let studentSongSaving=false;
// 학생 화면의 노래 신청: 검색 결과에서 고른 곡을 하루 3곡까지 보낸다.
// 지금이 수업 시간이면 신청을 받지 않는다(서버도 같은 규칙으로 막는다).
async function studentSongAct(action,payload={}){
 if(studentSongSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;
 if(action==='request'&&!preview&&!C.songRequestWindow(store.db?.settings?.[0]).open)throw Error(C.SONG_LESSON_NOTICE);
 studentSongSaving=true;
 try{
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.songAction(action,payload,id);
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
   const {data,error}=await store.client.rpc('startoday_student_song',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_action:action,p_payload:payload});
   if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');
   if(error)throw Error(C.songMessage(error));
   if(!data?.snapshot?.student)throw Error('다시 로그인해 주세요.');
   state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  render();
  if(action==='request')toast('노래를 신청했어요. 선생님이 확인한 뒤 들려줄 거예요.');
 }catch(error){throw Error(C.songMessage(error));}finally{studentSongSaving=false;}
}
async function studentFinanceAct(action,payload={}) {
 if(studentEconomySaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;
 studentEconomySaving=true;
 try{
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.financeAction(action,id,payload);
   if(!preview&&credentials===checkerCredentials&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
   const {data,error}=await store.client.rpc('startoday_student_finance',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_action:action,p_payload:payload});
   if(error)throw error;if(credentials!==checkerCredentials||id!==state.studentUser?.id)throw Error('화면이 변경되었습니다.');
   if(!data?.snapshot?.student)throw Error('다시 로그인해 주세요.');state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
  }
  render();if(action!=='refresh')toast(action==='deposit'?'예금에 가입했어요.':'시장가 주문을 접수했어요. 정산 내역을 확인하세요.');
 }catch(error){const message=economyMessage(error);throw Error(message.includes('schema.sql')?'은행·주식 정보를 불러오지 못했어요. 새로고침한 뒤 선생님께 알려 주세요.':message);}finally{studentEconomySaving=false;}
}
async function studentEconomyAct(action, target, label, amount = 0) {
  if (studentEconomySaving) {
    if (['fund','random'].includes(action)) throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
    return;
  }
  if (!['fund', 'refresh', 'random'].includes(action) && !confirm(`${label} · ${action === 'buy' ? '구매' : action === 'refund' ? '환불' : '사용완료'} 처리할까요?`)) return;
  const id = state.impersonatingStudentId || state.studentUser?.id,
    credentials = checkerCredentials,
    preview = !!state.impersonatingStudentId;
  let won = null;
  studentEconomySaving = true;
  try {
    if (preview || ['demo', 'local'].includes(store.mode)) {
      if (!preview) {
        const raw = localStorage.getItem('startoday-demo-v1');
        if (raw) store.db = C.normalizeDB(JSON.parse(raw));
        const student = credentials && localStudentMatch(credentials.identity),
          info = student && studentPasswordInfo(student, store.db.settings[0]);
        if (student?.id !== id || !info || info.mustChangePassword || info.password !== credentials.password) throw Error('다시 로그인해 주세요.');
      }
      if (action !== 'refresh') await store.economyAction(action, id, target, amount);
      if(action==='random')won=C.studentEconomySnapshot(store.db,id).transactions.find(t=>t.id===target&&t.randomCoupon);
      if (!preview && credentials === checkerCredentials && id === state.studentUser?.id) state.studentSnapshot = studentSnapshot(store.db, store.db.students.find(s => s.id === id));
    } else {
      if (!credentials || !store.client) throw Error('다시 로그인해 주세요.');
      const {
        data,
        error
      } = await store.client.rpc(action === 'refresh' ? 'startoday_student_login' : action === 'fund' ? 'startoday_shop_fund_group_buy' : 'startoday_shop_' + action, {
        ...studentRpcIdentity(credentials.identity),
        p_password: credentials.password,
        ...(action === 'refresh' ? { p_name: String(credentials.identity.name || '') } : action === 'random' ? {p_request_id:target,p_expected_price:amount} : action === 'fund' ? { p_student_id: id, p_item_id: target, p_amount: amount } : { [action === 'buy' ? 'p_item_id' : 'p_tx_id']: target })
      });
      if (error) throw Error(economyMessage(error));
      if (credentials !== checkerCredentials || id !== state.studentUser?.id) throw Error('학생 화면이 변경되었습니다.');
      const snapshot = action === 'refresh' ? data : data?.snapshot;
      if (!snapshot?.student || snapshot.mustChangePassword) throw Error('거래 정보를 확인하지 못했습니다. 다시 로그인해 주세요.');
      state.studentSnapshot = snapshot;
      if(action==='random')won=snapshot.economy?.transactions?.find(t=>t.id===data.transactionId&&t.randomCoupon);
      if (action !== 'refresh') store.signalChange('cloud', data.classId, data.revision);
    }
    render();
    if(action==='random'){if(!won)throw Error('구매 결과를 확인하지 못했습니다. 다시 시도하세요.');return won;}
    if (action !== 'refresh') toast(action === 'fund' ? '학급 공동구매에 기여했어요.' : '처리했습니다.');
  } catch (error) {
    if(action==='random')throw Error(economyMessage(error));
    toast(economyMessage(error));
  } finally {
    studentEconomySaving = false;
  }
}

function studentQuestSubtasks(task) {
  if (!task.questSubtasks?.length) return '';
  return `<ul class="student-quest-subtasks">${task.questSubtasks.map(item => `<li class="${task.completedSubtasks?.includes(item) ? 'is-complete' : ''}"><span aria-hidden="true">${task.completedSubtasks?.includes(item) ? '✅' : '○'}</span> ${esc(item)}${task.completedSubtasks?.includes(item) && task.completedSubtaskDates?.[item] ? ` <small>(${esc(C.formatShortDate(task.completedSubtaskDates[item]))})</small>` : ''}</li>`).join('')}</ul>`;
}

function studentLongAssignments(tasks) {
  return tasks.map(task => `<details class="student-long-card"><summary><span class="student-long-title-row"><strong>${esc(task.title)}</strong><span>🏅 ${esc(task.stamps)}/${esc(task.goal)}</span></span>${task.endDate ? `<small class="student-long-deadline">마감일 ${esc(C.formatDate(task.endDate))}</small>` : ''}${checkerLabel(task.checkerName) ? `<small class="student-long-checker">확인 : ${checkerLabel(task.checkerName)}</small>` : ''}</summary><div class="student-long-expanded">${questStampBoard(task.stamps, task.goal)}${studentQuestSubtasks(task)}</div></details>`).join('') || '<p class="muted">진행 중인 도전이 없습니다.</p>';
}

async function submitStudentSurvey(surveyId,placements){
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;
 if(preview||['demo','local'].includes(store.mode)){
  if(!preview){const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
  try{if(preview&&store.mode==='cloud')await store.commit(()=>C.surveySubmitOps(store.db,id,surveyId,placements));else await store.submitLocalSurvey(id,surveyId,placements);}finally{if(!preview&&id===state.studentUser?.id)state.studentSnapshot=studentSnapshot(store.db,store.db.students.find(s=>s.id===id));}
 }else{
  if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
  const {data,error}=await store.client.rpc('startoday_student_survey_submit',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_survey:surveyId,p_placements:placements});
  if(id!==state.studentUser?.id||credentials!==checkerCredentials)return;
  if(error){const message=String(error.message||'');if(message.includes('SURVEY_CLOSED'))state.studentSnapshot.survey=null;if(message.includes('SURVEY_ALREADY_SUBMITTED')&&state.studentSnapshot.survey)state.studentSnapshot.survey.submitted=true;throw Error(message.includes('SURVEY_CLOSED')?'마감된 설문입니다.':message.includes('SURVEY_ALREADY_SUBMITTED')?'이미 제출한 설문입니다.':message.includes('INVALID_SURVEY_TAGS')?'이 설문에서 제공한 이유 태그를 다시 선택해 주세요.':message.includes('INVALID_PLACEMENTS')?'모든 친구의 배치를 확인하세요.':message.includes('PGRST')||error.code==='PGRST202'?'최신 schema.sql 적용 후 다시 시도하세요.':'설문을 제출하지 못했습니다. 다시 로그인해 주세요.');}
  if(!data?.snapshot)throw Error('다시 로그인해 주세요.');state.studentSnapshot=data.snapshot;store.signalChange('cloud',data.classId,data.revision);
 }
 toast('설문을 제출했습니다.');
}

// Student IDs are globally unique; use the same key for preview and student login.
function studentNotificationScope(snapshot){return notificationStorageKey(store.mode,'student',snapshot.student.id);}
function studentNotificationBell(snapshot){
 const count=unreadNotifications(snapshot,studentNotificationScope(snapshot)).length;
 return btn(icon('bell')+(count?'<span class="student-notification-dot" aria-hidden="true"></span>':''),openStudentNotifications,'student-notification-bell icon-button',`aria-label="알림" title="알림" aria-description="미확인 알림 ${count}개"`);
}
export function openStudentNotifications(){
 const id=state.impersonatingStudentId||state.studentUser?.id,student=store.db?.students.find(s=>s.id===id);
 const snapshot=state.impersonatingStudentId&&student?studentSnapshot(store.db,student):state.studentSnapshot;
 if(!snapshot?.student?.id)return;
 const key=studentNotificationScope(snapshot),notices=unreadNotifications(snapshot,key);
 modal('알림',`<div class="student-notification-list">${notices.map(notice=>`<article class="student-notification-entry" data-notification-id="${esc(notice.id)}"><div><small>${esc(notice.kind)}</small><strong>${esc(notice.text)}</strong>${notice.date?`<time>${esc(notice.date.length>10?C.formatTimestamp(notice.date):C.formatDate(notice.date))}</time>`:''}</div>${btn('확인',()=>{acknowledgeNotification(key,notice.id);render();openStudentNotifications();},'student-notification-ack',`aria-label="${esc(notice.text)} 확인"`)}</article>`).join('')||'<p class="student-notifications-empty">새 알림이 없어요.</p>'}</div>`);
}

let resourceSaving=false;
async function studentResourcesAct(action,payload={}){
 if(resourceSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');
 const id=state.impersonatingStudentId||state.studentUser?.id,credentials=checkerCredentials,preview=!!state.impersonatingStudentId;resourceSaving=true;
 try{
  let resources;
  if(preview||['demo','local'].includes(store.mode)){
   if(!preview){const raw=localStorage.getItem('startoday-demo-v1');if(raw)store.db=C.normalizeDB(JSON.parse(raw));const student=credentials&&localStudentMatch(credentials.identity),info=student&&studentPasswordInfo(student,store.db.settings[0]);if(student?.id!==id||!info||info.mustChangePassword||info.password!==credentials.password)throw Error('다시 로그인해 주세요.');}
   await store.resourcesAction(action,payload,id);
   if(id!==(state.impersonatingStudentId||state.studentUser?.id))throw Error('화면이 변경되었습니다.');
   resources=store.mode==='cloud'?store.resourcesPreview:C.resourceProjection(store.db,id);
  }else{
   if(!credentials||!store.client)throw Error('다시 로그인해 주세요.');
   const {data,error}=await store.client.rpc('startoday_student_resources',{...studentRpcIdentity(credentials.identity),p_password:credentials.password,p_name:String(credentials.identity.name||''),p_action:action,p_payload:payload});
   if(error)throw error;if(credentials!==checkerCredentials||id!==state.studentUser?.id||!data?.resources)throw Error('다시 로그인해 주세요.');resources=data.resources;store.signalChange('cloud',data.classId,data.revision);
  }
  if(!preview&&state.studentSnapshot?.student?.id===id)state.studentSnapshot={...state.studentSnapshot,resources};render();return resources;
 }catch(error){throw Error(C.resourcesMessage(error));}finally{resourceSaving=false;}
}
