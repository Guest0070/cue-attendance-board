{
// Runs both inside the extension and as the website on GitHub Pages.
const EXT=location.protocol==='chrome-extension:';
const REPO='https://github.com/Guest0070/cue-attendance-board';
const LKEYS=['attendance','cueSync','status','overall','cueClass','cueClassReg','lastMarked','lastMarkedAt','lastMarkedReg'];
const hasBridge=()=>EXT||document.documentElement.dataset.cueExt==='1';
const Store={
  load(cb){
    if(EXT)return chrome.storage.local.get(['board',...LKEYS],cb);
    let d={};try{d.board=JSON.parse(localStorage.getItem('cue-board')||'null')}catch(e){}
    cb(d);
  },
  saveBoard(b){if(EXT)chrome.storage.local.set({board:b},()=>{if(chrome.runtime.lastError)alertSave()});else{try{localStorage.setItem('cue-board',JSON.stringify(b))}catch(e){alertSave()}
    // the extension keeps its own copy too, so the website and the extension's board stay the same
    if(hasBridge())window.postMessage({__cueCmd:'saveBoard',board:b},location.origin)}},
  // another open board tab saved: take its newer copy so this tab can't overwrite it with old data
  onBoard(fn){
    if(EXT)return chrome.storage.onChanged.addListener((ch,area)=>{if(area==='local'&&ch.board?.newValue)fn(ch.board.newValue)});
    addEventListener('storage',e=>{if(e.key==='cue-board'&&e.newValue)try{fn(JSON.parse(e.newValue))}catch(x){}});
    // the board saved in the extension (its own board page, or this site on another visit)
    addEventListener('message',e=>{if(e.source!==window||!e.data||e.data.__cueBoard!==1||!e.data.board)return;const n=e.data.board;
      // kept here too, so the next visit opens with it even before the extension answers
      try{const o=JSON.parse(localStorage.getItem('cue-board')||'null');if(n.v===2&&Array.isArray(n.profiles)&&n.profiles.length&&(!o||(+n.savedAt||0)>(+o.savedAt||0)))localStorage.setItem('cue-board',JSON.stringify(n))}catch(x){}
      fn(n)});
  },
  onLive(fn){
    if(EXT)return chrome.storage.onChanged.addListener((ch,area)=>{if(area!=='local')return;const o={};let hit=0;for(const k of LKEYS)if(ch[k]){o[k]=ch[k].newValue;hit=1}if(hit)fn(o)});
    // the extension's bridge script posts live numbers into this page
    window.addEventListener('message',e=>{if(e.source===window&&e.data&&e.data.__cueLive===1)fn(e.data.data||{})});
    window.postMessage({__cueCmd:'get'},location.origin);
  },
  refresh(){
    if(EXT)return cueRefresh();
    if(!hasBridge())return Promise.resolve('Live numbers need the CUE Attendance Board extension in this browser. Install it from GitHub (link at the top).');
    return new Promise(res=>{const id=String(Math.random());
      const h=e=>{if(e.source===window&&e.data&&e.data.__cueReply===id){removeEventListener('message',h);res(e.data.msg)}};
      addEventListener('message',h);window.postMessage({__cueCmd:'refresh',id},location.origin);
      setTimeout(()=>{removeEventListener('message',h);res('Asked the extension for fresh numbers.')},5000)});
  }
};
const UK='att-board-ui';
function alertSave(){const t=document.querySelector('#toast');if(t)t.innerHTML='<div class="toast" role="status">Couldn’t save: this browser’s storage is full. Copy a backup from Profiles, then clear old plans.</div>'}
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const hm=s=>{const[h,m]=String(s||'0:0').split(':').map(Number);return h*60+(m||0)};
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],DAYN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fD=s=>{const d=pd(s);return DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]};
const fT=s=>{const m=hm(s);let h=Math.floor(m/60);const mm=m%60,ap=h>=12?'pm':'am';h=h%12||12;return h+(mm?':'+pad(mm):'')+' '+ap};
const P=v=>isFinite(v)?(v*100).toFixed(2)+'%':'—';
const nowLocal=()=>{const d=new Date();return ymd(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const today=()=>ymd(new Date());
const DRE=/^\d{4}-\d{2}-\d{2}$/,TRE=/^\d{1,2}:\d{2}$/;
// fill in and clean every field a profile needs, so an old, partial or hand-edited backup
// can't crash the board or put markup into the page
function fixProfile(q,base){
  const b=base||{},arr=v=>Array.isArray(v)?v:[],str=v=>v==null?'':String(v),num=v=>Math.max(0,Math.floor(+v||0));
  q=q&&typeof q==='object'?q:{};
  q.id=str(q.id)||'p'+uid();q.name=str(q.name)||'Profile';
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(q.asOf))q.asOf=DRE.test(q.asOf)?q.asOf+'T00:00':nowLocal();
  if(!DRE.test(q.end))q.end=DRE.test(b.end)?b.end:q.asOf.slice(0,10);
  q.target=Math.min(99,Math.max(1,+q.target||75));
  q.thirdSat=q.thirdSat!==false;q.source=str(q.source);
  q.subjects=arr(q.subjects).filter(s=>s&&typeof s==='object'&&s.id!=null).map(s=>{s.id=str(s.id);s.short=str(s.short||s.rname||s.id);s.rname=str(s.rname);s.type=str(s.type||'THEORY');s.att=num(s.att);s.cond=Math.max(num(s.cond),s.att);s.counted=s.counted!==false;return s});
  q.tt=arr(q.tt).filter(e=>e&&TRE.test(e.t)&&+e.d>=0&&+e.d<=6).map(e=>({d:+e.d,t:e.t,s:str(e.s)}));
  q.holidays=arr(q.holidays).filter(h=>h&&DRE.test(h.from)).map(h=>{const to=DRE.test(h.to)?h.to:h.from;return{from:h.from<=to?h.from:to,to:h.from<=to?to:h.from,label:str(h.label)}});
  q.extras=arr(q.extras).filter(x=>x&&DRE.test(x.date)&&TRE.test(x.t)).map(x=>({id:str(x.id)||uid(),date:x.date,t:x.t,s:str(x.s),n:Math.min(12,Math.max(1,Math.floor(+x.n||1)))}));
  q.medx=Math.max(0,Math.min(500,+q.medx||0));
  q.workdays=arr(q.workdays).filter(w=>w&&DRE.test(w.date)).map(w=>({date:w.date,label:str(w.label)}));
  q.cancels=arr(q.cancels).filter(c=>c&&DRE.test(c.date)).map(c=>({date:c.date,s:str(c.s||'ALL'),label:str(c.label)}));
  q.skips=arr(q.skips).map(str);
  q.cue=!!q.cue;q.liveAt=+q.liveAt||0;if(q.cueReg!=null)q.cueReg=str(q.cueReg);
  // a calendar still exactly as an older version of a class preset shipped it moves to the current one (hand edits are kept)
  if(!q.workdays.length){const o=calOld(q),c=PRESETS.find(pr=>(pr.was||[]).includes(o)&&(q.calFrom==null||q.calFrom==='inherited'||q.calFrom===pr.id));
    if(c){q.holidays=JSON.parse(JSON.stringify(c.holidays));q.workdays=JSON.parse(JSON.stringify(c.workdays||[]));q.end=c.end;q.thirdSat=c.thirdSat;if(q.calFrom==null)q.calFrom=c.id}}
  if(q.calFrom==null){const c=PRESETS.find(pr=>calOf(pr)===calOf(q));if(c)q.calFrom=c.id}
  if(q.ttMode==null)q.ttMode=!q.tt.length||PRESETS.some(pr=>slotsOf(pr.tt.split('|').map(x=>x.split(' ')).map(([d,t])=>({d,t})))===slotsOf(q.tt))?'auto':'manual';
  return q;
}
function calOf(p){return p?JSON.stringify([p.end,!!p.thirdSat,p.holidays.map(h=>[h.from,h.to||h.from]),(p.workdays||[]).map(w=>w.date)]):'-'}
// the fingerprint older versions used, before working days existed
function calOld(p){return JSON.stringify([p.end,!!p.thirdSat,p.holidays.map(h=>[h.from,h.to||h.from])])}
function slotsOf(tt){return tt.map(e=>+e.d+' '+e.t).sort().join('|')}
function fixBoard(b){
  b.profiles=b.profiles.map(q=>fixProfile(q));
  const ids=new Set(),regs=new Set();[...b.profiles].sort((x,y)=>(!!y.cue-!!x.cue)||((+y.liveAt||0)-(+x.liveAt||0))).forEach(q=>{while(ids.has(q.id))q.id='p'+uid();ids.add(q.id);if(q.cueReg){if(regs.has(q.cueReg))delete q.cueReg;else regs.add(q.cueReg)}});
  if(!b.dropped||typeof b.dropped!=='object')delete b.dropped;
  if(!b.profiles.some(q=>q.id===b.active))b.active=b.profiles[0].id;
  if(b.profiles.filter(q=>q.cue).length>1)b.profiles.forEach((q,i)=>{if(i!==b.profiles.findIndex(x=>x.cue))q.cue=false});
  b.v=2;b.savedAt=+b.savedAt||0;return b;
}

const SEED={"v": 2, "savedAt": 1, "active": "bba", "profiles": [{"id": "bba", "name": "6BBA B", "asOf": "2026-12-05T11:43", "end": "2027-03-05", "target": 75, "thirdSat": true, "source": "Waiting for live data from CUE", "subjects": [{"id": "CV", "rname": "CORPORATE VALUATION", "type": "THEORY", "short": "Corporate Valuation", "att": 0, "cond": 0, "counted": true}, {"id": "DER", "rname": "DERIVATIVES", "type": "THEORY", "short": "Derivatives", "att": 0, "cond": 0, "counted": true}, {"id": "FM", "rname": "FINANCIAL MODELLING", "type": "THEORY", "short": "Financial Modelling", "att": 0, "cond": 0, "counted": true}, {"id": "GBF", "rname": "GLOBAL BUSINESS FINANCE", "type": "THEORY", "short": "Global Business Finance", "att": 0, "cond": 0, "counted": true}, {"id": "LGE", "rname": "LAW, GOVERNANCE AND ETHICS", "type": "THEORY", "short": "Law, Gov. & Ethics", "att": 0, "cond": 0, "counted": true}, {"id": "MA", "rname": "MANAGEMENT ACCOUNTING", "type": "THEORY", "short": "Mgt Accounting", "att": 0, "cond": 0, "counted": true}, {"id": "PAT", "rname": "PREDICTIVE ANALYTICS IN FINANCE", "type": "THEORY", "short": "Pred. Analytics (T)", "att": 0, "cond": 0, "counted": true}, {"id": "PAP", "rname": "PREDICTIVE ANALYTICS IN FINANCE", "type": "PRACTICAL", "short": "Pred. Analytics (P)", "att": 0, "cond": 0, "counted": true}, {"id": "PRJ", "rname": "PROJECT", "type": "PRACTICAL", "short": "Project", "att": 0, "cond": 0, "counted": true}, {"id": "EXT", "rname": "EXTRACURRICULAR", "type": "EXTRA CURRICULAR", "short": "Extracurricular", "att": 0, "cond": 0, "counted": true}], "tt": [{"d": 1, "t": "10:00", "s": "FM"}, {"d": 1, "t": "11:00", "s": "DER"}, {"d": 1, "t": "14:00", "s": "GBF"}, {"d": 1, "t": "15:00", "s": "CV"}, {"d": 2, "t": "10:00", "s": "PAT"}, {"d": 2, "t": "15:00", "s": "MA"}, {"d": 3, "t": "10:00", "s": "FM"}, {"d": 3, "t": "11:00", "s": "DER"}, {"d": 3, "t": "15:00", "s": "LGE"}, {"d": 4, "t": "10:00", "s": "MA"}, {"d": 4, "t": "11:00", "s": "DER"}, {"d": 4, "t": "13:00", "s": "LGE"}, {"d": 4, "t": "14:00", "s": "PRJ"}, {"d": 4, "t": "15:00", "s": "GBF"}, {"d": 5, "t": "10:00", "s": "MA"}, {"d": 5, "t": "11:00", "s": "FM"}, {"d": 5, "t": "13:00", "s": "PAT"}, {"d": 5, "t": "15:00", "s": "CV"}, {"d": 6, "t": "09:00", "s": "CV"}, {"d": 6, "t": "11:00", "s": "LGE"}, {"d": 6, "t": "12:00", "s": "GBF"}], "holidays": [{"from": "2026-12-23", "to": "2027-01-03", "label": "Christmas vacation (reopens Mon 4 Jan)"}, {"from": "2027-01-04", "to": "2027-01-09", "label": "Mid-sem exams (no classes)"}, {"from": "2027-01-14", "to": "2027-01-14", "label": "Makara Sankranti"}, {"from": "2027-01-26", "to": "2027-01-26", "label": "Republic Day"}, {"from": "2027-03-06", "to": "2027-03-06", "label": "Maha Shivaratri"}], "extras": [], "cancels": [], "skips": [], "cue": true, "liveAt": 0, "calFrom": "6bba-b", "workdays": [{"date": "2026-12-19", "label": "Third Saturday working day"}]}]};
let S=JSON.parse(JSON.stringify(SEED)),LIVE={};
let UI={tab:'ov'};try{Object.assign(UI,JSON.parse(localStorage.getItem(UK)||'{}'))}catch(e){}
let MSG='',ARM='',BK='';
let calcDay=null,calcSel=new Set(),projDate=null,showAll=false,LOGD=today(),LOG={},UNDO=null;

const C=()=>S.profiles.find(p=>p.id===S.active)||S.profiles[0];
const sub=id=>C().subjects.find(s=>s.id===id);
const nm=id=>sub(id)?.short||id;
const X=()=>Math.min(Math.max(+C().target||75,1),99)/100;

function holiday(d,ds){
  const p=C();if(d.getDay()===0)return 'Sunday';
  for(const h of p.holidays)if(ds>=h.from&&ds<=(h.to||h.from))return h.label||'Holiday';
  if(p.thirdSat&&d.getDay()===6&&Math.ceil(d.getDate()/7)===3&&!(p.workdays||[]).some(w=>w.date===ds))return 'Third Saturday';
  return null;
}
// lookups for one profile, built once per build() instead of rescanning every list for every day
function index(p){
  const on=new Set(p.subjects.filter(s=>s.counted).map(s=>s.id)),tt=[[],[],[],[],[],[],[]],kx=new Map(),xs=new Map();
  for(const e of p.tt)if(on.has(e.s)&&tt[+e.d])tt[+e.d].push(e);
  for(const c of p.cancels){if(!kx.has(c.date))kx.set(c.date,[]);kx.get(c.date).push(c.s)}
  for(const x of p.extras)if(on.has(x.s)){if(!xs.has(x.date))xs.set(x.date,[]);xs.get(x.date).push(x)}
  return{on,tt,kx,xs};
}
function dayList(ds,I){
  const p=C(),d=pd(ds),hol=holiday(d,ds),ix=I||index(p);let list=[];
  if(!hol){const k=ix.kx.get(ds)||[];for(const e of ix.tt[d.getDay()])if(!k.includes('ALL')&&!k.includes(e.s))list.push({ds,t:e.t,s:e.s,key:ds+'|'+e.t+'|'+e.s})}
  for(const x of ix.xs.get(ds)||[])for(let i=0;i<Math.min(12,+x.n||1);i++)list.push({ds,t:x.t,s:x.s,ex:1,key:ds+'|'+x.t+'|'+x.s+'|x'+x.id+'.'+i});
  return{hol,list:list.sort((a,b)=>hm(a.t)-hm(b.t))};
}
function build(){
  const p=C(),[aD,aT]=p.asOf.split('T'),aM=hm(aT||'00:00'),days=[],I=index(p);
  if(!aD||!p.end)return days;
  for(let d=pd(aD);ymd(d)<=p.end;d.setDate(d.getDate()+1)){
    const ds=ymd(d);let{hol,list}=dayList(ds,I);
    if(ds===aD)list=list.filter(c=>hm(c.t)>=aM);
    days.push({ds,hol,list});
  }
  return days;
}
let DAYS=[],FLAT=[];
const HI=0.85,hiOn=()=>X()<HI-1e-9;
// CHRIST's rule (CUE, Attendance Information): medical leave counts only towards the overall aggregate, at the end of the
// semester, and only when that aggregate (with co-curricular) is from 74.50% up to 84.49%; it can lift it to 85% at most.
// Co-curricular hours always count and are already in the attended hours.
const MLO=0.745,MHI=0.845;
function cueMed(){const p=C(),V=LIVE.overall;return p.cue&&V&&+V.medical>0?+V.medical:0}
// CUE's medical leave plus leave typed in that CUE doesn't show yet (applied for, or expected)
function medHrs(){return cueMed()+(+C().medx||0)}
function withMed(a,c,M){if(!c)return NaN;const r=a/c;return M>0&&r>=MLO-1e-9&&r<MHI?Math.max(r,Math.min(HI,(a+M)/c)):r}
// spare bunks over the rest of term to finish at x overall, once medical leave is counted
function medBudget(O,x,M){
  const base=Math.min(O.N,Math.floor(O.a+O.N-x*(O.c+O.N)+1e-9));
  if(!(M>0)||x<=MLO+1e-9||x>HI+1e-9)return base;
  const b=Math.min(O.N,Math.floor(O.a+O.N+M-x*(O.c+O.N)+1e-9),Math.floor(O.a+O.N-MLO*(O.c+O.N)+1e-9));
  return Math.max(base,b);
}
function stats(ids,skip,upto){
  const x=X();let a=0,c=0;
  for(const id of ids){const s=sub(id);if(s){a+=+s.att||0;c+=+s.cond||0}}
  const want=new Set(ids),L=FLAT.filter(k=>want.has(k.s)&&(!upto||k.ds<=upto));
  const N=L.length,A=L.filter(k=>!skip.has(k.key)).length;
  let need=0;if(c&&a/c<x)need=Math.ceil((x*c-a)/(1-x)-1e-9);
  // the day the target is reached, counting planned bunks as missed
  let reach=null;if(need)for(let i=0,aa=a,cc=c;i<N;i++){cc++;if(!skip.has(L[i].key))aa++;if(aa>=x*cc-1e-9){reach=L[i].ds;break}}
  return{a,c,N,A,now:c?a/c:NaN,end:(c+N)?(a+A)/(c+N):NaN,max:(c+N)?(a+N)/(c+N):NaN,
    // neither can be more than the classes actually left
    safeNow:c&&a/c>=x?Math.min(N,Math.floor(a/x-c+1e-9)):0,budget:Math.min(N,Math.floor(a+N-x*(c+N)+1e-9)),planned:N-A,
    // the same budget for finishing at 85% (CHRIST's medical-leave ceiling)
    budget85:Math.min(N,Math.floor(a+N-HI*(c+N)+1e-9)),
    need,reach:!c&&!N?'na':need===0?'now':reach};
}
const counted=()=>C().subjects.filter(s=>s.counted).map(s=>s.id);
const cls=(v,x)=>!isFinite(v)?'':v<x-1e-9?'red':v<x+0.02?'amb':'ok';

function save(re=true){
  S.savedAt=Date.now();
  Store.saveBoard(S);
  if(re)render();else drawSync();
}
const agoT=t=>{const s=Math.round((Date.now()-t)/1000);return s<60?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' h ago':new Date(t).toLocaleString()};
function drawSync(){
  const p=C(),L=LIVE;let t;
  if(!hasBridge())t='Numbers here are kept by hand. For live numbers from CUE, <a href="'+REPO+'#install" style="color:var(--red);font-weight:700">install the extension</a> in this browser.';
  else if(!p.cue&&p.cueReg)t='Updates from CUE when register no. '+esc(p.cueReg)+' signs in to CUE in this browser. Someone else is signed in now.';
  else if(!p.cue)t='This profile is updated by hand · <button class="sm" data-act="linkcue">Link to CUE</button>';
  else if(L.status&&Date.now()-L.status.at<120000&&L.status.state==='refreshing')t='Fetching from CUE…';
  else if(L.status&&Date.now()-L.status.at<120000&&L.status.state==='error')t='<span class="red">'+esc(/signed-out/.test(L.status.msg)?'CUE signed you out. Sign in again, then refresh.':'CUE didn’t answer. It may be down for maintenance.')+'</span> <button class="sm" data-act="live">Refresh</button>';
  else if(L.attendance)t='Live from CUE · fetched '+esc(agoT(L.attendance.at))+(markedOk()?' · attendance marked up to '+esc(fD(L.lastMarked)):L.cueSync?' · CUE synced '+esc(new Date(L.cueSync).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})):'')+' <button class="sm" data-act="live">Refresh</button>';
  else t='No live data yet. Sign in to CUE, then <button class="sm" data-act="live">Refresh</button>';
  $('#sync').innerHTML=t;
}
// counts cover up to the end of the last day CUE has attendance marked for;
// CUE's "last synced" time can be later than that, so it is only a fallback
// lastMarked is only trusted when it came from the same fetch as the counts, and when it is
// the day CUE last synced, CUE's sync time is used so later classes that day still count as left
const markedOk=()=>{const m=LIVE.lastMarked,A=LIVE.attendance;return (!LIVE.lastMarkedReg||!A?.reg||LIVE.lastMarkedReg===A.reg)&&typeof m==='string'&&DRE.test(m)&&ymd(pd(m))===m&&(!LIVE.lastMarkedAt||!A||Math.abs(LIVE.lastMarkedAt-A.at)<600000)};
function liveAsOf(){
  const t=new Date(LIVE.cueSync||LIVE.attendance?.at||Date.now());
  if(markedOk()&&LIVE.lastMarked<ymd(t))return LIVE.lastMarked+'T23:59';
  return ymd(t)+'T'+pad(t.getHours())+':'+pad(t.getMinutes());
}
// copy the extension's latest CUE numbers into the profile linked to CUE
// numbers from a CUE account go to that account's profile; a new account gets a profile of its own,
// so a friend signing in to CUE in this browser never overwrites yours
function liveProfile(A){
  const linked=S.profiles.find(q=>q.cue);
  if(!A.reg)return linked;
  let p=S.profiles.find(q=>q.cueReg===A.reg);
  // a profile linked before register numbers were kept: claim it only if these look like its subjects
  // a profile linked before register numbers were kept is claimed only by numbers that continue its own:
  // same subjects, nothing held or attended going down, and no more attended than were held since
  if(!p){const looks=q=>{const had=q.subjects.filter(s=>s.cond>0);if(!had.length)return true;let hit=0,bad=0;
      for(const r of A.rows){const rn=String(r.name).toUpperCase().replace(/\s+/g,' ').trim(),s=had.find(x=>x.rname===rn&&nt(x.type)===nt(r.type))||matchIn(had,rn,String(r.type));
        // small corrections (a class removed, leave approved later) are allowed in one subject in four
        if(!s)continue;hit++;const dc=+r.cond-s.cond,da=+r.att-s.att;if(dc<-2||da<-2||da>dc+2)bad++}
      return hit>0&&hit*2>=Math.min(had.length,A.rows.length)&&bad<=Math.floor(hit/4)};
    p=[linked,...S.profiles].find(q=>q&&!q.cueReg&&(q.cue||q.cueOld)&&looks(q));if(p){p.cueReg=A.reg;delete p.cueOld}}
  if(!p&&(S.dropped||{})[A.reg]>=A.at)return null;
  if(!p){
    const base=linked||C(),nm=String(A.name||'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).trim();
    p=fixProfile({id:'p'+uid(),name:nm||'CUE '+A.reg,cueReg:A.reg,asOf:nowLocal(),end:base.end,target:base.target,thirdSat:base.thirdSat,
      holidays:JSON.parse(JSON.stringify(base.holidays||[])),workdays:JSON.parse(JSON.stringify(base.workdays||[])),calFrom:'inherited',subjects:[],tt:[],ttMode:'auto',source:'Live from CUE'});
    S.profiles.push(p);S.savedAt=Date.now();MSG=`${p.name} signed in to CUE, so their numbers went into a new profile under that name. Your profile is unchanged.`;
  }
  if(!p.cue){S.profiles.forEach(q=>{if(q.cue&&!q.cueReg)q.cueOld=true;q.cue=false});p.cue=true;if(S.active===linked?.id)S.active=p.id}
  return p;
}
// keeps the first subject (the one with most timetable slots), moves the others' slots, extras, cancels and plan onto it
function mergeSubjects(p,list,ty){
  const n=id=>p.tt.filter(e=>e.s===id).length,keep=[...list].sort((a,b)=>n(b.id)-n(a.id))[0],gone=new Set(list.filter(x=>x!==keep).map(x=>x.id));
  const seenTT=new Set();
  p.tt=p.tt.map(e=>gone.has(e.s)?{...e,s:keep.id}:e).filter(e=>{const k=e.d+' '+e.t+' '+e.s;if(seenTT.has(k))return false;seenTT.add(k);return true});
  for(const x of p.extras)if(gone.has(x.s))x.s=keep.id;
  for(const c of p.cancels)if(gone.has(c.s))c.s=keep.id;
  p.skips=[...new Set(p.skips.map(k=>{const q=k.split('|');if(gone.has(q[2])){q[2]=keep.id;return q.join('|')}return k}))];
  p.subjects=p.subjects.filter(x=>!gone.has(x.id));
  keep.type=ty;keep.short=String(keep.short).replace(/\s*\((t|p|theory|practical)\)\s*$/i,'');
  return keep;
}
function applyLive(){
  const A=LIVE.attendance;
  if(!A||!A.rows?.length)return false;
  const n0=S.profiles.length,p=liveProfile(A);if(!p)return false;const fresh=S.profiles.length>n0;
  if((p.liveAt||0)>=A.at){
    // same fetch as before: only follow a change in CUE's marked day, never undo a hand edit of "as of"
    const mk=markedOk()?LIVE.lastMarked:'',a=liveAsOf();
    if(p.liveMarked===undefined){p.liveMarked=mk;return true}
    if(mk!==(p.liveMarked||'')&&a!==p.asOf){p.asOf=a;p.liveMarked=mk;return true}
    return false}
  const nt=s=>String(s).toUpperCase().replace(/\s/g,''),added=[],seen=new Set(),off=[];
  for(const r of A.rows){
    const rn=String(r.name).toUpperCase().replace(/\s+/g,' ').trim(),ty=String(r.type).toUpperCase();
    // a course CUE now reports as one (Theory + Practical) that the board kept as separate subjects: merge them into one
    if(ty.includes('+')){const same=p.subjects.filter(x=>!seen.has(x.id)&&x.rname===rn&&nt(x.type)!==nt(ty));
      if(same.length>1&&!p.subjects.some(x=>x.rname===rn&&nt(x.type)===nt(ty)))mergeSubjects(p,same,ty)}
    // a subject takes one CUE row only, so Theory and Practical of one course stay apart
    let s=p.subjects.find(x=>!seen.has(x.id)&&x.rname===rn&&nt(x.type)===nt(ty));
    if(!s){const c=p.subjects.filter(x=>!seen.has(x.id)&&x.rname===rn);if(c.length===1&&!A.rows.some(o=>o!==r&&String(o.name).toUpperCase().replace(/\s+/g,' ').trim()===rn&&nt(o.type)===nt(c[0].type)))s=c[0]}
    if(!s){const m=matchIn(p.subjects.filter(x=>!seen.has(x.id)),rn,ty);if(m&&nz(m.rname)!==''&&!A.rows.some(o=>o!==r&&String(o.name).toUpperCase().replace(/\s+/g,' ').trim()===m.rname))s=m}
    if(!s){s={id:'S'+uid(),rname:rn,type:ty,short:rn.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),att:0,cond:0,counted:true};p.subjects.push(s);added.push(s.short)}
    s.att=Math.max(0,+r.att||0);s.cond=Math.max(+r.cond||0,s.att);s.counted=true;s.live=true;if(r.code)s.code=r.code;seen.add(s.id);
  }
  // a row CUE no longer reports (an old hand-entered one) stays visible but stops counting
  for(const s of p.subjects)if(!seen.has(s.id)){if(s.counted)off.push(s.short);s.counted=false;s.live=false}
  p.asOf=liveAsOf();p.liveMarked=markedOk()?LIVE.lastMarked:'';
  p.source='Live from CUE';p.liveAt=A.at;
  if(added.length&&!fresh)MSG=(MSG?MSG+' ':'')+'New from CUE: '+added.join(', ')+'. Give them timetable slots if they meet weekly.';
  if(off.length)MSG=(MSG?MSG+' ':'')+'Not on CUE any more, so no longer counted: '+off.join(', ')+'.';
  return true;
}
const TABS=[['ov','Overview'],['bunk','Can I bunk?'],['plan','Planner'],['upd','Update'],['tt','Timetable'],['prof','Profiles']];
function render(){
  const p=C();DAYS=build();FLAT=DAYS.flatMap(d=>d.list);
  $('#prof').innerHTML=S.profiles.map(q=>`<option value="${esc(q.id)}" ${q.id===p.id?'selected':''}>${esc(q.name)}</option>`).join('');
  $('#target').value=p.target;
  $('#meta').textContent=`Counts as of ${fD(p.asOf.split('T')[0])}, ${fT(p.asOf.split('T')[1]||'00:00')} · term ends ${fD(p.end)} · ${FLAT.length} classes left`;
  $('#tabs').innerHTML=TABS.map(([k,t])=>`<button class="${UI.tab===k?'on':''}" data-tab="${k}" aria-pressed="${UI.tab===k}">${t}</button>`).join('');
  $('#toast').innerHTML=MSG?`<div class="toast" role="status">${esc(MSG)}</div>`:'';MSG='';
  ({ov:rOv,bunk:rBunk,plan:rPlan,upd:rUpd,tt:rTT,prof:rProf}[UI.tab]||rOv)();
  drawSync();
}

// ---------- overview ----------
// CUE's own overall figure, shown beside the board's sum so any gap is visible
function cueLine(p,O){
  const V=LIVE.overall;if(!p.cue||!V||V.held==null)return '';
  const same=(+V.present===O.a||+V.present+(+V.co||0)===O.a)&&+V.held===O.c;
  return `<div class="lbl" style="margin-top:6px">CUE shows <b class="${same?'':'red'}">${esc(Number(V.pct).toFixed(2))}%</b> (${esc(V.present)}/${esc(V.held)})${same?'':'. The board’s subjects don’t add up to CUE’s total: check Update → Counts by subject for a row that shouldn’t count.'}</div>`;
}
// the medical-leave rule worked through, for now and for term end
function medPanel(p,R,M){
  const pc=v=>isFinite(v)?(v*100).toFixed(2)+'%':'—';
  const col=(a,c)=>{const r=c?a/c:NaN,inB=r>=MLO-1e-9&&r<MHI,f=withMed(a,c,M),use=inB?Math.max(0,Math.min(M,Math.floor(HI*c-a+1e-9))):0;
    return{a,c,r,inB,f,use,room:inB?Math.max(0,Math.floor(HI*c-a+1e-9)):0,why:!c?'—':r<MLO-1e-9?'No: below 74.50%, so medical leave doesn’t count':r>=MHI?'No: already 84.50% or more, so it isn’t needed':'Yes'}};
  const now=col(R.a,R.c),end=col(R.a+R.A,R.c+R.N),cue=cueMed();
  const row=(l,f)=>`<tr><td>${l}</td><td class="num">${f(now)}</td><td class="num">${f(end)}</td></tr>`;
  return `<h2>Medical leave</h2><p class="sub">CHRIST’s rule, as CUE states it: medical leave counts only towards the overall aggregate, at the end of the semester, and only if that aggregate (co-curricular included) is from 74.50% to 84.49%. It can lift you to 85% at most. Co-curricular hours always count and are already in "attended". Each subject’s own % is not changed by medical leave.</p>
  <div class="form"><span class="lbl">On CUE: <b>${cue} h</b></span><label class="lbl">Not on CUE yet (hours)<input type="number" id="medx" min="0" max="500" step="1" value="${esc(p.medx||0)}" style="width:90px"></label><span class="lbl">Counted: <b>${M} h</b></span></div>
  <table class="stack"><thead><tr><th>Step</th><th>Now</th><th>Term end${R.planned?' (with your plan)':' (attend everything)'}</th></tr></thead><tbody>
  ${row('Attended, co-curricular included / conducted',o=>`${o.a} / ${o.c}`)}
  ${row('Overall without medical leave',o=>pc(o.r))}
  ${row('Between 74.50% and 84.49%?',o=>esc(o.why))}
  ${row(`Medical leave that counts (of ${M} h)`,o=>o.inB?`${o.use} h`+(M>o.use?` (only ${o.room} h fit under 85%)`:''):'0 h')}
  ${row('Overall with medical leave',o=>`<b>${pc(o.f)}</b>`)}
  </tbody></table>`;
}
function rOv(){
  const p=C(),x=X(),skip=new Set(p.skips),ids=counted(),O=stats(ids,skip),R=stats(ids,skip),M=medHrs();
  if(M>0){O.budget=medBudget(O,x,M);O.budget85=medBudget(O,HI,M);O.end=withMed(O.a+O.A,O.c+O.N,M);O.max=withMed(O.a+O.N,O.c+O.N,M)}
  const left=O.budget-O.planned;
  const facts=[[O.safeNow,`classes you can bunk in a row from now and still be at ${p.target}%`],
    [left,`spare bunks before term end to finish at ${p.target}%`+(O.planned?` (after the ${O.planned} in your plan)`:'')],
    ...(hiOn()?[[O.max>=HI?O.budget85-O.planned:'—',`spare bunks before term end to finish at 85%`+(O.planned?' (after your plan)':'')]]:[]),
    [isFinite(O.end)?(O.end*100).toFixed(1)+'%':'—','at term end'+(O.planned?' with your plan':' if you attend everything')+(M>0?`, counting ${M} h medical leave`:'')]];
  const al=[];
  if(M>0)al.push(`You have <b>${M} h</b> of medical leave on CUE. It counts only towards overall, and only if you finish between 74.5% and 85% (it can lift you to 85% at most), so the overall spare bunks and term-end figure include it. Each subject's own numbers don't.`);
  const noSlot=DAYS.some(d=>!d.hol)?ids.filter(id=>stats([id],skip).N===0&&sub(id).cond>0&&!/EXTRA/i.test(sub(id).type)):[];
  if(noSlot.length)al.push(`<b>${noSlot.map(id=>esc(nm(id))).join(', ')}</b> ${noSlot.length>1?'have':'has'} no classes in the timetable, so ${noSlot.length>1?'they are':'it is'} projected as if no more classes happen, and the overall projection is too low. Add ${noSlot.length>1?'their':'its'} slots in Timetable.`);
  if(O.now<x)al.push(O.reach?`Overall is below ${esc(p.target)}%: attend <b>${O.need}</b> in a row and you get there on <b>${esc(fD(O.reach))}</b>.`:`Overall can't reach ${p.target}% by term end${noSlot.length?' on the current timetable':''}; the best you can do is ${P(O.max)}.`);
  for(const id of ids){const s=stats([id],skip);if(s.c&&s.max<x&&!noSlot.includes(id))al.push(`<b>${esc(nm(id))}</b> can't reach ${p.target}% by term end on the timetable; the best is ${P(s.max)}. Ask about extra classes, then add them in Timetable.`)}
  const rows=[...ids,'__all'].map(id=>{const L=id==='__all',s=L?O:stats([id],skip),spare=s.budget-s.planned,spare85=s.budget85-s.planned;
    return `<tr style="${L?'font-weight:800;border-top:2px solid var(--ink)':''}"><td>${L?'Overall':esc(nm(id))}${L?'':`<div class="meter"><i style="width:${Math.min(100,(s.now||0)*100)}%"></i><b style="left:${+p.target}%"></b></div>`}</td><td class="num ${cls(s.now,x)}">${P(s.now)}<br><span class="lbl">${s.a}/${s.c}</span></td><td class="num">${s.safeNow}</td><td class="num ${spare<0?'red':''}">${!(s.max>=x)?'—':spare}${s.planned?`<br><span class="lbl">${s.planned} planned</span>`:''}</td>${hiOn()?`<td class="num ${spare85<0?'red':''}">${!(s.max>=HI)?'—':spare85}</td>`:''}<td class="num">${s.need===0?'—':s.need}</td><td class="num ${s.reach||noSlot.includes(id)?'':'red'}">${s.reach==='na'?'—':s.reach==='now'?'Already':s.reach?esc(fD(s.reach)):noSlot.includes(id)?'No slots':'Not by end'}</td><td class="num ${cls(s.end,x)}">${P(s.end)}</td></tr>`}).join('');
  if(!projDate||projDate>p.end||projDate<p.asOf.slice(0,10)){const d=new Date();d.setDate(d.getDate()+14);projDate=ymd(d)>p.end?p.end:ymd(d)}
  const prow=[...ids.map(id=>({n:nm(id),s:stats([id],skip,projDate)})),{n:'Overall',s:stats(ids,skip,projDate),o:1}];
  $('#main').innerHTML=`<section style="margin-top:22px"><div class="hero"><div><div class="lbl">Overall right now</div><div class="big num ${cls(O.now,x)}">${isFinite(O.now)?esc((O.now*100).toFixed(2))+'<small>%</small>':'—'}</div><div class="lbl" style="margin-top:10px">${O.a} attended of ${O.c} conducted · ${esc(p.source||'')}</div>${cueLine(p,O)}</div>
  <div>${facts.map(([v,l],i)=>`<div class="fact"><b class="num ${i<facts.length-1&&(v<=0||v==='—')?'red':i===facts.length-1&&O.end<x?'red':''}">${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div></div>
  ${al.map(a=>`<div class="alert">${a}</div>`).join('')}</section>
  ${medPanel(p,R,M)}
  <h2>Subjects</h2><p class="sub">Each subject needs the target on its own, as well as overall. "Bunk now" is how many of that subject you can miss in a row from now and stay at the target. "Spare by term end" is how many you can miss in total and still finish at it, if you attend the rest${hiOn()?'; "Spare to 85%" is the same for finishing at 85%':''}.</p>
  <table class="stack"><thead><tr><th>Subject</th><th>Now</th><th>Bunk now</th><th>Spare by term end</th>${hiOn()?'<th>Spare to 85%</th>':''}<th>Need in a row</th><th>Reaches target</th><th>Term end</th></tr></thead><tbody>${rows}</tbody></table>
  <h2>Where will I be on…</h2><p class="sub">Attendance at the end of a chosen day, if you attend every class except those in your plan.</p>
  <div class="row"><input type="date" id="pdate" value="${esc(projDate)}" min="${esc(p.asOf.slice(0,10))}" max="${esc(p.end)}"><button class="sm" data-act="pq" data-v="7">+1 week</button><button class="sm" data-act="pq" data-v="end">Term end</button><span class="lbl">${FLAT.filter(c=>c.ds<=projDate).length} classes between now and then</span></div>
  <table class="stack" style="margin-top:14px"><thead><tr><th>Subject</th><th>Now</th><th>On ${esc(fD(projDate))}</th><th>Attended / conducted</th></tr></thead><tbody>${prow.map(r=>`<tr style="${r.o?'font-weight:800;border-top:2px solid var(--ink)':''}"><td>${esc(r.n)}</td><td class="num ${cls(r.s.now,x)}">${P(r.s.now)}</td><td class="num ${cls(r.s.end,x)}">${P(r.s.end)}</td><td class="num">${r.s.a+r.s.A} / ${r.s.c+r.s.N}</td></tr>`).join('')}</tbody></table>`;
}

// ---------- can I bunk ----------
function rBunk(){
  const p=C(),td=today(),dates=DAYS.filter(d=>d.list.length&&d.ds>=td).map(d=>d.ds);
  if(!dates.includes(calcDay)){calcDay=dates[0]||null;calcSel=new Set()}
  const day=DAYS.find(d=>d.ds===calcDay);
  const list=day?day.list.map(c=>{const inP=p.skips.includes(c.key);return `<label><input type="checkbox" data-ck="${esc(c.key)}" ${calcSel.has(c.key)||inP?'checked':''} ${inP?'disabled':''}><span class="t num">${fT(c.t)}</span><span>${esc(nm(c.s))}${c.ex?' <span class="lbl">(extra)</span>':''}${inP?' <span class="lbl">(in plan)</span>':''}</span></label>`}).join(''):'<p class="lbl">No classes left before term end.</p>';
  $('#main').innerHTML=`<h2>Can I bunk?</h2><p class="sub">Pick a day, tick the classes you want to skip (or the whole day), and see what happens. Anything already in your plan counts as skipped too.</p>
  <div class="calc"><div><div class="row"><label for="cday" class="lbl">Day</label><select id="cday" style="flex:1">${dates.slice(0,90).map(d=>`<option value="${d}" ${d===calcDay?'selected':''}>${esc(fD(d))}</option>`).join('')}</select></div>
  <div class="row" style="margin-top:10px"><button class="sm" data-act="call">Tick whole day</button><button class="sm" data-act="cnone">Clear</button></div><div class="cl">${list}</div></div><div id="cres"></div></div>`;
  verdict();
}
function verdict(){
  const p=C(),x=X(),keys=new Set(FLAT.map(c=>c.key)),sel=[...calcSel].filter(k=>keys.has(k));
  if(!calcDay||!sel.length){$('#cres').innerHTML='<div class="lbl">Verdict</div><div class="verdict">Tick a class to check</div><p class="lbl">The verdict checks every subject you’d skip, plus your overall.</p>';return}
  const base=new Set(p.skips),skip=new Set([...p.skips,...sel]),aff=[...new Set(FLAT.filter(c=>sel.includes(c.key)).map(c=>c.s))].filter(id=>sub(id)?.counted);
  const rows=aff.map(id=>({n:nm(id),b:stats([id],base),d:stats([id],skip,calcDay),e:stats([id],skip)}));
  rows.push({n:'Overall',b:stats(counted(),base),d:stats(counted(),skip,calcDay),e:stats(counted(),skip),o:1});
  let v,vc,why;
  const endBad=rows.filter(r=>r.e.end<x-1e-9&&r.b.end>=x-1e-9),already=rows.filter(r=>r.b.end<x-1e-9),dip=rows.filter(r=>r.d.end<x-1e-9);
  if(endBad.length){v='No';vc='red';why=`${endBad.map(r=>r.n).join(', ')} would finish below ${p.target}% even if you attend everything else.`}
  else if(already.length&&rows.length===already.length){v='Doesn’t matter much';vc='amb';why=`${already.map(r=>r.n).join(', ')} can't reach ${p.target}% by term end anyway.`}
  else if(dip.length){v='Yes, but risky';vc='amb';why=`${dip.map(r=>r.n).join(', ')} will be below ${p.target}% after that day. You can still recover by term end if you attend the rest.`}
  else{v='Yes, safe';vc='ok';why=`You stay at or above ${p.target}% everywhere, both after that day and at term end.`}
  $('#cres').innerHTML=`<div class="lbl">Bunk ${sel.length} class${sel.length>1?'es':''} on ${esc(fD(calcDay))}?</div><div class="verdict ${vc}">${v}</div><p style="margin:0 0 12px">${esc(why)}</p>
  <table class="stack"><thead><tr><th>Subject</th><th>Now</th><th>After that day</th><th>Term end</th><th>Spare left</th></tr></thead><tbody>${rows.map(r=>`<tr style="${r.o?'font-weight:800':''}"><td>${esc(r.n)}</td><td class="num ${cls(r.b.now,x)}">${P(r.b.now)}</td><td class="num ${cls(r.d.end,x)}">${P(r.d.end)}</td><td class="num ${cls(r.e.end,x)}">${P(r.e.end)}</td><td class="num">${r.e.max<x?'—':r.e.budget-r.e.planned}</td></tr>`).join('')}</tbody></table>
  <div class="row" style="margin-top:12px"><button class="pri" data-act="addplan">Add to my plan</button></div>`;
}

// ---------- planner ----------
function rPlan(){
  const p=C(),skip=new Set(p.skips),ids=counted(),x=X();let a=0,c=0;
  for(const id of ids){const s=sub(id);a+=+s.att||0;c+=+s.cond||0}
  const lim=showAll?Infinity:21;let shown=0,out=[];
  const td=today();
  for(const d of DAYS){
    if(shown>=lim)break;
    for(const k of d.list)if(ids.includes(k.s)){c++;if(!skip.has(k.key))a++}
    if(d.ds<td)continue;shown++;
    const dd=pd(d.ds);if(d.hol&&dd.getDay()===0&&!d.list.length)continue;
    const all=d.list.length&&d.list.every(k=>skip.has(k.key));
    out.push(`<div class="day ${d.hol?'hol':''}"><div class="d">${DOW[dd.getDay()]} ${dd.getDate()}<span>${MON[dd.getMonth()]}</span>${d.list.length?`<button class="sm" data-act="bday" data-d="${d.ds}">${all?'Attend day':'Bunk day'}</button>`:''}</div><div class="chips">${d.hol&&!d.list.length?esc(d.hol):d.list.length?d.list.map(k=>`<button class="chip ${skip.has(k.key)?'skip':''} ${k.ex?'ex':''}" data-key="${esc(k.key)}" aria-pressed="${skip.has(k.key)}"><i>${fT(k.t)}</i>${esc(nm(k.s))}</button>`).join(''):'<span class="lbl">No classes left</span>'}</div><div class="p num ${cls(c?a/c:NaN,x)}">${d.list.length?P(c?a/c:NaN):''}</div></div>`);
  }
  const keys=new Set(FLAT.map(c=>c.key)),n=p.skips.filter(k=>keys.has(k)).length;
  $('#main').innerHTML=`<h2>Planner</h2><p class="sub">Tap a class to mark it as a planned bunk (red), or bunk a whole day at once. Every number on the board assumes you attend the rest. Dashed boxes are extra classes. The right column is your overall % at the end of each day.</p>
  <div class="row"><button class="sm" data-act="more">${showAll?'Show the next 3 weeks':'Show all days to term end'}</button><button class="sm" data-act="clearplan">Clear plan</button><span class="lbl">${n?n+' planned bunks':'No bunks planned'}</span></div><div style="margin-top:10px">${out.join('')}</div>`;
}

// ---------- update ----------
function rUpd(){
  const p=C();if(LOGD<'2000')LOGD=today();
  const {hol,list}=dayList(LOGD),aD=p.asOf;
  list.forEach(e=>{if(!LOG[e.key])LOG[e.key]=(e.ds+'T'+e.t)<aD?'c':'p'});
  const L=LIVE;
  $('#main').innerHTML=`<h2>Live from CUE</h2>
  <div class="card"><p style="margin:0 0 8px">${p.cue?`<b>${esc(p.name)}</b> is linked to CUE. Whenever you're signed in to CUE in this browser, the extension fetches your attendance and this profile updates by itself.`:`<b>${esc(p.name)}</b> isn't linked to CUE, so its numbers are kept by hand. Link it in Profiles.`}</p>
  <p class="lbl" style="margin:0">${L.attendance?`Last fetched ${esc(agoT(L.attendance.at))}${L.cueSync?`, numbers as CUE had them on ${esc(new Date(L.cueSync).toLocaleString())}`:''}.`:'Nothing fetched yet.'}</p>
  <div class="row" style="margin-top:10px"><button class="pri" data-act="live">Refresh from CUE</button>${p.cue?'':'<button data-act="linkcue">Link this profile to CUE</button>'}</div></div>
  <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center">Paste report text instead</summary>
  <textarea id="paste" placeholder="1 CORPORATE VALUATION Theory 14 7 7 50.00&#10;2 DERIVATIVES Theory 17 14 3 82.35 …"></textarea>
  <button class="sm" data-act="parsepaste" style="margin-top:8px">Read pasted text</button></details>
  <div id="umsg" style="margin-top:10px;font-weight:600"></div>

  <h2>Mark a day</h2><p class="sub">Log what happened in class without waiting for the report. Classes before the "as of" time start on Skip so nothing is counted twice.</p>
  <div class="row"><label class="lbl" for="logd">Day</label><input type="date" id="logd" value="${esc(LOGD)}" max="${today()}"></div>
  ${hol?`<p class="lbl">${esc(hol)}. If a class was held anyway, add it as an extra class in Timetable.</p>`:''}
  ${list.length?`<table style="margin-top:10px"><tbody>${list.map(e=>`<tr><td>${esc(nm(e.s))}<div class="lbl">${fT(e.t)}${e.ex?' · extra':''}</div></td><td><span class="seg">${[['p','Present'],['a','Absent'],['c','Skip']].map(([v,t])=>`<button class="${LOG[e.key]===v?'on':''}" data-act="st" data-k="${esc(e.key)}" data-v="${v}">${t}</button>`).join('')}</span></td></tr>`).join('')}</tbody></table>
  <div class="row" style="margin-top:12px"><button class="pri" data-act="apply">Add to my counts</button>${UNDO?'<button data-act="undo">Undo last</button>':''}</div>`:'<p class="lbl">No classes on this day.</p>'}

  <h2>Counts by subject</h2><p class="sub">Edit numbers directly if needed. "Name on report" is how the PDF names the subject, so imports land in the right row. Untick "Counts" for things like Mentoring.</p>
  <div class="scroll"><table><thead><tr><th>Subject</th><th style="text-align:left">Name on report · type</th><th>Attended</th><th>Conducted</th><th>Counts</th><th></th></tr></thead><tbody>${p.subjects.map(s=>`<tr><td><input value="${esc(s.short)}" data-sub="${esc(s.id)}" data-f="short" aria-label="Short name" style="width:13em"></td><td style="text-align:left"><input value="${esc(s.rname)}" data-sub="${esc(s.id)}" data-f="rname" aria-label="Name on report" style="width:15em"> <input value="${esc(s.type)}" data-sub="${esc(s.id)}" data-f="type" aria-label="Type" style="width:8em"></td><td><input type="number" min="0" style="width:80px" data-sub="${esc(s.id)}" data-f="att" value="${+s.att||0}" aria-label="Attended"></td><td><input type="number" min="0" style="width:80px" data-sub="${esc(s.id)}" data-f="cond" value="${+s.cond||0}" aria-label="Conducted"></td><td><input type="checkbox" style="width:22px;height:22px;min-height:0" data-sub="${esc(s.id)}" data-f="counted" ${s.counted?'checked':''} aria-label="Counts"></td><td><button class="sm" data-act="sdel" data-id="${esc(s.id)}">${ARM==='S'+s.id?'Tap to confirm':'Remove'}</button></td></tr>`).join('')}</tbody></table></div>
  <div class="form" style="margin-top:12px"><label class="lbl">Short name<input id="ns"></label><label class="lbl">Name on report<input id="nr"></label><label class="lbl">Type<select id="nt"><option>THEORY</option><option>PRACTICAL</option><option>EXTRA CURRICULAR</option></select></label><label class="lbl">Attended<input id="na" type="number" min="0" value="0"></label><label class="lbl">Conducted<input id="nc" type="number" min="0" value="0"></label><button class="pri" data-act="sadd">Add subject</button></div>
  <div class="row" style="margin-top:16px"><label class="lbl" for="asof">Counts are as of</label><input type="datetime-local" id="asof" value="${esc(p.asOf)}"></div>`;
}
const norm=s=>String(s).toUpperCase().replace(/\s+/g,' ').trim(),nt=s=>norm(s).replace(/\s/g,'');
function parseReport(text,fname){
  const p=C(),flat=text.replace(/\s+/g,' ');
  const re=/(\d+)\s+([A-Za-z][A-Za-z ,&.()\-\/]*?)\s+(Theory|Practical|Extra\s*Curricular|Lab|Tutorial)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+(?:\.\d+)?)/gi;
  let m,rows=[];
  while((m=re.exec(flat)))rows.push({name:norm(m[2]),type:norm(m[3]),cond:+m[4],att:+m[5]});
  if(!rows.length)return'Couldn’t find any subject rows in that. Is it the Attendance Report from KP?';
  let upd=0,added=[];const used=new Set();
  for(const r of rows){
    let s=p.subjects.find(x=>!used.has(x.id)&&norm(x.rname)===r.name&&nt(x.type)===nt(r.type));
    if(!s){const c=p.subjects.filter(x=>!used.has(x.id)&&norm(x.rname)===r.name);if(c.length===1&&!rows.some(o=>o!==r&&o.name===r.name&&nt(o.type)===nt(c[0].type)))s=c[0]}
    if(!s){s={id:'S'+uid(),rname:r.name,type:r.type,short:r.name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),att:0,cond:0,counted:true};p.subjects.push(s);added.push(s.short)}
    s.att=r.att;s.cond=Math.max(r.cond,r.att);used.add(s.id);upd++;
  }
  const fm=/(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/.exec(fname||'');
  p.asOf=fm?`${fm[1]}-${fm[2]}-${fm[3]}T${fm[4]}:${fm[5]}`:nowLocal();
  p.source=(fname?'Report file':'Pasted report')+' · '+p.asOf.replace('T',' ');
  const t=rows.reduce((a,r)=>[a[0]+r.att,a[1]+r.cond],[0,0]);
  MSG=`Updated ${upd} subjects in ${p.name}: ${t[0]}/${t[1]} = ${P(t[0]/t[1])}.`+(added.length?` New: ${added.join(', ')}. If one of these is an existing subject, fix its "Name on report" and remove the duplicate.`:'');
  save();return MSG;
}
// ---------- timetable ----------
function opts(sel,all){return (all?`<option value="ALL">All classes that day</option>`:'')+C().subjects.map(s=>`<option value="${esc(s.id)}" ${s.id===sel?'selected':''}>${esc(s.short)}</option>`).join('')}
// ---------- class timetables ----------
// Picked automatically from the class and section CUE reports (e.g. "6BBA B BYC").
const PRESETS=[
 {id:'6bba-b',name:'6BBA B',match:/(^|[^0-9])6\s*B\.?\s?B\.?\s?A\.?\s*B\d?\b/i,end:'2027-03-05',thirdSat:true,workdays:[{date:'2026-12-19',label:'Third Saturday working day'}],
  // calendars this preset shipped with before; a profile still on one of them is moved to the current one
  was:['["2027-01-25",true,[["2026-12-23","2027-01-03"],["2027-01-14","2027-01-14"]]]'],
  holidays:[{from:'2026-12-23',to:'2027-01-03',label:'Christmas vacation (reopens Mon 4 Jan)'},{from:'2027-01-04',to:'2027-01-09',label:'Mid-sem exams (no classes)'},{from:'2027-01-14',to:'2027-01-14',label:'Makara Sankranti'},{from:'2027-01-26',to:'2027-01-26',label:'Republic Day'},{from:'2027-03-06',to:'2027-03-06',label:'Maha Shivaratri'}],
  subjects:{FM:['FINANCIAL MODELLING','THEORY'],DER:['DERIVATIVES','THEORY'],GBF:['GLOBAL BUSINESS FINANCE','THEORY'],CV:['CORPORATE VALUATION','THEORY'],
   PAT:['PREDICTIVE ANALYTICS IN FINANCE','THEORY'],PAP:['PREDICTIVE ANALYTICS IN FINANCE','PRACTICAL'],MA:['MANAGEMENT ACCOUNTING','THEORY'],LGE:['LAW, GOVERNANCE AND ETHICS','THEORY'],PRJ:['PROJECT','PRACTICAL']},
  tt:'1 10:00 FM|1 11:00 DER|1 14:00 GBF|1 15:00 CV|2 10:00 PAT|2 15:00 MA|3 10:00 FM|3 11:00 DER|3 15:00 LGE|4 10:00 MA|4 11:00 DER|4 13:00 LGE|4 14:00 PRJ|4 15:00 GBF|5 10:00 MA|5 11:00 FM|5 13:00 PAP|5 15:00 CV|6 09:00 CV|6 11:00 LGE|6 12:00 GBF'},
 {id:'6bcom-afa',name:'VI BCOM AFA',match:/(^|[^A-Z])(VI|6)\s*B\.?\s?COM.*AFA/i,end:'2027-03-05',thirdSat:true,workdays:[{date:'2026-12-19',label:'Third Saturday working day'}],
  was:['["2027-03-05",true,[["2026-12-23","2027-01-03"],["2027-01-04","2027-01-09"],["2027-01-14","2027-01-14"],["2027-01-26","2027-01-26"],["2027-03-06","2027-03-06"]]]'],
  holidays:[{from:'2026-12-23',to:'2027-01-03',label:'Christmas vacation'},{from:'2027-01-04',to:'2027-01-09',label:'Mid-sem exams (no classes)'},{from:'2027-01-14',to:'2027-01-14',label:'Makara Sankranti'},{from:'2027-01-26',to:'2027-01-26',label:'Republic Day'},{from:'2027-03-06',to:'2027-03-06',label:'Maha Shivaratri'}],
  subjects:{BF:['BEHAVIOURAL FINANCE','THEORY'],DLN:['DEEP LEARNING AND NATURAL LANGUAGE PROCESSING','THEORY'],DMHA:['DIGITAL MARKETING AND HUMAN RESOURCES APPLICATIONS','THEORY'],
   RMD:['RISK MANAGEMENT & DERIVATIVES','THEORY'],TL:['TAXATION LAWS -II','THEORY'],MEN:['MENTORING','THEORY']},
  tt:'1 10:00 TL|1 11:00 DLN|1 14:00 DMHA|1 15:00 RMD|2 10:00 TL|2 13:00 BF|2 14:00 DLN|2 15:00 DMHA|3 10:00 TL|3 13:00 RMD|3 15:00 BF|4 10:00 DLN|4 14:00 RMD|4 15:00 BF|5 10:00 BF|5 11:00 MEN|5 13:00 DMHA|5 15:00 RMD|6 09:00 DMHA|6 11:00 DLN|6 12:00 TL'}
];
// best subject in a list for a name (and Theory/Practical type); null if nothing close
function matchIn(subs,text,type,inner){
  const t=nz(text),prac=/PRAC|LAB/i.test(type||text);if(!t)return null;
  // subjects CUE reports come first, so a leftover row from another class can't win
  if(!inner){const live=subs.filter(s=>s.live);if(live.length&&live.length<subs.length){const m=matchIn(live,text,type,true);if(m)return m}}
  let top=null,ts=0;
  for(const s of subs){let v=0;
    for(const k of [s.id,s.short,s.rname,s.code]){const q=nz(k);if(!q)continue;
      // a contained name only counts if it is most of the other (DERIVATIVES is not RISK MANAGEMENT & DERIVATIVES)
      if(q===t)v=Math.max(v,3);else if(q.length>=3&&(t.includes(q)||q.includes(t))&&Math.min(q.length,t.length)/Math.max(q.length,t.length)>=0.6)v=Math.max(v,2)}
    if(v<2)for(const name of [s.rname,s.short]){const tw=words(text),cw=words(name);
      if(tw.length&&cw.length&&tw.length/cw.length>=0.6&&cw.length/tw.length>=0.6&&tw.every(w=>cw.some(c=>c.startsWith(w)||w.startsWith(c))))v=Math.max(v,1.5)}
    if(v&&(/PRAC/.test(nz(s.type))===prac))v+=0.5;
    if(v>ts){ts=v;top=s}}
  return ts>=1.5?top:null;
}
function presetFor(label){return PRESETS.find(x=>x.match.test(String(label||'')))||null}
// put a class timetable on a profile; subjects are matched by name, missing ones added
function usePreset(p,pr,full){
  const map={};
  for(const [k,[rn,ty]] of Object.entries(pr.subjects)){
    let s=matchIn(p.subjects,rn,ty);
    if(!s){s={id:'S'+uid(),rname:rn,type:ty,short:rn.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),att:0,cond:0,counted:!(p.cue&&LIVE.attendance?.rows?.length)};p.subjects.push(s)}
    map[k]=s.id;
  }
  // two preset slots that land on the same subject at the same time are kept once
  const seenTT=new Set();
  p.tt=pr.tt.split('|').map(x=>{const[d,t,k]=x.split(' ');return{d:+d,t,s:map[k]}}).filter(e=>{const k=e.d+' '+e.t+' '+e.s;if(seenTT.has(k))return false;seenTT.add(k);return true});
  // the class calendar only fills a profile that has none yet; holidays and term end set by hand are kept
  // the class calendar replaces a calendar only while it is empty, borrowed from another profile, or still an untouched preset calendar;
  // holidays, term end or third-Saturday set by hand are kept
  if(full&&(!p.holidays.length||p.calFrom==='inherited'||calOf(p)===calOf(PRESETS.find(x=>x.id===p.calFrom)))){p.holidays=JSON.parse(JSON.stringify(pr.holidays));p.workdays=JSON.parse(JSON.stringify(pr.workdays||[]));p.end=pr.end;p.thirdSat=pr.thirdSat;p.calFrom=pr.id}
  p.preset=pr.id;
}
// automatic mode: follow the class CUE reports for the profile linked to CUE
function applyClass(){
  const p=S.profiles.find(q=>q.cue);if(!p||(p.ttMode||'auto')!=='auto')return false;
  const A=LIVE.attendance;if(A?.reg&&p.cueReg&&LIVE.cueClassReg!==A.reg)return false;
  const pr=presetFor(LIVE.cueClass);if(!pr)return false;
  const first=p.preset!==pr.id,before=JSON.stringify(p.tt);
  usePreset(p,pr,first);
  if(first)MSG=(MSG?MSG+' ':'')+`Timetable set to ${pr.name}, matching the CUE class (${LIVE.cueClass}).`;
  return first||before!==JSON.stringify(p.tt);
}
// ---------- timetable import ----------
let IMP=null; // {items, layout, sheet, names:[{text, to}]}
const nz=v=>String(v||'').toUpperCase().replace(/&/g,'AND').replace(/[^A-Z0-9]/g,'');
const STOP=/^(THEORY|PRACTICAL|PRAC|LAB|AND|OF|IN|THE|FOR|CLASS|T|P)$/;
const words=v=>String(v||'').toUpperCase().replace(/&/g,' ').split(/[^A-Z0-9]+/).filter(w=>w.length>1&&!STOP.test(w));
function guessSubject(text){const m=matchIn(C().subjects,text);return m?m.id:'__new'}
async function importFile(f){
  if(!f)return;
  try{
    const r=await TTImport.readFile(f);
    if(r.error){MSG=r.error;IMP=null;render();return}
    const names=[...new Set(r.items.map(x=>x.subj))].map(text=>({text,to:guessSubject(text)}));
    IMP={...r,names,file:f.name,pid:C().id};
  }catch(e){MSG='Couldn’t read that file: '+(e.message||e);IMP=null}
  render();
}
function impHTML(){
  if(!IMP)return `<div class="card"><div class="row"><label class="lbl" for="ttfile" style="font-size:16px;color:var(--ink)"><b>Import from Excel or CSV</b></label>
  <input type="file" id="ttfile" accept=".csv,.xlsx,.xls,.xlsm,.ods,text/csv"><button class="sm" data-act="tttpl">Download a template</button></div>
  <p class="lbl" style="margin:8px 0 0">Days down the first column and times across the top (or the other way round), with subject names in the cells. A list with Day, Time and Subject columns works too. Lunch, Break and empty cells are skipped. You'll see a preview before anything changes.</p></div>`;
  const P=C(),DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const by=[1,2,3,4,5,6,0].map(d=>[d,IMP.items.filter(x=>x.d===d).sort((a,b)=>hm(a.t)-hm(b.t))]).filter(([,l])=>l.length);
  const map=Object.fromEntries(IMP.names.map(n=>[n.text,n.to]));
  const label=x=>{const to=map[x.subj];return to==='__skip'?'<s>'+esc(x.subj)+'</s>':to==='__new'?esc(x.subj)+' <span class="lbl">(new)</span>':esc(nm(to))};
  return `<div class="card" style="max-width:none"><p style="margin:0 0 6px"><b>Preview of ${esc(IMP.file)}</b>${IMP.sheet?` · sheet “${esc(IMP.sheet)}”`:''} · ${IMP.items.length} classes a week · read as ${esc(IMP.layout)}</p>
  <h3 style="margin:14px 0 6px;font-size:16px">Match the subjects</h3>
  <div class="scroll"><table><thead><tr><th>In your file</th><th style="text-align:left">On the board</th></tr></thead><tbody>${IMP.names.map((n,i)=>`<tr><td>${esc(n.text)}</td><td style="text-align:left"><select data-impmap="${i}" aria-label="Board subject for ${esc(n.text)}"><option value="__new" ${n.to==='__new'?'selected':''}>Add as a new subject</option><option value="__skip" ${n.to==='__skip'?'selected':''}>Leave out</option>${P.subjects.map(s=>`<option value="${esc(s.id)}" ${s.id===n.to?'selected':''}>${esc(s.short)}${s.type&&!/THEORY/i.test(s.type)?' ('+esc(s.type.toLowerCase())+')':''}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
  <h3 style="margin:14px 0 6px;font-size:16px">Week</h3>
  <div class="ttg">${by.map(([d,l])=>`<div><h3>${DAYN[d]}</h3>${l.map(x=>`<div class="lbl" style="color:var(--ink)"><b class="num">${fT(x.t)}</b> ${label(x)}</div>`).join('')}</div>`).join('')}</div>
  ${by.some(([d])=>d===0)?'<p class="lbl">Sunday classes are imported but Sunday counts as a holiday on the board.</p>':''}
  <div class="row" style="margin-top:14px"><button class="pri" data-act="ttapply">Replace my timetable with this</button><button data-act="ttcancel">Cancel</button></div></div>`;
}
function applyImport(){
  const P=C(),map={};if(IMP.pid&&IMP.pid!==P.id){IMP=null;render();return}
  for(const n of IMP.names){
    if(n.to==='__skip')continue;
    if(n.to==='__new'){
      const short=n.text.replace(/\b\w/g,c=>c.toUpperCase());
      const s={id:'S'+uid(),short,rname:norm(n.text),type:/prac|lab/i.test(n.text)?'PRACTICAL':'THEORY',att:0,cond:0,counted:true};
      P.subjects.push(s);map[n.text]=s.id;
    }else map[n.text]=n.to;
  }
  P.tt=IMP.items.filter(x=>map[x.subj]).map(x=>({d:x.d,t:x.t,s:map[x.subj]}));P.ttMode='manual';
  MSG=`Timetable replaced: ${P.tt.length} classes a week.`;IMP=null;save();
}
function modeHTML(p){
  const mode=p.ttMode||'auto',pr=PRESETS.find(x=>x.id===p.preset),cls=LIVE.cueClass;
  const note=mode==='auto'?(pr?`Following your CUE class${cls?` (${esc(cls)})`:''}: <b>${esc(pr.name)}</b>.`:cls?`No built-in timetable matches your CUE class (${esc(cls)}), so this one is kept as it is.`:'Will switch to your class timetable once the extension reads your CUE class.')
    :mode==='manual'?'Your own timetable. Edits here, or an import, keep it.':`Fixed to <b>${esc((pr||{}).name||mode)}</b>.`;
  return `<div class="row" style="margin:4px 0 16px"><label class="lbl" for="ttmode" style="font-size:16px;color:var(--ink)"><b>Timetable</b></label><select id="ttmode">
  <option value="auto" ${mode==='auto'?'selected':''}>Automatic, from my CUE class</option>${PRESETS.map(x=>`<option value="${x.id}" ${mode===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}<option value="manual" ${mode==='manual'?'selected':''}>My own</option></select>
  <span class="lbl">${note}</span></div>`;
}
function rTT(){
  const p=C(),f0=p.subjects[0]?.id||'';
  const lst=(arr,f,del)=>arr.length?arr.map((o,i)=>`<div class="tr">${f(o)}<button class="sm" data-act="${del}" data-i="${i}" aria-label="Remove">✕</button></div>`).join(''):'<p class="lbl">None yet.</p>';
  $('#main').innerHTML=`<h2>Weekly timetable</h2>${modeHTML(p)}${impHTML()}<div style="height:18px"></div><p class="sub">Only classes that count toward attendance need to be here. Each row is a one-hour slot for ${esc(p.name)}.</p>
  <div class="ttg">${[1,2,3,4,5,6,...(p.tt.some(e=>+e.d===0)?[0]:[])].map(d=>`<div><h3>${DAYN[d]}</h3>${p.tt.map((e,i)=>({e,i})).filter(o=>+o.e.d===d).sort((a,b)=>hm(a.e.t)-hm(b.e.t)).map(({e,i})=>`<div class="tr"><input type="time" value="${esc(e.t)}" data-tt="${i}" data-f="t" aria-label="Start time"><select data-tt="${i}" data-f="s" aria-label="Subject">${opts(e.s)}</select><button class="sm" data-act="ttdel" data-i="${i}" aria-label="Remove">✕</button></div>`).join('')}<button class="sm" data-act="ttadd" data-d="${d}">+ Add class</button></div>`).join('')}</div>
  <h2>Extra classes</h2><p class="sub">Classes taken on top of the timetable. They count in every projection and can be planned as bunks.</p>
  <div class="lst">${lst(p.extras,o=>`<span>${esc(fD(o.date))}</span><span>${fT(o.t)}</span><span>${esc(nm(o.s))}</span><span>${+o.n||1} hr</span>`,'xdel')}</div>
  <div class="form"><label class="lbl">Date<input type="date" id="xd" value="${today()}"></label><label class="lbl">Start<input type="time" id="xt" value="16:00"></label><label class="lbl">Subject<select id="xs">${opts(f0)}</select></label><label class="lbl">Hours<input type="number" id="xn" value="1" min="1" max="12"></label><button class="pri" data-act="xadd">Add extra class</button></div>
  <h2>Cancelled classes</h2><p class="sub">A class (or a whole day) that won't happen. It's removed from what's left to attend.</p>
  <div class="lst">${lst(p.cancels,o=>`<span>${esc(fD(o.date))}</span><span>${o.s==='ALL'?'All classes':esc(nm(o.s))}</span><span class="lbl">${esc(o.label||'')}</span>`,'kdel')}</div>
  <div class="form"><label class="lbl">Date<input type="date" id="kd" value="${today()}"></label><label class="lbl">Subject<select id="ks">${opts('ALL',true)}</select></label><label class="lbl">Reason<input id="kl" placeholder="Optional"></label><button class="pri" data-act="kadd">Add cancellation</button></div>
  <h2>Holidays &amp; term</h2>
  <div class="lst">${lst(p.holidays,o=>`<span>${esc(fD(o.from))}${o.to&&o.to!==o.from?' – '+esc(fD(o.to)):''}</span><span>${esc(o.label||'')}</span>`,'hdel')}</div>
  <div class="form"><label class="lbl">From<input type="date" id="hf"></label><label class="lbl">To<input type="date" id="ht"></label><label class="lbl">Label<input id="hl" placeholder="Holiday"></label><button class="pri" data-act="hadd">Add holiday</button></div>
  <h2>Working Saturdays</h2><p class="sub">Third Saturdays that are working days, so their classes still count.</p>
  <div class="lst">${lst(p.workdays||[],o=>`<span>${esc(fD(o.date))}</span><span>${esc(o.label||'')}</span>`,'wdel')}</div>
  <div class="form"><label class="lbl">Date<input type="date" id="wd"></label><label class="lbl">Label<input id="wl" placeholder="Working day"></label><button class="pri" data-act="wadd">Add working day</button></div>
  <div class="row" style="margin-top:18px"><label class="row"><input type="checkbox" id="thirdsat" style="width:22px;height:22px;min-height:0" ${p.thirdSat?'checked':''}> Third Saturday of every month is a holiday</label></div>
  <div class="row" style="margin-top:10px"><label class="lbl" for="enddate">Last day of classes</label><input type="date" id="enddate" value="${esc(p.end)}"></div>`;
}

// ---------- profiles ----------
function rProf(){
  $('#main').innerHTML=`<h2>Profiles</h2><p class="sub">One profile per register: yours, a friend's, another class. Each keeps its own counts, timetable, holidays, target and bunk plan. The profile linked to CUE takes the live numbers from your CUE sign-in.</p>
  <table class="stack"><thead><tr><th>Name</th><th>Now</th><th>CUE</th><th></th></tr></thead><tbody>${S.profiles.map(q=>{let a=0,c=0;q.subjects.filter(s=>s.counted).forEach(s=>{a+=+s.att;c+=+s.cond});return `<tr><td><input value="${esc(q.name)}" data-pn="${esc(q.id)}" aria-label="Profile name"></td><td class="num">${c?(a/c*100).toFixed(2)+'%':'—'} <span class="lbl">${a}/${c}</span></td><td>${q.cue?'<b>Linked</b>':(q.cueReg?`<span class="lbl">Own sign-in (${esc(q.cueReg)})</span> `:'')+`<button class="sm" data-act="linkcue" data-id="${esc(q.id)}">${ARM==='R'+q.id||ARM==='L'+q.id?'Tap to confirm':'Link'}</button>`}</td><td><div class="row" style="justify-content:flex-end">${q.id===S.active?'<span class="lbl">In use</span>':`<button class="sm" data-act="puse" data-id="${esc(q.id)}">Use</button>`}${S.profiles.length>1?`<button class="sm" data-act="pdel" data-id="${esc(q.id)}">${ARM==='P'+q.id?'Tap to confirm':'Delete'}</button>`:''}</div></td></tr>`}).join('')}</tbody></table>
  <div class="form" style="margin-top:12px"><label class="lbl">New profile name<input id="np" placeholder="e.g. Alok"></label><label class="lbl">Start from<select id="npf"><option value="copy">Copy of ${esc(C().name)} (counts at zero)</option><option value="blank">Blank</option></select></label><button class="pri" data-act="padd">Create profile</button></div>
  <h2>Backup</h2><p class="sub">Copy this text to keep a backup or move your board to another browser. To bring over the profiles from the Attendance Board page on Claude, copy its backup from its Profiles tab and load it here. A single profile in the old tracker's format is added as a new profile.</p>
  <textarea id="bk">${esc(JSON.stringify(S))}</textarea><div class="row" style="margin-top:8px"><button data-act="copy">Copy</button><button data-act="load">Load pasted backup</button></div>`;
}

// ---------- events ----------
function arm(k){if(ARM===k){ARM='';return true}ARM=k;render();return false}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act],[data-key],[data-tab]');if(!b)return;
  const p=C();
  if(b.dataset.tab){UI.tab=b.dataset.tab;try{localStorage.setItem(UK,JSON.stringify(UI))}catch(x){}ARM='';render();scrollTo(0,0);return}
  if(b.dataset.key){const k=b.dataset.key,i=p.skips.indexOf(k);i<0?p.skips.push(k):p.skips.splice(i,1);save();return}
  const a=b.dataset.act,i=+b.dataset.i,id=b.dataset.id;
  if(a!=='sdel'&&a!=='pdel'&&a!=='linkcue'&&a!=='load')ARM='';if(a==='linkcue'&&ARM.startsWith('R')&&ARM!=='R'+(id||p.id))ARM='';
  if(a==='tgt'){p.target=+b.dataset.v;save()}
  else if(a==='tttpl'){const u=URL.createObjectURL(new Blob([TTImport.template],{type:'text/csv'}));const l=document.createElement('a');l.href=u;l.download='timetable-template.csv';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
  else if(a==='ttapply'){if(IMP)applyImport()}
  else if(a==='ttcancel'){IMP=null;render()}
  else if(a==='live'){Store.refresh().then(m=>{MSG=m;render()})}
  else if(a==='linkcue'){const q=S.profiles.find(x=>x.id===(id||p.id));if(!q)return;const rr=LIVE.attendance?.reg;if(q.cueReg&&rr&&q.cueReg!==rr&&!arm('R'+q.id)){MSG=`${q.name} takes the numbers of register no. ${q.cueReg}. Tap Link again only if it should take register no. ${rr} instead.`;render();return}if(!(q.cueReg&&rr&&q.cueReg!==rr)&&q.subjects.some(s=>s.cond>0)&&!arm('L'+q.id)){MSG=`Linking ${q.name} to CUE replaces its counts with the numbers from your CUE sign-in. Tap Link again to go ahead.`;render();return}S.profiles.forEach(x=>x.cue=false);q.cue=true;q.liveAt=0;const r=LIVE.attendance?.reg;if(r){S.profiles.forEach(x=>{if(x.cueReg===r)delete x.cueReg});q.cueReg=r}applyLive();MSG=q.name+' is now linked to CUE.';save()}
  else if(a==='pq'){if(b.dataset.v==='end')projDate=p.end;else{const d=new Date();d.setDate(d.getDate()+7);projDate=ymd(d)}render()}
  else if(a==='call'){const d=DAYS.find(d=>d.ds===calcDay);if(d)d.list.forEach(c=>calcSel.add(c.key));rBunk()}
  else if(a==='cnone'){calcSel.clear();rBunk()}
  else if(a==='addplan'){for(const k of calcSel)if(!p.skips.includes(k))p.skips.push(k);calcSel.clear();MSG='Added to your plan.';save()}
  else if(a==='more'){showAll=!showAll;rPlan()}
  else if(a==='clearplan'){p.skips=[];save()}
  else if(a==='bday'){const d=DAYS.find(x=>x.ds===b.dataset.d);if(!d)return;const all=d.list.every(k=>p.skips.includes(k.key));d.list.forEach(k=>{const j=p.skips.indexOf(k.key);if(all&&j>=0)p.skips.splice(j,1);else if(!all&&j<0)p.skips.push(k.key)});save()}
  else if(a==='parsepaste'){const r=parseReport($('#paste').value,'');if($('#umsg'))$('#umsg').textContent=r}
  else if(a==='st'){LOG[b.dataset.k]=b.dataset.v;rUpd()}
  else if(a==='apply'){if(LOGD>today()){MSG='That day hasn’t happened yet.';render();return}
    const U={id:p.id,asOf:p.asOf,source:p.source,subs:{},skips:[]};let pr=0,ab=0;dayList(LOGD).list.forEach(c=>{const st=LOG[c.key]||'c',s=sub(c.s);if(!s||st==='c')return;U.subs[s.id]=U.subs[s.id]||{att:0,cond:0};s.cond++;U.subs[s.id].cond++;if(st==='p'){s.att++;U.subs[s.id].att++;pr++}else ab++;const j=p.skips.indexOf(c.key);if(j>=0){p.skips.splice(j,1);U.skips.push(c.key)}});
    for(const sid in U.subs){const s=sub(sid);U.subs[sid].now=[s.att,s.cond]}
    const end=LOGD+'T23:59';if(end>p.asOf)p.asOf=end;U.newAsOf=p.asOf;p.source='Logged by hand · '+fD(LOGD);UNDO=U;LOG={};MSG=`Added ${pr} present and ${ab} absent for ${fD(LOGD)}.`;save()}
  else if(a==='undo'&&UNDO){const q=S.profiles.find(x=>x.id===UNDO.id);
    if(q){for(const [sid,d] of Object.entries(UNDO.subs)){const s=q.subjects.find(x=>x.id===sid);if(s&&s.att===d.now[0]&&s.cond===d.now[1]){s.att=Math.max(0,s.att-d.att);s.cond=Math.max(s.att,s.cond-d.cond)}}
      for(const k of UNDO.skips)if(!q.skips.includes(k))q.skips.push(k);if(q.asOf===UNDO.newAsOf){q.asOf=UNDO.asOf;q.source=UNDO.source}}
    UNDO=null;LOG={};MSG='Undone.';save()}
  else if(a==='sadd'){const sh=$('#ns').value.trim(),rn=$('#nr').value.trim();if(!sh&&!rn){$('#ns').focus();return}p.subjects.push({id:'S'+uid(),short:sh||rn,rname:norm(rn||sh),type:$('#nt').value,att:Math.max(0,+$('#na').value||0),cond:Math.max(+$('#na').value||0,+$('#nc').value||0),counted:true});MSG='Subject added. Give it slots in Timetable.';save()}
  else if(a==='sdel'){if(!arm('S'+id))return;p.subjects=p.subjects.filter(s=>s.id!==id);p.tt=p.tt.filter(t=>t.s!==id);p.extras=p.extras.filter(t=>t.s!==id);p.cancels=p.cancels.filter(t=>t.s!==id);p.skips=p.skips.filter(k=>k.split('|')[2]!==id);save()}
  else if(a==='ttdel'){p.tt.splice(i,1);p.ttMode='manual';save()}
  else if(a==='ttadd'){const d=+b.dataset.d,l=p.tt.filter(e=>+e.d===d).map(e=>hm(e.t)),t=l.length?Math.min(Math.max(...l)+60,17*60):600;if(!p.subjects.length){MSG='Add a subject first (Update tab).';render();return}p.tt.push({d,t:pad(Math.floor(t/60))+':'+pad(t%60),s:p.subjects[0].id});p.ttMode='manual';save()}
  else if(a==='xdel'){p.extras.splice(i,1);save()}
  else if(a==='kdel'){p.cancels.splice(i,1);save()}
  else if(a==='hdel'){p.holidays.splice(i,1);save()}
  else if(a==='wdel'){(p.workdays||[]).splice(i,1);save()}
  else if(a==='xadd'){const date=$('#xd').value,t=$('#xt').value;if(!date||!t||!$('#xs').value){$('#xd').focus();return}p.extras.push({id:uid(),date,t,s:$('#xs').value,n:Math.min(12,Math.max(1,Math.floor(+$('#xn').value||1)))});MSG='Extra class added.';save()}
  else if(a==='kadd'){const date=$('#kd').value;if(!date){$('#kd').focus();return}p.cancels.push({date,s:$('#ks').value,label:$('#kl').value.trim()});MSG='Cancellation added.';save()}
  else if(a==='hadd'){const f=$('#hf').value;if(!f){$('#hf').focus();return}const t=$('#ht').value||f;p.holidays.push({from:f<=t?f:t,to:f<=t?t:f,label:$('#hl').value.trim()||'Holiday'});save()}
  else if(a==='wadd'){const w=$('#wd').value;if(!w){$('#wd').focus();return}p.workdays=p.workdays||[];if(!p.workdays.some(x=>x.date===w))p.workdays.push({date:w,label:$('#wl').value.trim()||'Working day'});save()}
  else if(a==='puse'){S.active=id;calcDay=null;calcSel.clear();LOG={};UNDO=null;IMP=null;save()}
  else if(a==='pdel'){if(!arm('P'+id))return;{const q=S.profiles.find(x=>x.id===id),A=LIVE.attendance;if(q?.cueReg&&A?.reg===q.cueReg){S.dropped=S.dropped||{};S.dropped[q.cueReg]=A.at}}S.profiles=S.profiles.filter(q=>q.id!==id);if(S.active===id){S.active=S.profiles[0].id;calcDay=null;calcSel.clear();LOG={};UNDO=null;IMP=null}save()}
  else if(a==='padd'){IMP=null;calcDay=null;calcSel.clear();LOG={};UNDO=null;const name=$('#np').value.trim()||'New profile',cp=$('#npf').value==='copy';const q=cp?JSON.parse(JSON.stringify(p)):{asOf:nowLocal(),end:p.end,target:p.target,thirdSat:p.thirdSat,subjects:[],tt:[],holidays:JSON.parse(JSON.stringify(p.holidays)),workdays:JSON.parse(JSON.stringify(p.workdays||[])),extras:[],cancels:[]};
    Object.assign(q,{id:'p'+uid(),name,skips:[],source:'New profile',asOf:nowLocal(),cue:false,liveAt:0});delete q.cueReg;q.subjects.forEach(s=>{s.att=0;s.cond=0});S.profiles.push(q);S.active=q.id;UI.tab='upd';MSG='Profile created. Enter its current counts below or drop its report.';save()}
  else if(a==='copy'){const t=$('#bk').value;try{navigator.clipboard.writeText(t).then(()=>{MSG='Copied.';render()},()=>{MSG='Copy was blocked. Select the text and copy it yourself.';render()})}catch(x){MSG='Copy was blocked. Select the text and copy it yourself.';render()}}
  else if(a==='load'){if(ARM!=='B')BK=$('#bk').value;const txt=BK;if(!arm('B')){MSG='Loading replaces every profile on this board. Tap Load again to go ahead.';render();$('#bk').value=txt;return}const old=JSON.stringify(S);try{const n=JSON.parse(txt);
    if(n&&n.v===2&&Array.isArray(n.profiles)&&n.profiles.length){const had=S.profiles.find(x=>x.cue);S=fixBoard(n);if(!S.profiles.some(x=>x.cue)){const m=S.profiles.find(x=>had&&x.name===had.name)||S.profiles[0];m.cue=true;m.liveAt=0}applyLive();MSG='Backup loaded.'}
    else if(n&&Array.isArray(n.subjects)&&Array.isArray(n.tt)){const q=fixProfile(Object.assign({end:p.end,asOf:nowLocal()},n,{id:'p'+uid(),name:'Imported',cue:false}),p);delete q.cueReg;delete q.v;delete q.savedAt;S.profiles.push(q);S.active=q.id;MSG='Imported as a new profile.'}
    else throw 0;IMP=null;calcDay=null;LOG={};UNDO=null;render();save()}catch(x){S=JSON.parse(old);MSG='That text isn’t a backup this board can read. Nothing was changed.';render()}}
});
document.addEventListener('change',e=>{
  const t=e.target,p=C();
  if(t.id==='prof'){S.active=t.value;calcDay=null;calcSel.clear();LOG={};UNDO=null;IMP=null;save()}
  else if(t.id==='medx'){p.medx=Math.max(0,Math.min(500,+t.value||0));save()}
  else if(t.id==='target'){const v=+t.value;if(v>0&&v<100){p.target=v;save()}}
  else if(t.id==='cday'){calcDay=t.value;calcSel.clear();rBunk()}
  else if(t.dataset.ck){t.checked?calcSel.add(t.dataset.ck):calcSel.delete(t.dataset.ck);verdict()}
  else if(t.id==='pdate'){if(t.value){projDate=t.value;rOv()}}
  else if(t.id==='logd'){if(t.value){LOGD=t.value;LOG={};rUpd()}}
  else if(t.id==='asof'){if(t.value){p.asOf=t.value.slice(0,16);save()}}
  else if(t.id==='thirdsat'){p.thirdSat=t.checked;save()}
  else if(t.id==='enddate'){if(t.value){p.end=t.value;save()}}
  else if(t.id==='ttfile'){importFile(t.files[0]);t.value=''}
  else if(t.dataset.impmap!==undefined){if(IMP){IMP.names[+t.dataset.impmap].to=t.value;rTT()}}
  else if(t.dataset.pn){const q=S.profiles.find(x=>x.id===t.dataset.pn);if(q&&t.value.trim()){q.name=t.value.trim();save()}}
  else if(t.dataset.sub){const s=sub(t.dataset.sub);if(!s)return;const f=t.dataset.f;
    if(f==='counted')s.counted=t.checked;else if(f==='att'||f==='cond'){s[f]=Math.max(0,+t.value||0);if(s.att>s.cond)s.cond=s.att}else if(t.value.trim())s[f]=f==='rname'||f==='type'?norm(t.value):t.value.trim();save()}
  else if(t.dataset.tt!==undefined){const o=p.tt[+t.dataset.tt];if(o&&t.value){o[t.dataset.f]=t.value;p.ttMode='manual';save()}}
  else if(t.id==='ttmode'){const v=t.value;if(v==='auto'){p.ttMode='auto';p.preset='';if(!applyClass())MSG=LIVE.cueClass?`No built-in timetable for ${LIVE.cueClass} yet; keeping the current one.`:'The timetable will follow your CUE class as soon as the extension has read it.'}else if(v==='manual'){p.ttMode='manual'}else{const pr=PRESETS.find(x=>x.id===v);if(pr){usePreset(p,pr,true);p.ttMode=pr.id;MSG='Timetable set to '+pr.name+'.'}}save()}
});

new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
Store.load(d=>{
  if(d.board&&d.board.v===2&&d.board.profiles?.length)S=fixBoard(d.board);
  for(const k of LKEYS)if(d[k]!==undefined)LIVE[k]=d[k];
  const ch=applyLive(),cl=applyClass();if(ch||cl)Store.saveBoard(S);
  render();
  // the fetch time alone changing is not a change worth re-drawing for
  const sig=()=>JSON.stringify(S,(k,v)=>k==='liveAt'||k==='liveMarked'?undefined:v);
  Store.onLive(o=>{const m0=medHrs();Object.assign(LIVE,o);const before=sig(),ch=applyLive(),cl=applyClass();
    // medical leave changes the overall figures, so a change there is worth a re-draw
    if(!(ch||cl))return medHrs()!==m0?render():drawSync();
    Store.saveBoard(S);
    // re-draw only when something changed, so a routine refresh doesn't wipe what's being typed
    if(sig()!==before)render();else drawSync()});
  Store.onBoard(n=>{if(n&&n.v===2&&n.profiles?.length&&(+n.savedAt||0)>(+S.savedAt||0)){S=fixBoard(n);if(!S.profiles.some(q=>q.id===S.active))S.active=S.profiles[0].id;render()}});
});
}
