import {switchField} from '../components/switch.js';
import {registerReloadGuard} from '../shared/pwa.js';
import {randomCouponCard} from '../components/random-coupon.js';
import {jobsView,jobsMessage} from '../components/jobs-view.js';
import {teacherFinanceView,studentFinanceView} from '../components/finance-view.js';
import { economyAction } from '../components/economy-action.js';
import * as C from '../core.js';
import { render } from '../app.js';
import { state, store } from '../shared/state.js';
import { commit, db, students, name, up, points, pointUnit } from '../shared/data.js';
import { btn, esc, input, select, textarea, toast, checkbox, undoToast } from '../shared/ui.js';
import { modal, closeModal } from '../components/modal.js';
import { slideAction } from '../shared/slide-action.js';
import { icon } from '../components/icons.js';
let economyTeacherTab = 'assets';
let openGiftItemId = null, economyDrawerScope = '', economyInlineBusy = false, selectedGiftStudentId = null;
// The whole card opens details; buttons keep their own action and keyboard semantics.
document.addEventListener('click', event => {
  if (event.target.closest('button,input,a,select,textarea')) return;
  const person = event.target.closest('[data-economy-student]');
  if (person) { const student=students().find(s=>s.id===person.dataset.economyStudent);if(student)economyGiftDialog(student);return; }
  event.target.closest('.group-buy-card,.individual-shop-card')?.querySelector('.group-buy-detail-open,.shop-item-detail-open')?.click();
});
export function economyMessage(error) {
  if (['PGRST202', '42883'].includes(error?.code)) return '경제 기능을 사용하려면 Supabase에서 최신 schema.sql을 실행해 주세요.';
  const text = (error?.message || '').replaceAll('포인트',pointUnit());
  return Object.entries({
    SHARE_LIMIT:'보유·정산 대기 수량 한도를 초과합니다.',AMOUNT_LIMIT:'거래 금액 한도를 초과합니다.',INVALID_DEPOSIT:'예금 원금은 정수, 기간은 2~52주(2주 단위)로 입력하세요.',INVALID_SYMBOL:'종목 코드를 확인하세요.',INVALID_QUOTE:'종목 이름과 양수 현재가를 확인하세요.',FORBIDDEN:'이 학급의 교사만 관리할 수 있습니다.',
    AUTH_REQUIRED:'다시 로그인해 주세요.', MARKET_CLOSED:'거래 가능 시간 밖입니다. 평일 거래 시간을 확인하세요.',QUOTE_STALE:'시세가 30분 이상 지났습니다. 선생님께 갱신을 요청하세요.',INSUFFICIENT_SHARES:'매도 가능한 주식 수량이 부족합니다.',INVALID_FINANCE_CONFIG:'은행·주식 설정을 확인하세요.',SYMBOL_DISABLED:'현재 매수할 수 없는 종목입니다.',REQUEST_CONFLICT:'가격이나 주문 정보가 바뀌었습니다. 창을 닫고 다시 확인하세요.',INVALID_SHARES:'주식 수량은 양수이며 소수 넷째 자리까지 입력하세요.',
    AVATAR_ALREADY_OWNED: '이미 보유한 물건입니다.',
    AVATAR_NOT_OWNED: '보유한 물건만 장착할 수 있습니다.',
    INVALID_AVATAR_ITEM: '캐릭터 물건을 확인하세요.',
    RANDOM_COUPON_UNAVAILABLE: '지금은 랜덤 쿠폰을 구매할 수 없습니다.',
    INVALID_RANDOM_COUPON_CONFIG: '랜덤 쿠폰 설정을 확인하세요.',
    INVALID_TEACHER_ONLY: '교사 지급 전용 설정을 확인하세요.',
    INSUFFICIENT_BALANCE: '잔액이 부족합니다.',
    SOLD_OUT: '품절된 물품입니다.',
    GIFT_UNDO_EXPIRED: '선물 취소 가능 시간(5초)이 지났습니다.',
    STOCK_LIMIT: '재고 최대 수량을 초과합니다.',
    REFUNDS_DISABLED: '환불이 허용되지 않습니다.',
    INVALID_HOLDING: '이미 사용하거나 환불한 물품입니다.',
    RANDOM_COUPON_NO_REFUND: '랜덤 쿠폰으로 받은 선물은 환불할 수 없습니다.',
    ITEM_UNAVAILABLE: '판매 중인 물품이 아닙니다.',
    GROUP_BUY_CLOSED: '이미 모금이 완료되었습니다.',
    INVALID_AMOUNT: '1 이상의 정수 금액을 입력하세요.',
    INVALID_GROUP_BUY: '공동구매 물품을 확인하세요.',
    INVALID_GROUP_USE: '달성된 미사용 보상만 사용할 수 있습니다.'
  }).find(([code]) => text.includes(code))?.[1] || text || '거래를 완료하지 못했습니다.';
}
function economyDate(value) { return C.formatTimestamp(value); }
function economyHistory(rows, teacher = false) {
  const content = t => ['지급','차감','예금가입','예금만기','주식매수','주식매도','주식정산'].includes(t.type) ? `${t.memo ? t.memo + ' (' : ''}${t.amount > 0 ? '+' : ''}${points(t.amount)}${t.memo ? ')' : ''}` : t.itemName || t.memo || '';
  return `<div class="table-wrap"><table class="economy-history${teacher ? ' teacher-history' : ''}"><thead><tr><th>일시</th>${teacher ? '<th>학생</th>' : ''}<th>종류</th><th>내용</th>${teacher ? '' : `<th>${pointUnit()}</th><th>상태</th>`}</tr></thead><tbody>${[...rows].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(t=>`<tr><td>${esc(economyDate(t.createdAt))}</td>${teacher ? `<td class="economy-history-student">${esc(name(t.studentId))}</td>` : ''}<td>${esc(t.type)}</td><td>${esc(teacher ? content(t) : t.itemName || t.memo || '')}</td>${teacher ? '' : `<td>${t.amount > 0 ? '+' : ''}${esc(t.amount)}</td><td>${esc(t.status || '')}</td>`}</tr>`).join('')}</tbody></table></div>`;
}
export function economyView() {
  const scope = store.mode + ':' + store.classId + ':' + (store.user?.id || '');
  if (scope !== economyDrawerScope) { economyDrawerScope = scope; openGiftItemId = null; selectedGiftStudentId = null; }
  const data = db(),
    list = students().sort((a,b) => a.no - b.no);
  return `<div class="toolbar"><div><h2>경제</h2><span class="muted">월급 정산제 · 지급 원장 기준</span></div></div><nav class="economy-subtabs" aria-label="경제 관리">${btn('자산 관리', () => {
    economyTeacherTab = 'assets';
    render();
  }, economyTeacherTab === 'assets' ? 'active' : '')}${btn('상점 관리', () => {
    economyTeacherTab = 'shop';
    render();
  }, economyTeacherTab === 'shop' ? 'active' : '')}${btn('알바',async()=>{economyTeacherTab='jobs';render();await teacherJobsAct('refresh');},economyTeacherTab==='jobs'?'active':'')}${btn('은행·주식',async()=>{economyTeacherTab='finance';render();await teacherFinanceAct('refresh');},economyTeacherTab==='finance'?'active':'')}</nav>${economyTeacherTab==='jobs'?jobsView(C.jobsSnapshot(data,null,true),teacherJobsAct):economyTeacherTab==='finance'?teacherFinanceView(data,patch=>commit([up('settings',{...db().settings[0],...patch})]),teacherFinanceAct,name):economyTeacherTab === 'assets' ? economyAssetsView(data, list) : `<section class="panel"><div class="toolbar">${btn('환불 허용: ' + (data.settings[0].allowRefund !== false ? '켜짐' : '꺼짐'), () => commit([up('settings', {
    ...data.settings[0],
    allowRefund: data.settings[0].allowRefund === false
  })]))}${btn('물품 등록', () => economyItemDialog())}</div>${randomCouponTeacherSettings(data)}${economyGroupedItems((data.shop_items || []).filter(i => !i.deletedAt), i => (!i.isGroupBuy ? economyAction('gift', () => { openGiftItemId = openGiftItemId === i.id ? null : i.id; selectedGiftStudentId = null; render(); }, 'economy-item-gift-toggle', `aria-expanded="${openGiftItemId === i.id}"`) : '') + (i.isGroupBuy ? btn('상세 보기', () => teacherGroupBuyDialog(i.id), 'group-buy-detail-open') + (i.isFunded && !i.isUsed ? btn('보상 사용 완료', () => teacherUseGroupBuy(i.id)) : '') : '') + economyAction('edit', () => economyItemDialog(i)) + economyAction('delete', async () => {
    if (confirm('상점에서 이 물품을 삭제할까요? 기존 구매 내역은 유지됩니다.')) await commit([up('shop_items', {
      ...i,
      deletedAt: C.now()
    })]);
  }))}</section>`}<section class="panel"><h3>최근 학급 경제 거래</h3>${economyHistory((data.economy_tx || []).slice(-100), true)}</section>`;
}
async function teacherJobsAct(action,payload={}){try{await store.jobsAction(action,payload);render();return C.jobsSnapshot(store.db,null,true);}catch(error){throw Error(jobsMessage(error));}}
async function teacherFinanceAct(action,studentId=null,payload={}){try{await store.financeAction(action,studentId,payload);render();}catch(error){throw Error(economyMessage(error));}}
function economyAssetsView(data, list) {
  let mode = '';
  try { mode = localStorage.getItem('startoday_economy_view_mode') || ''; } catch {}
  // 저장된 선택이 없으면 좁은 화면은 카드형으로 시작한다. 목록형 표(392px)는 390px 화면에서
  // 오른쪽 '물건' 버튼이 잘리므로, 표를 고른 경우에만 목록형으로 보여 준다.
  if (mode !== 'cards' && mode !== 'list') mode = globalThis.matchMedia?.('(max-width:640px)').matches ? 'cards' : 'list';
  const change = value => { try { localStorage.setItem('startoday_economy_view_mode', value); } catch {} render(); };
  // 한 학생은 '이름 + 포인트' 한 줄로만 두고, 돈·물건 버튼은 작게 붙인다(보유 물건 수는 여기서 뺀다).
  const actions = student => `<div class="economy-asset-actions">${btn('돈', () => economyAdjustDialog(student), 'economy-asset-money')}${btn('물건', () => economyGiftDialog(student), 'economy-asset-item')}</div>`;
  const studentLine = student => `<span class="economy-asset-name">${btn(esc(student.no) + '. ' + esc(student.name), () => economyGiftDialog(student), 'economy-student-manage')}</span><strong class="economy-asset-balance">${points(C.studentBalance(data, student.id))}</strong>`;
  return `<section class="panel economy-assets"><div class="economy-assets-heading"><h3>자산 관리</h3><div class="row economy-assets-tools">${btn('여러 명에게 돈', () => economyBulkGrantDialog('money'))}${btn('여러 명에게 물건', () => economyBulkGrantDialog('item'))}${btn('월급 주기', () => economySalaryDialog(), 'primary economy-salary-open')}</div></div><div class="economy-assets-view-row"><small class="muted">학생 ${list.length}명</small><div class="row economy-view-switch" role="group" aria-label="자산 보기 방식">${btn('⊞ 카드형', () => change('cards'), mode === 'cards' ? 'active' : '', `aria-pressed="${mode === 'cards'}"`)}${btn('☰ 엑셀 목록형', () => change('list'), mode === 'list' ? 'active' : '', `aria-pressed="${mode === 'list'}"`)}</div></div>${mode === 'cards' ? `<div class="economy-asset-grid">${list.map(student => `<article class="economy-student-card" data-economy-student="${esc(student.id)}"><div class="economy-asset-line">${studentLine(student)}</div><div class="economy-asset-actions">${actions(student)}</div></article>`).join('')}</div>` : `<div class="table-wrap"><table class="economy-assets-table"><thead><tr><th>이름 · ${pointUnit()}</th><th>지급/차감</th></tr></thead><tbody>${list.map(student => `<tr data-economy-student="${esc(student.id)}"><td class="economy-asset-line">${studentLine(student)}</td><td class="economy-asset-cell-actions">${actions(student)}</td></tr>`).join('')}</tbody></table></div>`}</section>`;
}
function economyGroupedItems(items, actions) {
  const groups = new Map();
  for (const item of items) {
    const category = item.category?.trim() || '기타';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  }
  return [...groups].map(([category, rows]) => `<section class="economy-category"><h3 class="economy-category-title">${esc(category)}</h3><div class="economy-grid economy-shop-grid">${rows.map(item => economyItemCard(item, actions(item), economyItemGiftGrid(item))).join('')}</div></section>`).join('') || '<p class="muted">등록된 상품이 없습니다.</p>';
}
function economyItemCard(item, actions = '', extra = '') {
  if (item.isGroupBuy) return `<article class="economy-item group-buy-card">${groupBuyProgress(item)}<h3>${esc(item.name)}</h3><div class="row">${actions}</div>${extra}</article>`;
  // 세로로 길쭉해지지 않게 가격과 남은 수량을 한 줄에 둔다.
  return `<article class="economy-item"><span class="badge">${esc(item.category)}</span>${teacherOnlyBadge(item)}<h3>${esc(item.name)}</h3><div class="economy-item-price"><strong>${points(item.price)}</strong><small>${item.stock === null ? '무제한' : item.stock === 0 ? '품절' : esc(item.stock) + '개 남음'}</small></div>${switchField('랜덤 쿠폰 후보에 포함','',item.randomCouponEligible && item.teacherOnly !== true,`data-random-candidate="${esc(item.id)}" ${item.teacherOnly === true ? 'disabled' : ''}`,'random-candidate-toggle')}<div class="row">${actions}</div>${extra}</article>`;
}
function teacherOnlyBadge(item) { return item.teacherOnly === true ? '<span class="badge">지급 전용</span>' : ''; }
function economyItemDialog(item = null) {
  const groupStarted = !!item?.isGroupBuy && item.groupCollected > 0;
  const el = modal(item ? '물품/쿠폰 수정' : '물품 등록', input('카테고리', 'category', item?.category || '쿠폰') + input('이름', 'name', item?.name || '', 'text', 'required maxlength="100"') + textarea('설명', 'description', item?.description || '') + switchField('교사 지급 전용 (학생 상점 비공개)', 'teacherOnly', item?.teacherOnly === true) + (groupStarted ? '<p class="muted">모금이 시작된 공동구매는 지급 전용으로 바꿀 수 없습니다.</p>' : '') + switchField('공동구매 물품', 'isGroupBuy', !!item?.isGroupBuy) + switchField('랜덤 쿠폰 후보에 포함', 'randomCouponEligible', item?.randomCouponEligible === true) + `<div class="shop-price-field">${input(`금액 (${pointUnit()})`, 'price', item?.isGroupBuy ? item.groupGoal : item?.price ?? 0, 'number', 'required min="0" max="1000000000" step="1"')}</div>` + input('수량 (비워두면 무제한)', 'stock', item?.stock ?? '', 'number', 'min="0" max="1000000000" step="1"'), async f => {
    const price = Number(f.get('price')), teacherOnly = f.has('teacherOnly'), isGroupBuy = !teacherOnly && f.has('isGroupBuy'),
      stock = isGroupBuy || !f.get('stock') ? null : Number(f.get('stock')),
      nameValue = String(f.get('name')).trim();
    if (!nameValue || !Number.isSafeInteger(price) || price < 0 || price > 1000000000 || !(stock === null || Number.isSafeInteger(stock) && stock >= 0 && stock <= 1000000000)) throw Error('이름, 금액, 수량을 확인하세요.');
    await commit(C.shopItemEditOps(db(), {
      ...item, id: item?.id || C.uid(), category: String(f.get('category')).trim() || '기타',
      name: nameValue, description: String(f.get('description') || '').slice(0, 2000),
      price, stock, teacherOnly, randomCouponEligible: !teacherOnly && !isGroupBuy && f.has('randomCouponEligible'), isGroupBuy, groupGoal: isGroupBuy ? price : 0, createdAt: item?.createdAt || C.now()
    }));
    closeModal();
  });
  const toggle = () => {
    const teacherOnly = el.querySelector('[name=teacherOnly]'), groupField = el.querySelector('[name=isGroupBuy]'), random = el.querySelector('[name=randomCouponEligible]');
    teacherOnly.disabled = groupStarted;
    groupField.disabled = teacherOnly.checked;
    if (teacherOnly.checked) groupField.checked = false;
    const group = groupField.checked;
    random.disabled = group || teacherOnly.checked;
    if (random.disabled) random.checked = false;
    const price = el.querySelector('[name=price]');
    price.parentElement.firstChild.textContent = group ? `목표 모금액 (${pointUnit()})` : `금액 (${pointUnit()})`;
    price.min = group ? '1' : '0';
    const stock = el.querySelector('[name=stock]');
    stock.disabled = group;
    stock.placeholder = group ? '무제한 · 1회성 학급 보상' : '';
    if (group) stock.value = '';
  };
  el.querySelector('[name=isGroupBuy]').onchange = toggle;
  el.querySelector('[name=teacherOnly]').onchange = toggle;
  toggle();
}
function economyGiftDialog(s) {
  modal(name(s.id)+' · 물건 관리',economyStudentManager(s));
}
function refreshEconomyManager(studentId){
  if(document.querySelector('.economy-student-manager')?.dataset.studentId===studentId){const student=students().find(s=>s.id===studentId);if(student)economyGiftDialog(student);}
}

function economyAdjustDialog(s) {
  modal(name(s.id) + ' · 지급/차감', `<p class="economy-current-balance">현재 잔액: ${points(C.studentBalance(db(),s.id))}</p>` + input('금액 (지급은 양수, 차감은 음수)', 'amount', '', 'number', 'required step="1" min="-1000000000" max="1000000000"') + textarea('사유', 'memo', ''), async f => {
    await store.economyAction('adjust', s.id, null, Number(f.get('amount')), String(f.get('memo')));
    closeModal();
    render();
  });
}

// 여러 학생을 한 번에 골라 같은 금액이나 같은 물건을 지급한다.
// 학생별 지급은 기존 한 명 지급과 같은 원장 기록을 하나씩 남기고, 실패한 학생은 따로 알린다.
function economyBulkGrantDialog(kind, preset = new Set()) {
  const list = students().sort((a, b) => a.no - b.no),
    items = (db().shop_items || []).filter(item => !item.deletedAt && !item.isGroupBuy && item.stock !== 0);
  if (!list.length) return toast('학생 명단이 없습니다.');
  if (kind === 'item' && !items.length) return toast('지급할 물건이 없습니다. 상점 관리에서 먼저 등록하세요.');
  const money = kind === 'money';
  modal(money ? '여러 명에게 돈 주기' : '여러 명에게 물건 주기', `<div id="bulk-grant-form" class="bulk-grant"><p class="muted">${money ? '체크한 학생에게 같은 금액을 한 번에 지급합니다. 차감하려면 음수를 입력하세요.' : '체크한 학생에게 같은 물건을 한 장씩 지급합니다. 잔액은 바뀌지 않고, 수량이 있는 물건은 재고가 줄어듭니다.'}</p><div class="row bulk-grant-tools"><span class="muted" data-bulk-grant-count role="status">0명 선택</span>${btn('전체 선택', () => { document.querySelectorAll('#modal .bulk-grant [name=students]').forEach(input => input.checked = true); syncBulkGrantCount(); })}${btn('선택 해제', () => { document.querySelectorAll('#modal .bulk-grant [name=students]').forEach(input => input.checked = false); syncBulkGrantCount(); })}</div><div class="bulk-grant-grid">${list.map(student => `<label class="bulk-grant-student"><input type="checkbox" name="students" value="${esc(student.id)}" ${preset.has(student.id) ? 'checked' : ''}><span>${esc(student.no)}. ${esc(student.name)}</span></label>`).join('')}</div>${money ? input('금액 (지급은 양수, 차감은 음수)', 'amount', '', 'number', 'required step="1" min="-1000000000" max="1000000000"') + textarea('사유', 'memo', '') : `<label>지급할 물건<select name="itemId" required>${items.map(item => `<option value="${esc(item.id)}">${esc(item.name)}${item.stock === null ? ' · 무제한' : ' · ' + esc(item.stock) + '개 남음'}</option>`).join('')}</select></label>`}</div>`, async f => {
    const ids = f.getAll('students'),
      targets = list.filter(student => ids.includes(student.id));
    if (!targets.length) throw Error('학생을 1명 이상 선택하세요.');
    const amount = money ? Number(f.get('amount')) : 0, memo = money ? String(f.get('memo') || '') : '';
    if (money && (!Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 1000000000)) throw Error('0이 아닌 정수 금액을 입력하세요.');
    const item = money ? null : items.find(row => row.id === f.get('itemId'));
    if (!item) throw Error('지급할 물건을 고르세요.');
    if (item.stock !== null && item.stock < targets.length && !confirm(`${item.name} 재고가 ${item.stock}개뿐입니다. 남은 수량까지만 지급할까요?`)) return;
    if (money && !confirm(`${targets.length}명에게 ${points(amount)}씩 ${amount > 0 ? '지급' : '차감'}할까요?`)) return;
    if (!money && !confirm(`${targets.length}명에게 ${item.name}을(를) 한 장씩 지급할까요?`)) return;
    const done = [];
    try {
      for (const student of targets) {
        if (!money && item.stock !== null && (db().shop_items.find(row => row.id === item.id)?.stock ?? 0) <= 0) break;
        if (money) await store.economyAction('adjust', student.id, null, amount, memo);
        else await store.economyAction('gift', student.id, item.id);
        done.push(student.no + '. ' + student.name);
      }
    } finally {
      closeModal();
      render();
      const failed = targets.length - done.length;
      toast(done.length ? `${done.length}명에게 ${money ? points(amount) : item.name}을(를) 지급했습니다.${failed ? ' ' + failed + '명은 지급하지 못했습니다.' : ''}` : '지급하지 못했습니다.');
    }
  }, '지급');
  setTimeout(syncBulkGrantCount, 0);
}
function syncBulkGrantCount() {
  const form = document.querySelector('#modal .bulk-grant'), output = form?.querySelector('[data-bulk-grant-count]');
  if (!form || !output) return;
  output.textContent = form.querySelectorAll('[name=students]:checked').length + '명 선택';
}
document.addEventListener('change', event => {
  if (event.target.closest?.('.bulk-grant')) syncBulkGrantCount();
});

// ---- 월급 주기 ----
// 설정과 미리보기를 한 창에서 바꾸고, 확인한 학생에게만 한 번에 지급한다(저장 한 번 = 원자적 커밋).
const salaryNumber = (value, fallback = 0, max = 1000000000) => {
  const n = Number(String(value ?? '').trim());
  return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : fallback;
};
function salarySettingsRow(draft) {
  return { ...db().settings[0], pointMode: 'salary', salary: C.salaryConfig({ salary: draft }) };
}
function economySalaryDialog() {
  const data = db(), saved = C.salaryConfig(data.settings[0]);
  const draft = {
    pointMode: 'salary',
    period: saved.period,
    basis: saved.basis,
    multiplier: saved.multiplier,
    jobs: saved.jobs,
    jobWages: Object.fromEntries(students().map(s => [s.id, { name: saved.jobWages[s.id]?.name || '', amount: saved.jobWages[s.id]?.amount || 0 }])),
    selected: new Set(),
    touched: new Set()
  };
  const el = modal('월급 주기', salaryDialogBody(draft), null, '', '', {
    footer: `${btn('취소', closeModal)}${btn('설정 저장', () => saveSalarySettings(draft), 'salary-save')}<button type="button" class="primary salary-pay" data-salary-pay disabled>${esc(salaryPayLabel(draft))}</button>`
  });
  el.querySelector('[data-salary-pay]').onclick = () => paySalary(draft);
  bindSalaryDialog(el, draft);
  refreshSalaryDialog(draft);
}
function salaryChoice(name, value, label, checked) {
  return `<label class="choice-chip"><input type="radio" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>`;
}
function salaryDialogBody(draft) {
  const preview = C.salaryPreview(db(), salarySettingsRow(draft));
  return `<div class="salary-dialog"><section class="salary-block"><h3>월급 계산</h3><div class="salary-field"><span class="salary-field-label">기간</span><div class="choice-chips" role="radiogroup" aria-label="월급 기간">${salaryChoice('salary-period', '2week', '2주', draft.period === '2week')}${salaryChoice('salary-period', 'month', '한달', draft.period === 'month')}</div></div><div class="salary-field"><span class="salary-field-label">기록 반영</span><div class="choice-chips" role="radiogroup" aria-label="기록 반영 방법">${salaryChoice('salary-basis', 'praise', '칭찬만', draft.basis === 'praise')}${salaryChoice('salary-basis', 'praise-advice', '칭찬-조언', draft.basis === 'praise-advice')}</div><p class="salary-hint" data-salary-basis-hint>${salaryBasisHint(draft)}</p></div><label class="salary-multiplier">곱하기<input name="salary-multiplier" type="number" min="0" max="1000000" step="1" inputmode="numeric" value="${esc(draft.multiplier)}" aria-label="기록 1개당 ${pointUnit()} 배수"><span>배</span></label><div class="salary-field"><span class="salary-field-label">추가 직업</span><div class="choice-chips" role="radiogroup" aria-label="추가 직업">${salaryChoice('salary-jobs', 'no', '없음', !draft.jobs)}${salaryChoice('salary-jobs', 'yes', '있음', draft.jobs)}</div></div></section><section class="salary-block salary-jobs-block" data-salary-jobs ${draft.jobs ? '' : 'hidden'}><div class="salary-block-head"><h3>학생별 직업 월급</h3><span class="muted">비워 두면 ${points(0)}</span></div><div class="salary-jobs">${salaryJobsHtml(draft)}</div></section><section class="salary-block salary-preview-block"><div class="salary-block-head"><h3>지급 미리보기</h3><span class="muted" data-salary-range>${salaryRangeLabel(draft, preview)}</span></div><div class="table-wrap"><table class="salary-preview"><thead><tr><th class="salary-pick-head">선택</th><th>번호</th><th>이름</th><th>기간 내 기록</th><th>기록 급여</th><th>직업 급여</th><th>총 지급액</th></tr></thead><tbody data-salary-rows>${preview.rows.map(row => salaryRowHtml(draft, row)).join('')}</tbody></table></div><p class="salary-summary" data-salary-summary>${salarySummary(draft, preview)}</p><p class="salary-hint salary-history" data-salary-history>${salaryHistory(draft)}</p></section></div>`;
}

function salaryBasisHint(draft) {
  return draft.basis === 'praise-advice'
    ? `칭찬 1개당 +1, 지도 1개당 -1로 세고 0보다 작으면 0${pointUnit()}로 처리합니다.`
    : '기간 안의 칭찬 기록만 셉니다.';
}
function salaryRangeLabel(draft, preview) {
  return `${C.formatDate(preview.from)} ~ ${C.formatDate(preview.to)} (${draft.period === 'month' ? '한달' : '2주'})`;
}
function salaryJobsHtml(draft) {
  return students().map(s => {
    const job = draft.jobWages[s.id] || { name: '', amount: 0 };
    return `<div class="salary-job-row" data-salary-job="${esc(s.id)}"><span class="salary-job-who">${esc(s.no)}. ${esc(s.name)}</span><input type="text" name="salary-job-name" data-student="${esc(s.id)}" value="${esc(job.name)}" maxlength="60" placeholder="직업명" aria-label="${esc(s.no)}번 ${esc(s.name)} 직업명"><input type="number" name="salary-job-amount" data-student="${esc(s.id)}" value="${esc(job.amount)}" min="0" max="1000000000" step="1" inputmode="numeric" placeholder="월급" aria-label="${esc(s.no)}번 ${esc(s.name)} 직업 월급"></div>`;
  }).join('');
}
function salaryRecordText(draft, row) {
  if (draft.basis !== 'praise-advice') return `칭찬 ${row.praise}`;
  return `칭찬 ${row.praise} - 지도 ${row.advice}${row.praise - row.advice < 0 ? ' (0 처리)' : ''}`;
}
function salaryRowHtml(draft, row) {
  const checked = draft.selected.has(row.studentId), empty = row.total <= 0;
  return `<tr data-salary-student="${esc(row.studentId)}" class="${row.paidOn ? 'is-paid' : ''}${empty ? ' is-empty' : ''}"><td><input type="checkbox" name="salary-pick" value="${esc(row.studentId)}" ${checked ? 'checked' : ''} ${empty ? 'disabled' : ''} aria-label="${esc(row.no)}번 ${esc(row.name)} 선택"></td><td>${esc(row.no)}</td><td class="salary-name">${esc(row.name)}${row.paidOn ? `<small class="salary-paid-note">이미 지급</small>` : ''}</td><td>${salaryRecordText(draft, row)}</td><td>${row.base}</td><td>${draft.jobs && row.jobName ? `${esc(row.jobName)} ${row.jobPay}` : row.jobPay ? esc(row.jobPay) : '-'}</td><td><strong>${row.total}</strong></td></tr>`;
}
function salarySummary(draft, preview) {
  const chosen = preview.rows.filter(row => draft.selected.has(row.studentId) && row.total > 0);
  if (!chosen.length) return '지급할 학생을 선택하세요.';
  return `선택 ${chosen.length}명 · 모두 ${points(chosen.reduce((n, row) => n + row.total, 0))}`;
}
function salaryHistory(draft) {
  const data = db(), start = C.salaryPeriodStart(draft.period), byDay = new Map();
  for (const tx of data.economy_tx || []) {
    if (!C.isSalaryEntry(tx)) continue;
    const day = C.seoulDay(tx.createdAt);
    if (!day || day < start) continue;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(tx);
  }
  if (!byDay.size) return '이 기간에 아직 지급한 월급이 없습니다.';
  const parts = [...byDay].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 3).map(([day, rows]) => `${C.formatDate(day)} ${rows.length}명 ${points(rows.reduce((n, tx) => n + tx.amount, 0))}`);
  return '최근 월급 지급: ' + parts.join(' · ') + (byDay.size > 3 ? ' 외' : '');
}
function salaryPayLabel(draft, preview = null) {
  const rows = (preview || C.salaryPreview(db(), salarySettingsRow(draft))).rows;
  const count = rows.filter(row => draft.selected.has(row.studentId) && row.total > 0).length;
  return count ? `${count}명에게 지급` : '지급할 학생 선택';
}
function refreshSalarySelection(draft, rows) {
  const next = new Set();
  for (const row of rows) {
    if (row.total <= 0) continue;
    const keep = draft.touched.has(row.studentId) ? draft.selected.has(row.studentId) : !row.paidOn;
    if (keep) next.add(row.studentId);
  }
  draft.selected = next;
}
function refreshSalaryDialog(draft) {
  const root = document.querySelector('#modal .salary-dialog');
  if (!root) return;
  const preview = C.salaryPreview(db(), salarySettingsRow(draft));
  refreshSalarySelection(draft, preview.rows);
  const body = root.querySelector('[data-salary-rows]');
  if (body) body.innerHTML = preview.rows.map(row => salaryRowHtml(draft, row)).join('');
  const set = (selector, text) => { const node = root.querySelector(selector); if (node) node.textContent = text; };
  set('[data-salary-range]', salaryRangeLabel(draft, preview));
  set('[data-salary-summary]', salarySummary(draft, preview));
  set('[data-salary-history]', salaryHistory(draft));
  set('[data-salary-basis-hint]', salaryBasisHint(draft));
  const jobs = root.querySelector('[data-salary-jobs]');
  if (jobs) jobs.hidden = !draft.jobs;
  const pay = document.querySelector('#modal [data-salary-pay]');
  if (pay) {
    pay.textContent = salaryPayLabel(draft, preview);
    pay.disabled = !preview.rows.some(row => draft.selected.has(row.studentId) && row.total > 0);
  }
  const hint = root.querySelector('.salary-multiplier input');
  if (hint && document.activeElement !== hint) hint.value = String(draft.multiplier);
}
function setSalaryJob(draft, studentId, key, value) {
  if (!draft.jobWages[studentId]) return;
  draft.jobWages[studentId][key] = key === 'name' ? String(value).slice(0, 60) : salaryNumber(value, 0);
}
function bindSalaryDialog(el, draft) {
  const handle = (target, structural) => {
    if (!target?.name) return false;
    else if (target.name === 'salary-period') draft.period = target.value;
    else if (target.name === 'salary-basis') draft.basis = target.value;
    else if (target.name === 'salary-jobs') draft.jobs = target.value === 'yes';
    else if (target.name === 'salary-multiplier') { draft.multiplier = salaryNumber(target.value, draft.multiplier, 1000000); if (structural) target.value = String(draft.multiplier); }
    else if (target.name === 'salary-job-name') setSalaryJob(draft, target.dataset.student, 'name', target.value);
    else if (target.name === 'salary-job-amount') setSalaryJob(draft, target.dataset.student, 'amount', salaryNumber(target.value, 0));
    else if (target.name === 'salary-pick') { draft.touched.add(target.value); if (target.checked) draft.selected.add(target.value); else draft.selected.delete(target.value); }
    else return false;
    refreshSalaryDialog(draft);
    return true;
  };
  el.addEventListener('change', event => { handle(event.target, true); });
  el.addEventListener('input', event => { handle(event.target, false); });
}
async function saveSalarySettings(draft) {
  draft.multiplier = salaryNumber(draft.multiplier, 10, 1000000);
  await commit([up('settings', salarySettingsRow(draft))], '월급 설정을 저장했습니다.');
  closeModal();
}
async function paySalary(draft) {
  const data = db();
  draft.multiplier = salaryNumber(draft.multiplier, 10, 1000000);
  const preview = C.salaryPreview(data, salarySettingsRow(draft)),
    rows = preview.rows.filter(row => draft.selected.has(row.studentId) && row.total > 0);
  if (!rows.length) return toast('지급할 학생을 선택하세요.');
  const sum = rows.reduce((n, row) => n + row.total, 0), again = rows.filter(row => row.paidOn);
  if (again.length && !confirm(`${again.length}명은 이 기간에 이미 월급을 받았습니다. 남은 기록만 계산해 다시 지급할까요?`)) return;
  if (!confirm(`${rows.length}명에게 모두 ${points(sum)}를 지급할까요?`)) return;
  let result;
  try { result = C.salaryPayOps(data, salarySettingsRow(draft), rows.map(row => row.studentId)); }
  catch (error) { return toast(error.message); }
  try {
    await store.commit(result.ops);
    state.saveNotice = `저장 ${C.formatTime(new Date())}`;
    closeModal();
    render();
    toast(`${result.rows.length}명에게 월급 ${points(sum)}를 지급했습니다.`);
  } catch (error) {
    closeModal();
    render();
    toast(economyMessage(error));
  }
}

// This renderer accepts only the student's allow-listed economy projection.
export function studentEconomyView(data, tab, category, changeTab, changeCategory, act, financeAct, jobsAct, openWardrobe) {
  if (!data) return '<section class="panel">경제 정보를 불러오려면 다시 로그인해 주세요.</section>';
  const navigation = `<nav class="village-categories village-economy-tabs" aria-label="경제 보기">${btn('내 자산', () => changeTab('assets'), tab === 'assets' ? 'is-selected' : '', `aria-pressed="${tab === 'assets'}"`)}${btn('상점', () => changeTab('shop'), tab === 'shop' ? 'is-selected' : '', `aria-pressed="${tab === 'shop'}"`)}${btn('은행',()=>changeTab('bank'),tab==='bank'?'is-selected':'')}${btn('주식',()=>changeTab('stocks'),tab==='stocks'?'is-selected':'')}${btn('알바',()=>changeTab('jobs'),tab==='jobs'?'is-selected':'')}${openWardrobe?btn('내 옷장',openWardrobe,'','aria-label="내 옷장 열기"'):''}</nav>`;
  return villageEconomyFrame(tab==='jobs'?'알바':tab==='bank'?'은행':tab==='stocks'?'주식':tab === 'assets' ? `${pointUnit()} 보관함` : `${pointUnit()} 상점`, data.balance, navigation, tab==='jobs'?jobsView(data.jobs,jobsAct):['bank','stocks'].includes(tab)?studentFinanceView(data,tab,financeAct):tab === 'assets' ? villageAssetsView(data, act) : villageShopView(data, category, changeCategory, act));
}
let ledgerScope = '', ledgerPage = 1;
function villageAssetsView(data, act) {
  const transactions = data.transactions || [],
    holdings = transactions.filter(t => t.status === '보유' && ['구매', '선물'].includes(t.type));
  const scope = `${store.mode}:${store.classId}:${state.impersonatingStudentId || state.studentUser?.id || ''}`;
  if(scope!==ledgerScope){ledgerScope=scope;ledgerPage=1;}
  const pages=Math.max(1,Math.ceil(transactions.length/10));ledgerPage=Math.min(ledgerPage,pages);
  const pageRows=[...transactions].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice((ledgerPage-1)*10,ledgerPage*10);
  const move=page=>{ledgerPage=Math.max(1,Math.min(pages,page));render();};
  const pagination=`<nav class="village-ledger-pages" aria-label="거래 내역 페이지">${btn('이전',()=>move(ledgerPage-1),'',ledgerPage===1?'disabled':'')}${Array.from({length:pages},(_,i)=>i+1).filter(n=>n===1||n===pages||Math.abs(n-ledgerPage)<=2).map(n=>btn(String(n),()=>move(n),n===ledgerPage?'primary':'',`aria-label="${n}페이지" aria-current="${n===ledgerPage?'page':'false'}"`)).join('')}<small>${ledgerPage} / ${pages}</small>${btn('다음',()=>move(ledgerPage+1),'',ledgerPage===pages?'disabled':'')}</nav>`;
  return `<section class="village-holdings" aria-label="내 보관함"><h3 class="village-section-title">내가 가진 쿠폰·물품</h3><div class="economy-grid village-product-grid">${holdings.map(t => `<article class="economy-item village-product village-holding"><span class="village-product-plaque">${esc(villageCategory(t.itemCategory || (data.items || []).find(item => item.id === t.itemId)?.category))}</span><h3>${esc(t.itemName)}</h3><small class="village-holding-date">${esc(economyDate(t.createdAt))}</small><div class="village-holding-actions">${btn('사용하기', () => act('use', t.id, t.itemName), 'village-buy')}${t.randomCoupon ? '<span class="village-refund-locked" title="랜덤 쿠폰으로 받은 선물은 환불할 수 없어요">환불 불가</span>' : data.allowRefund && t.type === '구매' ? btn('환불', () => act('refund', t.id, t.itemName), 'village-buy village-refund') : ''}</div></article>`).join('') || '<p class="village-empty">보관함이 비어 있어요. 상점에서 고른 물건과 선물이 이곳에 모여요.</p>'}</div></section><section class="village-ledger" aria-label="내 거래 내역"><h3 class="village-section-title">내 거래 내역</h3><ol class="village-ledger-entries">${pageRows.map(t => `<li class="village-ledger-entry"><div class="village-ledger-date"><time datetime="${esc(t.createdAt)}">${esc(economyDate(t.createdAt))}</time><span class="village-ledger-type">${esc(t.type)}</span></div><div class="village-ledger-item"><strong>${t.itemName ? '[' + esc(villageCategory(t.itemCategory || (data.items || []).find(i=>i.id===t.itemId)?.category)) + '] ' : ''}${esc(t.itemName || t.type + ' '+pointUnit())}</strong></div><strong class="village-ledger-amount ${t.amount > 0 ? 'is-credit' : t.amount < 0 ? 'is-debit' : 'is-neutral'}">${t.amount > 0 ? '+' : ''}${esc(t.amount)}<small>${pointUnit()}</small></strong></li>`).join('') || '<li class="village-ledger-empty">아직 장부에 적힌 거래가 없어요.</li>'}</ol>${pagination}</section>`;
}

// Only categories present in the current product list get navigation buttons.
function villageCategory(value) {
  return String(value || '').trim() || '기타';
}
function villageShopView(data, category, changeCategory, act) {
  const items = (data.items || []).filter(item => item.teacherOnly !== true),
    categories = ['전체', ...new Set(items.map(item => villageCategory(item.category)).filter(c => c !== '전체'))];
  const requested = villageCategory(category),
    selected = categories.includes(requested) ? requested : '전체';
  return `<nav class="village-categories" aria-label="상품 카테고리">${categories.map(c => btn(esc(c), () => changeCategory(c), c === selected ? 'is-selected' : '', `aria-pressed="${c === selected}"`)).join('')}</nav><div class="economy-grid economy-shop-grid village-product-grid">${randomCouponCard(data,act)}${items.filter(item => selected === '전체' || villageCategory(item.category) === selected).map(item => item.isGroupBuy ? groupBuyStudentCard(item, data, act) : `<article class="economy-item village-product individual-shop-card"><span class="village-product-plaque">${esc(villageCategory(item.category))}</span><h3>${btn(esc(item.name), () => studentItemDetail(item.id, act), 'shop-item-detail-open')}</h3><div class="village-product-meta"><strong>${points(item.price)}</strong><small>${item.stock === null ? '무제한' : item.stock === 0 ? '품절' : esc(item.stock) + '개 남음'}</small></div>${btn(item.stock === 0 ? '품절' : data.balance < item.price ? '잔액 부족' : '구매하기', () => studentItemDetail(item.id, act), 'village-buy', item.stock === 0 || data.balance < item.price ? 'disabled' : '')}</article>`).join('') || '<p class="village-empty">등록된 상품이 없습니다.</p>'}</div>`;
}
function villageEconomyFrame(title, balance, navigation, content) {
  return `<section class="village-shop" aria-label="${esc(title)}"><div class="village-interior"><header class="village-shop-header"><h2 class="village-sign">${esc(title)}</h2><span class="village-wallet" aria-label="내 지갑 ${points(balance)}">${points(balance)}</span></header>${navigation}${content}</div></section>`;
}

function groupBuyProgress(item) {
  const goal = item.groupGoal || 0, collected = item.groupCollected || 0;
  const percent = goal > 0 ? Math.min(100, Math.floor(collected / goal * 100)) : 0;
  return `<span class="badge group-buy-badge">🤝 학급 공동구매</span><p class="group-buy-progress-text">현재 ${esc(collected)} / 목표 ${points(goal)} (${percent}%)</p><progress class="group-buy-progress" value="${esc(collected)}" max="${esc(goal || 1)}" aria-label="모금 진행률">${percent}%</progress>${item.isUsed ? '<p class="group-buy-state">보상 사용 완료</p>' : item.isFunded ? '<p class="group-buy-state">🎉 모금 달성!</p>' : ''}`;
}
function groupBuyStudentCard(item, data, act) {
  const open = () => studentGroupBuyDialog(item.id, act);
  return `<article class="economy-item village-product group-buy-card">${groupBuyProgress(item)}${btn(esc(item.name), open, 'group-buy-detail-open', 'aria-label="' + esc(item.name) + ' 상세 보기"')}<p>${esc(item.description || '')}</p>${btn(item.isFunded ? '🎉 모금 완료!' : '함께 모으기(기부)', open, 'village-buy', item.isFunded ? 'disabled' : '')}</article>`;
}
let activeGroupBuy = null, groupBuyTimer = null;
function studentGroupBuyDialog(itemId, act) {
  const id = state.impersonatingStudentId || state.studentUser?.id;
  openGroupBuy({ itemId, studentId: id, getData: () => {
    if (state.viewMode !== 'student' || id !== (state.impersonatingStudentId || state.studentUser?.id)) return null;
    return state.impersonatingStudentId ? C.studentEconomySnapshot(db(), id) : state.studentSnapshot?.economy;
  }, fund: amount => act('fund', itemId, '', amount), refresh: () => act('refresh') });
}
function teacherGroupBuyDialog(itemId) {
  const scope = store.mode + ':' + store.classId + ':' + (store.user?.id || '');
  openGroupBuy({ itemId, getData: () => {
    if (!db() || state.viewMode === 'student' || scope !== store.mode + ':' + store.classId + ':' + (store.user?.id || '')) return null;
    const item = db().shop_items.find(i => i.id === itemId && !i.deletedAt);
    return { items: item ? [{ ...item, contributors: C.groupBuyContributors(db(), itemId) }] : [] };
  }, refresh: async () => { if (store.mode === 'cloud') { await store.load(); render(); } } });
}
async function teacherUseGroupBuy(itemId) {
  if (!confirm('학급 공동구매 보상을 사용 완료로 표시할까요?')) return;
  try {
    await store.economyAction('group_use', null, itemId);
    render();
    toast('보상 사용을 완료했습니다.');
  } catch (error) { toast(economyMessage(error)); }
}
function openGroupBuy(config) {
  activeGroupBuy = config;
  drawGroupBuyDialog();
  clearInterval(groupBuyTimer);
  groupBuyTimer = setInterval(async () => {
    if (activeGroupBuy !== config || !document.querySelector('#modal[open] .group-buy-detail')) { clearInterval(groupBuyTimer); return; }
    if (config.refreshing || document.hidden) return;
    config.refreshing = true;
    try { await config.refresh(); if (activeGroupBuy === config) syncGroupBuyDialog(); }
    catch (error) { toast(economyMessage(error)); }
    finally { config.refreshing = false; }
  }, 4000);
}
export function syncGroupBuyDialog() {
  // 조회 결과가 달라져도 기부 슬라이드를 끄는 중에는 손잡이를 교체하지 않는다.
  if (activeGroupBuy && document.querySelector('#modal[open] .group-buy-detail') && !document.querySelector('#modal [data-slide-action].is-dragging')) drawGroupBuyDialog();
}
function drawGroupBuyDialog() {
  const config = activeGroupBuy, data = config?.getData();
  const item = data?.items?.find(i => i.id === config.itemId);
  if (!item || config.studentId && item.teacherOnly === true) { closeModal(); return; }
  // 같은 데이터의 주기적 조회는 열린 창·포커스·입력 중인 금액을 교체하지 않는다.
  const snapshot = JSON.stringify([item, data.balance, pointUnit()]);
  if (document.querySelector('#modal[open] .group-buy-detail') && config.renderedSnapshot === snapshot) {
    // 학생 본문 렌더가 비운 액션 맵에도 기존 모달 버튼의 동작을 다시 연결한다.
    for (const [id, action] of config.actions || []) state.actions.set(id, action);
    return;
  }
  const field = document.querySelector('#modal .group-buy-detail [name=amount]');
  const focused = field && document.activeElement === field;
  const value = field?.value || '1';
  const max = Math.max(0, Math.min(data.balance || 0, item.groupGoal - item.groupCollected));
  const canFund = !!config.studentId && !item.isFunded && !item.isUsed && max > 0;
  const rows = [...(item.contributors || [])].sort((a,b) => b.amount - a.amount || a.studentId.localeCompare(b.studentId));
  const body = `<div class="group-buy-detail" data-item-id="${esc(item.id)}"><p>${esc(item.description || '')}</p>${groupBuyProgress(item)}<p>남은 금액 <strong>${points(Math.max(0, item.groupGoal - item.groupCollected))}</strong></p><section aria-label="기여도 순위"><h3>기여도 순위 (참여자 명단)</h3><ol class="group-buy-ranking" aria-live="polite">${rows.map((c, i) => `<li class="${c.studentId === config.studentId ? 'is-me' : ''}">${i + 1}등 ${esc(c.name)} (${points(c.amount)})${c.studentId === config.studentId ? ' · 나의 기여' : ''}</li>`).join('') || '<li>첫 기여를 기다리고 있어요.</li>'}</ol></section>${config.studentId ? `<p>내 보유 잔액 <strong>${points(data.balance)}</strong></p>${canFund ? `<label class="elastic-stepper-label">기여할 ${pointUnit()}<span class="elastic-stepper" data-elastic-stepper data-step-field="amount"><button type="button" class="ui-icon-button" data-step="-1" aria-label="기여 금액 줄이기" title="기여 금액 줄이기">${icon('minus')}</button><input name="amount" type="number" required min="1" max="${Math.min(1000000000, data.balance)}" step="1" value="${Math.min(Number(value) || 1, max)}" aria-label="기여할 ${pointUnit()}"><button type="button" class="ui-icon-button" data-step="1" aria-label="기여 금액 늘리기" title="기여 금액 늘리기">${icon('plus')}</button></span></label>` + `<div class="group-buy-quick">${[1,5,10].map(n => btn('+' + n + pointUnit(), () => {
    const field = document.querySelector('#modal [name=amount]');
    if (field) field.value = Math.min(max, (Number(field.value) || 0) + n);
  })).join('')}${btn('전액', () => { const field = document.querySelector('#modal [name=amount]'); if (field) field.value = max; })}</div>` : `<p>${item.isFunded ? '🎉 모금 완료!' : '기여할 수 있는 잔액이 없습니다.'}</p>`}` : item.isFunded && !item.isUsed ? btn('보상 사용 완료', () => teacherUseGroupBuy(item.id)) : ''}</div>`;
  modal(item.name, body, canFund ? async f => {
    const amount = Number(f.get('amount'));
    if (!Number.isSafeInteger(amount) || amount < 1) throw Error('1 이상의 정수 금액을 입력하세요.');
    await config.fund(amount);
  } : null, '기부하기', '', canFund ? {slide: {label: '기부하기', done: '기부 중…'}} : {});
  config.renderedSnapshot = snapshot;
  config.actions = [...document.querySelectorAll('#modal [data-action]')].map(button => [button.dataset.action, state.actions.get(button.dataset.action)]).filter(([, action]) => typeof action === 'function');
  if (focused) document.querySelector('#modal [name=amount]')?.focus({ preventScroll: true });
}

function studentItemDetail(itemId, act) {
  const id = state.impersonatingStudentId || state.studentUser?.id;
  const data = state.impersonatingStudentId ? C.studentEconomySnapshot(db(), id) : state.studentSnapshot?.economy;
  const item = data?.items?.find(i => i.id === itemId && !i.isGroupBuy && i.teacherOnly !== true);
  if (!item) return toast('판매 중인 물품이 아닙니다.');
  const disabled = item.stock === 0 || data.balance < item.price;
  modal(item.name, `<div class="shop-item-detail"><p>${esc(item.description || '등록된 설명이 없습니다.')}</p><dl><dt>가격</dt><dd>${points(item.price)}</dd><dt>내 잔액</dt><dd>${points(data.balance)}</dd><dt>재고</dt><dd>${item.stock === null ? '무제한' : esc(item.stock) + '개'}</dd></dl></div>`, null, '저장', '', {footer: btn('취소', closeModal) + slideAction(disabled ? (item.stock === 0 ? '품절' : '잔액 부족') : `${points(item.price)}로 구매하기`, async () => { await act('buy', item.id, item.name); closeModal(); }, {done: '구매 중…', cls: 'slide-action-buy', attrs: disabled ? 'disabled' : ''})});
}

async function economyInlineAction(action, studentId, target, amount = 0) {
  if (economyInlineBusy) return;
  economyInlineBusy = true;
  try {
    const transactionId = await store.economyAction(action, studentId, target, amount, '', {teacherRefund: action === 'refund'});
    if (action === 'gift') selectedGiftStudentId = null;
    render();
    refreshEconomyManager(studentId);
    if (action === 'gift') showGiftUndo(transactionId, studentId);else toast(name(studentId) + (action==='refund'?` · 구매 ${pointUnit()}를 환불했습니다.`:' · 물품을 회수했습니다.'));
    return true;
  } catch (error) { toast(economyMessage(error)); return false; }
  finally { economyInlineBusy = false; }
}
async function economyReclaim(studentId,tx){
 const item=db().shop_items.find(i=>i.id===tx.itemId),limited=item&&item.stock!==null;
 modal('물건 회수 확인',`<p>${esc(name(studentId))} 학생의 <strong>${esc(tx.itemName)}</strong> 1개를 회수할까요?</p><p class="muted">${pointUnit()} 잔액은 변경하지 않습니다.</p>${limited?checkbox('상점 재고 1개 복구','restoreStock',true):''}`,async f=>{if(await economyInlineAction('reclaim',studentId,tx.id,limited&&f.has('restoreStock')?1:0)){const student=students().find(s=>s.id===studentId);if(student)economyGiftDialog(student);else closeModal();}},'회수');
}
function economyTeacherRefund(studentId,tx){
 modal('구매 물건 환불 확인',`<p>${esc(name(studentId))} 학생의 <strong>${esc(tx.itemName)}</strong> 1개를 환불할까요?</p><p>구매 금액 ${points(-tx.amount)}를 돌려주고, 수량 제한이 있는 상점 재고는 1개 복구합니다.</p>`,async()=>{if(await economyInlineAction('refund',studentId,tx.id)){const student=students().find(s=>s.id===studentId);if(student)economyGiftDialog(student);else closeModal();}},'환불');
}
function economyStudentManager(student) {
  const items=db().shop_items.filter(item=>!item.deletedAt&&!item.isGroupBuy),groups=new Map();
  for(const tx of C.studentHoldings(db(),student.id)){const item=db().shop_items.find(i=>i.id===tx.itemId),key=tx.type+':'+(tx.itemId||`${tx.itemCategory}:${tx.itemName}`);if(!groups.has(key))groups.set(key,{type:tx.type,name:item?.name||tx.itemName,category:item?.category||tx.itemCategory||'기타',transactions:[]});groups.get(key).transactions.push(tx);}
  const categories=(rows,card)=>{const grouped=new Map();for(const item of rows){const category=item.category||'기타';if(!grouped.has(category))grouped.set(category,[]);grouped.get(category).push(item);}return [...grouped].map(([category,list])=>`<div class="economy-managed-category"><h5>${esc(category)}</h5><div class="economy-managed-grid">${list.map(card).join('')}</div></div>`).join('');};
  return `<div class="economy-student-manager" data-student-id="${esc(student.id)}" aria-label="${esc(student.no)}번 ${esc(student.name)} 물건 관리"><section><h4>학생 보유함</h4>${['구매','선물'].map(type=>{const owned=[...groups.values()].filter(group=>group.type===type);return owned.length?`<div class="economy-owned-type" data-holding-type="${type}"><h5>${type==='구매'?'직접 구매':'선물 받음'}</h5>${categories(owned,group=>{const refundable=group.transactions.find(t=>!t.randomCoupon);return `<article class="economy-managed-item"><strong>${esc(group.name)}</strong><span class="economy-holding-count">× ${group.transactions.length}개</span><div class="row">${economyAction('reclaim',()=>economyReclaim(student.id,group.transactions[0]),'',`aria-label="${esc(group.name)} 회수"`)}${type==='구매'?(refundable?economyAction('refund',()=>economyTeacherRefund(student.id,refundable),'',`aria-label="${esc(group.name)} 환불"`):'<small class="economy-refund-locked">환불 불가</small>'):''}</div></article>`;})}</div>`:'';}).join('')||'<p>보유 물품이 없습니다.</p>'}</section><section><h4>상점 물품 목록</h4>${categories(items,item=>`<article class="economy-managed-item"><strong>${esc(item.name)}</strong>${teacherOnlyBadge(item)}<small>${item.stock===null?'무제한':item.stock+'개'}</small>${economyAction('gift',()=>economyInlineAction('gift',student.id,item.id),'',`aria-label="${esc(item.name)} 선물" ${item.stock===0?'disabled':''}`)}</article>`)||'<p>등록된 개인 물품이 없습니다.</p>'}</section></div>`;
}
function economyItemGiftGrid(item) {
  if (item.isGroupBuy || openGiftItemId !== item.id) return '';
  const selected = students().find(student => student.id === selectedGiftStudentId);
  return `<section class="economy-gift-grid-panel"><h4>선물할 학생을 선택하세요</h4><div class="economy-student-gift-grid">${students().map(student => btn(esc(student.no) + '. ' + esc(student.name), () => { selectedGiftStudentId = student.id; render(); }, selectedGiftStudentId === student.id ? 'is-selected' : '', `aria-label="${esc(student.no)}. ${esc(student.name)} 선택" aria-pressed="${selectedGiftStudentId === student.id}" ${item.stock === 0 ? 'disabled' : ''}`)).join('')}</div>${btn(selected ? '선택한 학생(' + esc(selected.no) + '. ' + esc(selected.name) + ')에게 선물' : '선물할 학생을 선택하세요', () => selected && economyInlineAction('gift', selected.id, item.id), 'primary economy-gift-confirm', !selected || item.stock === 0 ? 'disabled' : '')}</section>`;
}
function showGiftUndo(transactionId, studentId) {
  const scope = store.mode + ':' + store.classId + ':' + (store.user?.id || '');
  if (!transactionId) return toast('선물했습니다.');
  undoToast(name(studentId) + ' · 선물했습니다.', async () => {
    await store.economyAction('undo_gift', studentId, transactionId);
    render();
    refreshEconomyManager(studentId);
    toast('선물을 취소했습니다.');
  }, () => scope === store.mode + ':' + store.classId + ':' + (store.user?.id || '') && db()?.economy_tx.some(tx => tx.id === transactionId && tx.type === '선물' && tx.status === '보유'), '선물 취소');
}

const randomCouponDrafts = new Map();
const randomCouponScope = () => `${store.mode}:${store.classId}:${db()?.settings?.[0]?.academicYear}`;
registerReloadGuard(()=>!!randomCouponDrafts.get(randomCouponScope())?.dirty||!!randomCouponDrafts.get(randomCouponScope())?.busy);
function randomCouponDraft(data){
 const key=randomCouponScope(),saved=C.randomCouponConfig(data.settings[0]);let draft=randomCouponDrafts.get(key);
 if(!draft||!draft.dirty&&!draft.busy){draft={...saved,dirty:false,busy:false,error:''};randomCouponDrafts.set(key,draft);}return draft;
}
async function saveRandomCouponSettings(){
 const form=document.querySelector('#random-coupon-settings');if(!form||!form.reportValidity())return;
 const draft=randomCouponDraft(db());if(draft.busy)return;const f=new FormData(form),randomCoupon=C.validateRandomCouponConfig({pointUnit:C.pointUnit(db().settings[0]),enabled:f.has('enabled'),title:String(f.get('title')),price:Number(f.get('price')),openingMode:String(f.get('openingMode')||'box')});
 draft.dirty=true;draft.busy=true;draft.error='';render();
 try{await commit([up('settings',{...db().settings[0],randomCoupon})],'랜덤 쿠폰 설정을 저장했습니다.');draft.dirty=false;}
 catch(error){draft.error=economyMessage(error);}
 finally{draft.busy=false;render();}
}
document.addEventListener('input',event=>{
 if(!event.target.closest?.('#random-coupon-settings'))return;const draft=randomCouponDraft(db()),field=event.target;
 if(field.name==='enabled')draft.enabled=field.checked;else if(['title','price','openingMode'].includes(field.name))draft[field.name]=field.value;draft.dirty=true;
});
document.addEventListener('submit',event=>{if(event.target.id==='random-coupon-settings'){event.preventDefault();saveRandomCouponSettings().catch(error=>toast(economyMessage(error)));}});
function randomCouponTeacherSettings(data) {
 const config = randomCouponDraft(data), candidates = C.randomCouponCandidates(data.shop_items);
 const openingModes=`<fieldset class="random-coupon-mode"><legend>개봉 연출</legend><div class="choice-chips">${[['box','선물 상자'],['capsule','캡슐 뽑기']].map(([value,label])=>`<label class="choice-chip" for="coupon-mode-${value}"><input id="coupon-mode-${value}" type="radio" name="openingMode" value="${value}" ${config.openingMode===value?'checked':''} ${config.busy?'disabled':''}><span>${label}</span></label>`).join('')}</div></fieldset>`;
 return `<section class="random-coupon-settings" aria-label="랜덤 쿠폰 설정"><div class="toolbar"><h3>${icon('gift')} 랜덤 쿠폰</h3>${btn('설정 저장',saveRandomCouponSettings,'',config.busy?'disabled':'')}</div><form id="random-coupon-settings" data-pwa-managed aria-label="랜덤 쿠폰 설정">${switchField('랜덤 쿠폰 활성화','enabled',config.enabled,config.busy?'disabled':'')}${input('제목','title',config.title,'text',`required maxlength="80" ${config.busy?'disabled':''}`)}${input(`구매 가격 (${pointUnit()})`,'price',config.price,'number',`required min="0" max="1000000000" step="1" ${config.busy?'disabled':''}`)}${openingModes}</form>${config.error?`<p class="field-error" role="alert">${esc(config.error)}</p>`:''}<p class="muted">아래 물품에서 후보를 고르세요. 가격이 낮을수록 당첨 확률이 높아요. ${points(0)} 상품은 ${points(1)}로 계산하며, 지급 전용·공동구매·품절 상품은 제외해요.</p>${candidates.length?`<div class="table-wrap"><table class="random-coupon-odds"><thead><tr><th>후보 상품</th><th>상품 가격</th><th>예상 당첨 확률</th></tr></thead><tbody>${candidates.map(({item,probability})=>`<tr><td>${esc(item.name)}</td><td>${points(item.price)}</td><td>${(probability*100).toLocaleString('ko-KR',{maximumSignificantDigits:4})}%</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">선택한 유효 후보가 없습니다. 일반 상품의 ‘랜덤 쿠폰 후보에 포함’을 켜 주세요.</p>'}</section>`;
}
document.addEventListener('change',async event=>{
 const field=event.target.closest?.('[data-random-candidate]');if(!field)return;
 const item=db().shop_items.find(i=>i.id===field.dataset.randomCandidate&&!i.deletedAt&&!i.isGroupBuy);if(!item)return;if(item.teacherOnly===true){field.checked=false;return;}
 const before=item.randomCouponEligible===true,focused=field.matches(':focus-visible');field.disabled=true;
 try{await commit(C.shopItemEditOps(db(),{...item,randomCouponEligible:field.checked}));}
 catch(error){field.checked=before;toast(economyMessage(error));}
 finally{render();if(focused)document.querySelector(`[data-random-candidate="${CSS.escape(item.id)}"]`)?.focus({preventScroll:true});}
});
