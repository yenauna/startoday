import { $, btn, esc, toast } from '../shared/ui.js';
import { slideAction } from '../shared/slide-action.js';
import { holdConfirm } from '../shared/hold-confirm.js';
export function closeModal() {
  $('#modal').close();
  $('#modal').innerHTML = '';
}

/**
 * 모달 상자는 머리(고정) - 본문(스크롤) - 하단 줄(고정) 세 칸으로 나눈다.
 * 하단 줄은 본문 스크롤 영역 밖에 두어 어떤 창에서도 마지막 입력 칸을 덮지 않는다.
 * - onSubmit: 있으면 `#modal-form`(또는 options.formId) 폼이 본문과 하단 줄을 감싸고 취소·저장 버튼이 붙는다.
 * - options.footer: 저장 없이 버튼만 하단에 고정할 때 쓴다(예: 기록 쓰기, 가져오기).
 * - options.formId: 이미 폼을 쓰는 창의 폼 id를 그대로 감싸 하단 줄을 폼 안에 둔다.
 * - options.slide: {label, done} 확정 버튼을 '밀어서 확정' 손잡이로 바꾼다(포인트를 쓰는 창).
 * - options.hold: {label, done} 확정 버튼을 '길게 눌러 확정' 버튼으로 바꾼다(되돌릴 수 없는 초기화).
 */
export function modal(title, body, onSubmit = null, save = '저장', footerStart = '', options = {}) {
  const el = $('#modal');
  const confirm = options.slide
    ? slideAction(options.slide.label || save, () => document.getElementById(options.formId || 'modal-form')?.requestSubmit(), {done: options.slide.done, cls: 'slide-action-confirm'})
    : options.hold
      ? holdConfirm(options.hold.label || save, () => document.getElementById(options.formId || 'modal-form')?.requestSubmit(), {done: options.hold.done, cls: 'hold-confirm-danger'})
      : `<button class="primary" type="submit">${save}</button>`;
  const footHtml = onSubmit
    ? `${footerStart ? `<div class="dialog-foot-start">${footerStart}</div>` : ''}${btn('취소', options.onCancel || closeModal)}${confirm}`
    : options.footer || '';
  const content = `<div class="dialog-body">${body}</div>${footHtml ? `<div class="dialog-foot">${footHtml}</div>` : ''}`;
  const formId = options.formId || (onSubmit ? 'modal-form' : '');
  const titleAction = options.titleAction || '';
  el.innerHTML = `<div class="dialog-head"><h2><span class="dialog-head-title">${esc(title)}</span>${titleAction}</h2>${btn('닫기', closeModal)}</div>${formId ? `<form id="${formId}" class="dialog-form">${content}</form>` : content}`;
  if (!el.open) el.showModal();
  if (onSubmit) {
    const form = document.getElementById(formId);
    form.onsubmit = async e => {
      e.preventDefault();
      const f = e.currentTarget;
      if (!f.reportValidity()) return;
      const data = new FormData(f);
      const submit = f.querySelector('[type=submit],[data-slide-action],[data-hold-confirm]');
      if (submit) submit.setAttribute('aria-disabled', 'true');
      if (submit?.tagName === 'BUTTON') submit.disabled = true;
      try {
        await onSubmit(data, f);
      } catch (err) {
        toast(err.message);
      } finally {
        if (submit?.isConnected) {
          submit.removeAttribute('aria-disabled');
          if (submit.tagName === 'BUTTON') submit.disabled = false;
        }
      }
    };
  }
  return el;
}
