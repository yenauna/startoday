import {resourceOps} from './resources.js';
import {waitForRuntime} from './shared/runtime-ready.js';
import {booksOps} from './books.js';
import {jobsOps} from './jobs.js';
import {meetingOps} from './meetings.js';
import {praiseOps,praiseReviewOps} from './praise.js';
import {songOps,songReviewOps} from './songs.js';
import {financeOrderOps,financeSettleOps,validSymbol} from './finance.js';
import { surveySubmitOps, TABLES, normalizeDB, initialDB, applyOps, uid, now, assignmentPolicyOps, areaMigrationOps, mergeRewardTitles, demoDB, DEMO_INITIAL_PASSWORD, DEMO_SEED_VERSION, shopRandomCouponOps, shopBuyOps, shopRefundOps, shopUseOps, teacherGiftOps, teacherBalanceAdjustOps, shopFundGroupBuyOps, shopUseGroupBuyOps, teacherReclaimOps, teacherUndoGiftOps, resetClassOps, allTables, RESET_KEEP_TABLES } from './core.js';
export class Store {
  async submitLocalSurvey(studentId,surveyId,placements){
    if(!['demo','local'].includes(this.mode))throw Error('로컬 모드가 아닙니다.');
    return this.commit(()=>{const saved=JSON.parse(localStorage.getItem('startoday-demo-v1')||'null');if(saved)this.db=normalizeDB(saved);return surveySubmitOps(this.db,studentId,surveyId,placements);});
  }
  constructor() {
    this.db = null;
    this.client = null;
    this.user = null;
    this.classId = null;
    this.revision = 0;
    this.mode = 'none';
    this.busy = false;
    this.partial=false;this.fullLoad=null;this.hydrationError=null;this.loadEpoch=0;
    this.initSync();
  }
  // Only invalidations cross windows. Never broadcast teacher operations or snapshots.
  initSync() {
    this.syncSource = uid();
    this.syncSeen = new Set();
    this.syncDirty = false;
    if (typeof window === 'undefined') return;
    try {
      if (typeof BroadcastChannel === 'function') {
        this.syncChannel = new BroadcastChannel('startoday_sync');
        this.syncChannel.onmessage = event => this.receiveSync(event.data);
      }
    } catch {}
    window.addEventListener('storage', event => {
      if (event.key === 'startoday-sync') {
        try {
          this.receiveSync(JSON.parse(event.newValue));
        } catch {}
      }
      if (event.key === 'startoday-demo-v1' && ['demo', 'local'].includes(this.mode) && this.db) this.queueSync();
    });
  }
  publishSync() {
    if (!this.db || !['cloud', 'demo', 'local'].includes(this.mode)) return;
    this.signalChange(this.mode, this.classId, this.revision);
  }
  signalChange(mode, classId, revision) {
    const message = {
      kind: 'changed',
      id: uid(),
      source: this.syncSource,
      mode,
      classId,
      revision: Number(revision)
    };
    try {
      this.syncChannel?.postMessage(message);
    } catch {}
    try {
      localStorage.setItem('startoday-sync', JSON.stringify(message));
    } catch {}
  }
  receiveSync(message) {
    if (!message || message.kind !== 'changed' || message.source === this.syncSource || typeof message.id !== 'string' || message.id.length > 128 || this.syncSeen.has(message.id)) return;
    const local = ['demo', 'local'].includes(this.mode);
    if (!this.db || !(local && ['demo', 'local'].includes(message.mode) || this.mode === 'cloud' && message.mode === 'cloud' && this.user?.id && this.classId === message.classId && Number.isFinite(message.revision) && message.revision > Number(this.revision))) return;
    this.syncSeen.add(message.id);
    if (this.syncSeen.size > 100) this.syncSeen.delete(this.syncSeen.values().next().value);
    this.queueSync();
  }
  queueSync() {
    this.syncDirty = true;
    if (!this.syncTimer && !this.syncLoading) this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.flushSync();
    }, 0);
  }
  async flushSync() {
    if(this.partial){try{await this.ensureFullSnapshot();}catch{}return;}
    if (!this.syncDirty || this.syncLoading) return;
    if (!this.db || !['cloud', 'demo', 'local'].includes(this.mode)) {
      this.syncDirty = false;
      return;
    }
    // Editors keep their original revision; read-only boards may follow saved changes.
    if (this.busy || typeof document !== 'undefined' && document.querySelector?.('dialog[open]') && !document.querySelector('dialog[open]')?.querySelector?.('.group-buy-detail,.notice-board-text')) {
      this.syncTimer = setTimeout(() => {
        this.syncTimer = null;
        this.flushSync();
      }, 100);
      return;
    }
    this.syncDirty = false;
    const scope = `${this.mode}:${this.classId}:${this.user?.id || ''}`;
    if (['demo', 'local'].includes(this.mode)) {
      try {
        const raw = localStorage.getItem('startoday-demo-v1');
        if (!raw) return;
        const next = normalizeDB(JSON.parse(raw));
        if (JSON.stringify(next) === JSON.stringify(this.db)) return;
        this.db = next;
        window.dispatchEvent(new Event('startoday-sync'));
      } catch {}
      return;
    }
    if (this.mode !== 'cloud' || !this.user?.id || !this.client) return;
    this.syncLoading = (async () => {
      try {
        const {
          data,
          error
        } = await this.client.rpc('startoday_snapshot');
        if (error) throw error;
        if (scope !== `${this.mode}:${this.classId}:${this.user?.id || ''}` || data.class_id !== this.classId || Number(data.revision) < Number(this.revision)) return;
        this.db = normalizeDB(data.data);
        this.revision = data.revision;
        window.dispatchEvent(new Event('startoday-sync'));
      } catch (error) {
        window.dispatchEvent(new CustomEvent('startoday-error', {
          detail: '다른 창의 변경을 불러오지 못했습니다. ' + error.message
        }));
      }
    })();
    await this.syncLoading;
    this.syncLoading = null;
    if (this.syncDirty) this.queueSync();
  }
  async connect() {
    const startingMode=this.mode,startingEpoch=this.loadEpoch;
    const c = window.STARTODAY_CONFIG || {};
    if (!c.supabaseUrl || !c.supabaseKey){delete window.STARTODAY_BOOT_RUNTIME;return false;}
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(c.supabaseUrl)) throw Error('config.js의 클라우드 프로젝트 주소를 확인하세요.');
    const prepared=window.STARTODAY_BOOT_RUNTIME;
    let sessionResult;
    if(prepared){try{const runtime=await prepared;this.client=runtime.client;sessionResult={data:{session:runtime.user?{user:runtime.user}:null}};}finally{delete window.STARTODAY_BOOT_RUNTIME;}}
    else{await waitForRuntime();this.client=window.supabase.createClient(c.supabaseUrl,c.supabaseKey);sessionResult=await this.client.auth.getSession();}
    const {data,error}=sessionResult;
    if (error) throw error;
    if(this.mode===startingMode&&this.loadEpoch===startingEpoch)this.user = data.session?.user || null;
    if (this.user&&this.mode===startingMode&&this.loadEpoch===startingEpoch) {
      this.mode = 'cloud';
      await this.loadInitial();
    }
    this.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        this.loadEpoch++;this.partial=false;this.hydrationError=null;
        this.user = null;
        this.db = null;
        this.mode = 'none';
        window.dispatchEvent(new Event('startoday-auth'));
      }
      if (event === 'SIGNED_IN' && session?.user.id !== this.user?.id) {
        this.user = session.user;
        setTimeout(async () => {
          try {
            this.mode = 'cloud';
            await this.loadInitial();
            window.dispatchEvent(new Event('startoday-auth'));
          } catch (e) {
            window.dispatchEvent(new CustomEvent('startoday-error', {
              detail: e.message
            }));
          }
        }, 0);
      }
    });
    return true;
  }
  async login() {
    const {
      error
    } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: location.origin + location.pathname
      }
    });
    if (error) throw error;
  }
  async logout() {
    if (this.busy) throw Error('저장 완료 후 로그아웃하세요.');
    this.loadEpoch++;
    if (this.mode === 'cloud') {
      const {
        error
      } = await this.client.auth.signOut();
      if (error) throw error;
    }
    this.db = null;
    this.user = null;
    this.mode = 'none';
    this.archiveYear=null;
    this.partial=false;this.hydrationError=null;this.fullLoad=null;
  }
  demo() {
    this.loadEpoch++;this.partial=false;this.hydrationError=null;
    this.mode = 'demo';
    this.classId = 'demo';
    try {
      this.db = JSON.parse(localStorage.getItem('startoday-demo-v1'));
    } catch {}
    // 이전 버전의 체험 시드는 새 시드로 교체한다. 단, 체험 시드와 닮지 않은
    // 직접 만든 자료(테스트용·로컬 모드)는 건드리지 않는다. demo()가 기본
    // 학급 정보(체험초등학교·5학년·1반)를 모든 저장 자료에 채워 넣으므로,
    // 학급 정보만으로는 구 체험 시드를 가릴 수 없어 체험 내용(명단·공동구매)
    // 까지 함께 확인한다.
    const storedSeedVersion = this.db?.settings?.[0]?.demoSeedVersion,
      demoNames = ['가온', '나래', '다온', '라온', '마루', '바다', '새봄', '아람', '여름', '지우'],
      isDemoSeed = this.db?.settings?.[0]?.schoolName === '체험초등학교'
        && this.db?.settings?.[0]?.grade === 5
        && this.db?.settings?.[0]?.classGroup === '1'
        && ((this.db?.students?.length === 20 && demoNames.every((name, i) => this.db.students[i]?.name === name))
          || (this.db?.shop_items || []).some(i => i.name === '금요일 보드게임 파티')),
      isOldDemoSeed = isDemoSeed && storedSeedVersion !== DEMO_SEED_VERSION;
    if (this.db && storedSeedVersion !== DEMO_SEED_VERSION && isOldDemoSeed) {
      try { localStorage.removeItem('startoday-demo-v1'); } catch {}
      this.db = null;
    }
    const created = !this.db;
    if (!this.db) {
      this.db = demoDB();
    }
    const config = this.db.settings[0];
    if (config) Object.assign(config, {
      schoolName: config.schoolName || '체험초등학교',
      grade: config.grade || 5,
      classGroup: config.classGroup || '1',
      defaultStudentPassword: config.defaultStudentPassword || DEMO_INITIAL_PASSWORD
    });
    const areaMigration = areaMigrationOps(this.db);
    normalizeDB(this.db);
    const policy = assignmentPolicyOps(this.db);
    if (policy.length) this.db = applyOps(this.db, policy);
    if (created || policy.length || areaMigration.length) {
      try {
        localStorage.setItem('startoday-demo-v1', JSON.stringify(this.db));
        this.publishSync();
      } catch {}
    }
    return this.db;
  }
  async loadInitial(){
    const epoch=this.loadEpoch,owner=this.user?.id;
    const {data,error}=await this.client.rpc('startoday_boot_snapshot');
    if(epoch!==this.loadEpoch||owner!==this.user?.id)return;
    if(error){if(['42883','PGRST202'].includes(error.code))return this.load();throw error;}
    if(!data?.data?.settings?.length||!data.data.bootSummary)return this.load();
    this.classId=data.class_id;this.revision=data.revision;this.partial=true;this.hydrationError=null;this.fullLoad=null;
    this.db=normalizeDB({...Object.fromEntries(TABLES.map(table=>[table,[]])),...data.data});
    return this.db;
  }
  async ensureFullSnapshot(){
    if(!this.partial)return this.db;
    if(this.fullLoad)return this.fullLoad;
    const epoch=this.loadEpoch,owner=this.user?.id;
    this.hydrationError=null;
    const pending=this.load().catch(error=>{if(epoch===this.loadEpoch&&owner===this.user?.id)this.hydrationError=error.message||'자료를 이어 받지 못했습니다.';throw error;}).finally(()=>{if(this.fullLoad===pending)this.fullLoad=null;if(epoch===this.loadEpoch&&owner===this.user?.id){if(typeof window!=='undefined')window.dispatchEvent(new Event('startoday-sync'));if(!this.partial&&this.syncDirty)this.queueSync();}});
    this.fullLoad=pending;return pending;
  }
  assertComplete(){if(this.archiveYear)throw Error('이전 학년도는 읽기 전용입니다. 현재 학년도로 돌아온 뒤 수정하세요.');if(this.partial)throw Error('전체 자료를 준비 중입니다. 완료 후 다시 시도하세요.');}
  async load() {
    const epoch=this.loadEpoch,owner=this.user?.id;
    const {
      data,
      error
    } = await this.client.rpc('startoday_snapshot');
    if (error) throw error;
    if(epoch!==this.loadEpoch||owner!==this.user?.id)return;
    this.partial=false;this.hydrationError=null;
    this.classId = data.class_id;
    this.revision = data.revision;
    const seedAreas = Array.isArray(data.data.areas) && data.data.areas.length === 0;
    const areaMigration = areaMigrationOps(data.data);
    this.db = normalizeDB(data.data);
    if (!this.db.settings.length) {
      const seed = initialDB();
      await this.commit(TABLES.flatMap(t => seed[t].map(row => ({
        table: t,
        id: row.id,
        data: row
      }))));
    } else if (seedAreas) {
      await this.commit(this.db.areas.map(row => ({
        table: 'areas',
        id: row.id,
        data: row
      })));
    }
    if (areaMigration.length && !this.busy) await this.commit(areaMigration);
    const policy = assignmentPolicyOps(this.db);
    if (policy.length && !this.busy) await this.commit(policy);
    return this.db;
  }
  async commit(ops) {
    this.assertComplete();
    if (!['demo', 'local'].includes(this.mode)) return this.commitSnapshot(ops);
    const scope = this.mode + ':' + this.classId;
    const save = async () => {
      if (scope !== this.mode + ':' + this.classId) throw Error('화면이 변경되었습니다.');
      if (this.syncLoading) await this.syncLoading;
      const saved = localStorage.getItem('startoday-demo-v1');
      if (saved) this.db = normalizeDB(JSON.parse(saved));
      return this.commitSnapshot(ops);
    };
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('startoday-economy:' + this.mode + ':' + this.classId, save);
    return save();
  }
  async commitSnapshot(ops) {
    this.assertComplete();
    if (this.syncLoading) await this.syncLoading;
    if (this.busy) throw Error('저장 중입니다. 잠시 후 다시 시도하세요.');
    this.busy = true;
    try {
      // Factory operations must use the latest snapshot while the save lock is held.
      if (typeof ops === 'function') ops = ops(this.db);
      const next = applyOps(this.db, ops);
      // Cloud rows never keep a plaintext password in memory once the server has hashed it.
      if (this.mode === 'cloud') for (const row of next.students || []) delete row.password;
      if (this.mode === 'demo' || this.mode === 'local') {
        if (ops.some(op => op.table === 'students' && !op.remove)) {
          try {
            const latest = JSON.parse(localStorage.getItem('startoday-demo-v1') || 'null');
            for (const op of ops.filter(op => op.table === 'students' && !op.remove)) {
              const saved = latest?.students?.find(s => s.id === op.id),
                target = next.students.find(s => s.id === op.id);
              if (saved?.rewardTitles && target) target.rewardTitles = mergeRewardTitles(saved.rewardTitles, target.rewardTitles);
            }
          } catch {}
        }
        localStorage.setItem('startoday-demo-v1', JSON.stringify(next));
        this.db = next;
        this.publishSync();
        return;
      }
      if (this.mode !== 'cloud') throw Error('로그인이 필요합니다.');
      const {
        data,
        error
      } = await this.client.rpc('startoday_commit', {
        p_class_id: this.classId,
        p_revision: this.revision,
        p_ops: ops
      });
      if (error) {
        if(ops.some(op=>op.table==='notices')&&error.message.includes('INVALID_TABLE_OR_ID'))throw Error('알림장을 저장하려면 최신 schema.sql을 먼저 적용하세요.');
        if (ops.some(op=>['surveys','survey_responses'].includes(op.table))&&error.message.includes('INVALID_TABLE_OR_ID'))throw Error('설문을 저장하려면 최신 schema.sql을 먼저 적용하세요.');
        if (ops.some(op => op.table === 'areas') && error.message.includes('INVALID_TABLE_OR_ID')) {
          throw Error('분야 종류를 저장하려면 Supabase SQL Editor에서 최신 schema.sql을 먼저 실행하세요.');
        }
        if (error.message.includes('REVISION_CONFLICT')) {
          await this.load();
          throw Error('다른 기기에서 변경했습니다. 최신 자료를 불러왔습니다. 내용을 확인한 뒤 다시 저장하세요.');
        }
        throw error;
      }
      this.revision = data;
      this.db = next;
      this.publishSync();
    } catch (e) {
      throw Error(e.message || '저장에 실패했습니다.');
    } finally {
      this.busy = false;
    }
  }
  async resourcesAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    if(this.mode==='cloud'){
      if(this.busy)throw Error('저장 중입니다.');this.busy=true;
      try{const {data,error}=await this.client.rpc('startoday_teacher_resources',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;if(scope!==this.mode+':'+this.classId+':'+(this.user?.id||''))throw Error('화면이 변경되었습니다.');this.db=normalizeDB(data.data);this.revision=data.revision;this.resourcesPreview=data.resourcesPreview;this.publishSync();}finally{this.busy=false;}
    }else{
      if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');
      await this.commit(latest=>{if(scope!==this.mode+':'+this.classId+':'+(this.user?.id||''))throw Error('화면이 변경되었습니다.');return resourceOps(latest,studentId,action,payload,studentId===null);});
    }
    return this.db;
  }
  async booksAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    const execute=async()=>{
      this.assertComplete();
      if(scope!==this.mode+':'+this.classId+':'+(this.user?.id||''))throw Error('화면이 변경되었습니다.');
      if(this.mode==='cloud'){
        if(this.busy)throw Error('저장 중입니다.');this.busy=true;
        try{const {data,error}=await this.client.rpc('startoday_teacher_books',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;
          if(scope!==this.mode+':'+this.classId+':'+(this.user?.id||''))throw Error('화면이 변경되었습니다.');
          this.db=normalizeDB(data.data);this.revision=data.revision;this.booksPreview=data.booksPreview||null;this.publishSync();
        }finally{this.busy=false;}
      }else{
        if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');
        const saved=localStorage.getItem('startoday-demo-v1');if(saved)this.db=normalizeDB(JSON.parse(saved));
        if(action!=='list'){const ops=booksOps(this.db,studentId,action,payload,studentId===null);if(ops.length)await this.commitSnapshot(ops);}
      }
      return this.db;
    };
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('startoday-economy:'+this.mode+':'+this.classId,execute);return execute();
  }
  async jobsAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    if(this.mode==='cloud'){if(this.busy)throw Error('저장 중입니다.');this.busy=true;try{const {data,error}=await this.client.rpc('startoday_teacher_jobs',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;if(scope!==this.mode+':'+this.classId+':'+(this.user?.id||''))throw Error('화면이 변경되었습니다.');this.db=normalizeDB(data.data);this.revision=data.revision;this.publishSync();}finally{this.busy=false;}}
    else{if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');await this.commit(latest=>jobsOps(latest,studentId,action,payload,studentId===null));}return this.db;
  }
  async meetingAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    const valid=()=>scope===this.mode+':'+this.classId+':'+(this.user?.id||'');
    const execute=async()=>{
      this.assertComplete();
      if(!valid())throw Error('화면이 변경되었습니다.');
      if(this.mode==='cloud'){
        if(this.busy)throw Error('저장 중입니다.');this.busy=true;
        try{const {data,error}=await this.client.rpc('startoday_teacher_meeting',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;if(!valid())throw Error('화면이 변경되었습니다.');this.db=normalizeDB(data.data);this.revision=data.revision;this.meetingPreview=studentId?{studentId,meeting:data.meetingPreview}:null;this.publishSync();}finally{this.busy=false;}
      }else{
        if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');const saved=localStorage.getItem('startoday-demo-v1');if(saved)this.db=normalizeDB(JSON.parse(saved));const ops=meetingOps(this.db,studentId,action,payload,studentId===null);if(ops.length)await this.commitSnapshot(ops);
      }
      return this.db;
    };
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('startoday-economy:'+this.mode+':'+this.classId,execute);return execute();
  }
  async praiseAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    const valid=()=>scope===this.mode+':'+this.classId+':'+(this.user?.id||'');
    const execute=async()=>{
      this.assertComplete();
      if(!valid())throw Error('화면이 변경되었습니다.');
      if(this.mode==='cloud'){
        if(this.busy)throw Error('저장 중입니다.');this.busy=true;
        try{const {data,error}=await this.client.rpc('startoday_teacher_praise',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;if(!valid())throw Error('화면이 변경되었습니다.');this.db=normalizeDB(data.data);this.revision=data.revision;this.publishSync();}finally{this.busy=false;}
      }else{
        if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');
        const saved=localStorage.getItem('startoday-demo-v1');if(saved)this.db=normalizeDB(JSON.parse(saved));
        const ops=studentId?praiseOps(this.db,studentId,action,payload):praiseReviewOps(this.db,action,payload);
        if(ops.length)await this.commitSnapshot(ops);
      }
      return this.db;
    };
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('startoday-economy:'+this.mode+':'+this.classId,execute);return execute();
  }
  // 노래 신청: 학생은 신청만, 교사는 대기·재생 완료·거절 상태를 바꾼다.
  async songAction(action,payload={},studentId=null){
    this.assertComplete();
    const scope=this.mode+':'+this.classId+':'+(this.user?.id||'');
    const valid=()=>scope===this.mode+':'+this.classId+':'+(this.user?.id||'');
    const execute=async()=>{
      this.assertComplete();
      if(!valid())throw Error('화면이 변경되었습니다.');
      if(this.mode==='cloud'){
        if(this.busy)throw Error('저장 중입니다.');this.busy=true;
        try{const {data,error}=await this.client.rpc('startoday_teacher_song',{p_class_id:this.classId,p_action:action,p_payload:payload,p_student_id:studentId});if(error)throw error;if(!valid())throw Error('화면이 변경되었습니다.');this.db=normalizeDB(data.data);this.revision=data.revision;this.publishSync();}finally{this.busy=false;}
      }else{
        if(!['demo','local'].includes(this.mode))throw Error('로그인이 필요합니다.');
        const saved=localStorage.getItem('startoday-demo-v1');if(saved)this.db=normalizeDB(JSON.parse(saved));
        const ops=studentId?songOps(this.db,studentId,action,payload):songReviewOps(this.db,action,payload);
        if(ops.length)await this.commitSnapshot(ops);
      }
      return this.db;
    };
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('startoday-economy:'+this.mode+':'+this.classId,execute);return execute();
  }
  async financeAction(action, studentId = null, payload = {}) {
    this.assertComplete();    const scope = this.mode + ':' + this.classId + ':' + (this.user?.id || '');
    const valid = () => scope === this.mode + ':' + this.classId + ':' + (this.user?.id || '');
    const execute = async () => {
      this.assertComplete();
      if (!valid()) throw Error('화면이 변경되었습니다.');
      if (this.mode === 'cloud') {
        if (this.busy) throw Error('저장 중입니다.');
        this.busy = true;
        try {
          const {data,error} = await this.client.rpc('startoday_teacher_finance',{p_class_id:this.classId,p_student_id:studentId,p_action:action,p_payload:payload});
          if (error) throw error;
          if (!valid()) throw Error('화면이 변경되었습니다.');
          this.db=normalizeDB(data.data);this.revision=data.revision;this.publishSync();
        } finally {this.busy=false;}
      } else {
        if (!['demo','local'].includes(this.mode)) throw Error('로그인이 필요합니다.');
        const saved=localStorage.getItem('startoday-demo-v1');if(saved)this.db=normalizeDB(JSON.parse(saved));
        let ops;
        if(action==='quote') {
          if(!validSymbol(payload.symbol)||(typeof payload.name!=='string'||!payload.name.trim())||payload.name.length>80||!Number.isFinite(payload.priceKrw)||payload.priceKrw<=0||payload.priceKrw>1000000000||Number(payload.priceKrw.toFixed(4))!==payload.priceKrw)throw Error('종목과 가격을 확인하세요.');
          ops=[{table:'stock_quotes',id:payload.symbol,data:{id:payload.symbol,...payload,updatedAt:now(),source:'manual',changeKrw:0,changePercent:0}},...financeSettleOps(this.db)];
        } else ops=action==='refresh'?financeSettleOps(this.db):financeOrderOps(this.db,studentId,action,payload);
        if(ops.length)await this.commitSnapshot(ops);
      }
      return this.db;
    };
    if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request('startoday-economy:'+this.mode+':'+this.classId,execute);
    return execute();
  }
  async economyAction(action, studentId, target = null, amount = 0, memo = '', {teacherRefund = false} = {}) {
    this.assertComplete();
    const scope = this.mode + ':' + this.classId + ':' + (this.user?.id || '');
    const valid = () => scope === this.mode + ':' + this.classId + ':' + (this.user?.id || '');
    const execute = async () => {
      this.assertComplete();
      if (!valid()) throw Error('화면이 변경되었습니다.');
      if (this.mode === 'cloud') {
        if (this.busy) throw Error('저장 중입니다.');
        this.busy = true;
        try {
          const {
            data,
            error
          } = await this.client.rpc(action === 'group_use' ? 'startoday_shop_use_group_buy' : 'startoday_economy_action', action === 'group_use' ? { p_teacher_id: this.user?.id, p_item_id: target } : {
            p_class_id: this.classId,
            p_student: studentId,
            p_action: action,
            p_target: target,
            p_amount: amount,
            p_memo: memo
          });
          if (error) {
            if (['PGRST202', '42883'].includes(error.code)) throw Error('경제 기능을 사용하려면 Supabase에서 최신 schema.sql을 실행해 주세요.');
            throw Error(error.message);
          }
          if (!valid()) throw Error('화면이 변경되었습니다.');
          this.db = normalizeDB(data.data);
          this.revision = data.revision;
          this.publishSync();
          return data.transactionId || null;
        } finally {
          this.busy = false;
        }
      } else {
        if (!['demo', 'local'].includes(this.mode)) throw Error('로그인이 필요합니다.');
        const saved = localStorage.getItem('startoday-demo-v1');
        if (saved) this.db = normalizeDB(JSON.parse(saved));
        const maturityOps=financeSettleOps(this.db);if(maturityOps.length)await this.commitSnapshot(maturityOps);
        const makers = {
          random: (database,id,request)=>shopRandomCouponOps(database,id,request,Math.random,amount),
          buy: shopBuyOps,
          refund: (database,id,target)=>shopRefundOps(database,id,target,teacherRefund),
          use: shopUseOps,
          gift: teacherGiftOps
        };
        const ops = action === 'undo_gift' ? teacherUndoGiftOps(this.db, studentId, target) : action === 'reclaim' ? teacherReclaimOps(this.db, studentId, target, amount === 1) : action === 'fund' ? shopFundGroupBuyOps(this.db, studentId, target, amount) : action === 'group_use' ? shopUseGroupBuyOps(this.db, target) : action === 'adjust' ? teacherBalanceAdjustOps(this.db, studentId, amount, memo) : makers[action]?.(this.db, studentId, target);
        if (!ops) throw Error('지원하지 않는 거래입니다.');
        if(ops.length)await this.commitSnapshot(ops);
        return action === 'random' ? target : ops.find(op => op.table === 'economy_tx' && op.data?.type === '선물')?.id || null;
      }
    };
    // Same-origin tabs serialize read/check/write; cloud transactions lock the class row.
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('startoday-economy:' + this.mode + ':' + this.classId, execute);
    return execute();
  }
  // 테스트용 '자료 모두 지우기'. 체험·로컬은 전체 삭제 작업을 한 번에 저장하고,
  // 클라우드는 서버 함수(startoday_reset_class)가 한 트랜잭션으로 지운 뒤 최신 스냅샷을 다시 받는다.
  async resetClass() {
    this.assertComplete();
    if (!['cloud', 'demo', 'local'].includes(this.mode)) throw Error('로그인이 필요합니다.');
    if (this.busy) throw Error('저장 중입니다. 잠시 후 다시 시도하세요.');
    const cleared = allTables().filter(table => !RESET_KEEP_TABLES.includes(table));
    if (this.mode === 'cloud') {
      this.busy = true;
      try {
        const {data,error} = await this.client.rpc('startoday_reset_class',{p_class_id:this.classId,p_revision:this.revision});
        if (error) {
          if (['PGRST202','42883'].includes(error.code) || /could not find the function/i.test(error.message || '')) throw Error('자료 모두 지우기를 쓰려면 Supabase SQL Editor에서 최신 schema.sql의 startoday_reset_class 함수를 먼저 실행해 주세요.');
          if (error.message.includes('REVISION_CONFLICT')) {
            await this.load();
            throw Error('다른 기기에서 변경했습니다. 최신 자료를 불러왔으니 내용을 확인한 뒤 다시 시도하세요.');
          }
          throw error;
        }
        this.revision = Number(data);
      } finally {
        this.busy = false;
      }
      await this.load();
      const left = cleared.filter(table => (this.db[table] || []).length);
      if (left.length) throw Error('일부 자료가 남아 있습니다(' + left.join(', ') + '). 새로고침한 뒤 다시 시도하세요.');
      return this.db;
    }
    const ops = resetClassOps(this.db);
    if (ops.length) await this.commit(ops);
    this.db = normalizeDB(this.db);
    return this.db;
  }
  async cloudBackup() {
    this.assertComplete();
    if (this.mode !== 'cloud') throw Error('구글 로그인 후 사용할 수 있습니다.');
    const {
      error
    } = await this.client.rpc('startoday_backup', {
      p_class_id: this.classId
    });
    if (error) throw error;
  }
}
