import * as C from '../core.js';
import {btn, esc, input, toast, bindLater} from '../shared/ui.js';
import {modal, closeModal} from './modal.js';
import {icon} from './icons.js';
import {spring, SPRING, prefersReducedMotion} from '../shared/spring.js';
import {registerReloadGuard} from '../shared/pwa.js';
import {bookSpineAppearance,bookSpineColor,bookShelfMode} from '../shared/book-shelf.js';
import {bookPaletteCache} from '../shared/book-palettes.js';
export {bookSpineColor};

let shelfScope='', friendId=null, friendShelf=null, shelfLoading=false, friendsExpanded=false,shelfView='spine';
registerReloadGuard(()=>!document.querySelector('#modal[open] .book-registration[data-dirty="true"]'));
export function booksMessage(error) {
  if(['PGRST202','42883','42P01'].includes(error?.code))return '책방을 사용하려면 최신 데이터베이스 구성을 적용해 주세요.';
  const message=error?.message||'';
  return Object.entries({BOOK_TEXT_LENGTH:'줄거리 80~100자, 느낀점 120~140자를 공백 포함으로 맞춰 주세요.',BOOK_DUPLICATE:'이미 제출했거나 책장에 있는 책이에요.',BOOK_CONFLICT:'이미 처리되었거나 변경된 독서기록입니다. 새로 확인해 주세요.',BOOK_FORBIDDEN:'이 독서기록을 처리할 권한이 없습니다.',BOOK_AUTH_REQUIRED:'다시 로그인해 주세요.',BOOK_NOT_FOUND:'독서기록이나 학생을 찾을 수 없습니다.',BOOK_REJECTION_REASON:'거절 사유를 1~300자로 적어 주세요.',BOOK_INVALID:'책 제목·저자와 독서기록을 확인해 주세요.'}).find(([key])=>message.includes(key))?.[1]||message||'책방을 불러오지 못했어요.';
}
export function resetStudentBooks(){shelfScope='';friendId=null;friendShelf=null;shelfLoading=false;friendsExpanded=false;shelfView='spine';}
// 표지 이미지가 없으면 빈 아이콘 대신 책 제목·저자를 인쇄한 기본 표지를 보여 준다.
const cover = (b, printed = false) => C.bookThumbnail(b.thumbnail) ? `<img src="${esc(C.bookThumbnail(b.thumbnail))}" alt="${esc(b.title)} 표지" loading="lazy" referrerpolicy="no-referrer">` : `<span class="book-cover-fallback${printed ? ' is-printed' : ''}" aria-label="책 표지 없음">${icon('book')}${printed ? `<strong>${esc(b.title)}</strong><small>${esc(b.authors)}</small>` : ''}</span>`;
function shelfCover(book) {
  const thumbnail=C.bookThumbnail(book.thumbnail);
  return `<span class="book-cover-art" aria-hidden="true"><span class="book-cover-print">${icon('book')}<strong>${esc(book.title)}</strong><small>${esc(book.authors)}</small></span>${thumbnail?`<img data-shelf-cover src="${esc(thumbnail)}" alt="" width="120" height="180" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}</span>`;
}
// 표지를 읽을 수 없어도 책 정보와 대체 표지는 그대로 남는다.
document.addEventListener('error',event=>{if(event.target.matches?.('[data-shelf-cover]'))event.target.remove();},true);
function spineStyle(book) {
  const style=bookSpineAppearance(book,bookPaletteCache.get(book.thumbnail)||book.palette);
  return {style,css:`--book-spine-color:${style.color};--book-spine-secondary:${style.secondary};--book-spine-accent:${style.accent};--book-spine-ink:${style.ink};--book-title-columns:${style.columns};--book-height:${style.height}px;--book-width:${style.width}px`};
}
function shelfMarkup(shelf) {
  const books=shelf?.books||[];
  return `<ul class="book-shelf" data-shelf-view="${shelfView}" role="list" aria-label="승인된 책 ${books.length}권">${books.map(b=>{
    const {style,css}=spineStyle(b),spine=`<span class="book-spine-writing"><span class="book-spine-title">${esc(style.title)}</span><small class="book-spine-author">${esc(style.author)}</small></span>`;
    return `<li class="book-shelf-slot">${btn(shelfView==='spine'?spine:`${shelfCover(b)}<span class="book-cover-caption"><strong>${esc(b.title)}</strong><small>${esc(b.authors)}</small></span>`,()=>openBookViewer(b),shelfView==='spine'?'book-spine':'book-cover-book',`style="${css}" aria-label="${esc(b.title)} · ${esc(b.authors)} 읽기" title="${esc(b.title+' · '+b.authors)}" data-book-id="${esc(b.id)}"`)}</li>`;
  }).join('')||'<li class="book-shelf-empty"><p class="student-empty">선생님이 승인한 책이 여기에 꽂혀요.</p></li>'}</ul>`;
}
export function studentBooksView(data,act,search,scope,redraw,loadPalettes=null) {
  if(shelfScope!==scope){resetStudentBooks();shelfScope=scope;try{shelfView=bookShelfMode(localStorage.getItem('startoday-books-view:'+scope));}catch{}}
  if(!data)return `<section class="student-card student-books-card"><h2 class="student-card-title">${icon('book')}<span>책방</span></h2><p>책방을 준비하고 있어요. 잠시 뒤 새로고침해 주세요.</p></section>`;
  if(friendId&&!data.roster.some(s=>s.id===friendId)){friendId=null;friendShelf=null;}
  const ownId=data.shelf.student.id,selectedId=friendId||ownId;
  if(selectedId===ownId)friendShelf=null;
  const selected=data.roster.find(s=>s.id===selectedId),shelf=selectedId===ownId?data.shelf:friendShelf;
  if(shelfView==='spine'&&shelf?.books?.length&&loadPalettes)queueMicrotask(()=>{
    const root=document.querySelector('.student-books-card .book-shelf[data-shelf-view="spine"]');
    if(!root||shelfScope!==scope)return;
    bookPaletteCache.load(shelf.books,loadPalettes,()=>{
      if(!root.isConnected||shelfScope!==scope)return;
      for(const book of shelf.books){const spine=root.querySelector(`[data-book-id="${CSS.escape(book.id)}"]`);if(spine)spine.style.cssText=spineStyle(book).css;}
    });
  });
  const selectShelf=async id=>{
    if(shelfLoading)return;shelfLoading=true;friendsExpanded=true;
    try{if(id===ownId){friendId=null;friendShelf=null;}else{const next=await act('list',{targetId:id});if(shelfScope!==scope)return;friendId=id;friendShelf=next.shelf;}redraw();}
    finally{shelfLoading=false;}
  };
  const changeView=mode=>{shelfView=bookShelfMode(mode);try{localStorage.setItem('startoday-books-view:'+scope,shelfView);}catch{}redraw();document.querySelector(`[data-book-view="${shelfView}"]`)?.focus({preventScroll:true});};
  const pending=data.mine.filter(b=>b.status!=='approved');
  const viewToggle=`<div class="book-view-toggle" role="group" aria-label="책장 보기 방식">${[['spine','책등 보기'],['cover','표지 보기']].map(([mode,label])=>btn(label,()=>changeView(mode),'choice-chip',`aria-pressed="${shelfView===mode}" data-book-view="${mode}"`)).join('')}</div>`;
  return `<section class="student-card student-books-card"><div class="book-section-head"><h2 class="student-card-title">${icon('book')}<span>책방</span></h2>${btn('책 등록',()=>openBookRegistration(act,search),'primary','data-book-register')}</div><div class="book-shelf-heading"><strong>${selectedId===ownId?'내 책장':esc(selected?.name||'친구')+'의 책장'}</strong><small>승인 ${selected?.approvedCount||0}권 · 독서 칭호 15·30·45권</small>${viewToggle}</div>${shelfMarkup(shelf)}<details id="student-book-friends" class="book-friends" ${friendsExpanded?'open':''}><summary>친구 책장 구경</summary><div class="book-student-choices" role="group" aria-label="책장을 볼 학생">${data.roster.map(s=>btn(`${s.id===ownId?'내 책장':esc(s.no+'. '+s.name)} <small>${s.approvedCount}권</small>`,()=>selectShelf(s.id),'choice-chip student-choice-chip',`aria-pressed="${selectedId===s.id}" data-book-student="${esc(s.id)}"`)).join('')}</div></details>${pending.length?`<details class="book-pending"><summary>내 제출 내역 · 대기 ${pending.filter(b=>b.status==='pending').length}권</summary><div class="book-pending-list">${pending.map(b=>`<article><div><strong>${esc(b.title)}</strong><small>${b.status==='pending'?'승인 대기':'다시 살펴보기'}</small></div>${b.reviewReason?`<p>${esc(b.reviewReason)}</p>`:''}${btn('내 기록 보기',()=>openBookViewer(b))}</article>`).join('')}</div></details>`:''}</section>${bindLater('student-book-friends','toggle',e=>{friendsExpanded=e.target.open;})}`;
}
export function openBookViewer(book) {
  const el=modal(book.title,`<div class="reading-book"><section class="reading-book-page book-metadata">${cover(book,true)}<h3>${esc(book.title)}</h3><p>${esc(book.authors)}</p>${book.publisher?`<small>${esc(book.publisher)}</small>`:''}</section><section class="reading-book-page book-writing"><h3>줄거리 요약</h3><p>${esc(book.summary)}</p><h3>느낀점</h3><p>${esc(book.reflection)}</p><small>${book.status==='approved'?'승인일 '+esc(C.formatDate(book.reviewedAt?.slice(0,10))):book.status==='rejected'?'선생님과 함께 다시 살펴보세요.':'선생님의 승인을 기다리고 있어요.'}</small></section></div>`);
  el.dataset.bookViewer='true';
  const bookEl=el.querySelector('.reading-book');
  if(!prefersReducedMotion()){const motion=spring({from:0,to:1,...SPRING.popover,onFrame:x=>{if(bookEl.isConnected){bookEl.style.setProperty('--book-open',String(x));}else motion.cancel();}});el.addEventListener('close',()=>motion.cancel(),{once:true});}
}
export function openBookRegistration(act, search) {
  let selected={},searchPage=1,searchQuery='',searchBusy=false,searchEpoch=0;
  const id=C.uid();
  const el=modal('책 등록',`<div class="book-registration"><p class="muted">책을 고르고 내 생각을 적어요. 책마다 별·포인트 보상은 없어요.</p><search class="book-search"><label for="book-query">책 검색</label><div class="book-search-controls"><input id="book-query" type="search" placeholder="책 제목 또는 저자" maxlength="100" autocomplete="off">${btn('검색',()=>findBooks())}</div><p id="book-search-status" role="status"></p><div id="book-search-results" class="book-search-results"></div></search><p class="muted">검색이 안 되면 아래 제목과 저자를 직접 적어도 돼요.</p><div class="book-manual-fields">${input('책 제목','title','','text','required maxlength="200"')}${input('저자','authors','','text','required maxlength="300"')}${input('출판사(선택)','publisher','','text','maxlength="200"')}</div><p class="book-comic-warning" hidden>만화·코믹·웹툰 관련 표현이 있는 책이에요. 선생님이 내용을 확인해요.</p>${Object.entries(C.BOOK_TEXT_LIMITS).map(([key,[min,max]])=>`<label class="book-writing-field" for="book-${key}"><span>${key==='summary'?'줄거리 요약':'느낀점'}</span><small id="book-${key}-hint">공백 포함 ${min}~${max}자</small><textarea id="book-${key}" name="${key}" rows="4" required aria-describedby="book-${key}-hint book-${key}-count"></textarea><output id="book-${key}-count" for="book-${key}">0 / ${max}자</output></label>`).join('')}<p class="muted">승인되면 친구들도 이 독서기록을 읽을 수 있어요.</p></div>`,async f=>{
    await act('submit',{...selected,id,title:f.get('title'),authors:f.get('authors'),publisher:f.get('publisher'),summary:f.get('summary'),reflection:f.get('reflection')});closeModal();toast('선생님께 독서기록을 보냈어요.');
  },'승인 요청');
  const form=el.querySelector('form'),registration=el.querySelector('.book-registration'),status=el.querySelector('#book-search-status'),results=el.querySelector('#book-search-results');
  const update=()=>{
    let valid=true;
    for(const [key,[min,max]] of Object.entries(C.BOOK_TEXT_LIMITS)){
      const field=form.elements[key],n=C.bookTextLength(field.value),ok=n>=min&&n<=max&&!!field.value.trim();
      field.setCustomValidity(ok?'':`공백 포함 ${min}~${max}자로 적어 주세요.`);
      const count=el.querySelector(`#book-${key}-count`);count.textContent=`${n} / ${max}자`;count.dataset.valid=String(ok);valid&&=ok;
    }
    valid&&=!!form.elements.title.value.trim()&&!!form.elements.authors.value.trim();
    el.querySelector('[type=submit]').disabled=!valid;
    el.querySelector('.book-comic-warning').hidden=!C.bookComicWarning({...selected,title:form.elements.title.value});
  };
  const choose=b=>{selected={...b};delete selected.palette;for(const key of ['title','authors','publisher'])form.elements[key].value=b[key]||'';registration.dataset.dirty='true';results.replaceChildren();status.textContent='책을 골랐어요. 아래에 내 생각을 적어 주세요.';update();form.elements.summary.focus();};
  async function findBooks(nextPage=1){
    if(searchBusy)return;const query=el.querySelector('#book-query').value.trim();if(!query){status.textContent='책 제목이나 저자를 적어 주세요.';return;}
    const epoch=++searchEpoch;searchBusy=true;status.textContent='책을 찾고 있어요…';results.replaceChildren();
    try{
      const data=await search(query,nextPage);
      if(!el.open||!registration.isConnected||epoch!==searchEpoch)return;
      bookPaletteCache.put(data.books);
      searchQuery=query;searchPage=nextPage;
      status.textContent=data.books.length?`${data.books.length}권을 찾았어요.`:'검색 결과가 없어요. 제목과 저자를 직접 적어 주세요.';
      results.innerHTML=data.books.map((b,index)=>`<button type="button" class="book-search-result" data-book-result="${index}">${cover(b)}<span><strong>${esc(b.title)}</strong><small>${esc(b.authors)}${b.comicWarning?' · 만화 관련 표현 확인':''}</small></span></button>`).join('')+(data.hasMore?'<button type="button" data-book-more>다음 검색 결과</button>':'');
      for(const button of results.querySelectorAll('[data-book-result]'))button.onclick=()=>choose(data.books[Number(button.dataset.bookResult)]);
      results.querySelector('[data-book-more]')?.addEventListener('click',()=>findBooks(searchPage+1));
    }catch{if(registration.isConnected)status.textContent='지금은 검색을 연결할 수 없어요. 제목과 저자를 직접 적어 주세요.';}
    finally{searchBusy=false;}
  }
  form.addEventListener('input',e=>{if(e.target.id!=='book-query')registration.dataset.dirty='true';update();});
  el.querySelector('#book-query').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();findBooks(searchQuery===e.target.value.trim()?searchPage:1);}});
  update();
}
