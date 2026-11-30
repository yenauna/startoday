const symbolLabels={'‹':'이전','›':'다음','«':'처음','»':'마지막','×':'닫기','✕':'닫기','✖':'닫기','✎':'수정','↻':'새로고침','⟳':'새로고침','⋯':'더 보기','…':'더 보기','+':'추가','−':'줄이기','👁':'비밀번호 보기','👁️':'비밀번호 보기','👕':'옷장','👗':'옷장','⛶':'크게 보기','—':'접기','↺':'되돌리기'};
export function symbolControlLabel(text){const key=String(text).trim();return Object.hasOwn(symbolLabels,key)?symbolLabels[key]:'';}
export function decorateControls(root){
 if(!root)return;
 const buttons=[...(root.matches?.('button')?[root]:[]),...(root.querySelectorAll?.('button')||[])];
 for(const button of buttons){
  if(button.matches('.student-character-layers,.tool-draw-card,.tool-mystery-box,.tool-roulette,.survey-board-chip'))continue;
  const text=button.textContent.trim(),label=symbolControlLabel(text);
  if(label||(!text&&button.querySelector('svg'))||(/^[^\p{L}\p{N}]+$/u.test(text)&&(button.hasAttribute('aria-label')||button.hasAttribute('title')))){
   if(!button.classList.contains('ui-icon-button')){button.classList.add('ui-icon-button');button.dataset.controlAutoIcon='true';}
   const accessible=button.getAttribute('aria-label')||button.getAttribute('title')||label;
   if(accessible){if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',accessible);if(!button.hasAttribute('title'))button.setAttribute('title',accessible);}
  }else if(button.dataset.controlAutoIcon){button.classList.remove('ui-icon-button');delete button.dataset.controlAutoIcon;}
 }
}
export function observeControls(){
 decorateControls(document);
 const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')decorateControls(record.target.parentElement?.closest('button')||record.target.parentElement);else{decorateControls(record.target.closest?.('button'));for(const node of record.addedNodes)if(node.nodeType===1)decorateControls(node);}}});
 observer.observe(document.body,{childList:true,subtree:true,characterData:true});
 return observer;
}
