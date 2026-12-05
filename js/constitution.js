// 본문은 설정 JSON에 보관하고, 학생에게는 이 공개 자료만 전달한다.
export const DEFAULT_CLASS_CONSTITUTION = `제1편 헌법
제1장 총강
제1조 우리 반은 모두의 의견을 존중하는 민주 학급이다. 학급의 주권은 우리 반 구성원에게 있으며, 모든 권한은 구성원에게서 나온다.
제2조 우리 반 학생과 선생님은 우리 반의 국민이다. 누구나 서로의 존엄과 권리를 존중한다.

제2장 권리와 의무
제3조 모든 구성원은 인간답게 살아갈 권리를 가진다.
제4조 우리 반은 다음의 5대 기본권을 보장한다.
① 평등권: 성별, 외모, 성적, 생각의 차이로 차별받지 않는다.
② 자유권: 다른 사람의 권리를 해치지 않는 범위에서 생각하고 말하며 행동할 수 있다.
③ 참정권: 학급의 중요한 일에 참여하며, 투표는 1인 1표로 한다.
④ 청구권: 부당한 일을 겪었을 때 설명과 도움, 개선을 요청할 수 있다.
⑤ 사회권: 안전하게 배우고 생활하며 필요한 도움을 받을 수 있다.
제5조 국민은 다른 사람의 권리를 지키고, 배움에 참여하며, 함께 정한 약속과 자신의 역할을 성실히 지킬 의무가 있다.

제3장 국회·정부
제6조 누구나 학급회의에서 법을 만들거나 고칠 의견을 낼 수 있다. 법 개정은 충분히 이야기한 뒤 출석한 구성원 1/2 이상의 동의로 결정한다.
제7조 선생님은 모두의 안전과 배움을 지원하고, 회장단은 구성원의 의견을 모아 회의를 진행하며 정한 일을 함께 실천한다.

제2편 생활 법률
도로교통법
제1조 복도와 계단에서는 우측으로 걷고, 차례를 지켜 줄을 선다. 교실 안에서는 실내화를 바르게 신는다.

교육법
제2조 연필과 샤프를 사용할 수 있으며, 학용품을 안전하게 사용한다.
제3조 8:55까지 등교하여 수업을 준비한다. 쉬는 시간에는 다음 수업 준비와 휴식을 하고, 수업 시간에는 바른 자세로 듣고 참여한다.

형사·환경보호법
제4조 서로 예의를 지키며 비속어, 놀림, 상처 주는 말을 하지 않는다.
제5조 위험한 물건을 가져오거나 함부로 사용하지 않는다. 허락 없이 엘리베이터를 이용하지 않는다. 등교하면 핸드폰을 끈다.
제6조 선생님에게 할 말이 있으면 선생님 자리 앞으로 와서 차례를 기다린다.
제7조 쓰레기는 분리배출하고, 급식 예절을 지키며, 하교하기 전에 자신의 자리와 함께 쓰는 공간을 정리한다.

제3편 규칙을 어겼을 때
1단계 · 그 자리에서 다시 해보기
잘못한 행동을 멈추고, 그 자리에서 약속에 맞는 행동을 다시 해본다. 필요한 경우 상대에게 사과하고 원래대로 돌려놓는다.

2단계 · 조언 기록
같은 상황이 이어지거나 추가 확인이 필요하면 경중을 나누지 않고 ‘조언’ 기록으로 통일한다. 일반 조언의 포인트 반영은 잔액 0포인트를 하한으로 한다. 서로를 벌주기보다 다시 실천할 방법을 찾는다.`;
export const CONSTITUTION_MAX_LENGTH = 30000;
export function validateClassConstitution(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > CONSTITUTION_MAX_LENGTH) throw Error('학급 헌법은 1~30,000자로 입력하세요.');
  return text.replace(/\r\n?/g, '\n').trim();
}
export function classConstitution(settings = {}) {
  return typeof settings.classConstitution === 'string' && settings.classConstitution.trim() ? settings.classConstitution : DEFAULT_CLASS_CONSTITUTION;
}
export function constitutionSections(text) {
  const pages = [];
  for (const line of String(text || DEFAULT_CLASS_CONSTITUTION).split(/\r?\n/)) {
    if (/^제\s*\d+\s*편\s*/.test(line.trim())) pages.push({title: line.trim(), body: ''});
    else { if (!pages.length) pages.push({title: '우리 반 학급 헌법', body: ''}); pages[pages.length - 1].body += line + '\n'; }
  }
  return pages.map(page => ({...page, body: page.body.trim()}));
}

// 학생 책자는 장·소제목과 읽을 분량으로 나누며, 교사의 원문은 바꾸지 않는다.
export function constitutionPages(text) {
  const pages = []; let part = '', title = '우리 반 학급 헌법', blocks = [], size = 0, headingNeedsPage = false;
  const flush = () => { if (blocks.length) pages.push({part, title, blocks, body: blocks.map(b => b.text).join('\n')}); blocks = []; size = 0; };
  const lines = String(text || DEFAULT_CLASS_CONSTITUTION).replace(/\r\n?/g, '\n').split('\n');
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim(); if (!line) continue;
    if (/^제\s*\d+\s*편/.test(line)) { flush(); if (headingNeedsPage) pages.push({part,title,blocks:[],body:''}); part = line; title = line; headingNeedsPage = true; continue; }
    const chapter = /^제\s*\d+\s*장/.test(line);
    const subtitle = /^(?:도로교통법|교육법|형사·환경보호법|[12]단계\s*[·:：])/.test(line);
    const following = lines[index + 1]?.trim() || '';
    const shortHeading = line.length <= 24 && (!index || !lines[index - 1].trim()) && (following.length > 24 || /^제\s*\d+\s*조/.test(following)) && !/[.!?。]$/.test(line) && !/^(?:제\s*\d+\s*조|[①-⑳]|[0-9]+[.)])/.test(line);
    if (chapter || subtitle || shortHeading) { flush(); if (headingNeedsPage && title !== part) pages.push({part,title,blocks:[],body:''}); title = line; headingNeedsPage = true; continue; }
    // 긴 단락도 유니코드 글자 단위로 나눠 누락·잘림을 막는다.
    headingNeedsPage = false;
    const chars = Array.from(line);
    while (chars.length) {
      let limit = Math.min(260, chars.length);
      if (chars.length > limit) {
        let sentence = -1, space = -1;
        for (let i = 130; i < limit; i++) { if (/[.!?。]/.test(chars[i])) sentence = i + 1; if (/\s/.test(chars[i])) space = i + 1; }
        limit = sentence > 0 ? sentence : space > 0 ? space : limit;
      }
      const fragment = chars.splice(0, limit).join('');
      if (blocks.length && size + fragment.length > 300) flush();
      blocks.push({type: /^제\s*\d+\s*조/.test(fragment) ? 'article' : /^[①-⑳]/.test(fragment) ? 'clause' : 'paragraph', text: fragment}); size += fragment.length;
    }
  }
  flush(); if (headingNeedsPage) pages.push({part,title,blocks:[],body:''});
  // 제목만 적은 짧은 헌법도 읽을 수 있다.
  return pages.length ? pages : [{part, title, blocks: [], body: ''}];
}
