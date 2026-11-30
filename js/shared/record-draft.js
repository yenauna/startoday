import * as C from '../core.js';
import {state} from './state.js';
export function newRecord(r) {
  return {
    id: C.uid(),
    date: r.date || state.date,
    period: '',
    studentIds: [],
    kind: '관찰',
    extraType: null,
    incidentId: null,
    notified: false,
    printIncluded: r.kind !== '추가기록',
    text: '',
    action: '',
    autoRef: null,
    updatedAt: C.now(),
    ...r,
    createdAt: r.createdAt || C.now(),
    areas: C.recordAreas(r),
    ...(r.area !== undefined ? {
      area: C.areaName(r.area)
    } : {})
  };
}
