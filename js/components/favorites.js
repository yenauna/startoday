import {favoriteOps,teacherFavorites} from '../shared/teacher-favorites.js';
import {db,commit} from '../shared/data.js';
import {store} from '../shared/state.js';
import {modal} from './modal.js';
import {btn,esc,input,bindLater,toast} from '../shared/ui.js';
export function favoritesDialog(){
 if(store.archiveYear)throw Error('이전 학년도는 읽기 전용입니다.');
 let draft={id:'',name:'',url:''},deleting='';
 const draw=()=>{
  modal('즐겨찾기',`<div class="favorite-list">${teacherFavorites(db()).map(row=>`<article class="favorite-row"><a href="${esc(row.url)}" target="_blank" rel="noopener noreferrer" title="새 탭에서 열기"><strong>${esc(row.name)}</strong><small>${esc(new URL(row.url).hostname)}</small></a><div class="row">${deleting===row.id?`${btn('삭제 확인',async()=>{await commit(current=>favoriteOps(current,'delete',row));if(draft.id===row.id)draft={id:'',name:'',url:''};deleting='';draw();},'danger')}${btn('취소',()=>{deleting='';draw();})}`:`${btn('수정',()=>{draft={...row};deleting='';draw();})}${btn('삭제',()=>{deleting=row.id;draw();},'danger')}`}</div></article>`).join('')||'<p class="muted">자주 쓰는 웹사이트를 추가해 보세요.</p>'}</div><section class="favorite-editor"><h3>${draft.id?'즐겨찾기 수정':'즐겨찾기 추가'}</h3>${input('이름','name',draft.name,'text','id="favorite-name" required maxlength="80" placeholder="웹사이트 이름"')}${input('URL','url',draft.url,'text','id="favorite-url" required maxlength="2048" inputmode="url" placeholder="https://example.org"')}${draft.id?btn('새로 추가',()=>{draft={id:'',name:'',url:''};draw();}):''}</section>${bindLater('favorite-name','input',e=>draft.name=e.target.value)}${bindLater('favorite-url','input',e=>draft.url=e.target.value)}`,async f=>{await commit(current=>favoriteOps(current,'save',{...draft,name:f.get('name'),url:f.get('url')}));draft={id:'',name:'',url:''};draw();toast('즐겨찾기를 저장했습니다.');},draft.id?'변경 저장':'추가');
 };
 draw();
}
