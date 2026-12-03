// 임시 '디자인' 탭. 교사 화면 배경 시안 3안을 실제 학생 카드(완료 흰 유리 + 금빛 별빛,
// 미완료 분홍 유리)와 함께 보여 준다. 여기서 누르는 버튼은 state.designTheme만 바꾸며
// 기록·설정·저장 경로에는 손대지 않는다. 시안 검토가 끝나면 메뉴와 함께 지운다.
import {render} from '../app.js';
import {state} from '../shared/state.js';
import {btn} from '../shared/ui.js';
import {scoreStar} from '../core.js';

export const DESIGN_THEMES = [
  {
    id: 'clear',
    label: '1안',
    title: '맑은 하늘 · 블루 화이트',
    motion: '움직임 없음',
    note: '분홍·보라를 빼고 #F4F8FF 바탕에 하늘빛·흰색만 얹었습니다. 애니메이션 없이 잔잔하게 고정됩니다.'
  },
  {
    id: 'night',
    label: '2안',
    title: '로고 톤 밤하늘',
    motion: '잔별 반짝임',
    note: '로고(#182B49)와 같은 짙은 남색(#13233E~#1D3458)에 잔별이 은은하게 반짝입니다. 완료 카드의 금빛 별빛이 가장 잘 보입니다.'
  },
  {
    id: 'blue',
    label: '3안',
    title: '현재 느낌 파란 계열',
    motion: '천천히 흐름',
    note: '지금 배경의 빛무리 구조와 색 농도는 그대로 두고 라벤더·로즈·피치만 파랑·하늘·아이스블루·민트블루로 바꿔 20~26초에 걸쳐 천천히 흐릅니다.'
  }
];

// 2안의 잔별 위치. 무작위가 아니라 고정 배치라 다시 그려도 같은 하늘이 나온다.
const STARS = [
  [6, 12, 2, .8, '#FFF4C8'], [13, 27, 1.5, 1.6, '#FFFFFF'], [19, 8, 1.5, 2.4, '#FFFFFF'],
  [25, 18, 2.5, .4, '#F6C344'], [31, 33, 1.5, 1.1, '#FFFFFF'], [38, 11, 1.5, 2.0, '#FFF4C8'],
  [44, 24, 2, 2.8, '#FFFFFF'], [51, 7, 1.5, .6, '#FFFFFF'], [57, 30, 1.5, 1.4, '#FFF4C8'],
  [63, 16, 2.5, 2.2, '#F6C344'], [69, 36, 1.5, .3, '#FFFFFF'], [75, 10, 2, 1.8, '#FFFFFF'],
  [82, 25, 1.5, 2.6, '#FFF4C8'], [89, 14, 2, 1.0, '#FFFFFF'], [95, 31, 1.5, .7, '#FFFFFF'],
  [9, 44, 1.5, 2.1, '#FFFFFF'], [17, 58, 2, .5, '#FFF4C8'], [24, 47, 1.5, 1.3, '#FFFFFF'],
  [33, 62, 1.5, 2.7, '#FFFFFF'], [41, 51, 2.5, 1.7, '#F6C344'], [49, 66, 1.5, .9, '#FFFFFF'],
  [56, 45, 1.5, 2.3, '#FFF4C8'], [64, 60, 2, 1.2, '#FFFFFF'], [71, 50, 1.5, .2, '#FFFFFF'],
  [79, 64, 1.5, 2.5, '#FFF4C8'], [86, 46, 2, 1.5, '#FFFFFF'], [93, 58, 2.5, .4, '#F6C344'],
  [12, 76, 2, 2.0, '#FFFFFF'], [21, 88, 1.5, 1.1, '#FFF4C8'], [29, 72, 1.5, 2.8, '#FFFFFF'],
  [37, 86, 2, .6, '#FFFFFF'], [46, 78, 1.5, 1.9, '#FFF4C8'], [54, 91, 1.5, 2.2, '#FFFFFF'],
  [62, 74, 2.5, .8, '#F6C344'], [70, 88, 1.5, 1.4, '#FFFFFF'], [78, 77, 1.5, 2.6, '#FFFFFF'],
  [88, 90, 2, .3, '#FFF4C8'], [96, 79, 1.5, 1.7, '#FFFFFF']
];

const themeOf = () => DESIGN_THEMES.find(item => item.id === state.designTheme) || DESIGN_THEMES[0];

function sky(theme) {
  if (theme.id === 'night') {
    return `<div class="design-sky" data-theme="night" aria-hidden="true">${STARS.map(([left, top, size, delay, color]) => `<span class="design-star" style="left:${left}%;top:${top}%;--s:${size}px;--delay:${delay}s;--c:${color}"></span>`).join('')}</div>`;
  }
  if (theme.id === 'blue') {
    // 지금 파스텔 하늘의 빛무리 구조를 파랑 계열로 바꾼 층. 각 덩어리가 다른 주기로 표류한다.
    return `<div class="design-sky" data-theme="blue" aria-hidden="true"><span class="design-glow g1"></span><span class="design-glow g2"></span><span class="design-glow g3"></span><span class="design-glow g4"></span><span class="design-glow g5"></span><span class="design-glow g6"></span><span class="design-glow g7"></span><span class="design-glow g8"></span><span class="design-glow center"></span></div>`;
  }
  return '<div class="design-sky" data-theme="clear" aria-hidden="true"></div>';
}

function sampleCard({no, name, stars, tasks = [], status}) {
  const done = tasks.length === 0;
  return `<article class="student design-card${done ? '' : ' unfinished'}" data-student-id="design-${no}">
    <div class="student-head"><strong>${no}. ${name}</strong><span class="score"><span class="score-star">${scoreStar()}</span><strong class="score-total">${stars}</strong></span></div>
    ${done ? '' : `<div class="pending-tasks">${tasks.map(title => `<span class="task">${title}</span>`).join('')}</div>`}
    <p class="design-card-status">${status}</p>
  </article>`;
}

export function designView() {
  const theme = themeOf();
  const chip = item => btn(`${item.label} · ${item.title.split(' · ')[0]}`, () => {
    if (state.designTheme === item.id) return;
    state.designTheme = item.id;
    render();
  }, 'dp-chip', `data-design-theme="${item.id}" aria-pressed="${theme.id === item.id}"`);
  return `<section class="design-preview" data-design-theme="${theme.id}" aria-label="교사 화면 배경 시안">
    ${sky(theme)}
    <header class="dp-head">
      <h2 class="dp-title">배경 시안 3안</h2>
      <p class="dp-sub">교사 화면 전체 배경과 완료(흰 유리 + 금빛 별빛)·미완료(분홍 유리) 카드 대비를 직접 비교해 보세요. 위 버튼으로 바로 바뀝니다.</p>
    </header>
    <div class="dp-panel">
      <div class="dp-tabs" role="group" aria-label="배경 시안 선택">${DESIGN_THEMES.map(chip).join('')}</div>
      <p class="dp-note"><strong>${theme.label} · ${theme.title}</strong><span>${theme.motion}</span>${theme.note}</p>
    </div>
    <div class="design-board">
      <div class="design-mini-bar">
        <strong>12.03.(목) · 우리 반</strong>
        <span class="muted">완료 12 / 24</span>
        <span class="dp-legend"><i class="done"></i>완료 · 흰 유리 + 금빛 별빛</span>
        <span class="dp-legend"><i class="pending"></i>미완료 · 분홍 유리</span>
        <span class="dp-motion" data-motion="${theme.id}">${theme.motion}</span>
      </div>
      <div class="design-card-grid">
        ${sampleCard({no: 1, name: '가온', stars: 16, status: '✓ 모두 완료'})}
        ${sampleCard({no: 2, name: '나래', stars: 8, tasks: ['수학 100쪽', '글쓰기'], status: '남은 할 일 2개'})}
        ${sampleCard({no: 3, name: '다온', stars: 5, tasks: ['수학 100쪽'], status: '남은 할 일 1개'})}
        ${sampleCard({no: 4, name: '라온', stars: 17, status: '✓ 모두 완료'})}
        ${sampleCard({no: 5, name: '하람', stars: 12, status: '✓ 모두 완료'})}
        ${sampleCard({no: 6, name: '유진', stars: 11, tasks: ['국어 78쪽', '양치'], status: '남은 할 일 2개'})}
      </div>
    </div>
    <p class="dp-foot">임시 시안 화면입니다. 여기서 카드를 눌러도 학생 기록·설정·저장은 바뀌지 않습니다. 시안을 고르면 그 배경만 실제 화면에 반영합니다.</p>
  </section>`;
}
