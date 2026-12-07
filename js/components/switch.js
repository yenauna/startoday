import {esc} from '../core.js';

export function switchField(label,name,checked=false,attrs='',cls='') {
 return `<label class="ui-switch ${esc(cls)}"><input type="checkbox" role="switch" ${name?`name="${esc(name)}"`:''} ${checked?'checked':''} ${attrs}><span class="switch-track" aria-hidden="true"></span><span class="switch-label">${esc(label)}</span></label>`;
}
