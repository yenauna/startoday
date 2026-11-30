export function auditControls(){
 const issues=[];
 for(const button of document.querySelectorAll('button')){
  const rect=button.getBoundingClientRect(),style=getComputedStyle(button);if(!rect.width||!rect.height||style.visibility==='hidden'||style.display==='none')continue;
  const circle=button.matches('.icon-button,.ui-icon-button,.economy-icon-button');
  if(circle){if(Math.abs(rect.width-rect.height)>1||style.borderRadius!=='50%')issues.push({type:'icon-shape',label:button.getAttribute('aria-label')||button.textContent.trim().slice(0,30),width:rect.width,height:rect.height,radius:style.borderRadius});}
  else if(!button.matches('.brand-home,.slot-main,.student-character-layers,.survey-board-chip,.tool-box,.tool-draw-card,.tool-roulette,.seat-card')&&style.borderRadius!=='10px')issues.push({type:'button-radius',label:button.textContent.trim().slice(0,30),radius:style.borderRadius});
 }
 return issues;
}
