import * as C from '../core.js';
import {render} from '../app.js';
import {store} from '../shared/state.js';
import {meetingView,meetingMessage} from '../components/meeting-view.js';
// section을 주면 학급회의 안의 '투표'·'회의록' 구역만 그린다(안쪽 탭 없이).
export function meetingsView(section=''){const data=store.mode==='cloud'?store.db.meeting:C.meetingSnapshot(store.db,null,true);return meetingView(data,async(action,payload,background=false)=>{try{await store.meetingAction(action,payload);if(!background||!document.querySelector('#modal[open]'))render();}catch(error){throw Error(meetingMessage(error));}},render,store.mode+':'+store.classId,section);}
