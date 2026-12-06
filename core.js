// Kernlogik: alles in ganzen Minuten
const MONTHS=['2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01'];
const SCHEMA=4;

const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const hm=t=>{const[a,b]=(t||'0:0').split(':').map(Number);return (a||0)*60+(b||0)};
const dur=(s,e,p)=>{let a=hm(s),b=hm(e);if(b<=a)b+=1440;return b-a-(+p||0)};
const autoPause=(d,s,e)=>d<'2026-09-01'?0:(dur(s,e,0)>360?30:0);
const fmt=m=>m==null?'–':(m/60).toFixed(2).replace('.',',');
const fmtSigned=m=>m==null?'–':(m>0?'+':'')+fmt(m);
const mOf=d=>(d||'').slice(0,7);
const yOf=d=>+(d||'').slice(0,4);
const H=h=>Math.round(h*60);
const numOrNull=v=>{ if(v===null||v===undefined||v==='') return null; const n=Number(String(v).replace(',','.')); return Number.isFinite(n)?n:null; };

function defaults(){
  const now=new Date().toISOString();
  return {
    schema:SCHEMA,
    deviceId:uid(),
    revision:0,
    updatedAt:now,
    soll:{'2026-02':H(112),'2026-03':H(123.2),'2026-04':H(112),'2026-05':H(100.8),'2026-06':H(117.8),'2026-07':H(128.8),'2026-08':H(117.6),'2026-09':H(123.2),'2026-10':H(123.2),'2026-11':H(117.6),'2026-12':H(123.2)},
    hist:{'2026-02':H(97),'2026-03':H(119),'2026-04':H(116),'2026-05':H(103),'2026-06':H(113)},
    incomplete:{'2026-07':true},
    days:[
      {date:'2026-07-02',start:'17:00',end:'22:00'},
      {date:'2026-07-03',start:'17:00',end:'22:00'},
      {date:'2026-07-05',start:'10:00',end:'17:00'},
      {date:'2026-07-06',start:'16:00',end:'22:00'},
      {date:'2026-07-07',start:'19:00',end:'22:00'},
    ].map(d=>({id:uid(),...d,pause:0,note:'',kind:'work',updatedAt:now})),
    closures:['2026-12-24','2026-12-25','2026-12-26','2026-12-31','2027-01-01'].map(date=>({id:uid(),date,ausfall:null,vor:0,ausgl:0,note:'',updatedAt:now})),
    vac:{
      jahr:24,zusatz:6,
      baseJahr:null,baseZusatz:null,baseLegacyTotal:0,
      entries:[]
    },
    exit:{
      date:'2027-01-15',
      anspruch2026:30,
      genommen2026:null,
      uebertrag2026nach2027:null,
      anspruch2027:null,
      genommen2027:null,
      annahmeMonate2027:1,
      notiz:''
    },
    notes:[],
    reminders:[],
    settings:{showCalendar:true, showNotes:true, showReminders:true},
    trash:{days:[],vacEntries:[],closures:[],notes:[],reminders:[]},
    devices:[]
  };
}

function ensureMeta(s){
  if(!s || typeof s!=='object') return s;
  if(s.schema==null) s.schema=1;
  if(!s.deviceId) s.deviceId=uid();
  if(typeof s.revision!=='number') s.revision=0;
  if(!s.updatedAt) s.updatedAt=new Date().toISOString();
  return s;
}

function migrate(old){
  if(!old || typeof old!=='object') return defaults();
  const now=new Date().toISOString();
  const s=JSON.parse(JSON.stringify(old));
  ensureMeta(s);
  const fromSchema = +s.schema || 1;

  if(fromSchema < 2){
    s.schema=2;
    s.updatedAt=now;
    s.revision=(+s.revision||0)+1;
    s.days=(Array.isArray(s.days)?s.days:[]).map(d=>({
      id:d.id||uid(), date:d.date||'', start:d.start||'', end:d.end||'',
      pause:+d.pause||0, note:d.note||'', kind:d.kind||'work', updatedAt:d.updatedAt||now
    }));
    s.closures=(Array.isArray(s.closures)?s.closures:[]).map(c=>{
      const nach=+c.nach||0;
      return { id:c.id||uid(), date:c.date||'', ausfall:(c.ausfall==null||c.ausfall==='')?null:+c.ausfall, vor:+c.vor||0, ausgl:(+c.ausgl||0)+nach, note:c.note||'', updatedAt:c.updatedAt||now };
    });
    const v=s.vac&&typeof s.vac==='object'?s.vac:{};
    const legacyBase = v.baseLegacyTotal!=null ? +v.baseLegacyTotal||0 : (+v.base||0);
    s.vac={
      jahr: v.jahr==null?24:+v.jahr, zusatz: v.zusatz==null?6:+v.zusatz,
      baseJahr: (v.baseJahr===undefined?null:(v.baseJahr==null||v.baseJahr===''?null:+v.baseJahr)),
      baseZusatz: (v.baseZusatz===undefined?null:(v.baseZusatz==null||v.baseZusatz===''?null:+v.baseZusatz)),
      baseLegacyTotal: legacyBase,
      entries:(Array.isArray(v.entries)?v.entries:[]).map(e=>({id:e.id||uid(),date:e.date||'',type:e.type==='zusatz'?'zusatz':'jahr',note:e.note||'',updatedAt:e.updatedAt||now}))
    };
    s.exit = (s.exit&&typeof s.exit==='object') ? s.exit : {date:'2027-01-15', anspruch2026:(+s.vac.jahr||0)+(+s.vac.zusatz||0), genommen2026:null, uebertrag2026nach2027:null, anspruch2027:null, genommen2027:null, annahmeMonate2027:1, notiz:''};
    s.hist=s.hist&&typeof s.hist==='object'?s.hist:{}; s.soll=s.soll&&typeof s.soll==='object'?s.soll:{}; s.incomplete=s.incomplete&&typeof s.incomplete==='object'?s.incomplete:{};
  }
  if((+s.schema||1) < 3){
    s.notes=Array.isArray(s.notes)?s.notes:[]; s.reminders=Array.isArray(s.reminders)?s.reminders:[]; s.schema=3; s.updatedAt=s.updatedAt||now;
  }
  if((+s.schema||1) < 4){
    s.settings = (s.settings&&typeof s.settings==='object') ? s.settings : {showCalendar:true,showNotes:true,showReminders:true};
    s.trash = (s.trash&&typeof s.trash==='object') ? s.trash : {days:[],vacEntries:[],closures:[],notes:[],reminders:[]};
    s.devices = Array.isArray(s.devices) ? s.devices : [];
    s.schema=4; s.updatedAt=s.updatedAt||now;
  }
  return normalize4(s);
}

function normalize2(s){ return normalize4(s); }
function normalize3(s){ return normalize4(s); }
function normalize4(s){
  if(!s || typeof s!=='object') return defaults();
  ensureMeta(s);
  s.schema=4;
  s.days=(Array.isArray(s.days)?s.days:[]).map(d=>({
    id:d.id||uid(),
    date:d.date||'',
    start:d.start||'',
    end:d.end||'',
    pause:+d.pause||0,
    note:d.note||'',
    kind:d.kind||'work',
    updatedAt:d.updatedAt||s.updatedAt
  }));
  s.closures=(Array.isArray(s.closures)?s.closures:[]).map(c=>{
    const hadNach=Object.prototype.hasOwnProperty.call(c,'nach');
    const nach=hadNach?+c.nach||0:0;
    return {
      id:c.id||uid(),
      date:c.date||'',
      ausfall:(c.ausfall==null||c.ausfall==='')?null:+c.ausfall,
      vor:+c.vor||0,
      ausgl:(+c.ausgl||0)+nach,
      note:c.note||'',
      updatedAt:c.updatedAt||s.updatedAt
    };
  });
  const v=s.vac&&typeof s.vac==='object'?s.vac:{};
  const legacyBase = v.baseLegacyTotal!=null ? +v.baseLegacyTotal||0 : (v.base!=null?+v.base||0:0);
  s.vac={
    jahr: v.jahr==null?24:+v.jahr,
    zusatz: v.zusatz==null?6:+v.zusatz,
    baseJahr: (v.baseJahr===undefined||v.baseJahr===''?null:v.baseJahr==null?null:+v.baseJahr),
    baseZusatz: (v.baseZusatz===undefined||v.baseZusatz===''?null:v.baseZusatz==null?null:+v.baseZusatz),
    baseLegacyTotal: legacyBase,
    entries:(Array.isArray(v.entries)?v.entries:[]).map(e=>({
      id:e.id||uid(), date:e.date||'', type:e.type==='zusatz'?'zusatz':'jahr', note:e.note||'', updatedAt:e.updatedAt||s.updatedAt
    }))
  };
  s.exit = (s.exit&&typeof s.exit==='object') ? {
    date:s.exit.date||'2027-01-15',
    anspruch2026:numOrNull(s.exit.anspruch2026),
    genommen2026:numOrNull(s.exit.genommen2026),
    uebertrag2026nach2027:numOrNull(s.exit.uebertrag2026nach2027),
    anspruch2027:numOrNull(s.exit.anspruch2027),
    genommen2027:numOrNull(s.exit.genommen2027),
    annahmeMonate2027:s.exit.annahmeMonate2027==null?1:+s.exit.annahmeMonate2027,
    notiz:s.exit.notiz||''
  } : {date:'2027-01-15',anspruch2026:30,genommen2026:null,uebertrag2026nach2027:null,anspruch2027:null,genommen2027:null,annahmeMonate2027:1,notiz:''};
  s.soll=s.soll&&typeof s.soll==='object'?s.soll:{};
  s.hist=s.hist&&typeof s.hist==='object'?s.hist:{};
  s.incomplete=s.incomplete&&typeof s.incomplete==='object'?s.incomplete:{};
  s.notes=(Array.isArray(s.notes)?s.notes:[]).map(n=>({
    id:n.id||uid(), date:n.date||'', title:n.title||'', text:(n.text||n.note||''), createdAt:n.createdAt||s.updatedAt, updatedAt:n.updatedAt||s.updatedAt
  }));
  s.reminders=(Array.isArray(s.reminders)?s.reminders:[]).map(r=>({
    id:r.id||uid(), date:r.date||'', time:r.time||'', title:r.title||'', note:r.note||'', done:!!r.done, createdAt:r.createdAt||s.updatedAt, updatedAt:r.updatedAt||s.updatedAt
  }));
  const ds={showCalendar:true,showNotes:true,showReminders:true};
  s.settings = Object.assign(ds, (s.settings&&typeof s.settings==='object')?{
    showCalendar: s.settings.showCalendar!==false,
    showNotes: s.settings.showNotes!==false,
    showReminders: s.settings.showReminders!==false
  }:{});
  s.trash = (s.trash&&typeof s.trash==='object') ? s.trash : {};
  s.trash.days = Array.isArray(s.trash.days)?s.trash.days:[];
  s.trash.vacEntries = Array.isArray(s.trash.vacEntries)?s.trash.vacEntries:[];
  s.trash.closures = Array.isArray(s.trash.closures)?s.trash.closures:[];
  s.trash.notes = Array.isArray(s.trash.notes)?s.trash.notes:[];
  s.trash.reminders = Array.isArray(s.trash.reminders)?s.trash.reminders:[];
  s.devices = Array.isArray(s.devices)?s.devices:[];
  return s;
}

function ist(s,m){
  const d=(s.days||[]).filter(x=>mOf(x.date)==m && x.kind!=='free');
  return d.length?d.reduce((a,x)=>a+dur(x.start,x.end,x.pause),0):(s.hist&&s.hist[m]!=null?s.hist[m]:null);
}
function rows(s){
  let c=0;return MONTHS.map(m=>{const so=s.soll[m]??null,i=ist(s,m),ok=so!=null&&i!=null&&!s.incomplete[m];const diff=ok?i-so:null;const prev=c;if(ok)c+=diff;return{m,so,i,diff,prev,saldo:c,ok}});}

function vacStats(v, year){
  const entries=(v.entries||[]).filter(e=>yOf(e.date)===year);
  const j=entries.filter(e=>e.type==='jahr').length;
  const z=entries.filter(e=>e.type==='zusatz').length;
  return {j,z,total:j+z,entries};
}
function vacLeft(v){
  const all=v.entries||[];
  const j=all.filter(e=>e.type=='jahr').length;
  const z=all.filter(e=>e.type=='zusatz').length;
  const knownSplit = v.baseJahr!=null && v.baseZusatz!=null;
  const baseJ = knownSplit ? +v.baseJahr||0 : 0;
  const baseZ = knownSplit ? +v.baseZusatz||0 : 0;
  const legacy = (!knownSplit && v.baseLegacyTotal!=null) ? +v.baseLegacyTotal||0 : 0;
  const takenJ = j + baseJ;
  const takenZ = z + baseZ;
  const takenTotal = j + z + (knownSplit ? (baseJ+baseZ) : legacy);
  const total = (+v.jahr||0) + (+v.zusatz||0);
  return {j,z,baseJ,baseZ,legacy,knownSplit,takenJ,takenZ,takenTotal,leftJ:(+v.jahr||0)-takenJ,leftZ:(+v.zusatz||0)-takenZ,leftTotal:total-takenTotal,total};
}

function closureRemaining(c){
  const ausfall=c.ausfall==null?null:+c.ausfall;
  const vor=+c.vor||0;
  const ausgl=+c.ausgl||0;
  const rest=ausfall==null?null:(ausfall - vor - ausgl);
  return {ausfall,vor,ausgl,rest};
}
function closureTotals(closures){
  return (closures||[]).reduce((a,c)=>{
    const r=closureRemaining(c);
    if(r.ausfall!=null) a.ausfall+=r.ausfall; else a.offen++;
    a.vor+=r.vor; a.ausgl+=r.ausgl;
    if(r.rest!=null) a.rest+=r.rest;
    return a;
  },{ausfall:0,vor:0,ausgl:0,rest:0,offen:0});
}

function jan2027Suggestion(){
  const workdays=['2027-01-01','2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-11','2027-01-12','2027-01-13','2027-01-14','2027-01-15'];
  const holidays=['2027-01-01','2027-01-06'];
  const effectiveDays=workdays.filter(d=>!holidays.includes(d)).length;
  const perDayMinutes=H(5.6);
  return {period:'01.01.2027–15.01.2027',workdays:workdays.length,holidays,effectiveDays,perDayMinutes,totalMinutes:effectiveDays*perDayMinutes,
    text:'11 Werktage (Mo–Fr) minus 01.01. und 06.01. = 9 Tage × 5,6 Std = 50,40 Std'};
}

function exitCalc(exit){
  const A=numOrNull(exit?.anspruch2026);
  const G=numOrNull(exit?.genommen2026);
  const U=numOrNull(exit?.uebertrag2026nach2027);
  const A27=numOrNull(exit?.anspruch2027);
  const G27=numOrNull(exit?.genommen2027);
  const rest2026=(A!=null&&G!=null&&U!=null)?(A-G-U):null;
  const rest2027=(A27!=null&&G27!=null&&U!=null)?(A27+U-G27):null;
  const totalRest=(rest2026!=null&&rest2027!=null)?(rest2026+rest2027):null;
  return {A,G,U,A27,G27,rest2026,rest2027,totalRest};
}

function validateVacEntry(state, entry, ignoreId){
  const conflicts=[];
  if((state.vac?.entries||[]).some(e=>e.date===entry.date && e.id!==ignoreId)) conflicts.push('Für dieses Datum gibt es schon einen Urlaubseintrag.');
  if((state.closures||[]).some(c=>c.date===entry.date)) conflicts.push('Dieses Datum ist als Betriebsschließtag eingetragen. Schließtag ist kein Urlaub.');
  return conflicts;
}
function validateClosure(state, closure, ignoreId){
  const conflicts=[];
  if((state.closures||[]).some(c=>c.date===closure.date && c.id!==ignoreId)) conflicts.push('Für dieses Datum gibt es schon einen Schließtag.');
  if((state.vac?.entries||[]).some(e=>e.date===closure.date)) conflicts.push('Dieses Datum ist als Urlaub eingetragen. Schließtag ist kein Urlaub.');
  return conflicts;
}
function validateDayEntry(state, entry, ignoreId){
  const conflicts=[];
  if((state.vac?.entries||[]).some(e=>e.date===entry.date)) conflicts.push('An diesem Datum ist Urlaub eingetragen.');
  if((state.closures||[]).some(c=>c.date===entry.date)) conflicts.push('An diesem Datum ist ein Betriebsschließtag eingetragen.');
  // Mehrere Arbeitseinträge am selben Tag sind möglich (z. B. geteilter Dienst), daher kein Konflikt unter Arbeitstagen.
  return conflicts;
}

function toCSV(state){
  const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const lines=[];
  lines.push(['Datum','Beginn','Ende','Pause (Min)','Stunden','Art','Notiz'].map(esc).join(';'));
  for(const x of (state.days||[]).slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.start).localeCompare(String(b.start)))){
    lines.push([x.date,x.start,x.end,x.pause,fmt(dur(x.start,x.end,x.pause)),'Arbeitstag',x.note||''].map(esc).join(';'));
  }
  lines.push('');
  lines.push(['Urlaub Datum','Art','Notiz'].map(esc).join(';'));
  for(const e of (state.vac?.entries||[]).slice().sort((a,b)=>a.date.localeCompare(b.date))){
    lines.push([e.date,e.type==='zusatz'?'Zusatzurlaub':'Jahresurlaub',e.note||''].map(esc).join(';'));
  }
  lines.push('');
  lines.push(['Schließtag','Ausfall (Std)','Vorgearbeitet (Std)','Ausgeglichen (Std)','Noch nachzuarbeiten (Std)','Notiz'].map(esc).join(';'));
  for(const c of (state.closures||[]).slice().sort((a,b)=>a.date.localeCompare(b.date))){
    const r=closureRemaining(c);
    lines.push([c.date,fmt(r.ausfall),fmt(r.vor),fmt(r.ausgl),fmt(r.rest),c.note||''].map(esc).join(';'));
  }
  lines.push('');
  lines.push(['Notiz Datum','Titel','Notiz'].map(esc).join(';'));
  for(const n of (state.notes||[]).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||''))){
    lines.push([n.date||'',n.title||'',n.text||''].map(esc).join(';'));
  }
  lines.push('');
  lines.push(['Erinnerung Datum','Uhrzeit','Titel','Notiz','Erledigt'].map(esc).join(';'));
  for(const r of (state.reminders||[]).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'') || (a.time||'').localeCompare(b.time||''))){
    lines.push([r.date||'',r.time||'',r.title||'',r.note||'',r.done?'Ja':'Nein'].map(esc).join(';'));
  }
  return lines.join('\n');
}

function eventsForDate(state, date){
  const ev=[];
  for(const d of (state.days||[])) if(d.date===date) ev.push({type:'work', icon:'☀️', title:`Arbeit ${d.start||''}–${d.end||''}`, sub:`${fmt(dur(d.start,d.end,d.pause))} Std${d.note?` · ${d.note}`:''}`, sort:d.start||'00:00'});
  for(const v of (state.vac?.entries||[])) if(v.date===date) ev.push({type:'vac', icon:'🌸', title:v.type==='zusatz'?'Zusatzurlaub':'Jahresurlaub', sub:v.note||'', sort:'00:01'});
  for(const c of (state.closures||[])) if(c.date===date){ const r=closureRemaining(c); ev.push({type:'closure', icon:'🏠', title:'Schließtag', sub:r.ausfall==null?'Ausfall offen':`Noch nachzuarbeiten ${fmt(r.rest)} Std`, sort:'00:02'}); }
  for(const n of (state.notes||[])) if(n.date===date) ev.push({type:'note', icon:'📝', title:n.title||'Notiz', sub:n.text||'', sort:'00:03'});
  for(const r of (state.reminders||[])) if(r.date===date) ev.push({type:'rem', icon:r.done?'✅':'⏰', title:r.title||'Erinnerung', sub:[r.time||'', r.note||''].filter(Boolean).join(' · '), sort:r.time||'99:99', done:!!r.done, id:r.id});
  return ev.sort((a,b)=>a.sort.localeCompare(b.sort));
}
function monthDots(state, month){
  // returns map day->array of types
  const map={};
  const add=(date,type)=>{ if(!date||mOf(date)!==month) return; (map[date]=map[date]||[]).push(type); };
  for(const d of (state.days||[])) add(d.date,'work');
  for(const v of (state.vac?.entries||[])) add(v.date,'vac');
  for(const c of (state.closures||[])) add(c.date,'closure');
  for(const n of (state.notes||[])) add(n.date,'note');
  for(const r of (state.reminders||[])) add(r.date, r.done?'remdone':'rem');
  return map;
}

async function sha256Hex(text){
  const bytes=new TextEncoder().encode(text);
  const hash=await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64(bytes){ return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
function unb64(s){ return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); }
async function hashPassword(password, saltB64, iterations=150000){
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), {name:'PBKDF2'}, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', salt, iterations, hash:'SHA-256'}, key, 256);
  return {algo:'PBKDF2-SHA256', iterations, salt:b64(salt), hash:b64(bits)};
}
async function verifyPassword(password, record){
  if(!record||!record.salt||!record.hash) return false;
  try{
    const out = await hashPassword(String(password??''), record.salt, record.iterations||150000);
    return out.hash === record.hash;
  }catch(e){
    return false;
  }
}
function makeDevice(name){
  const ua=(typeof navigator!=='undefined'&&navigator.userAgent)||'';
  let type='Unbekannt', os='Unbekannt';
  if(/iPad|Tablet/.test(ua)) { type='Tablet'; os='iPadOS'; }
  else if(/iPhone/.test(ua)) { type='Smartphone'; os='iOS'; }
  else if(/Android/.test(ua)) { type=/Mobile/.test(ua)?'Smartphone':'Tablet'; os='Android'; }
  else if(/Linux/.test(ua)) { type='Laptop/PC'; os='Linux'; }
  else if(/Mac OS X/.test(ua)) { type='Laptop/PC'; os='macOS'; }
  else if(/Windows/.test(ua)) { type='Laptop/PC'; os='Windows'; }
  if(/Fedora/i.test(ua)) os='Fedora Linux';
  return {id:uid(), name:name||('Gerät'), type, os, createdAt:new Date().toISOString(), lastSeenAt:new Date().toISOString(), lastSyncAt:null, trusted:true, status:'Dieses Gerät'};
}

if(typeof module!='undefined')module.exports={
  MONTHS,SCHEMA,uid,hm,dur,autoPause,fmt,fmtSigned,mOf,yOf,H,numOrNull,defaults,migrate,normalize2,normalize3,normalize4,
  ist,rows,vacStats,vacLeft,closureRemaining,closureTotals,jan2027Suggestion,exitCalc,
  validateDayEntry,validateVacEntry,validateClosure,toCSV,eventsForDate,monthDots,
  sha256Hex,hashPassword,verifyPassword,makeDevice
};
