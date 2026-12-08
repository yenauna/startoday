import * as C from '../core.js';
import {db} from '../shared/data.js';
import {store} from '../shared/state.js';
import {render} from '../app.js';
import {btn,esc,input,toast} from '../shared/ui.js';
import {modal,closeModal} from './modal.js';
import {booksMessage,openBookViewer} from './books-view.js';
import {reviewInbox,refreshReviewInbox} from './review-inbox.js';
import {matchesReviewSearch,nextReviewId,selectedReviewId} from '../shared/review-queue.js';

let status='pending',query='',selectedId=null,scope='',busy=false;
const statuses=[['pending','승인 대기'],['approved','승인'],['rejected','거절']];
function bookRows(){
  const database=db();
  return (database.book_logs||[])
    .filter(b=>!b.deletedAt&&b.status===status&&(status!=='pending'||database.students.some(s=>s.id===b.studentId&&!s.deletedAt)))
    .sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))||a.id.localeCompare(b.id))
    .filter(b=>{const s=database.students.find(s=>s.id===b.studentId);return matchesReviewSearch(`${s?.no} ${s?.name} ${b.title} ${b.authors}`,query);});
}
function studentName(book){
  const student=db().students.find(s=>s.id===book.studentId);
  return student?`${student.no}. ${student.name}`:'전출 학생';
}
async function review(action,book,reason='') {
  if(busy)throw Error('처리 중입니다. 잠시 후 다시 시도해 주세요.');
  busy=true;
  const next=nextReviewId(bookRows(),book.id);
  try{
    await store.booksAction(action,{id:book.id,version:book.version,reason});
    selectedId=next;
    refreshReviewInbox('books',render,true);
    toast(action==='approve'?'책장에 책을 꽂았어요.':'학생에게 다시 살펴볼 내용을 보냈어요.');
  }catch(error){throw Error(booksMessage(error));}
  finally{busy=false;}
}
function reject(book){
  modal('독서기록 다시 살펴보기',`<p>${esc(book.title)}</p><div class="row book-reject-presets">${['만화책은 책장에 등록할 수 없어요.','줄거리와 느낀점을 다시 살펴봐 주세요.','책 정보를 확인해 주세요.'].map(text=>btn(esc(text),()=>{document.querySelector('#modal [name=reason]').value=text;})).join('')}</div>${input('사유','reason','','text','required maxlength="300" placeholder="다시 살펴볼 내용을 알려 주세요"')}`,async f=>{await review('reject',book,f.get('reason'));closeModal();},'거절');
}
function bookDetail(book){
  const thumbnail=C.bookThumbnail(book.thumbnail);
  return `<article class="panel book-review-card" data-book-review-id="${esc(book.id)}">
    <header>${thumbnail?`<img src="${esc(thumbnail)}" alt="${esc(book.title)} 표지" loading="lazy" referrerpolicy="no-referrer">`:''}<div><small>${esc(studentName(book))} · ${esc(C.formatDate(String(book.createdAt).slice(0,10)))}</small><h3>${esc(book.title)}</h3><p>${esc(book.authors)}${book.publisher?' · '+esc(book.publisher):''}</p></div></header>
    ${book.comicWarning?'<p class="book-comic-warning">만화 관련 표현이 있어요. 책 내용을 확인해 주세요.</p>':''}
    <h4>줄거리 요약</h4><p class="book-review-writing">${esc(book.summary)}</p>
    <h4>느낀점</h4><p class="book-review-writing">${esc(book.reflection)}</p>
    ${book.reviewReason?`<p>사유: ${esc(book.reviewReason)}</p>`:''}
    <div class="row">${book.status==='pending'
      ?btn('승인',()=>review('approve',book),'primary')+btn('거절',()=>reject(book))
      :btn('기록 보기',()=>openBookViewer(book))}</div>
  </article>`;
}
export function teacherBooksView(){
  const currentScope=`${store.mode}:${store.classId}:${db().settings?.[0]?.academicYear}`;
  if(scope!==currentScope){scope=currentScope;status='pending';query='';selectedId=null;}
  const rows=bookRows();
  selectedId=selectedReviewId(rows,selectedId);
  const filters=`<div class="row" role="group" aria-label="독서기록 상태">${statuses.map(([key,label])=>btn(label,()=>{status=key;refreshReviewInbox('books',render);},'schedule-filter '+(key===status?'is-on':'is-off'),`aria-pressed="${key===status}" data-book-status="${key}" data-review-filter="${key}"`)).join('')}</div>`;
  return `<section class="books-teacher"><div class="toolbar"><div><h2>책방 관리</h2><small>한 권씩 승인해 책장을 채워요. 15·30·45권 달성 때만 일반 칭찬 기록이 한 번씩 남습니다.</small></div></div>${reviewInbox({
    key:'books',label:'독서기록',filters,query,searchLabel:'학생·책 검색',rows,selectedId,
    onSelect:id=>{selectedId=id;},
    onSearch:value=>{query=value;refreshReviewInbox('books',render);},
    rowInfo:book=>({student:studentName(book),title:book.title,status:statuses.find(([key])=>key===book.status)?.[1]||book.status,meta:`${book.authors} · ${C.formatDate(String(book.createdAt).slice(0,10))}`}),
    detail:bookDetail,emptyText:'이 상태의 독서기록이 없습니다.'
  })}</section>`;
}
