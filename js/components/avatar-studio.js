import * as C from '../core.js';
import { render } from '../app.js';
import { store } from '../shared/state.js';
import { btn, esc, toast } from '../shared/ui.js';
import { db, students, points, pointUnit } from '../shared/data.js';
import { closeModal, modal } from './modal.js';
import { slideAction } from '../shared/slide-action.js';

/* 캐릭터는 기본 별(크림별)부터 시작한다. 학생 카드에도 마스코트가 보이고,
   학생 화면의 아바타 탭에서 직접 사고 장착할 수 있다. 교사는 이 설정 화면에서
   학생을 골라 캐릭터와 옷장을 확인·꾸밀 수 있다.
   학생이 이미 산 옷(students.avatarOwned·avatarEquipped)과 거래 기록은 그대로 읽어 보여 준다. */

// 마스코트를 장착하면 그 마스코트가 무대의 초상화가 된다. 장착한 게 없으면 기본 별이다.
let studioStudentId = '', studioTab = 'closet', studioCategory = '캐릭터', studioSaving = false;

function avatarLayer(avatar, category) {
  const item = C.AVATAR_CATALOG.find(item => item.category === category && avatar.owned.includes(item.id) && avatar.equipped[category] === item.id);
  return item ? `<img src="${esc(item.image)}" class="avatar-layer avatar-layer-${category}" alt="" draggable="false" data-avatar-item="${esc(item.id)}">` : '';
}

export function avatarScene(avatar) {
  const mascot = C.avatarMascotItem(avatar),
    portrait = mascot ? mascot.image : C.MASCOT_DEFAULT_IMAGE,
    // 사람용 머리·옷 레이어는 동물 마스코트에는 맞지 않으므로 마스코트를
    // 장착한 무대에서는 효과 레이어만 올린다.
    layers = mascot ? ['효과'] : ['옷', '머리', '효과'];
  return `<div class="student-character-scene"><div class="student-avatar-background" data-character-slot="background">${avatarLayer(avatar, '배경')}</div><div class="student-avatar-objects" data-character-slot="objects"></div><span class="student-character-shadow" aria-hidden="true"></span>${btn(`<img src="${esc(portrait)}" alt="" class="student-profile-image" draggable="false"><span class="student-character-equipment" data-character-slot="equipment" aria-hidden="true">${layers.map(category => avatarLayer(avatar, category)).join('')}</span><span class="student-character-greeting" aria-hidden="true"></span>`, bounceStudentCharacter, 'student-character-layers', 'aria-label="캐릭터 인사" title="눌러서 캐릭터와 인사해요"')}</div>`;
}

function studioStudents() {
  return students().filter(student => !student.deletedAt).sort((a, b) => a.no - b.no);
}
function currentStudent() {
  const list = studioStudents();
  if (!list.some(student => student.id === studioStudentId)) studioStudentId = list[0]?.id || '';
  return list.find(student => student.id === studioStudentId) || null;
}

export function avatarStudioView() {
  const list = studioStudents(),
    student = currentStudent();
  if (!student) return `<section class="panel avatar-studio" data-settings-category="아바타" hidden><h3>아바타</h3><p class="muted">학생을 등록하면 이곳에서 캐릭터와 옷장을 확인할 수 있습니다.</p></section>`;
  const avatar = C.avatarSnapshot(student),
    balance = C.studentBalance(db(), student.id),
    items = C.AVATAR_CATALOG.filter(item => studioTab === 'closet' ? avatar.owned.includes(item.id) : item.category === studioCategory && !item.shopHidden);
  return `<section class="panel avatar-studio" data-settings-category="아바타" hidden><h3>아바타</h3><p class="muted">기본 캐릭터는 크림별입니다. 학생 카드에도 마스코트가 보이고, 학생은 아바타 탭에서 직접 사고 장착할 수 있습니다. 여기서도 학생을 골라 캐릭터와 옷장을 확인·꾸밀 수 있습니다. 학생이 이미 산 물건과 장착 상태는 그대로 남아 있습니다.</p><div class="avatar-studio-picker" role="group" aria-label="아바타를 볼 학생">${list.map(row => btn(esc(row.no) + '번 ' + esc(row.name), () => {
    studioStudentId = row.id;
    render();
  }, row.id === student.id ? 'active' : '', `aria-pressed="${row.id === student.id}"`)).join('')}</div><div class="student-avatar-manager student-home-village avatar-studio-stage"><div class="student-avatar-stage">${avatarScene(avatar)}</div></div><div class="avatar-studio-summary"><strong class="avatar-studio-balance">${points(balance)}</strong><span class="muted">보유 ${avatar.owned.length}개 · 장착 ${Object.keys(avatar.equipped).length}개</span></div><nav class="economy-subtabs">${[['closet', '내 옷장'], ['shop', '옷 가게']].map(([tab, label]) => btn(label, () => {
    studioTab = tab;
    render();
  }, studioTab === tab ? 'active' : '', `aria-pressed="${studioTab === tab}"`)).join('')}</nav>${studioTab === 'shop' ? `<nav class="economy-subtabs">${['캐릭터', '머리', '옷', '효과', '배경'].map(category => btn(category, () => {
    studioCategory = category;
    render();
  }, studioCategory === category ? 'active' : '', `aria-pressed="${studioCategory === category}"`)).join('')}</nav>` : ''}<div class="avatar-catalog">${items.map(item => {
    const owned = avatar.owned.includes(item.id), equipped = avatar.equipped[item.category] === item.id, action = studioTab === 'closet' ? 'equip' : 'buy';
    return `<article class="avatar-item" data-avatar-id="${esc(item.id)}" data-avatar-category="${esc(item.category)}"><div class="avatar-item-thumb"><img src="${esc(item.image)}" alt="${esc(item.name)}" draggable="false"></div><h3>${esc(item.name)}</h3><small>${esc(item.category)} · ${points(item.price)}</small><p>${esc(item.description || '')}</p>${btn(studioTab === 'closet' ? (equipped ? '장착 해제' : '장착') : (owned ? '보유 중' : '구매'), () => studioTab === 'closet' ? avatarStudioAct('equip', item.id) : studioBuy(item), '', studioSaving || studioTab === 'shop' && (owned || balance < item.price) ? 'disabled' : '')}</article>`;
  }).join('') || `<p class="muted">${studioTab === 'closet' ? '옷 가게에서 나만의 물건을 골라 보세요.' : '이 카테고리는 아직 준비 중이에요.'}</p>`}</div></section>`;
}

function studioBuy(item) {
  const student = currentStudent();
  if (!student) return;
  const balance = C.studentBalance(db(), student.id),
    disabled = balance < item.price;
  modal(item.name, `<div class="shop-item-detail"><p>${esc(item.description || '등록된 설명이 없습니다.')}</p><dl><dt>가격</dt><dd>${points(item.price)}</dd><dt>${esc(student.no)}번 ${esc(student.name)} ${pointUnit()}</dt><dd>${points(balance)}</dd></dl></div>`, null, '', '', {
    footer: btn('취소', closeModal) + slideAction(disabled ? '잔액 부족' : `${points(item.price)}로 구매하기`, async () => {
      await avatarStudioAct('buy', item.id);
      closeModal();
    }, {done: '구매 중…', cls: 'slide-action-buy', attrs: disabled ? 'disabled' : ''})
  });
}

export async function avatarStudioAct(action, itemId) {
  const student = currentStudent();
  if (!student || studioSaving) return;
  studioSaving = true;
  try {
    await store.commit(latest => C.avatarOps(latest, student.id, itemId, action));
    if (action === 'buy') studioTab = 'closet';
    toast(action === 'buy' ? '옷장에 담았어요.' : '장착 상태를 저장했어요.');
  } catch (error) {
    toast(error?.message || '아바타 정보를 저장하지 못했습니다.');
  } finally {
    studioSaving = false;
    render();
  }
}

const STUDENT_GREETINGS = ['👋 안녕!', '✨ 반가워!', '🌟 오늘도 화이팅!', '😊 좋은 하루!'];
const studentGreetingTimers = new WeakMap();
function bounceStudentCharacter(event) {
  const character = event.target.closest?.('.student-avatar-stage .student-character-layers');
  if (!character) return;
  clearTimeout(studentGreetingTimers.get(character));
  const scene = character.closest?.('.student-character-scene');
  character.classList.remove('is-bouncing');
  scene?.classList.remove('is-bouncing');
  const greeting = character.querySelector('.student-character-greeting');
  if (greeting) greeting.textContent = STUDENT_GREETINGS[Math.floor(Math.random() * STUDENT_GREETINGS.length)];
  // Restart both the character and bubble immediately, including during an active greeting.
  void character.offsetWidth;
  character.classList.add('is-bouncing');
  scene?.classList.add('is-bouncing');
  studentGreetingTimers.set(character, setTimeout(() => {
    character.classList.remove('is-bouncing');
    scene?.classList.remove('is-bouncing');
    if (greeting) greeting.textContent = '';
    studentGreetingTimers.delete(character);
  }, 900));
}

// Some browsers keep :focus-visible when an already keyboard-focused button is touched.
// Mark pointer focus explicitly, then restore the existing ring on keyboard navigation.
document.addEventListener?.('pointerdown', event => {
  event.target.closest?.('.student-avatar-stage .student-character-layers')?.classList.add('is-pointer-focused');
});
document.addEventListener?.('keydown', event => {
  if (event.key === 'Tab') document.querySelectorAll?.('.student-avatar-stage .is-pointer-focused')?.forEach(character => character.classList.remove('is-pointer-focused'));
  else event.target.closest?.('.student-avatar-stage .student-character-layers')?.classList.remove('is-pointer-focused');
});
