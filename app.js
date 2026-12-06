let S,V='home',editDayId=null,editVacId=null,monthPick=null,calMonth=null,calSel=null,editNoteId=null,editRemId=null;
const $=id=>document.getElementById(id);

const db=()=>new Promise((r,j)=>{const q=indexedDB.open('lf',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
async function idbGet(key){const d=await db();return new Promise((r,j)=>{const tx=d.transaction('k');const q=tx.objectStore('k').get(key);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});}
async function idbPut(key,val){const d=await db();return new Promise((r,j)=>{const tx=d.transaction('k','readwrite');tx.objectStore('k').put(val,key);tx.oncomplete=()=>r();tx.onerror=()=>j(tx.error);});}
async function idbDel(key){const d=await db();return new Promise((r,j)=>{const tx=d.transaction('k','readwrite');tx.objectStore('k').delete(key);tx.oncomplete=()=>r();tx.onerror=()=>j(tx.error);});}

const AUTH_KEY='auth_profile';
const SESSION_KEY='lf-session';
let AUTH=null;
let SESSION=null;

function validAuth(a){
  return !!(a && typeof a==='object' && typeof a.userId==='string' && a.userId && typeof a.username==='string' && a.username && a.pw && typeof a.pw==='object' && typeof a.pw.hash==='string' && typeof a.pw.salt==='string');
}
function validSession(s){
  return !!(s && typeof s==='object' && s.loggedIn===true && typeof s.userId==='string' && s.userId);
}
async function loadAuth(){
  try{
    const a = await idbGet(AUTH_KEY);
    AUTH = validAuth(a) ? a : (a ? {_invalid:true} : null);
  }catch(e){
    console.error('Auth laden fehlgeschlagen', e);
    AUTH = {_loadError:true};
  }
  return AUTH;
}
async function saveAuth(){ await idbPut(AUTH_KEY, AUTH); }
function loadSession(){
  try{
    const s = JSON.parse(localStorage.getItem(SESSION_KEY)||'null');
    SESSION = validSession(s) ? s : null;
  }catch(e){ SESSION=null; }
  return SESSION;
}
function saveSession(){ try{ localStorage.setItem(SESSION_KEY, JSON.stringify(SESSION)); }catch(e){} }
function clearSession(){ SESSION=null; try{ localStorage.removeItem(SESSION_KEY); }catch(e){} }
function isLoggedIn(){ return !!(validAuth(AUTH) && validSession(SESSION) && SESSION.userId===AUTH.userId); }
function currentDeviceId(){ return (AUTH && AUTH.deviceId) || (S && S.deviceId) || null; }

async function load(){
  const raw=await idbGet('s');
  if(!raw) return {state:defaults(), migrated:false};
  const beforeSchema = raw && raw.schema ? raw.schema : 1;
  if(beforeSchema < 4){
    // automatic safety backup before migration (must succeed before we persist migration)
    await idbPut('s_backup_schema'+beforeSchema+'_'+new Date().toISOString().slice(0,10), JSON.parse(JSON.stringify(raw)));
  }
  const state=migrate(raw);
  const migrated = beforeSchema < (typeof SCHEMA!=='undefined'?SCHEMA:4) || JSON.stringify(state)!==JSON.stringify(raw);
  return {state, migrated};
}

async function save(){
  S.updatedAt=new Date().toISOString();
  S.revision=(+S.revision||0)+1;
  await idbPut('s', S);
}

function ensureThisDevice(){
  S.devices = Array.isArray(S.devices)?S.devices:[];
  const id=currentDeviceId() || S.deviceId || uid();
  let d=S.devices.find(x=>x.id===id);
  if(!d){
    d=makeDevice(deviceGuessName());
    d.id=id;
    d.status='Dieses Gerät';
    d.trusted=true;
    S.devices.unshift(d);
  } else {
    d.lastSeenAt=new Date().toISOString();
    d.status='Dieses Gerät';
  }
  S.deviceId=id;
  if(AUTH && !AUTH.deviceId) AUTH.deviceId=id;
  return d;
}
function deviceGuessName(){
  const ua=navigator.userAgent||'';
  if(/iPhone/.test(ua)) return 'iPhone';
  if(/iPad/.test(ua)) return 'iPad';
  if(/Fedora/i.test(ua)) return 'Fedora Laptop';
  if(/Linux/.test(ua)) return 'Linux Gerät';
  if(/Mac/.test(ua)) return 'Mac';
  if(/Windows/.test(ua)) return 'Windows PC';
  return 'Dieses Gerät';
}

const de=d=>{if(!d) return ''; const p=d.split('-'); return p.length===3?`${p[2]}.${p[1]}.${p[0]}`:d;};
const cl=x=>x==null?'':x<0?'neg':'pos';
const wd=d=>['So','Mo','Di','Mi','Do','Fr','Sa'][new Date(d+'T12:00').getDay()];
const nowM=()=>{const m=new Date().toISOString().slice(0,7);return MONTHS.includes(m)?m:MONTHS[0]};
const curMonth=()=> monthPick && MONTHS.includes(monthPick) ? monthPick : nowM();
function shiftMonth(delta){const m=curMonth(); const i=MONTHS.indexOf(m); const ni=Math.min(MONTHS.length-1, Math.max(0,i+delta)); monthPick=MONTHS[ni]; draw();}
const go=v=>{V=v;draw();window.scrollTo({top:0,behavior:'smooth'});};
const back='<button class="secondary back-btn" onclick="go(\'home\')">← Zurück</button>';
const sg=fmtSigned;
function esc(s){return String(s??'').replace(/[&<>"']/g, m=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));}
function dayById(id){return S.days.find(x=>x.id===id);}
function vacById(id){return S.vac.entries.find(x=>x.id===id);}

function dayConflictsText(conf){return conf.length?`<div class="notice warn" style="margin-top:10px">⚠ ${conf.map(esc).join('<br>')}</div>`:'';}

function greet(){
  const h=new Date().getHours();
  if(h<11) return {t:'Guten Morgen', e:'☀️', love:'Einen sanften Start in den Tag.'};
  if(h<17) return {t:'Guten Tag', e:'🌼', love:'Schön, dass du da bist.'};
  return {t:'Guten Abend', e:'🌙', love:'Gut gemacht heute.'};
}
function monthName(mm){const [y,mo]=mm.split('-'); return `${mo}/${y.slice(2)}`;}
function monthLong(mm){const [y,mo]=mm.split('-'); const names=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']; return `${names[+mo-1]} ${y}`;}
function isoToday(){return new Date().toISOString().slice(0,10);}
function monthKey(d){return (d||isoToday()).slice(0,7);}
function addMonths(ym,delta){let [y,m]=ym.split('-').map(Number); m+=delta; while(m<1){m+=12;y--;} while(m>12){m-=12;y++;} return `${y}-${String(m).padStart(2,'0')}`;}
function fmtDateLong(iso){ if(!iso) return ''; const d=new Date(iso+'T12:00'); const days=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag']; return `${days[d.getDay()]}, ${de(iso)}`; }
function escAttr(s){return esc(s).replace(/"/g,'&quot;');}

function ringSVG(r){
  const so=r.so||0, ist=Math.max(0,r.i||0);
  const pct = so>0 ? Math.min(ist/so,1) : 0;
  const c=2*Math.PI*52;
  const off=c*(1-pct);
  const over = so>0 && ist>so;
  const color = over ? 'var(--sage)' : 'var(--honey)';
  return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="Fortschritt">
    <circle class="ring-bg" cx="60" cy="60" r="52"/>
    <circle class="ring-fg" cx="60" cy="60" r="52" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${off.toFixed(1)}"/>
    <text class="ring-center" x="60" y="58" text-anchor="middle">${esc(fmt(r.i))}</text>
    <text class="ring-center-sub" x="60" y="72" text-anchor="middle">von ${esc(r.so==null?'–':fmt(r.so))} Std.</text>
  </svg>`;
}

function chartSVG(R){
  const rows=R.filter(x=>x.so!=null || (x.i!=null && x.i>0));
  const max=Math.max(1,...rows.map(x=>Math.max(x.so||0,x.i||0)));
  const W=720,H=240,padL=42,padR=16,padT=16,padB=34;
  const innerW=W-padL-padR, innerH=H-padT-padB;
  const bw=Math.min(36, (innerW/rows.length)*0.28);
  const gap=(innerW/rows.length);
  const y=v=>padT+innerH-(v/max*innerH);
  const bars=rows.map((x,i)=>{
    const cx=padL + i*gap + gap/2;
    const soH=Math.max(0,(x.so||0)/max*innerH);
    const isH=Math.max(0,(x.i||0)/max*innerH);
    const label=x.m.slice(5);
    const incomplete=S.incomplete[x.m]?'*':'';
    return `
      <rect x="${(cx-bw-2).toFixed(1)}" y="${y(x.so||0).toFixed(1)}" width="${bw.toFixed(1)}" height="${soH.toFixed(1)}" rx="6" fill="#ECDCA8"/>
      <rect x="${(cx+2).toFixed(1)}" y="${y(x.i||0).toFixed(1)}" width="${bw.toFixed(1)}" height="${isH.toFixed(1)}" rx="6" fill="#A8C3A0"/>
      <text x="${cx.toFixed(1)}" y="${H-10}" text-anchor="middle" font-size="12" fill="#7A6A58">${label}${incomplete}</text>`;
  }).join('');
  const grid=[0,0.5,1].map(t=>{const gv=max*t; const yy=y(gv); return `<line x1="${padL}" y1="${yy}" x2="${W-padR}" y2="${yy}" stroke="#EFE3C8" stroke-dasharray="4 4"/><text x="8" y="${yy+4}" font-size="11" fill="#9A8A78">${(gv/60).toFixed(0)}</text>`;}).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monatsvergleich Soll und Ist">${grid}${bars}</svg>`;
}

function topbar(){
  const mode = document.documentElement.getAttribute('data-theme')==='mocha' ? 'mocha' : 'light';
  const label = mode==='mocha' ? '☀️ Hell' : '☕ Warm';
  const who = (AUTH && AUTH.username) ? esc(AUTH.username) : '';
  return `<div class="topbar"><div class="brand"><div class="brand-mark">☕</div><div><div class="brand-name">Stunden & Urlaub</div>${who?`<div class="small" style="margin-top:2px">Angemeldet: ${who}</div>`:''}</div></div><div style="display:flex;gap:8px;align-items:center"><button class="theme-btn" onclick="toggleTheme()">${label}</button>${AUTH?`<button class="theme-btn" onclick="go('account')">Konto</button>`:''}</div></div>`;
}

function setting(key){ return !!(S.settings && S.settings[key]); }
async function toggleSetting(key){
  S.settings=S.settings||{showCalendar:true,showNotes:true,showReminders:true};
  S.settings[key]=!S.settings[key];
  await save(); draw();
}

function drawAuth(){
  const a=$('app');
  if(AUTH && AUTH._loadError){
    a.innerHTML=`<div class="page"><div class="card hero" style="max-width:680px;margin:10px auto">
      <div class="greeting"><h1>Hinweis</h1><p class="date">Das Konto konnte nicht sicher geladen werden.</p></div>
      <div class="notice warn">Aus Schutz vor Datenverlust wird kein neues Konto erstellt. Bitte die App neu laden. Wenn das Problem bleibt, sag Bescheid.</div>
    </div></div>`;
    return;
  }
  if(AUTH && AUTH._invalid){
    a.innerHTML=`<div class="page"><div class="card hero" style="max-width:680px;margin:10px auto">
      <div class="greeting"><h1>Hinweis</h1><p class="date">Die lokalen Kontodaten sind beschädigt oder unvollständig.</p></div>
      <div class="notice warn">Aus Schutz vor Datenverlust wird kein neues Konto automatisch angelegt. Bitte kontaktiere den Support/Entwickler.</div>
    </div></div>`;
    return;
  }
  if(!AUTH){
    a.innerHTML=`<div class="page"><div class="card hero" style="max-width:680px;margin:10px auto">
      <div class="greeting"><h1>Willkommen ☕</h1><p class="date">Richte dein persönliches Konto ein.</p><p class="love">Deine vorhandenen Daten bleiben auf diesem Gerät erhalten.</p></div>
      <div class="field"><label>Benutzername</label><input id=au_name placeholder="z. B. Eveline" autocomplete="username"></div>
      <div class="field"><label>Passwort</label><input id=au_pw type="password" autocomplete="new-password"></div>
      <div class="field"><label>Passwort wiederholen</label><input id=au_pw2 type="password" autocomplete="new-password"></div>
      <div id=authMsg></div>
      <div class="form-actions"><button onclick="authCreate()">Konto anlegen</button></div>
      <div class="notice" style="margin-top:14px">Hinweis: Das Konto wird nur lokal auf diesem Gerät geschützt. Kein Passwort wird im Klartext gespeichert.</div>
    </div></div>`;
    return;
  }
  a.innerHTML=`<div class="page"><div class="card hero" style="max-width:680px;margin:10px auto">
    <div class="greeting"><h1>Guten Tag ☕</h1><p class="date">Bitte melde dich an.</p><p class="love">Deine Daten sind lokal auf diesem Gerät gespeichert.</p></div>
    <div class="field"><label>Benutzername</label><input id=al_name value="${esc(AUTH.username||'')}" autocomplete="username"></div>
    <div class="field"><label>Passwort</label><input id=al_pw type="password" autocomplete="current-password"></div>
    <div id=authMsg></div>
    <div class="form-actions"><button onclick="authLogin()">Anmelden</button></div>
  </div></div>`;
}

async function authCreate(){
  if(validAuth(AUTH)) return showWarn('authMsg',['Es gibt bereits ein Konto. Bitte melde dich an.']);
  const name=($('au_name').value||'').trim();
  const pw=$('au_pw').value||'';
  const pw2=$('au_pw2').value||'';
  if(name.length<2) return showWarn('authMsg',['Bitte einen Benutzernamen eingeben (mindestens 2 Zeichen).']);
  if(pw.length<8) return showWarn('authMsg',['Bitte ein Passwort mit mindestens 8 Zeichen wählen.']);
  if(pw!==pw2) return showWarn('authMsg',['Die Passwörter stimmen nicht überein.']);
  let created=false;
  try{
    const pwRec = await hashPassword(pw);
    const devId = (S && S.deviceId) || (rawDeviceId()) || uid();
    AUTH={userId:uid(), username:name, pw:pwRec, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(), deviceId:devId};
    await saveAuth();
    created=true;
    SESSION={userId:AUTH.userId, username:AUTH.username, loggedIn:true, at:new Date().toISOString()};
    saveSession();
    await afterLogin();
  }catch(e){
    console.error(e);
    // only clear session, never delete stored account or app data
    if(!created){ AUTH=null; }
    clearSession();
    showWarn('authMsg',[created?'Konto wurde angelegt, aber die Anmeldung konnte nicht abgeschlossen werden. Bitte neu laden und anmelden.':'Konto konnte nicht gespeichert werden. Bitte erneut versuchen.']);
  }
}
function rawDeviceId(){ return S && S.deviceId; }
async function authLogin(){
  const name=($('al_name').value||'').trim();
  const pw=$('al_pw').value||'';
  if(!validAuth(AUTH)) return drawAuth();
  if(name.toLowerCase() !== (AUTH.username||'').toLowerCase()) return showWarn('authMsg',['Benutzername oder Passwort stimmt nicht.']);
  let ok=false;
  try{ ok = await verifyPassword(pw, AUTH.pw); }
  catch(e){ console.error(e); return showWarn('authMsg',['Anmeldung nicht möglich. Bitte erneut versuchen.']); }
  if(!ok) return showWarn('authMsg',['Benutzername oder Passwort stimmt nicht.']);
  SESSION={userId:AUTH.userId, username:AUTH.username, loggedIn:true, at:new Date().toISOString()};
  saveSession();
  try{ await afterLogin(); }
  catch(e){ console.error(e); clearSession(); showWarn('authMsg',['Anmeldung konnte nicht abgeschlossen werden. Bitte erneut versuchen.']); }
}
async function authLogout(){
  clearSession();
  V='home';
  drawAuth();
}
async function authChangePassword(){
  const cur=$('pw_cur').value||'';
  const nw=$('pw_new').value||'';
  const nw2=$('pw_new2').value||'';
  if(!validAuth(AUTH)) return showWarn('pwMsg',['Konto nicht verfügbar.']);
  let curOk=false;
  try{ curOk = await verifyPassword(cur, AUTH.pw); }catch(e){ console.error(e); return showWarn('pwMsg',['Passwort konnte nicht geprüft werden. Bitte erneut versuchen.']); }
  if(!curOk) return showWarn('pwMsg',['Das aktuelle Passwort stimmt nicht.']);
  if(nw.length<8) return showWarn('pwMsg',['Das neue Passwort sollte mindestens 8 Zeichen haben.']);
  if(nw!==nw2) return showWarn('pwMsg',['Die neuen Passwörter stimmen nicht überein.']);
  const oldPw = AUTH.pw;
  try{
    AUTH.pw = await hashPassword(nw);
    AUTH.updatedAt=new Date().toISOString();
    await saveAuth();
  }catch(e){
    AUTH.pw = oldPw; // keep old password
    console.error(e);
    return showWarn('pwMsg',['Passwort wurde nicht geändert (Speicherfehler). Bitte erneut versuchen.']);
  }
  showWarn('pwMsg',[]); alert('Passwort wurde geändert.');
  go('account');
}

async function afterLogin(){
  if(!S){
    const res=await load();
    S=res.state;
    if(res.migrated) await save();
  }
  ensureThisDevice();
  if(AUTH && !AUTH.deviceId) AUTH.deviceId=S.deviceId;
  if(AUTH) await saveAuth();
  await save();
  V='home';
  draw();
}

function draw(){
  if(!isLoggedIn()){ drawAuth(); return; }
  const a=$('app'); const R=rows(S); const m=curMonth(); const r=R.find(x=>x.m==m) || R[R.length-1]; const vl=vacLeft(S.vac);
  const g=greet();

  if(V=='home'){
    const usedTotal = Math.max(0, vl.takenTotal);
    const total = Math.max(1, vl.total);
    const usedPct = Math.min(100, (usedTotal/total)*100);
    const saldoClass = r.saldo<0?'value-neg':(r.saldo>0?'value-pos':'');
    const diffClass = r.diff<0?'value-neg':(r.diff>0?'value-pos':'');
    a.innerHTML=`
    <div class="page">
      ${topbar()}
      <div class="greeting">
        <h1>${g.t} ${g.e}</h1>
        <p class="date">${monthLong(m)} · ${esc(de(new Date().toISOString().slice(0,10)))}</p>
        <p class="love">${g.love}</p>
      </div>

      <div class="card hero">
        <div class="ring-wrap">
          ${ringSVG(r)}
          <div class="ring-sub">Dieser Monat: <strong>${esc(fmt(r.i))} Std.</strong> gearbeitet</div>
        </div>
      </div>

      <div class="stats">
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">🧭</span>Gesamtsaldo</div>
          <div class="stat-value ${saldoClass}">${sg(r.saldo)}</div>
          <div class="stat-note">Über alle Monate zusammen.</div>
        </div>
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">📊</span>Dieser Monat</div>
          <div class="stat-value ${diffClass}">${r.ok?sg(r.diff):'–'}</div>
          <div class="stat-note">${r.so==null?'Soll ist noch offen.':`Soll ${fmt(r.so)} · Ist ${fmt(r.i)} Std.`}</div>
        </div>
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">🌸</span>Resturlaub</div>
          <div class="stat-value">${vl.leftTotal} Tage</div>
          <div class="stat-note">${vl.knownSplit?`Jahr ${vl.leftJ} · Zusatz ${vl.leftZ}`:`Aufteilung noch offen (${vl.legacy} Tage Startwert)`}</div>
          <div class="vac-bar" aria-hidden="true"><div class="vac-bar-fill" style="width:${usedPct}%"></div></div>
          <div class="small" style="margin-top:8px">${usedTotal} von ${vl.total} Tagen genommen</div>
        </div>
      </div>
      ${(()=>{const today=isoToday();
        const nextClosure=(S.closures||[]).filter(c=>c.date>=today).sort((a,b)=>a.date.localeCompare(b.date))[0];
        const openRem=(S.reminders||[]).filter(r=>!r.done && r.date).sort((a,b)=>a.date.localeCompare(b.date)|| (a.time||'').localeCompare(b.time||''))[0];
        const notesCount=(S.notes||[]).length;
        const items=[];
        if(nextClosure) items.push(`<div class="mini-row"><div><div style="font-weight:700">🏠 Nächster Schließtag</div><div class="small">${esc(wd(nextClosure.date))} ${esc(de(nextClosure.date))}</div></div><button class="secondary small-btn" style="width:auto" onclick="go('clo')">Öffnen</button></div>`);
        if(setting('showReminders') && openRem) items.push(`<div class="mini-row"><div><div style="font-weight:700">⏰ Nächste Erinnerung</div><div class="small">${esc(de(openRem.date))}${openRem.time?` · ${esc(openRem.time)} Uhr`:''} · ${esc(openRem.title||'Erinnerung')}</div></div><button class="secondary small-btn" style="width:auto" onclick="go('rem')">Öffnen</button></div>`);
        if(setting('showNotes') && notesCount) items.push(`<div class="mini-row"><div><div style="font-weight:700">📝 Notizen</div><div class="small">${notesCount} Notiz${notesCount===1?'':'en'} gespeichert</div></div><button class="secondary small-btn" style="width:auto" onclick="go('notes')">Öffnen</button></div>`);
        if(!items.length) return '';
        return `<div class="card"><div class="section-title">Auf einen Blick</div><div>${items.join('')}</div></div>`;
      })()}

      <div class="card">
        <div class="section-title">Die letzten Monate</div>
        <div class="chart-wrap">${chartSVG(R)}</div>
        <div class="chart-legend"><span class="legend-item"><span class="swatch soll"></span>Soll</span><span class="legend-item"><span class="swatch ist"></span>Ist</span><span class="legend-item small">* unvollständig</span></div>
      </div>

      <div>
        <div class="section-title" style="margin:4px 4px 10px">Was möchtest du tun?</div>
        <div class="tiles">
          <button class="tile primary" onclick="editDayId=null;go('day')"><div class="tile-icon">☀️</div><div>Arbeitstag<br>eintragen</div><div class="tile-sub">Beginn, Ende, Pause</div></button>
          ${setting('showCalendar')?`<button class="tile" onclick="openCal()"><div class="tile-icon">🗓️</div><div>Kalender</div><div class="tile-sub">Alles auf einen Blick</div></button>`:''}
          <button class="tile" onclick="go('month')"><div class="tile-icon">📅</div><div>Monats-<br>übersicht</div><div class="tile-sub">Tage ansehen</div></button>
          <button class="tile" onclick="go('year')"><div class="tile-icon">🌿</div><div>Jahres-<br>übersicht</div><div class="tile-sub">Alle Monate</div></button>
          <button class="tile" onclick="go('vac')"><div class="tile-icon">🌸</div><div>Urlaub</div><div class="tile-sub">Tage & Rest</div></button>
          <button class="tile" onclick="go('clo')"><div class="tile-icon">🏠</div><div>Schließtage</div><div class="tile-sub">Studio zu</div></button>
          ${setting('showReminders')?`<button class="tile" onclick="editRemId=null;go('rem')"><div class="tile-icon">⏰</div><div>Erinnerungen</div><div class="tile-sub">Wecker & Merkhilfen</div></button>`:''}
          ${setting('showNotes')?`<button class="tile" onclick="editNoteId=null;go('notes')"><div class="tile-icon">📝</div><div>Notizen</div><div class="tile-sub">Gedanken festhalten</div></button>`:''}
          <button class="tile" onclick="go('bak')"><div class="tile-icon">💾</div><div>Daten-<br>sicherung</div><div class="tile-sub">Backup & Export</div></button>
          <button class="tile" onclick="go('settings')"><div class="tile-icon">⚙️</div><div>Ansicht</div><div class="tile-sub">Funktionen an/aus</div></button>
        </div>
      </div>
      ${(()=>{ if(!setting('showReminders')) return ''; const today=isoToday(); const due=(S.reminders||[]).filter(r=>!r.done && r.date && r.date<=today).sort((a,b)=>a.date.localeCompare(b.date)|| (a.time||'').localeCompare(b.time||'')); if(!due.length) return ''; const r=due[0]; const more=due.length-1; return `<div class="card soft" style="border-color:#F0DFA8"><div style="font-weight:700">⏰ Kleine Erinnerung</div><div class="small" style="margin-top:4px">${esc(de(r.date))}${r.time?` · ${esc(r.time)} Uhr`:''} · ${esc(r.title||'Erinnerung')}${more>0?` <span style="color:var(--muted)">(+${more} weitere)</span>`:''}</div><div style="margin-top:10px"><button class="secondary small-btn" style="width:auto" onclick="go('rem')">Ansehen</button></div></div>`; })()}
      <div class="footer-note">Alles bleibt auf diesem Gerät. 💛</div>
    </div>`;
  }

  if(V=='day'){
    const e=editDayId?dayById(editDayId):{date:new Date().toISOString().slice(0,10),start:'15:00',end:'22:00',pause:autoPause(new Date().toISOString().slice(0,10),'15:00','22:00'),note:''};
    const isEdit=!!editDayId;
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>${isEdit?'Arbeitstag bearbeiten':'Arbeitstag eintragen'}</h2>
        <p class="small" style="margin:6px 0 14px">Trag einfach ein, wann du gearbeitet hast.</p>
        <div class="field"><label>Datum</label><input id=d type=date value="${esc(e.date)}" onchange=ap()></div>
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>Beginn</label><input id=s type=time value="${esc(e.start)}" onchange=ap()></div>
          <div class="field"><label>Ende</label><input id=e type=time value="${esc(e.end)}" onchange=ap()></div>
        </div>
        <div class="field"><label>Pause (Minuten)</label><input id=p type=number min=0 step=1 value="${+e.pause||0}" oninput=sh()></div>
        <div class="field"><label>Notiz (optional)</label><input id=n value="${esc(e.note||'')}" placeholder="z. B. kurzer Tag"></div>
        <div class="preview"><div class="preview-label">Gearbeitet</div><div class="preview-value" id=pv></div></div>
        <div id=dayWarn></div>
        <div class="form-actions">
          <button onclick="sd()">Speichern</button>
          ${isEdit?'<button class="secondary danger-text" onclick="delDay()">Eintrag löschen</button>':''}
        </div>
      </div></div>`;
    sh();
  }

  if(V=='month'){
    const d=S.days.filter(x=>mOf(x.date)==m && x.kind!=='free').slice().sort((p,q)=>p.date<q.date?-1:p.date>q.date?1:(p.start||'').localeCompare(q.start||''));
    const histHint = (!d.length && S.hist[m]!=null) ? ` (historische Monatssumme ${fmt(S.hist[m])} Std)` : '';
    const mi=MONTHS.indexOf(m);
    a.innerHTML=`<div class="page">${back}
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px">
          <button class="secondary icon-btn" aria-label="Vorheriger Monat" onclick="shiftMonth(-1)" ${mi<=0?'disabled':''}>←</button>
          <h2 style="margin:0;text-align:center">Monatsübersicht<br><span style="font-size:18px;color:var(--muted);font-weight:700">${monthLong(m)}</span></h2>
          <button class="secondary icon-btn" aria-label="Nächster Monat" onclick="shiftMonth(1)" ${mi>=MONTHS.length-1?'disabled':''}>→</button>
        </div>
        <p class="small" style="margin:6px 0 14px">Hier siehst du alle eingetragenen Tage.</p>
        ${d.length?`<div class="stack">${d.map(x=>`<div class="card soft" style="padding:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
            <div><div style="font-weight:700">${esc(wd(x.date))} ${esc(de(x.date))}</div><div class="small">${esc(x.start)}–${esc(x.end)} · Pause ${+x.pause||0} Min</div>${x.note?`<div class="small" style="margin-top:4px">${esc(x.note)}</div>`:''}</div>
            <div style="text-align:right"><div style="font-weight:700;font-size:22px">${fmt(dur(x.start,x.end,x.pause))}</div><button class="secondary small-btn" style="margin-top:8px;width:auto" onclick="editDayId='${esc(x.id)}';go('day')">Bearbeiten</button></div>
          </div></div>`).join('')}</div>`:`<div class="notice">Noch keine Tageseinträge in diesem Monat.${histHint}</div>`}
        <div class="field" style="margin-top:16px"><label>Sollstunden für diesen Monat</label><input type="text" inputmode="decimal" value="${r.so==null?'':String((r.so/60).toFixed(2)).replace('.',',')}" onchange="setSoll('${m}',this.value)"><div class="helper">Nur ändern, wenn du den richtigen Wert sicher weißt.</div></div>
        ${S.incomplete[m]?'<div class="notice warn" style="margin-top:14px">⚠ Dieser Monat ist als unvollständig markiert und zählt nicht im Saldo.</div>':''}
        <div class="form-actions"><button class="secondary" onclick="toggleIncomplete('${m}')">${S.incomplete[m]?'Als vollständig markieren':'Als unvollständig markieren'}</button></div>
      </div></div>`;
  }

  if(V=='year'){
    const jan = jan2027Suggestion();
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Jahresübersicht</h2>
        <p class="small" style="margin:6px 0 14px">Ein ruhiger Blick über alle Monate.</p>
        <div class="stack">${R.map(x=>{
          const max=Math.max(x.so||0, x.i||0, 1);
          const soPct=Math.round((x.so||0)/max*100);
          const isPct=Math.round((x.i||0)/max*100);
          const tone=x.ok?(x.diff<0?'neg':'pos'):'';
          return `<div class="card soft" style="padding:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
            <div style="font-weight:700">${monthName(x.m)} ${S.incomplete[x.m]?'<span class="pill warn" style="margin-left:6px">unvollständig</span>':''}</div>
            <div class="${cl(x.diff)}" style="font-weight:700;font-size:20px">${x.ok?sg(x.diff):(x.so==null?'Soll offen':'⚠ offen')}</div>
          </div>
          <div class="small" style="margin-top:6px">Soll ${x.so==null?'–':fmt(x.so)} · Ist ${fmt(x.i)} · Saldo ${sg(x.saldo)}</div>
          <div class="mini-bar ${tone}" style="margin-top:10px"><span style="width:${isPct}%;display:block"></span></div>
          <div class="small" style="margin-top:6px">Ist-Anteil im Vergleich zum Soll</div>
        </div>`;}).join('')}</div>
      </div>
      <div class="card"><h3>Januar 2027 (01.–15.01.)</h3>
        <div class="notice warn"><div class="notice-title">Soll noch offen – bitte erst bestätigen.</div>
        <div>Rechenvorschlag (nicht bestätigt): ${esc(jan.text)}.</div>
        <div class="helper" style="margin-top:8px">Muster: 5,6 Std pro Werktag (Mo–Fr), ohne Feiertage. Das passt zu Feb–Dez 2026; Juni ist etwas höher (Ursache unklar) und wurde nicht übernommen.</div></div>
        <div class="field" style="margin-top:14px"><label>Soll für 2027-01 (Stunden)</label><input type="text" inputmode="decimal" value="${S.soll['2027-01']==null?'':String((S.soll['2027-01']/60).toFixed(2)).replace('.',',')}" placeholder="z. B. 50,40" onchange="setSoll('2027-01',this.value)"><div class="helper">Nur eintragen, wenn du den Wert bestätigt hast.</div></div>
      </div>
    </div>`;
  }

  if(V=='vac'){
    const vlv=vacLeft(S.vac);
    const e26=vacStats(S.vac,2026), e27=vacStats(S.vac,2027);
    const editing = editVacId ? vacById(editVacId) : null;
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Urlaub</h2>
        <div class="notice ${vlv.knownSplit?'':'warn'}">
          <div class="notice-title">Resturlaub gesamt: ${vlv.leftTotal} Tage</div>
          <div>Von ${vlv.total} Tagen insgesamt sind ${vlv.takenTotal} genommen.</div>
          ${!vlv.knownSplit?'<div style="margin-top:8px;font-weight:700">Aufteilung der 7 genommenen Tage offen. Die getrennte Rechnung (Jahr/Zusatz) ist vorläufig, bis die Aufteilung eingetragen ist.</div>':''}
        </div>
        <div class="stats" style="margin-top:14px">
          <div class="card soft stat">
            <div class="stat-label"><span class="icon-badge">🌿</span>Jahresurlaub</div>
            <div class="stat-value">${vlv.knownSplit?vlv.leftJ:'–'}</div>
            <div class="stat-note">${vlv.knownSplit?`${vlv.takenJ} von ${S.vac.jahr} genommen`:`${S.vac.jahr} Tage insgesamt · Aufteilung offen`}</div>
            <div class="vac-bar"><div class="vac-bar-fill" style="width:${S.vac.jahr?Math.min(100,(vlv.knownSplit?vlv.takenJ:0)/S.vac.jahr*100):0}%"></div></div>
          </div>
          <div class="card soft stat">
            <div class="stat-label"><span class="icon-badge">🌸</span>Zusatzurlaub</div>
            <div class="stat-value">${vlv.knownSplit?vlv.leftZ:'–'}</div>
            <div class="stat-note">${vlv.knownSplit?`${vlv.takenZ} von ${S.vac.zusatz} genommen`:`${S.vac.zusatz} Tage insgesamt · Aufteilung offen`}</div>
            <div class="vac-bar"><div class="vac-bar-fill" style="width:${S.vac.zusatz?Math.min(100,(vlv.knownSplit?vlv.takenZ:0)/S.vac.zusatz*100):0}%"></div></div>
          </div>
          <div class="card soft stat">
            <div class="stat-label"><span class="icon-badge">🧺</span>Neu eingetragen</div>
            <div class="stat-value" style="font-size:26px">J ${vlv.j} · Z ${vlv.z}</div>
            <div class="stat-note">Einträge in dieser App (alle Jahre zusammen).</div>
          </div>
        </div>
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>Startwert Jahresurlaub genommen</label><input type="number" min="0" step="1" value="${S.vac.baseJahr==null?'':S.vac.baseJahr}" placeholder="noch offen" onchange="setVacBase('jahr',this.value)"></div>
          <div class="field"><label>Startwert Zusatzurlaub genommen</label><input type="number" min="0" step="1" value="${S.vac.baseZusatz==null?'':S.vac.baseZusatz}" placeholder="noch offen" onchange="setVacBase('zusatz',this.value)"></div>
        </div>
        <div class="helper">Wenn du die Aufteilung weißt, trag sie hier ein (z. B. 7 und 0). Dann stimmt die getrennte Rechnung.</div>
      </div>

      <div class="card"><h3>${editing?'Urlaubseintrag bearbeiten':'Urlaubstag eintragen'}</h3>
        <div class="field"><label>Datum</label><input id=vd type=date value="${esc(editing?.date||'')}"></div>
        <div class="field"><label>Art</label><select id=vt><option value="jahr" ${editing?.type!=='zusatz'?'selected':''}>Jahresurlaub</option><option value="zusatz" ${editing?.type==='zusatz'?'selected':''}>Zusatzurlaub (Schwerbehinderung)</option></select></div>
        <div class="field"><label>Notiz (optional)</label><input id=vn value="${esc(editing?.note||'')}" placeholder="z. B. Arzttermin"></div>
        <div id=vacWarn></div>
        <div class="form-actions">
          <button onclick="saveVac()">${editing?'Änderung speichern':'Urlaubstag hinzufügen'}</button>
          ${editing?'<button class="secondary" onclick="editVacId=null;draw()">Abbrechen</button>':''}
        </div>
      </div>

      <div class="card"><h3>Eingetragene Urlaubstage</h3>
        ${S.vac.entries.length?`<div class="stack">${S.vac.entries.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<div class="card soft" style="padding:14px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><div style="font-weight:700">${esc(de(x.date))}</div><div class="small">${x.type==='zusatz'?'Zusatzurlaub':'Jahresurlaub'}${x.note?` · ${esc(x.note)}`:''}</div></div><div style="display:flex;gap:8px"><button class="secondary small-btn" style="width:auto" onclick="editVacId='${esc(x.id)}';draw()">Bearbeiten</button><button class="secondary small-btn" style="width:auto" onclick="delVac('${esc(x.id)}')">Löschen</button></div></div></div>`).join('')}</div>`:'<div class="notice">Noch keine Urlaubstage eingetragen.</div>'}
        <div class="helper" style="margin-top:12px">2026: Jahr ${e26.j}, Zusatz ${e26.z}. · 2027: Jahr ${e27.j}, Zusatz ${e27.z}. Urlaubstage dürfen nicht doppelt gebucht werden und nicht auf einen Schließtag fallen.</div>
      </div>

      <div class="card"><h3>Resturlaub zum Austritt (15.01.2027)</h3>
        <div class="notice warn"><div class="notice-title">Vorläufige Berechnung, rechtlich nicht geprüft.</div>Bitte mit Arbeitgeber oder Beratung klären. Diese Rechnung zeigt nur die Zahlen, die du hier einträgst.</div>
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>Anspruch 2026 gesamt (Tage)</label><input type="text" inputmode="decimal" value="${v(S.exit.anspruch2026)}" onchange="setExit('anspruch2026',this.value)"></div>
          <div class="field"><label>Genommen 2026 (Tage)</label><input type="text" inputmode="decimal" value="${v(S.exit.genommen2026)}" onchange="setExit('genommen2026',this.value)"></div>
          <div class="field"><label>Übertrag aus 2026 nach 2027 (Tage)</label><input type="text" inputmode="decimal" value="${v(S.exit.uebertrag2026nach2027)}" onchange="setExit('uebertrag2026nach2027',this.value)"></div>
          <div class="field"><label>Anspruch 2027 anteilig (Tage)</label><input type="text" inputmode="decimal" value="${v(S.exit.anspruch2027)}" onchange="setExit('anspruch2027',this.value)"></div>
          <div class="field"><label>Genommen 2027 (Tage)</label><input type="text" inputmode="decimal" value="${v(S.exit.genommen2027)}" onchange="setExit('genommen2027',this.value)"></div>
          <div class="field"><label>Monate 2027 (Annahme, änderbar)</label><input type="text" inputmode="decimal" value="${v(S.exit.annahmeMonate2027)}" onchange="setExit('annahmeMonate2027',this.value)"></div>
        </div>
        <div class="field"><label>Notiz</label><input value="${esc(S.exit.notiz||'')}" onchange="setExit('notiz',this.value,true)"></div>
        ${renderExitCalc()}
      </div>
    </div>`;
  }

  if(V=='clo'){
    const t=closureTotals(S.closures);
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Schließtage</h2>
        <p class="small" style="margin:6px 0 14px">Schließtage sind kein Urlaub. Hier wird nur festgehalten, wie ausgefallene Stunden nachgearbeitet wurden.</p>
        <div class="notice">Summe: Ausfall ${fmt(t.ausfall)} Std · vorgearbeitet ${fmt(t.vor)} Std · ausgeglichen ${fmt(t.ausgl)} Std · noch nachzuarbeiten ${fmt(t.rest)} Std${t.offen?` · ${t.offen} Tag(e) ohne Ausfall-Angabe`:''}</div>
      </div>
      ${S.closures.slice().sort((a,b)=>a.date.localeCompare(b.date)).map((x)=>{const r=closureRemaining(x); return `<div class="card"><div style="font-weight:700;margin-bottom:10px">${esc(wd(x.date))} ${esc(de(x.date))}</div>
        <div class="form-grid">
          <div class="field"><label>Ausgefallene Soll-Stunden</label><input type="text" inputmode="decimal" value="${r.ausfall==null?'':String((r.ausfall/60).toFixed(2)).replace('.',',')}" onchange="setClosure('${x.id}','ausfall',this.value)"></div>
          <div class="field"><label>Vorgearbeitet (Stunden)</label><input type="text" inputmode="decimal" value="${String((r.vor/60).toFixed(2)).replace('.',',')}" onchange="setClosure('${x.id}','vor',this.value)"></div>
          <div class="field"><label>Ausgeglichen (Stunden)</label><input type="text" inputmode="decimal" value="${String((r.ausgl/60).toFixed(2)).replace('.',',')}" onchange="setClosure('${x.id}','ausgl',this.value)"></div>
          <div class="field"><label>Noch nachzuarbeiten</label><input type="text" value="${r.rest==null?'offen':String((r.rest/60).toFixed(2)).replace('.',',')}" disabled></div>
        </div>
        <div class="field"><label>Notiz</label><input value="${esc(x.note||'')}" onchange="setClosure('${x.id}','note',this.value,true)"></div>
        <div class="form-actions"><button class="secondary danger-text" onclick="delClosure('${x.id}')">Schließtag löschen</button></div>
      </div>`;}).join('')}
      <div class="card"><h3>Weiteren Schließtag hinzufügen</h3>
        <div class="field"><label>Datum</label><input id=cd type=date></div>
        <div id=cloWarn></div>
        <div class="form-actions"><button onclick="addClosure()">Schließtag hinzufügen</button></div>
      </div>
    </div>`;
  }

  if(V=='cal'){
    if(!setting('showCalendar')){ go('home'); return; }
    const cm = calMonth || monthKey(calSel||isoToday());
    calMonth = cm;
    const dots = monthDots(S, cm);
    // respect toggles
    for(const k in dots){ dots[k]=dots[k].filter(t=> (t==='note'?setting('showNotes'):t==='rem'||t==='remdone'?setting('showReminders'):true)); if(!dots[k].length) delete dots[k]; }
    const [Y,Mo]=cm.split('-').map(Number);
    const first = new Date(Y,Mo-1,1);
    const offset = (first.getDay()+6)%7; // Mon=0
    const daysIn = new Date(Y,Mo,0).getDate();
    const cells=[];
    for(let i=0;i<offset;i++) cells.push('<div class="cal-cell empty"></div>');
    for(let d=1; d<=daysIn; d++){
      const iso=`${Y}-${String(Mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const types=(dots[iso]||[]);
      const uniq=[...new Set(types)].slice(0,4);
      const sel = calSel===iso;
      const today = iso===isoToday();
      const marks = uniq.map(t=>`<span class="dot-sm dot-${t}"></span>`).join('');
      cells.push(`<button class="cal-cell ${sel?'sel':''} ${today?'today':''}" onclick="calSel='${iso}';draw()"><span class="cal-num">${d}</span><span class="cal-dots">${marks}</span></button>`);
    }
    const selIso = calSel || isoToday();
    const evs = eventsForDate(S, selIso);
    a.innerHTML=`<div class="page">${back}
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px">
          <button class="secondary icon-btn" aria-label="Vorheriger Monat" onclick="calMonth=addMonths(calMonth,-1);draw()">←</button>
          <h2 style="margin:0;text-align:center">Kalender<br><span style="font-size:18px;color:var(--muted);font-weight:700">${monthLong(cm)}</span></h2>
          <button class="secondary icon-btn" aria-label="Nächster Monat" onclick="calMonth=addMonths(calMonth,1);draw()">→</button>
        </div>
        <div class="cal-weekdays"><span>Mo</span><span>Di</span><span>Mi</span><span>Do</span><span>Fr</span><span>Sa</span><span>So</span></div>
        <div class="cal-grid">${cells.join('')}</div>
        <div class="chart-legend" style="margin-top:14px">
          <span class="legend-item"><span class="dot-sm dot-work"></span>Arbeit</span>
          <span class="legend-item"><span class="dot-sm dot-vac"></span>Urlaub</span>
          <span class="legend-item"><span class="dot-sm dot-closure"></span>Schließtag</span>
          <span class="legend-item"><span class="dot-sm dot-note"></span>Notiz</span>
          <span class="legend-item"><span class="dot-sm dot-rem"></span>Erinnerung</span>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:6px">${fmtDateLong(selIso)}</h3>
        ${evs.length?`<div class="stack">${evs.map(ev=>{
          if(ev.type==='rem') return `<div class="card soft" style="padding:14px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><div style="font-weight:700">${ev.icon} ${esc(ev.title)}</div>${ev.sub?`<div class="small">${esc(ev.sub)}</div>`:''}</div><div style="display:flex;gap:8px"><button class="secondary small-btn" style="width:auto" onclick="toggleRemDone('${esc(ev.id)}')">${ev.done?'Offen':'Erledigt'}</button></div></div></div>`;
          return `<div class="card soft" style="padding:14px"><div style="font-weight:700">${ev.icon} ${esc(ev.title)}</div>${ev.sub?`<div class="small" style="margin-top:4px">${esc(ev.sub)}</div>`:''}</div>`;
        }).join('')}</div>`:`<div class="notice">An diesem Tag ist noch nichts eingetragen.</div>`}
        <div class="form-actions" style="margin-top:16px">
          <button onclick="prefillDay('${selIso}')">Arbeitstag eintragen</button>
          <button class="secondary" onclick="prefillNote('${selIso}')">Notiz hinzufügen</button>
          <button class="secondary" onclick="prefillRem('${selIso}')">Erinnerung hinzufügen</button>
        </div>
      </div>
    </div>`;
  }

  if(V=='notes'){
    if(!setting('showNotes')){ go('home'); return; }
    const list=(S.notes||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'') || (b.updatedAt||'').localeCompare(a.updatedAt||''));
    const editing = editNoteId ? S.notes.find(n=>n.id===editNoteId) : null;
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Notizen</h2>
        <p class="small" style="margin:6px 0 14px">Kleine Gedanken, Merksätze oder Infos – ganz einfach festhalten.</p>
        <div class="field"><label>Datum (optional)</label><input id=nd type=date value="${esc(editing?.date||calSel||'')}"></div>
        <div class="field"><label>Titel</label><input id=nt value="${esc(editing?.title||'')}" placeholder="z. B. Urlaub klären"></div>
        <div class="field"><label>Notiz</label><textarea id=nb rows="4" style="min-height:110px;resize:vertical" placeholder="Deine Notiz...">${esc(editing?.text||'')}</textarea></div>
        <div class="form-actions">
          <button onclick="saveNote()">${editing?'Notiz speichern':'Notiz hinzufügen'}</button>
          ${editing?'<button class="secondary" onclick="editNoteId=null;draw()">Abbrechen</button>':''}
        </div>
      </div>
      <div class="card"><h3>Alle Notizen</h3>
        ${list.length?`<div class="stack">${list.map(n=>`<div class="card soft" style="padding:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
            <div><div style="font-weight:700">${esc(n.title||'Notiz')}</div>${n.date?`<div class="small">${esc(de(n.date))}</div>`:''}${n.text?`<div class="small" style="margin-top:6px;white-space:pre-wrap">${esc(n.text)}</div>`:''}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="secondary small-btn" style="width:auto" onclick="editNoteId='${esc(n.id)}';draw()">Bearbeiten</button><button class="secondary small-btn" style="width:auto" onclick="delNote('${esc(n.id)}')">Löschen</button></div>
          </div></div>`).join('')}</div>`:'<div class="notice">Noch keine Notizen. Das ist dein ruhiger Platz dafür.</div>'}
      </div>
    </div>`;
  }

  if(V=='rem'){
    if(!setting('showReminders')){ go('home'); return; }
    const list=(S.reminders||[]).slice().sort((a,b)=> (a.done===b.done?0:(a.done?1:-1)) || (a.date||'9999').localeCompare(b.date||'9999') || (a.time||'').localeCompare(b.time||''));
    const editing = editRemId ? S.reminders.find(r=>r.id===editRemId) : null;
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Erinnerungen</h2>
        <p class="small" style="margin:6px 0 14px">Kleine Erinnerungen für dich. Die App zeigt sie hier an (ohne Push-Benachrichtigung, ganz offline).</p>
        <div class="form-grid">
          <div class="field"><label>Datum</label><input id=rd type=date value="${esc(editing?.date||calSel||isoToday())}"></div>
          <div class="field"><label>Uhrzeit (optional)</label><input id=rt type=time value="${esc(editing?.time||'')}"></div>
        </div>
        <div class="field"><label>Titel</label><input id=rti value="${esc(editing?.title||'')}" placeholder="z. B. Backup machen"></div>
        <div class="field"><label>Notiz (optional)</label><input id=rn value="${esc(editing?.note||'')}" placeholder="kleine Details"></div>
        <div class="form-actions">
          <button onclick="saveRem()">${editing?'Erinnerung speichern':'Erinnerung hinzufügen'}</button>
          ${editing?'<button class="secondary" onclick="editRemId=null;draw()">Abbrechen</button>':''}
        </div>
      </div>
      <div class="card"><h3>Deine Erinnerungen</h3>
        ${list.length?`<div class="stack">${list.map(r=>`<div class="card soft" style="padding:14px;${r.done?'opacity:.72':''}">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
            <div><div style="font-weight:700">${r.done?'✅':'⏰'} ${esc(r.title||'Erinnerung')}</div>
              <div class="small">${esc(r.date?de(r.date):'Ohne Datum')}${r.time?` · ${esc(r.time)} Uhr`:''}</div>
              ${r.note?`<div class="small" style="margin-top:6px">${esc(r.note)}</div>`:''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
              <button class="secondary small-btn" style="width:auto" onclick="toggleRemDone('${esc(r.id)}')">${r.done?'Wieder offen':'Erledigt'}</button>
              <button class="secondary small-btn" style="width:auto" onclick="editRemId='${esc(r.id)}';draw()">Bearbeiten</button>
              <button class="secondary small-btn" style="width:auto" onclick="delRem('${esc(r.id)}')">Löschen</button>
            </div>
          </div></div>`).join('')}</div>`:'<div class="notice">Noch keine Erinnerungen.</div>'}
      </div>
    </div>`;
  }

  if(V=='settings'){
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Ansicht & Funktionen</h2>
        <p class="small" style="margin:6px 0 14px">Du kannst Bereiche ein- oder ausblenden. Deine Daten bleiben dabei erhalten.</p>
        <div class="stack">
          <div class="card soft" style="padding:14px">
            <div class="row-top"><div><div class="row-title">Kalender</div><div class="row-meta">Monatsübersicht mit Arbeit, Urlaub, Schließtagen, Notizen und Erinnerungen.</div></div><button class="secondary small-btn" style="width:auto" onclick="toggleSetting('showCalendar')">${setting('showCalendar')?'Ausblenden':'Einblenden'}</button></div>
          </div>
          <div class="card soft" style="padding:14px">
            <div class="row-top"><div><div class="row-title">Notizen</div><div class="row-meta">Kleine Gedanken und Infos festhalten (optional mit Datum).</div></div><button class="secondary small-btn" style="width:auto" onclick="toggleSetting('showNotes')">${setting('showNotes')?'Ausblenden':'Einblenden'}</button></div>
          </div>
          <div class="card soft" style="padding:14px">
            <div class="row-top"><div><div class="row-title">Erinnerungen</div><div class="row-meta">Merkhilfen mit Datum/Uhrzeit. Werden in der App angezeigt (kein Push im Hintergrund).</div></div><button class="secondary small-btn" style="width:auto" onclick="toggleSetting('showReminders')">${setting('showReminders')?'Ausblenden':'Einblenden'}</button></div>
          </div>
        </div>
        <div class="notice" style="margin-top:14px">Hinweis: Auf iPhone/iPad können Web-Apps Erinnerungen nicht zuverlässig als Hintergrund-Wecker auslösen. Die App zeigt fällige Erinnerungen beim Öffnen an.</div>
      </div>
    </div>`;
  }

  if(V=='account'){
    ensureThisDevice();
    const dev = S.devices.find(d=>d.id===currentDeviceId()) || S.devices[0];
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Konto</h2>
        <div class="notice"><div class="notice-title">Angemeldet als ${esc(AUTH.username||'')}</div><div class="small" style="margin-top:4px">Lokales Konto auf diesem Gerät. Keine Cloud, keine externen Dienste.</div></div>
        <div class="form-actions"><button class="secondary" onclick="authLogout()">Abmelden</button></div>
      </div>

      <div class="card"><h3>Passwort ändern</h3>
        <div class="field"><label>Aktuelles Passwort</label><input id=pw_cur type="password" autocomplete="current-password"></div>
        <div class="field"><label>Neues Passwort</label><input id=pw_new type="password" autocomplete="new-password"></div>
        <div class="field"><label>Neues Passwort wiederholen</label><input id=pw_new2 type="password" autocomplete="new-password"></div>
        <div id=pwMsg></div>
        <div class="form-actions"><button onclick="authChangePassword()">Passwort speichern</button></div>
      </div>

      <div class="card"><h3>Geräte (Vorbereitung)</h3>
        <p class="small" style="margin:6px 0 14px">Dieses Gerät ist lokal registriert. Die eigentliche Kopplung/Synchronisierung wird im nächsten Schritt umgesetzt.</p>
        ${dev?`<div class="card soft" style="padding:14px">
          <div style="font-weight:700">${esc(dev.name||'Dieses Gerät')}</div>
          <div class="small" style="margin-top:4px">${esc(dev.type||'Gerät')} · ${esc(dev.os||'Unbekannt')}</div>
          <div class="small" style="margin-top:4px">Geräte-ID: <span style="word-break:break-all">${esc(dev.id||'')}</span></div>
          <div class="small" style="margin-top:4px">Zuletzt gesehen: ${esc(de((dev.lastSeenAt||'').slice(0,10)))} ${(dev.lastSeenAt||'').slice(11,16)}</div>
          <div class="small" style="margin-top:4px">Letzte Synchronisierung: noch keine (wird später eingerichtet)</div>
          <div style="margin-top:10px"><span class="pill ok">Dieses Gerät</span></div>
        </div>`:''}
        <div class="notice" style="margin-top:14px">Nächster Schritt (noch nicht aktiv): Gerät hinzufügen per QR-Code/Kopplungscode und sichere lokale Synchronisierung.</div>
      </div>
    </div>`;
  }

  if(V=='bak'){
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Datensicherung</h2>
        <div class="notice warn" style="margin-top:12px"><div class="notice-title">Deine Daten liegen nur auf diesem Gerät.</div>Ohne Backup können sie bei Verlust oder Zurücksetzen des Geräts verloren gehen. Bitte regelmäßig sichern.</div>
        <div class="form-actions">
          <button onclick="ex('json')">Backup speichern (JSON)</button>
          <button class="secondary" onclick="ex('csv')">Export für Excel (CSV)</button>
        </div>
      </div>
      <div class="card"><h3>Backup wiederherstellen</h3>
        <p class="small" style="margin-bottom:10px">Damit werden die aktuellen Daten auf diesem Gerät ersetzt. Vorher wird automatisch ein Sicherheits-Backup angelegt.</p>
        <input type=file accept=".json,application/json" onchange="im(this)">
      </div>
    </div>`;
  }
}

function v(x){return x==null?'':String(x).replace('.',',');}

function renderExitCalc(){
  const c=exitCalc(S.exit);
  const line=(label,val,formula)=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #efe3c8"><div>${label}<div class="small">${esc(formula||'')}</div></div><div style="font-weight:700">${val==null?'–':String(val).replace('.',',')}</div></div>`;
  return `<div class="card soft" style="margin-top:14px;padding:16px">
    <div style="font-weight:700;margin-bottom:8px">Rechnung (nur aus deinen Eingaben)</div>
    ${line('Rest 2026', c.rest2026, 'Anspruch 2026 minus genommen 2026 minus Übertrag nach 2027')}
    ${line('Rest 2027', c.rest2027, 'Anspruch 2027 plus Übertrag aus 2026 minus genommen 2027')}
    ${line('Gesamt offen', c.totalRest, 'Rest 2026 plus Rest 2027')}
    <div class="helper" style="margin-top:10px">Wenn ein Feld leer ist, bleibt das Ergebnis offen. Es wird keine Rechtsregel automatisch angenommen.</div>
  </div>`;
}

function showWarn(id, msgs){
  const el=$(id); if(!el) return;
  el.innerHTML = msgs && msgs.length ? `<div class="notice warn" style="margin-top:12px">⚠ ${msgs.map(esc).join('<br>')}</div>` : '';
}

// Day handlers
function ap(){ // auto pause on change
  if(editDayId) return sh();
  const dv=$('d').value, sv=$('s').value, ev=$('e').value;
  if(dv&&sv&&ev) $('p').value = autoPause(dv,sv,ev);
  sh();
}
function sh(){
  const sv=$('s').value, ev=$('e').value, pv=+$('p').value||0;
  const mins = (sv&&ev)?dur(sv,ev,pv):0;
  $('pv').textContent = fmt(mins)+' Std';
  // live conflict hint
  const entry={date:$('d').value,start:sv,end:ev,pause:pv,note:$('n').value};
  const conflicts=validateDayEntry(S, entry, editDayId);
  showWarn('dayWarn', conflicts);
}
async function sd(){
  const entry={date:$('d').value,start:$('s').value,end:$('e').value,pause:+$('p').value||0,note:$('n').value,kind:'work'};
  if(!entry.date||!entry.start||!entry.end) return alert('Bitte Datum, Beginn und Ende ausfüllen.');
  const conflicts=validateDayEntry(S, entry, editDayId);
  if(conflicts.length) return showWarn('dayWarn', conflicts);
  if(editDayId){
    const ex=dayById(editDayId); Object.assign(ex, entry, {updatedAt:new Date().toISOString()});
  } else {
    S.days.push({id:uid(), ...entry, updatedAt:new Date().toISOString()});
  }
  await save(); editDayId=null; go('home');
}
async function delDay(){
  if(!editDayId) return;
  if(!confirm('Diesen Arbeitstag wirklich löschen?')) return;
  S.days=S.days.filter(x=>x.id!==editDayId);
  await save(); editDayId=null; go('month');
}

// Month/year handlers
async function setSoll(month, val){
  const n=numOrNull(val);
  if(n==null || val.trim()==='') { delete S.soll[month]; }
  else { S.soll[month]=Math.round(n*60); }
  await save(); draw();
}
async function toggleIncomplete(month){
  S.incomplete[month]=!S.incomplete[month];
  await save(); draw();
}

// Vacation handlers
async function setVacBase(kind, val){
  const n = val===''?null:Math.max(0, Math.floor(+val||0));
  if(kind==='jahr') S.vac.baseJahr=n; else S.vac.baseZusatz=n;
  // when user sets split, keep legacy as info but split becomes authoritative
  await save(); draw();
}
async function saveVac(){
  const entry={date:$('vd').value, type:$('vt').value, note:$('vn').value||''};
  if(!entry.date) return alert('Bitte ein Datum auswählen.');
  const conflicts=validateVacEntry(S, entry, editVacId);
  if(conflicts.length) return showWarn('vacWarn', conflicts);
  if(editVacId){ Object.assign(vacById(editVacId), entry, {updatedAt:new Date().toISOString()}); editVacId=null; }
  else { S.vac.entries.push({id:uid(), ...entry, updatedAt:new Date().toISOString()}); }
  await save(); draw();
}
async function delVac(id){
  if(!confirm('Diesen Urlaubseintrag wirklich löschen?')) return;
  S.vac.entries=S.vac.entries.filter(x=>x.id!==id);
  await save(); draw();
}
async function setExit(field, val, isText){
  if(isText){ S.exit[field]=val; }
  else {
    const n=numOrNull(val);
    S.exit[field]= (val.trim()==='')?null:n;
  }
  await save(); draw();
}

// Closure handlers
async function addClosure(){
  const date=$('cd').value;
  if(!date) return alert('Bitte ein Datum auswählen.');
  const entry={id:uid(), date, ausfall:null, vor:0, ausgl:0, note:'', updatedAt:new Date().toISOString()};
  const conflicts=validateClosure(S, entry, null);
  if(conflicts.length) return showWarn('cloWarn', conflicts);
  S.closures.push(entry);
  S.closures.sort((a,b)=>a.date.localeCompare(b.date));
  await save(); draw();
}
async function setClosure(id, field, val, isText){
  const c=S.closures.find(x=>x.id===id); if(!c) return;
  if(isText){ c[field]=val; }
  else {
    const n=numOrNull(val);
    const mins = (n==null || String(val).trim()==='') ? (field==='ausfall'?null:0) : Math.round(n*60);
    c[field]=mins;
  }
  c.updatedAt=new Date().toISOString();
  await save(); draw();
}
async function delClosure(id){
  if(!confirm('Diesen Schließtag wirklich löschen?')) return;
  S.closures=S.closures.filter(x=>x.id!==id);
  await save(); draw();
}

// Calendar / notes / reminders
function openCal(date){ if(!setting('showCalendar')) return go('home'); calSel = date || calSel || isoToday(); calMonth = monthKey(calSel); go('cal'); }
function prefillDay(date){ editDayId=null; go('day'); setTimeout(()=>{ const d=$('d'); if(d&&date){ d.value=date; ap(); } },0); }
function prefillNote(date){ if(!setting('showNotes')) return alert('Notizen sind aktuell ausgeblendet. Du kannst sie unter „Ansicht“ wieder einblenden.'); editNoteId=null; calSel=date||calSel; go('notes'); }
function prefillRem(date){ if(!setting('showReminders')) return alert('Erinnerungen sind aktuell ausgeblendet. Du kannst sie unter „Ansicht“ wieder einblenden.'); editRemId=null; calSel=date||calSel; go('rem'); }
async function saveNote(){
  const entry={date:$('nd').value||'', title:$('nt').value.trim(), text:$('nb').value.trim()};
  if(!entry.title && !entry.text) return alert('Bitte eine kleine Notiz eingeben.');
  if(editNoteId){ Object.assign(S.notes.find(x=>x.id===editNoteId), entry, {updatedAt:new Date().toISOString()}); editNoteId=null; }
  else S.notes.push({id:uid(), ...entry, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()});
  await save(); draw();
}
async function delNote(id){ if(!confirm('Diese Notiz wirklich löschen?')) return; S.notes=S.notes.filter(x=>x.id!==id); await save(); draw(); }
async function saveRem(){
  const entry={date:$('rd').value||'', time:$('rt').value||'', title:$('rti').value.trim(), note:$('rn').value.trim(), done:!!(editRemId && (S.reminders.find(x=>x.id===editRemId)||{}).done)};
  if(!entry.title) return alert('Bitte einen kurzen Titel für die Erinnerung eingeben.');
  if(editRemId){ Object.assign(S.reminders.find(x=>x.id===editRemId), {...entry, updatedAt:new Date().toISOString()}); editRemId=null; }
  else S.reminders.push({id:uid(), ...entry, done:false, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()});
  await save(); draw();
}
async function delRem(id){ if(!confirm('Diese Erinnerung wirklich löschen?')) return; S.reminders=S.reminders.filter(x=>x.id!==id); await save(); draw(); }
async function toggleRemDone(id){ const r=S.reminders.find(x=>x.id===id); if(!r) return; r.done=!r.done; r.updatedAt=new Date().toISOString(); await save(); draw(); }

// Backup / export
function dl(name, text, mime){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:mime}));
  a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}
function ex(kind){
  if(kind==='json') dl('stunden-backup.json', JSON.stringify(S,null,2), 'application/json');
  else dl('stunden-export.csv', toCSV(S), 'text/csv;charset=utf-8');
}
function im(input){
  const f=input.files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=async()=>{
    try{
      const raw=JSON.parse(r.result);
      if(!raw || typeof raw!=='object' || (!raw.days && !raw.soll && !raw.vac)) throw new Error('Format');
      // auto safety backup of current state
      try{ await idbPut('s_backup_before_import_'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-'), JSON.parse(JSON.stringify(S))); }catch(e){}
      if(!confirm('Achtung: Die aktuellen Daten auf diesem Gerät werden durch das Backup ersetzt. Vorher wurde automatisch ein Sicherheits-Backup angelegt. Fortfahren?')){ input.value=''; return; }
      S = migrate(raw);
      await save(); go('home');
    }catch(e){ alert('Datei konnte nicht gelesen werden. Bitte eine gültige Backup-Datei auswählen.'); }
    input.value='';
  };
  r.readAsText(f);
}

function applyTheme(theme){
  const t = theme==='mocha' ? 'mocha' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content', t==='mocha' ? '#2A2320' : '#FFF8E7');
  try{ localStorage.setItem('lf-theme', t); }catch(e){}
}
function toggleTheme(){
  const cur=document.documentElement.getAttribute('data-theme')==='mocha'?'mocha':'light';
  applyTheme(cur==='mocha'?'light':'mocha');
  draw();
}
function initTheme(){
  let t='light';
  try{ t=localStorage.getItem('lf-theme') || 'light'; }catch(e){}
  applyTheme(t);
}

// init
(async()=>{
  try{
    initTheme();
    await loadAuth();
    loadSession();
    if(isLoggedIn()){
      const res=await load();
      S=res.state;
      if(res.migrated) await save();
      ensureThisDevice();
      if(AUTH && !AUTH.deviceId) AUTH.deviceId=S.deviceId;
      await saveAuth();
      await save();
      draw();
    } else {
      drawAuth();
    }
    if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  }catch(e){
    console.error(e);
    const a=$('app'); if(a) a.innerHTML='<div class="card"><h2>Fehler beim Laden</h2><p class="small">Bitte Seite neu laden. Wenn das nicht hilft, sag Bescheid.</p></div>';
  }
})();
