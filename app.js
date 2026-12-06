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
function toast(msg, kind){
  let el=document.getElementById('lf-toast');
  if(!el){
    el=document.createElement('div');
    el.id='lf-toast'; el.className='toast'; el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
    document.body.appendChild(el);
  }
  el.textContent=msg;
  el.dataset.kind=kind==='warn'?'warn':'ok';
  el.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer=setTimeout(()=>el.classList.remove('show'), 3200);
}
function updateOnlinePill(){
  document.querySelectorAll('[data-online-pill]').forEach(el=>{
    el.textContent=navigator.onLine?'Online':'Offline';
    el.className='pill '+(navigator.onLine?'ok':'warn');
    el.title='Internetverbindung des Browsers. Die App funktioniert auch offline.';
  });
}
window.addEventListener('online', updateOnlinePill);
window.addEventListener('offline', updateOnlinePill);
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
function fmtDateTime(iso){ if(!iso) return ''; return de(String(iso).slice(0,10))+' '+String(iso).slice(11,16); }
function lastBackupAt(){ try{ return localStorage.getItem('lf-last-backup')||''; }catch(e){ return ''; } }
function markBackupNow(){ try{ localStorage.setItem('lf-last-backup', new Date().toISOString()); }catch(e){} }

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
  const label = mode==='mocha' ? '☀️ Warm' : '🌙 Dunkel';
  const who = (AUTH && AUTH.username) ? esc(AUTH.username) : '';
  const online=navigator.onLine;
  return `<div class="topbar"><div class="brand"><div class="brand-mark">☕</div><div><div class="brand-name">Stunden & Urlaub</div>${who?`<div class="small" style="margin-top:2px">Angemeldet: ${who}</div>`:''}</div></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><span class="pill ${online?'ok':'warn'}" data-online-pill title="Internetverbindung des Browsers. Die App funktioniert auch offline.">${online?'Online':'Offline'}</span><button class="theme-btn" onclick="toggleTheme()" aria-label="Design wechseln">${label}</button>${AUTH?`<button class="theme-btn" onclick="go('account')" aria-label="Konto und Geräte">Konto & Geräte</button>`:''}</div></div>`;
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
    toast('Konto angelegt – willkommen!');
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
  try{ await afterLogin(); toast('Angemeldet'); }
  catch(e){ console.error(e); clearSession(); showWarn('authMsg',['Anmeldung konnte nicht abgeschlossen werden. Bitte erneut versuchen.']); }
}
async function authLogout(){
  clearSession();
  V='home';
  drawAuth();
  toast('Abgemeldet');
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
  showWarn('pwMsg',[]); toast('Passwort geändert');
  go('account');
}

async function afterLogin(){
  if(!S){
    const res=await load();
    S=res.state;
    if(res.migrated) await save();
  }
  ensureThisDevice();
  await ensureDeviceKeys();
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
          <div class="ring-note">${esc(r.so==null?'Für diesen Monat fehlt noch das Soll.':(r.i>r.so?'Du hast dein Monats-Soll bereits überschritten.':`Das sind ${Math.round(Math.min((r.i||0)/r.so,1)*100)} % deines Monats-Solls.`))}</div>
        </div>
      </div>

      <div class="stats">
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">🧭</span>Gesamtsaldo</div>
          <div class="stat-value ${saldoClass}">${sg(r.saldo)}</div>
          <div class="stat-note">Über alle Monate. Plus = mehr gearbeitet, Minus = weniger.</div>
        </div>
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">📊</span>Dieser Monat</div>
          <div class="stat-value ${diffClass}">${r.ok?sg(r.diff):'–'}</div>
          <div class="stat-note">${r.so==null?'Soll ist noch offen.':`Soll ${fmt(r.so)} · Ist ${fmt(r.i)} Std.`}</div>
        </div>
        <div class="card stat">
          <div class="stat-label"><span class="icon-badge">🌸</span>Resturlaub</div>
          <div class="stat-value">${vl.leftTotal} Tage</div>
          <div class="stat-note">${vl.knownSplit?`Jahr ${vl.leftJ} · Zusatz ${vl.leftZ}`:(vl.legacy>0?`Aufteilung offen (${vl.legacy} Tage Startwert)`:'Aufteilung noch nicht bestätigt')}</div>
          <div class="vac-bar" aria-hidden="true"><div class="vac-bar-fill" style="width:${usedPct}%"></div></div>
          <div class="small" style="margin-top:8px">${usedTotal} von ${vl.total} Tagen genommen</div>
        </div>
      </div>
      ${(()=>{const today=isoToday();
        const nextClosure=(S.closures||[]).filter(c=>!c.deleted && c.date>=today).sort((a,b)=>a.date.localeCompare(b.date))[0];
        const openRem=(S.reminders||[]).filter(r=>!r.deleted && !r.done && r.date).sort((a,b)=>a.date.localeCompare(b.date)|| (a.time||'').localeCompare(b.time||''))[0];
        const notesCount=(S.notes||[]).filter(n=>!n.deleted).length;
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
      ${(()=>{ if(!setting('showReminders')) return ''; const today=isoToday(); const due=(S.reminders||[]).filter(r=>!r.deleted && !r.done && r.date && r.date<=today).sort((a,b)=>a.date.localeCompare(b.date)|| (a.time||'').localeCompare(b.time||'')); if(!due.length) return ''; const r=due[0]; const more=due.length-1; return `<div class="card soft" style="border-color:#F0DFA8"><div style="font-weight:700">⏰ Kleine Erinnerung</div><div class="small" style="margin-top:4px">${esc(de(r.date))}${r.time?` · ${esc(r.time)} Uhr`:''} · ${esc(r.title||'Erinnerung')}${more>0?` <span style="color:var(--muted)">(+${more} weitere)</span>`:''}</div><div style="margin-top:10px"><button class="secondary small-btn" style="width:auto" onclick="go('rem')">Ansehen</button></div></div>`; })()}
      <details class="card details">
        <summary><strong>So funktioniert's – kurz erklärt</strong><span class="small">Erste Schritte und was wo liegt</span></summary>
        <ol class="help-steps">
          <li><strong>Arbeitstag eintragen:</strong> Start, Ende und Pause eingeben – die App rechnet die Stunden automatisch.</li>
          <li><strong>Urlaub & Schließtage:</strong> Getrennt eintragen. Beides erscheint auch im Kalender.</li>
          <li><strong>Kontrolle:</strong> Unter „Monatsübersicht“ und „Jahresübersicht“ siehst du Soll, Gearbeitet und Plus/Minus.</li>
          <li><strong>Sicherheit:</strong> Unter „Datensicherung“ regelmäßig eine Sicherung erstellen. Alles bleibt lokal auf deinem Gerät.</li>
          <li><strong>Zweites Gerät:</strong> Unter „Konto & Geräte“ verbinden und eine Abgleich-Datei austauschen.</li>
        </ol>
      </details>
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
        <div class="field"><label>Pause (Minuten)</label><input id=p type=number min=0 step=1 value="${+e.pause||0}" oninput=sh()><div class="helper">Die App schätzt die Pause automatisch. Du kannst sie hier überschreiben.</div></div>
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
        <div class="summary-row">
          <div class="summary-item"><span>Soll</span><strong>${r.so==null?'–':esc(fmt(r.so))+' Std.'}</strong></div>
          <div class="summary-item"><span>Gearbeitet</span><strong>${esc(fmt(r.i))} Std.</strong></div>
          <div class="summary-item"><span>Plus / Minus</span><strong class="${r.ok?(r.diff<0?'value-neg':(r.diff>0?'value-pos':'')):'value-muted'}">${r.ok?sg(r.diff):'offen'}</strong></div>
        </div>
        ${d.length?`<div class="stack">${d.map(x=>`<div class="card soft" style="padding:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
            <div><div style="font-weight:700">${esc(wd(x.date))} ${esc(de(x.date))}</div><div class="small">${esc(x.start)}–${esc(x.end)} · Pause ${+x.pause||0} Min</div>${x.note?`<div class="small" style="margin-top:4px">${esc(x.note)}</div>`:''}</div>
            <div style="text-align:right"><div style="font-weight:700;font-size:22px">${fmt(dur(x.start,x.end,x.pause))}</div><button class="secondary small-btn" style="margin-top:8px;width:auto" onclick="editDayId='${esc(x.id)}';go('day')">Bearbeiten</button></div>
          </div></div>`).join('')}</div>`:`<div class="notice">Noch keine Tageseinträge in diesem Monat.${histHint}</div>`}
        <div class="form-actions" style="margin-top:14px"><button onclick="editDayId=null;go('day')">Weiteren Arbeitstag eintragen</button></div>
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
        <div class="chart-legend" style="margin-top:-4px;margin-bottom:12px"><span class="legend-item"><span class="swatch ist"></span>Gearbeitet</span><span class="legend-item small">Balkenlänge im Vergleich zum Soll</span></div>
        <div class="stack">${R.map(x=>{
          const max=Math.max(x.so||0, x.i||0, 1);
          const soPct=Math.round((x.so||0)/max*100);
          const isPct=Math.round((x.i||0)/max*100);
          const tone=x.ok?(x.diff<0?'neg':'pos'):'';
          return `<div class="card soft" style="padding:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
            <div style="font-weight:700">${monthLong(x.m)} ${S.incomplete[x.m]?'<span class="pill warn" style="margin-left:6px">unvollständig</span>':''}</div>
            <div class="${cl(x.diff)}" style="font-weight:700;font-size:20px">${x.ok?sg(x.diff):(x.so==null?'Soll offen':'⚠ offen')}</div>
          </div>
          <div class="small" style="margin-top:6px">Soll ${x.so==null?'–':fmt(x.so)} · Ist ${fmt(x.i)} · Saldo ${sg(x.saldo)}</div>
          <div class="mini-bar ${tone}" style="margin-top:10px"><span style="width:${isPct}%;display:block"></span></div>
          <div class="small" style="margin-top:6px">${x.so==null?'Kein Soll hinterlegt.':`${esc(fmt(x.i))} von ${esc(fmt(x.so))} Std. gearbeitet`}</div>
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
          ${!vlv.knownSplit?`<div style="margin-top:8px;font-weight:700">${vlv.legacy>0?`Aufteilung der ${vlv.legacy} bereits genommenen Tage aus der Zeit vor dieser App offen.`:'Die Aufteilung in Jahres- und Zusatzurlaub ist noch nicht bestätigt.'} Die getrennte Rechnung (Jahr/Zusatz) ist vorläufig, bis die Aufteilung eingetragen ist.</div>`:''}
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
        <div class="helper">Wenn du die Aufteilung weißt, trag sie hier ein (z. B. 7 und 0). Wenn du vor dieser App noch keinen Urlaub genommen hast, trage 0 und 0 ein. Dann stimmt die getrennte Rechnung.</div>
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
        ${(S.vac.entries||[]).filter(x=>!x.deleted).length?`<div class="stack">${(S.vac.entries||[]).filter(x=>!x.deleted).slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<div class="card soft" style="padding:14px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><div style="font-weight:700">${esc(de(x.date))}</div><div class="small">${x.type==='zusatz'?'Zusatzurlaub':'Jahresurlaub'}${x.note?` · ${esc(x.note)}`:''}</div></div><div style="display:flex;gap:8px"><button class="secondary small-btn" style="width:auto" onclick="editVacId='${esc(x.id)}';draw()">Bearbeiten</button><button class="secondary small-btn" style="width:auto" onclick="delVac('${esc(x.id)}')">Löschen</button></div></div></div>`).join('')}</div>`:'<div class="notice">Noch keine Urlaubstage eingetragen.</div>'}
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
      ${(S.closures||[]).filter(x=>!x.deleted).slice().sort((a,b)=>a.date.localeCompare(b.date)).map((x)=>{const r=closureRemaining(x); return `<div class="card"><div style="font-weight:700;margin-bottom:10px">${esc(wd(x.date))} ${esc(de(x.date))}</div>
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
    const list=(S.notes||[]).filter(n=>!n.deleted).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'') || (b.updatedAt||'').localeCompare(a.updatedAt||''));
    const editing = editNoteId ? S.notes.find(n=>n.id===editNoteId && !n.deleted) : null;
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
    const list=(S.reminders||[]).filter(r=>!r.deleted).slice().sort((a,b)=> (a.done===b.done?0:(a.done?1:-1)) || (a.date||'9999').localeCompare(b.date||'9999') || (a.time||'').localeCompare(b.time||''));
    const editing = editRemId ? S.reminders.find(r=>r.id===editRemId && !r.deleted) : null;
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
      <div class="card"><div class="section-title">Darstellung</div>
        <div class="row-top"><div><div class="row-title">Farben</div><div class="row-meta">Warm ist der Standard. Dunkel (Mokka) ist ruhiger für abends.</div></div><button class="secondary small-btn" style="width:auto" onclick="toggleTheme()">${document.documentElement.getAttribute('data-theme')==='mocha'?'☀️ Auf Warm wechseln':'🌙 Auf Dunkel wechseln'}</button></div>
      </div>
      <div class="card"><div class="row-top"><div><div class="row-title">Konto & Geräte</div><div class="row-meta">Anmeldung, zweites Gerät verbinden und Daten abgleichen.</div></div><button class="secondary small-btn" style="width:auto" onclick="go('account')">Öffnen</button></div></div>
    </div>`;
  }

  if(V=='account'){
    ensureThisDevice();
    const dev = S.devices.find(d=>d.id===currentDeviceId()) || S.devices[0];
    const peers = (S.devices||[]).filter(d=>d.id!==currentDeviceId());
    const running = !!(S.sync&&S.sync.running);
    const helper = (S.sync&&S.sync.lanHelperUrl)||'';
    const lastSync = S.sync&&S.sync.lastSyncAt ? de((S.sync.lastSyncAt||'').slice(0,10))+' '+ (S.sync.lastSyncAt||'').slice(11,16) : 'noch keiner';
    a.innerHTML=`<div class="page">${back}
      <div class="greeting" style="padding:2px 4px"><h1>Konto & Geräte</h1><p class="date">Alles bleibt auf deinen Geräten – ohne Cloud.</p></div>

      <div class="card">
        <div class="row-top">
          <div><div class="section-title" style="margin-bottom:4px">Angemeldet als ${esc(AUTH.username||'')}</div><div class="small">Lokales Konto auf diesem Gerät. Das Passwort schützt den Zugang, verschlüsselt aber nicht die gesamten App-Daten.</div></div>
          <button class="secondary small-btn" style="width:auto" onclick="authLogout()">Abmelden</button>
        </div>
      </div>

      <details class="card details">
        <summary><strong>Passwort ändern</strong><span class="small">Nur wenn du es wirklich ändern möchtest</span></summary>
        <div class="field"><label>Aktuelles Passwort</label><input id=pw_cur type="password" autocomplete="current-password"></div>
        <div class="field"><label>Neues Passwort</label><input id=pw_new type="password" autocomplete="new-password"></div>
        <div class="field"><label>Neues Passwort wiederholen</label><input id=pw_new2 type="password" autocomplete="new-password"></div>
        <div id=pwMsg></div>
        <div class="form-actions"><button onclick="authChangePassword()">Passwort speichern</button></div>
      </details>

      <div class="card">
        <div class="section-title">Dieses Gerät</div>
        <div class="small">Gib ihm einen Namen, den du wiedererkennst (z. B. „iPad Mama“).</div>
        <div class="field" style="margin-top:10px"><label>Name dieses Geräts</label><input id=devName value="${esc(dev?.name||deviceGuessName())}"></div>
        <div class="form-actions" style="margin-top:8px"><button class="secondary" onclick="saveDeviceName()">Namen speichern</button></div>
        <div class="row-meta" style="margin-top:12px">Zustand: <span class="pill ok">Eingerichtet</span> <span class="pill ${navigator.onLine?'ok':'warn'}" data-online-pill title="Internetverbindung des Browsers. Die App funktioniert auch offline.">${navigator.onLine?'Online':'Offline'}</span> · Letzter Abgleich: ${esc(lastSync)}</div>
        <details class="details"><summary>Technische Details</summary>
          <div class="small mono" style="margin-top:8px">Geräte-ID: ${esc(dev?.id||'')}</div>
          ${dev?.fingerprint?`<div class="small mono" style="margin-top:4px">Schlüssel-Fingerabdruck: ${esc(dev.fingerprint)}</div>`:''}
          <div class="small" style="margin-top:6px">Diese Angaben brauchst du normalerweise nicht. Sie helfen nur beim Prüfen der Verbindung.</div>
        </details>
      </div>

      <div class="card">
        <div class="section-title">Gerät verbinden</div>
        <p class="small" style="margin:6px 0 12px">Du brauchst beide Geräte einmal kurz nebeneinander. Danach merkt sich die App die Verbindung. Der Code enthält keine Passwörter und keine privaten Schlüssel.</p>
        <div class="inline-actions">
          <button onclick="createPairingOffer()">Verbindungscode erzeugen</button>
          <button class="secondary" onclick="showPairImport()">Code eingeben/scannen</button>
        </div>
        <ol class="steps" style="margin-top:16px">
          <li><span class="step-num">1</span><div><strong>Auf dem ersten Gerät: Code erzeugen</strong><p class="small">Tippe dort auf „Verbindungscode erzeugen“.</p></div></li>
          <li><span class="step-num">2</span><div><strong>Auf dem zweiten Gerät: Code scannen</strong><p class="small">Tippe dort auf „Code eingeben/scannen“ und scanne den QR-Code oder füge den Code ein.</p></div></li>
          <li><span class="step-num">3</span><div><strong>Antwort-Code zurückgeben</strong><p class="small">Das zweite Gerät zeigt einen Antwort-Code. Gib ihn auf dem ersten Gerät wieder über „Code eingeben/scannen“ ein.</p></div></li>
        </ol>
        <div id=pairBox style="margin-top:12px"></div>
        <details class="details"><summary>Was passiert technisch?</summary><p class="small">Die Geräte tauschen einmalig öffentliche Schlüssel aus und prüfen sich gegenseitig. Private Schlüssel verlassen das Gerät nie. Abgleich-Dateien werden danach verschlüsselt und signiert.</p></details>
      </div>

      <div class="card">
        <div class="section-title">Daten abgleichen</div>
        <p class="small" style="margin:6px 0 12px">Wähle den einfachen Weg: Eine Abgleich-Datei wird erstellt und über AirDrop, „Dateien“ oder USB zum anderen Gerät gebracht. Dort wird sie eingespielt. Beide Geräte behalten ihre Daten; Änderungen werden zusammengeführt.</p>
        <div class="form-actions">
          <button onclick="exportSyncPackage()">Abgleich-Datei senden</button>
          <button class="secondary" onclick="$('syncImport').click()">Abgleich-Datei empfangen</button>
          <input id=syncImport type=file accept=".json,application/json" style="display:none" onchange="importSyncPackage(this)">
        </div>
        <div class="helper" style="margin-top:8px">Löschungen werden mitgenommen. Bei Konflikten gewinnt die neuere Änderung; gleiche Zeitstempel erzeugen eine Konfliktkopie statt Datenverlust.</div>
        <div id=syncMsg style="margin-top:10px"></div>

        <details class="details" style="margin-top:12px">
          <summary>Automatisch im eigenen WLAN (optional)</summary>
          <p class="small" style="margin-top:8px">Auf dem Fedora-PC einmal <code>node sync-helper/server.js</code> starten. Dann hier die angezeigte Adresse eintragen. Der Helfer läuft nur in deinem eigenen Netzwerk. Eine ausführliche Anleitung steht in <a href="sync-helper/README.md" target="_blank" rel="noopener">sync-helper/README.md</a>.</p>
          <div class="field"><label>Adresse des WLAN-Helfers</label><input id=lanUrl placeholder="http://192.168.1.20:8765" value="${esc(helper)}"><div class="helper">Die App versucht beim Öffnen automatisch einen Abgleich, solange der Helfer erreichbar ist. Eine geschlossene iPhone-App kann nicht im Hintergrund suchen.</div></div>
          <div class="inline-actions" style="margin-top:10px">
            <button class="secondary" onclick="saveLanHelper()">Adresse speichern</button>
            <button class="secondary" onclick="syncViaLanHelper()">Jetzt abgleichen</button>
            <button class="secondary" onclick="checkSyncStatus()">Status prüfen</button>
          </div>
          <div class="notice warn" style="margin-top:10px"><div class="notice-title">Wichtig bei installierter HTTPS-App</div><div class="small">Eine HTTPS-App darf keine unverschlüsselte LAN-Adresse aufrufen. Nutze dann HTTPS für den Helfer oder die Abgleich-Datei. Details stehen in der README.</div></div>
        </details>
      </div>

      <div class="card">
        <div class="section-title">Verbundene Geräte</div>
        ${peers.length?`<div class="stack">${peers.map(d=>{
          const ps=peerStatus(d.id);
          const seen=ps.lastSeenAt||ps.lastPostAt||null;
          const reach = running ? 'Abgleich läuft' : ps.reachable===true ? 'erreichbar' : seen ? 'zuletzt gesehen' : 'noch nicht geprüft';
          const reachClass = running ? '' : (ps.reachable===true?'ok':(ps.lastError?'warn':''));
          const sync = d.lastSyncAt ? fmtDateTime(d.lastSyncAt) : 'noch keiner';
          const err = ps.lastError||d.lastError;
          return `<div class="card soft" style="padding:14px">
            <div class="row-top"><div><div class="row-title">${esc(d.name||'Gerät')}</div><div class="row-meta">${esc(d.type||'Gerät')} · ${esc(d.os||'Unbekannt')}</div></div><span class="pill ${reachClass}">${esc(reach)}</span></div>
            <div class="row-meta" style="margin-top:8px">Kopplung: ${d.trusted?'vertrauenswürdig':'nicht gekoppelt'} · Letzter Abgleich: ${esc(sync)}</div>
            ${seen?`<div class="row-meta">Zuletzt gesehen: ${esc(fmtDateTime(seen))}${ps.queued?` · ${ps.queued} Paket(e) warten`:''}</div>`:''}
            ${err?`<div class="notice warn" style="margin-top:8px">Letzter Fehler: ${esc(err)}</div>`:''}
            <div class="inline-actions" style="margin-top:10px">
              <button class="secondary small-btn" onclick="exportSyncPackageFor('${esc(d.id)}')">Datei senden</button>
              <button class="secondary small-btn" onclick="renameDevice('${esc(d.id)}')">Umbenennen</button>
              <button class="secondary small-btn danger-text" onclick="removeDevice('${esc(d.id)}')">Entfernen</button>
            </div>
            <details class="details"><summary>Technische Details</summary><div class="small mono" style="margin-top:6px">ID: ${esc(d.id)}</div>${d.fingerprint?`<div class="small mono" style="margin-top:4px">Fingerabdruck: ${esc(d.fingerprint)}</div>`:''}</details>
          </div>`;
        }).join('')}</div>`:`<div class="notice"><div class="notice-title">Noch kein zweites Gerät verbunden.</div><div class="small" style="margin-top:4px">Erzeuge oben einen Verbindungscode und scanne ihn auf dem anderen Gerät.</div></div>`}
        <details class="details" style="margin-top:12px"><summary>Was die Status bedeuten</summary>
          <div class="small" style="margin-top:8px"><strong>Gekoppelt:</strong> Die Geräte kennen sich und dürfen Daten austauschen. <strong>Erreichbar:</strong> Das Gerät war in den letzten 10 Minuten beim WLAN-Helfer (Paket abgelegt oder abgeholt). <strong>Abgleich:</strong> Die Daten wurden tatsächlich zusammengeführt. Eine Kopplung allein bedeutet nicht, dass gerade eine Verbindung besteht – ohne geöffnete App gibt es keinen Live-Kontakt. <strong>Online/Offline</strong> zeigt nur die Internetverbindung des Browsers; die App und der Abgleich per Datei funktionieren auch offline.</div>
        </details>
      </div>
    </div>`;
  }

  if(V=='bak'){
    const lb=lastBackupAt();
    a.innerHTML=`<div class="page">${back}
      <div class="card"><h2>Datensicherung</h2>
        <div class="notice warn" style="margin-top:12px"><div class="notice-title">Deine Daten liegen nur auf diesem Gerät.</div>Ohne Sicherung können sie bei Verlust oder Zurücksetzen des Geräts verloren gehen. Bitte regelmäßig sichern – am besten einmal im Monat.</div>
        <div class="row-meta" style="margin-top:10px">Zuletzt auf diesem Gerät gesichert: <strong>${lb?esc(fmtDateTime(lb)):'noch nicht'}</strong></div>
        <div class="form-actions">
          <button onclick="ex('json')">Sicherung erstellen (JSON)</button>
          <button class="secondary" onclick="ex('csv')">Für Excel exportieren (CSV)</button>
        </div>
        <div class="helper" style="margin-top:10px">Die JSON-Datei ist die vollständige Sicherung. Die CSV-Datei ist nur zum Ansehen in Excel gedacht.</div>
      </div>
      <div class="card"><h3>Sicherung zurückspielen</h3>
        <p class="small" style="margin-bottom:10px">Damit werden die aktuellen Daten auf diesem Gerät ersetzt. Vorher wird automatisch eine Sicherheitskopie angelegt. Die Geräte-Verbindung dieses Geräts bleibt erhalten.</p>
        <input type=file accept=".json,application/json" onchange="im(this)">
      </div>
    </div>`;
  }

  if(V!=='home'){
    const page=a.querySelector('.page');
    if(page && !page.querySelector('.page-footer')){
      const f=document.createElement('div');
      f.className='page-footer';
      f.innerHTML='<button class="secondary back-btn" onclick="go(\'home\')">← Zur Startseite</button>';
      page.appendChild(f);
    }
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
  await save(); editDayId=null; go('home'); toast('Arbeitstag gespeichert');
}
async function delDay(){
  if(!editDayId) return;
  if(!confirm('Diesen Arbeitstag wirklich löschen?')) return;
  const d=dayById(editDayId); if(d){ markDeleted(d); }
  await save(); editDayId=null; go('month'); toast('Arbeitstag gelöscht');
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
  const wasEdit=!!editVacId;
  if(editVacId){ Object.assign(vacById(editVacId), entry, {updatedAt:new Date().toISOString()}); editVacId=null; }
  else { S.vac.entries.push({id:uid(), ...entry, updatedAt:new Date().toISOString()}); }
  await save(); draw(); toast(wasEdit?'Urlaubseintrag geändert':'Urlaubstag hinzugefügt');
}
async function delVac(id){
  if(!confirm('Diesen Urlaubseintrag wirklich löschen?')) return;
  const e=vacById(id); if(e){ markDeleted(e); }
  await save(); draw(); toast('Urlaubseintrag gelöscht');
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
  await save(); draw(); toast('Schließtag hinzugefügt');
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
  const c=S.closures.find(x=>x.id===id); if(c){ markDeleted(c); }
  await save(); draw(); toast('Schließtag gelöscht');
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
  await save(); draw(); toast('Notiz gespeichert');
}
async function delNote(id){ if(!confirm('Diese Notiz wirklich löschen?')) return; const n=S.notes.find(x=>x.id===id); if(n){ markDeleted(n); } await save(); draw(); toast('Notiz gelöscht'); }
async function saveRem(){
  const entry={date:$('rd').value||'', time:$('rt').value||'', title:$('rti').value.trim(), note:$('rn').value.trim(), done:!!(editRemId && (S.reminders.find(x=>x.id===editRemId)||{}).done)};
  if(!entry.title) return alert('Bitte einen kurzen Titel für die Erinnerung eingeben.');
  if(editRemId){ Object.assign(S.reminders.find(x=>x.id===editRemId), {...entry, updatedAt:new Date().toISOString()}); editRemId=null; }
  else S.reminders.push({id:uid(), ...entry, done:false, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()});
  await save(); draw(); toast('Erinnerung gespeichert');
}
async function delRem(id){ if(!confirm('Diese Erinnerung wirklich löschen?')) return; const r=S.reminders.find(x=>x.id===id); if(r){ markDeleted(r); } await save(); draw(); toast('Erinnerung gelöscht'); }
async function toggleRemDone(id){ const r=S.reminders.find(x=>x.id===id); if(!r) return; r.done=!r.done; r.updatedAt=new Date().toISOString(); await save(); draw(); }

// Backup / export
function dl(name, text, mime){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:mime}));
  a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}
function ex(kind){
  if(kind==='json'){ dl('stunden-backup.json', JSON.stringify(S,null,2), 'application/json'); markBackupNow(); if(V==='bak') draw(); toast('Sicherung gespeichert'); }
  else { dl('stunden-export.csv', toCSV(S), 'text/csv;charset=utf-8'); toast('CSV-Export gespeichert'); }
}

function b64urlEncode(str){ return btoa(unescape(encodeURIComponent(str))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64urlDecode(str){ str=str.replace(/-/g,'+').replace(/_/g,'/'); while(str.length%4) str+='='; return decodeURIComponent(escape(atob(str))); }

async function saveDeviceName(){
  const dev=ensureThisDevice();
  const name=($('devName').value||'').trim()||deviceGuessName();
  dev.name=name; dev.lastSeenAt=new Date().toISOString();
  await save(); draw(); toast('Gerätename gespeichert');
}
async function renameDevice(id){
  const d=(S.devices||[]).find(x=>x.id===id); if(!d) return;
  const name=prompt('Neuer Gerätename:', d.name||'Gerät'); if(name==null) return;
  d.name=name.trim()||d.name; await save(); draw(); toast('Gerät umbenannt');
}
async function removeDevice(id){
  if(id===currentDeviceId()) return alert('Dieses Gerät kann hier nicht entfernt werden.');
  if(!confirm('Dieses Gerät wirklich entfernen? (Keine Daten werden gelöscht)')) return;
  S.devices=(S.devices||[]).filter(d=>d.id!==id); await save(); draw(); toast('Gerät entfernt');
}

let KEYS=null;
async function ensureDeviceKeys(){
  if(KEYS) return KEYS;
  KEYS = await idbGet('device_keys') || null;
  if(!KEYS){
    KEYS = await generateDeviceKeys();
    await idbPut('device_keys', KEYS);
  }
  const dev=ensureThisDevice();
  const fp=await keyFingerprint(KEYS.identity.publicKey);
  if(!dev.fingerprint || dev.fingerprint!==fp || !dev.identityKey || !dev.ecdhKey){
    dev.fingerprint=fp;
    // Public keys are safe to store in the synced state; private keys stay in IndexedDB.
    dev.identityKey=KEYS.identity.publicKey;
    dev.ecdhKey=KEYS.ecdh.publicKey;
    await save();
  }
  return KEYS;
}

function qrSvg(text){
  try{
    const qr=qrcode(0,'M'); qr.addData(text); qr.make();
    return qr.createSvgTag({cellSize:4, margin:4, alt:'Kopplungscode'});
  }catch(e){ return ''; }
}
function renderQrBox(text, hint){
  const svg=qrSvg(text);
  return `<div class="qr-wrap">${svg}</div>
  <div class="small" style="margin:6px 0">${esc(hint||'QR-Code mit der Kamera des anderen Geräts scannen oder Code kopieren.')}</div>
  <textarea id=pairCodeOut rows="5" style="min-height:100px;resize:vertical">${esc(text)}</textarea>
  <div class="form-actions" style="margin-top:8px"><button class="secondary" onclick="copyPairCode()">Code kopieren</button><button class="secondary" onclick="dl('kopplung-code.txt', $('pairCodeOut').value, 'text/plain')">Als Datei speichern</button></div>`;
}
async function copyPairCode(){ const el=$('pairCodeOut'); if(!el) return; try{ await navigator.clipboard.writeText(el.value); toast('Code kopiert'); }catch(e){ el.select(); document.execCommand('copy'); toast('Code kopiert'); } }

async function signedPairPayload(type, extra){
  const keys=await ensureDeviceKeys();
  const dev=ensureThisDevice();
  const payload=Object.assign({type, v:2, app:'stunden-tracker', createdAt:new Date().toISOString(), expiresAt:new Date(Date.now()+15*60*1000).toISOString(), nonce:uid(), device:{id:dev.id,name:dev.name,type:dev.type,os:dev.os}, identityKey:keys.identity.publicKey, ecdhKey:keys.ecdh.publicKey}, extra||{});
  const sig=await signPayload(keys,payload);
  return {payload,sig,code:b64urlEncode(JSON.stringify({p:payload,s:sig}))};
}

async function createPairingOffer(){
  await ensureDeviceKeys();
  const offer=await signedPairPayload('pair-offer');
  S.sync=S.sync||{}; S.sync.pendingOffer={nonce:offer.payload.nonce, createdAt:offer.payload.createdAt, expiresAt:offer.payload.expiresAt};
  await save();
  $('pairBox').innerHTML = `<div class="notice"><div class="notice-title">Kopplungscode (Gerät A)</div><div class="small" style="margin-top:4px">Auf Gerät B scannen/einfügen. Gültig 15 Minuten. Der Code enthält keine Passwörter oder privaten Schlüssel.</div></div>` + renderQrBox(offer.code);
}

function showPairImport(){
  const canScan = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (typeof jsQR==='function' || 'BarcodeDetector' in window));
  $('pairBox').innerHTML = `<div class="notice"><div class="notice-title">Kopplungscode eingeben / scannen</div><div class="small" style="margin-top:4px">Füge den Code vom anderen Gerät ein oder scanne den QR-Code.</div></div>
  <div class="field" style="margin-top:10px"><label>Kopplungscode</label><textarea id=pairCodeIn rows="5" style="min-height:100px;resize:vertical" placeholder="Code hier einfügen"></textarea></div>
  <div class="form-actions"><button onclick="acceptPairCode()">Code prüfen & Gerät registrieren</button>
  ${canScan?'<button class="secondary" onclick="scanQrCode()">QR scannen</button>':''}
  <button class="secondary" onclick="$('pairFile').click()">Code-Datei laden</button><input id=pairFile type=file accept=".txt,.json,text/plain,application/json" style="display:none" onchange="loadPairFile(this)"></div>
  <div id=pairScanBox style="margin-top:10px"></div>
  <div id=pairImportMsg></div>`;
}
function loadPairFile(input){
  const f=input.files[0]; if(!f) return; const r=new FileReader(); r.onload=()=>{ const t=String(r.result||'').trim(); const el=$('pairCodeIn'); if(el) el.value=t; input.value=''; }; r.readAsText(f);
}
async function scanQrCode(){
  const hasNative = ('BarcodeDetector' in window);
  const hasJs = (typeof jsQR==='function');
  if(!hasNative && !hasJs) return alert('QR-Scan wird von diesem Browser nicht unterstützt. Bitte Code einfügen oder Datei laden.');
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return alert('Kamera-Zugriff ist hier nicht verfügbar. Bitte Code einfügen.');
  let stream;
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    const box=$('pairScanBox');
    box.innerHTML='<video id=pairVideo playsinline autoplay muted style="width:100%;max-width:420px;border-radius:16px;background:#000"></video><div class="small" style="margin-top:6px">QR-Code in die Kamera halten …</div><canvas id=pairCanvas style="display:none"></canvas>';
    const video=$('pairVideo'); video.srcObject=stream; await video.play().catch(()=>{});
    const detector=hasNative ? new BarcodeDetector({formats:['qr_code']}) : null;
    const canvas=$('pairCanvas'); const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const found=await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),20000);
      const tick=async()=>{
        if(video.readyState>=2 && video.videoWidth){
          try{
            let value=null;
            if(detector){ const codes=await detector.detect(video); if(codes && codes.length) value=codes[0].rawValue; }
            if(!value && hasJs){
              const w=video.videoWidth, h=video.videoHeight;
              const scale=Math.min(1, 800/Math.max(w,h));
              canvas.width=Math.max(1,Math.round(w*scale)); canvas.height=Math.max(1,Math.round(h*scale));
              ctx.drawImage(video,0,0,canvas.width,canvas.height);
              const img=ctx.getImageData(0,0,canvas.width,canvas.height);
              const code=jsQR(img.data,img.width,img.height,{inversionAttempts:'dontInvert'});
              if(code && code.data) value=code.data;
            }
            if(value){ clearTimeout(timer); resolve(value); return; }
          }catch(e){}
        }
        setTimeout(tick,300);
      };
      tick();
    });
    stream.getTracks().forEach(t=>t.stop()); box.innerHTML='';
    if(found){ $('pairCodeIn').value=found; await acceptPairCode(); }
    else alert('Kein QR-Code erkannt. Bitte Code einfügen oder erneut versuchen.');
  }catch(e){
    if(stream) stream.getTracks().forEach(t=>t.stop());
    const box=$('pairScanBox'); if(box) box.innerHTML='';
    alert('QR-Scan nicht möglich (Kamera/Berechtigung). Bitte Code einfügen oder Datei laden.');
  }
}

async function acceptPairCode(){
  const raw=($('pairCodeIn').value||'').trim(); if(!raw) return alert('Bitte Kopplungscode einfügen.');
  let p, sig;
  try{
    const decoded=JSON.parse(b64urlDecode(raw));
    p=decoded.p; sig=decoded.s;
  }catch(e){ return alert('Code konnte nicht gelesen werden.'); }
  const issue=pairingTokenIssue(p, (S.sync&&S.sync.usedPairNonces)||[]);
  if(issue) return alert(issue);
  if(p.type!=='pair-offer' && p.type!=='pair-response') return alert('Unbekannter Code-Typ.');
  const ok=await verifyPayload(p.identityKey, p, sig);
  if(!ok) return alert('Signatur des Kopplungscodes ist ungültig. Der Code wurde verändert oder ist beschädigt.');
  await ensureDeviceKeys();
  if(p.device.id===S.deviceId) return alert('Das ist der Code dieses Geräts.');
  if(p.type==='pair-offer'){
    consumePairingNonce(S,p.nonce);
    await upsertTrustedDevice(p.device, p.identityKey, p.ecdhKey, 'offer');
    const response=await signedPairPayload('pair-response', {inReplyTo:p.nonce, accepted:true});
    consumePairingNonce(S,response.payload.nonce);
    await save();
    $('pairBox').innerHTML = `<div class="notice success"><div class="notice-title">Gerät registriert ✅</div><div class="small" style="margin-top:4px">„${esc(p.device.name||'Gerät')}“ ist jetzt vertrauenswürdig. Jetzt den Antwort-Code auf dem anderen Gerät einfügen.</div></div>` + renderQrBox(response.code, 'Antwort-Code auf Gerät A scannen/einfügen.');
    toast('Gerät registriert – Antwort-Code weitergeben');
  } else {
    const pending=S.sync&&S.sync.pendingOffer;
    if(!pending || !p.inReplyTo || pending.nonce!==p.inReplyTo) return alert('Es gibt keine passende offene Kopplung. Bitte auf Gerät A einen neuen Kopplungscode erstellen.');
    consumePairingNonce(S,p.nonce);
    await upsertTrustedDevice(p.device, p.identityKey, p.ecdhKey, 'response');
    S.sync.pendingOffer=null;
    await save();
    $('pairBox').innerHTML = `<div class="notice success"><div class="notice-title">Kopplung abgeschlossen ✅</div><div class="small" style="margin-top:4px">„${esc(p.device.name||'Gerät')}“ ist vertrauenswürdig registriert. Abgleich-Dateien sind ab jetzt signiert und verschlüsselt.</div></div>`;
    toast('Gerät erfolgreich verbunden');
  }
}
async function upsertTrustedDevice(dev, identityKey, ecdhKey, via){
  S.devices=Array.isArray(S.devices)?S.devices:[];
  ensureThisDevice();
  if(dev.id===S.deviceId) return;
  let d=S.devices.find(x=>x.id===dev.id);
  if(!d){ d={id:dev.id,name:dev.name||'Gerät',type:dev.type||'Unbekannt',os:dev.os||'Unbekannt',createdAt:new Date().toISOString(),lastSeenAt:null,lastSyncAt:null,trusted:false,status:'Registriert'}; S.devices.push(d); }
  d.name=d.name||dev.name||'Gerät'; d.type=dev.type||d.type; d.os=dev.os||d.os;
  d.identityKey=identityKey; d.ecdhKey=ecdhKey; d.fingerprint=await keyFingerprint(identityKey);
  d.trusted=true; d.status='Registriert (vertrauenswürdig)'; d.lastSeenAt=new Date().toISOString(); d.pairedVia=via; d.pairedAt=d.pairedAt||new Date().toISOString();
}

function trustedPeers(){
  return (S.devices||[]).filter(d=>d.trusted && d.ecdhKey && d.identityKey && d.id!==S.deviceId);
}
function stateForSync(state){
  const copy=JSON.parse(JSON.stringify(state));
  copy.sync=copy.sync||{};
  // Device-local bookkeeping must never travel to another device.
  delete copy.sync.lanHelperUrl;
  delete copy.sync.pendingOffer;
  delete copy.sync.peerStatus;
  delete copy.sync.running;
  delete copy.sync.lastError;
  delete copy.sync.appliedPackages;
  return copy;
}
async function buildSecurePackage(peer, stateOverride){
  await ensureDeviceKeys();
  const my=ensureThisDevice();
  const key=await deriveSharedKey(KEYS.ecdh.privateKey, peer.ecdhKey);
  const aad=S.deviceId+'->'+peer.id;
  const encrypted=await encryptJson(key, stateForSync(stateOverride||S), aad);
  const body={packageId:uid(),schema:SCHEMA,fromDevice:{id:S.deviceId,name:my.name,fingerprint:my.fingerprint||null},toDevice:{id:peer.id},sentAt:new Date().toISOString(),iv:encrypted.iv,data:encrypted.data};
  const sig=await signPayload(KEYS, body);
  return {type:'stunden-sync-secure',v:2,body,sig};
}
function peerStatus(id){
  const m=(S.sync&&S.sync.peerStatus)||{};
  return m[id]||{};
}
function setPeerStatus(id, patch){
  if(!id) return null;
  S.sync=S.sync||{}; S.sync.peerStatus=S.sync.peerStatus||{};
  S.sync.peerStatus[id]=Object.assign({}, S.sync.peerStatus[id]||{}, patch, {checkedAt:new Date().toISOString()});
  return S.sync.peerStatus[id];
}
function updatePeer(id, patch){
  const d=(S.devices||[]).find(x=>x.id===id);
  if(d) Object.assign(d, patch);
  return d;
}
function pickPeer(){
  const peers=trustedPeers();
  if(!peers.length) return null;
  if(peers.length===1) return peers[0];
  const list=peers.map((p,i)=>`${i+1}) ${p.name||'Gerät'}${p.fingerprint?' ['+p.fingerprint.slice(0,8)+']':''}`).join('\n');
  const n=prompt('Für welches gekoppelte Gerät exportieren?\n'+list, '1');
  const idx=+n-1;
  return peers[idx]||null;
}
async function exportSyncPackageFor(peerId){
  const peer=trustedPeers().find(p=>p.id===peerId);
  if(!peer) return alert('Dieses Gerät ist nicht gekoppelt. Bitte zuerst verbinden.');
  try{
    const pkg=await buildSecurePackage(peer);
    const name='abgleich-'+peer.name.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g,'_')+'-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.json';
    dl(name, JSON.stringify(pkg), 'application/json');
    S.sync=S.sync||{}; S.sync.lastExportAt=pkg.body.sentAt; await save();
    showSyncMsg('Abgleich-Datei für „'+esc(peer.name||'Gerät')+'“ gespeichert. Nur dieses Gerät kann sie lesen.', false);
    if(typeof toast==='function') toast('Abgleich-Datei gespeichert');
  }catch(e){ console.error(e); showSyncMsg('Abgleich-Datei konnte nicht erstellt werden: '+(e.message||'unbekannt'), true); }
}
async function exportSyncPackage(){
  await ensureDeviceKeys();
  const peers=trustedPeers();
  if(!peers.length) return alert('Noch kein Gerät verbunden. Bitte zuerst unter „Gerät verbinden“ koppeln.');
  const peer=pickPeer(); if(!peer) return;
  await exportSyncPackageFor(peer.id);
}

async function applySecurePackage(raw, silent){
  await ensureDeviceKeys();
  if(!raw || raw.type!=='stunden-sync-secure' || raw.v!==2 || !raw.body || !raw.sig) throw new Error('Dateiformat ungültig');
  const body=raw.body;
  if(!body.toDevice || body.toDevice.id!==S.deviceId) throw new Error('Diese Datei ist für ein anderes Gerät bestimmt.');
  const fromId=body.fromDevice&&body.fromDevice.id;
  const peer=(S.devices||[]).find(d=>d.id===fromId && d.trusted && d.ecdhKey && d.identityKey);
  if(!peer) throw new Error('Das sendende Gerät ist nicht gekoppelt.');
  const sigOk=await verifyPayload(peer.identityKey, body, raw.sig);
  if(!sigOk) throw new Error('Signatur ungültig. Die Datei wurde verändert oder beschädigt.');
  S.sync=S.sync||{};
  S.sync.appliedPackages=Array.isArray(S.sync.appliedPackages)?S.sync.appliedPackages:[];
  if(body.packageId && S.sync.appliedPackages.includes(body.packageId)) return {applied:false,duplicate:true};
  const key=await deriveSharedKey(KEYS.ecdh.privateKey, peer.ecdhKey);
  const aad=fromId+'->'+S.deviceId;
  let incoming;
  try{ incoming=await decryptJson(key,{iv:body.iv,data:body.data},aad); }
  catch(e){ throw new Error('Entschlüsselung fehlgeschlagen. Die Datei ist nicht für dieses Gerät oder wurde verändert.'); }
  if(!incoming || typeof incoming!=='object' || (!incoming.days && !incoming.soll && !incoming.vac)) throw new Error('Inhalt ungültig');
  try{ await idbPut('s_backup_before_sync_'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-'), JSON.parse(JSON.stringify(S))); }
  catch(e){ throw new Error('Sicherheits-Backup konnte nicht angelegt werden. Abgleich abgebrochen.'); }
  const merged=mergeStates(S,incoming); S=merged.state; ensureThisDevice();
  // `peer` belongs to the pre-merge state and must not be mutated after S was replaced.
  updatePeer(peer.id,{lastSyncAt:new Date().toISOString(),lastSeenAt:new Date().toISOString(),lastError:null});
  S.sync=S.sync||{};
  S.sync.lastSyncAt=new Date().toISOString(); S.sync.lastSyncResult='ok'; S.sync.lastError=null;
  if(body.packageId){ S.sync.appliedPackages.push(body.packageId); S.sync.appliedPackages=S.sync.appliedPackages.slice(-50); }
  setPeerStatus(peer.id,{reachable:true,lastError:null,lastPackageAt:body.sentAt||new Date().toISOString()});
  await save();
  if(!silent) draw();
  return {applied:true,duplicate:false};
}
async function importSyncPackage(input){
  const f=input.files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=async()=>{
    try{
      const raw=JSON.parse(r.result);
      if(raw && raw.type==='stunden-sync-package') throw new Error('unsicheres-format');
      const result=await applySecurePackage(raw,false);
      if(result.duplicate) alert('Diese Abgleich-Datei wurde bereits eingespielt. Es wurde nichts verändert.');
      else { alert('Abgleich-Datei eingespielt. Die Daten wurden sicher zusammengeführt.'); if(typeof toast==='function') toast('Abgleich erfolgreich'); }
    }catch(e){
      console.error(e);
      if(e.message==='unsicheres-format') alert('Diese alte, unverschlüsselte Datei wird aus Sicherheitsgründen abgelehnt. Bitte mit Version 1.0 neu erstellen.');
      else alert('Abgleich-Datei konnte nicht gelesen werden: '+(e.message||'unbekannt'));
    }
    input.value='';
  };
  r.readAsText(f);
}

function helperUrl(){
  let raw=((S&&S.sync&&S.sync.lanHelperUrl)||'').trim();
  if(!raw) return '';
  if(!/^https?:\/\//i.test(raw)) raw='http://'+raw;
  try{
    const u=new URL(raw);
    if(u.protocol!=='http:' && u.protocol!=='https:') return '';
    return (u.origin+u.pathname).replace(/\/+$/,'');
  }catch(e){ return ''; }
}
function mixedContentBlocked(url){
  return location.protocol==='https:' && /^http:\/\//i.test(url||'');
}
async function fetchTimeout(url, opts, ms){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(), ms||10000);
  try{ return await fetch(url, Object.assign({}, opts||{}, {signal:ctrl.signal})); }
  finally{ clearTimeout(timer); }
}
async function helperAck(url, deviceId, packageId){
  if(!packageId) return;
  await fetchTimeout(url+'/sync/ack',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,packageId})},8000);
}
async function runLanSync(opts){
  const silent=!!(opts&&opts.silent);
  if(!S) return {ok:false,error:'Keine Daten geladen.'};
  if(S.sync&&S.sync.running) return {ok:false,busy:true};
  const url=helperUrl();
  if(!url){ if(!silent) showSyncMsg('Bitte zuerst die Adresse des WLAN-Helfers eintragen (z. B. http://192.168.1.20:8765).', true); return {ok:false,error:'Keine Helfer-Adresse.'}; }
  if(mixedContentBlocked(url)){ const m='Der Browser blockiert unverschlüsselte LAN-Adressen aus einer HTTPS-App. Nutze HTTPS für den Helfer oder die Abgleich-Datei. Alternativ die App lokal per HTTP öffnen.'; if(!silent) showSyncMsg(m,true); return {ok:false,error:m}; }
  S.sync=S.sync||{};
  S.sync.running=true;
  if(!silent) showSyncMsg('Abgleich läuft … Bitte die App geöffnet lassen.', false);
  let pushed=0, pulled=0, mergedAny=false;
  try{
    await ensureDeviceKeys();
    const peers=trustedPeers();
    if(!peers.length) throw new Error('Noch kein Gerät verbunden. Bitte zuerst „Gerät verbinden“.');
    const health=await fetchTimeout(url+'/health',{cache:'no-store'},6000);
    if(!health.ok) throw new Error('Der WLAN-Helfer antwortet nicht (HTTP '+health.status+').');
    for(const peer of peers){
      try{
        const pkg=await buildSecurePackage(peer);
        const res=await fetchTimeout(url+'/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pkg)},12000);
        if(!res.ok) throw new Error('HTTP '+res.status);
        pushed++;
        updatePeer(peer.id,{lastSeenAt:new Date().toISOString(),lastError:null});
        setPeerStatus(peer.id,{reachable:true,lastPushAt:new Date().toISOString(),lastError:null});
      }catch(e){
        const msg=e.message||'Senden fehlgeschlagen';
        updatePeer(peer.id,{lastError:msg});
        setPeerStatus(peer.id,{reachable:false,lastError:msg});
        if(!silent) throw new Error('Senden an „'+(peer.name||'Gerät')+'“ fehlgeschlagen: '+msg);
      }
    }
    for(let i=0;i<20;i++){
      const res=await fetchTimeout(url+'/sync?deviceId='+encodeURIComponent(S.deviceId),{cache:'no-store'},12000);
      if(res.status===204) break;
      if(!res.ok) throw new Error('Empfangen fehlgeschlagen (HTTP '+res.status+').');
      const raw=await res.json().catch(()=>null);
      if(!raw || !raw.body || !raw.body.packageId) break;
      try{
        const result=await applySecurePackage(raw,true);
        await helperAck(url,S.deviceId,raw.body.packageId).catch(()=>{});
        if(result.applied){ pulled++; mergedAny=true; }
      }catch(e){
        // Do not let a broken package block the inbox forever.
        await helperAck(url,S.deviceId,raw.body.packageId).catch(()=>{});
        setPeerStatus(raw.body.fromDevice&&raw.body.fromDevice.id,{reachable:true,lastError:e.message||'Paket abgelehnt'});
        throw new Error('Ein empfangenes Paket wurde abgelehnt: '+(e.message||'unbekannt'));
      }
    }
    if(mergedAny){
      for(const peer of peers){
        try{
          const pkg=await buildSecurePackage(peer);
          const res=await fetchTimeout(url+'/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pkg)},12000);
          if(res.ok){ pushed++; updatePeer(peer.id,{lastError:null}); setPeerStatus(peer.id,{reachable:true,lastPushAt:new Date().toISOString(),lastError:null}); }
        }catch(e){ /* best effort */ }
      }
    }
    S.sync.running=false;
    S.sync.lastSyncAt=new Date().toISOString();
    S.sync.lastSyncResult='ok';
    S.sync.lastError=null;
    for(const peer of peers){ if(!peerStatus(peer.id).lastError) updatePeer(peer.id,{lastSyncAt:S.sync.lastSyncAt}); }
    await save();
    if(!silent){ draw(); showSyncMsg('Abgleich fertig: '+pulled+' Paket(e) empfangen, '+pushed+' gesendet.', false); if(typeof toast==='function') toast('Abgleich abgeschlossen'); }
    return {ok:true,pushed,pulled};
  }catch(e){
    S.sync.running=false;
    S.sync.lastSyncResult='error';
    S.sync.lastError=e.message||'Fehler';
    await save().catch(()=>{});
    if(!silent){ draw(); showSyncMsg('Abgleich nicht möglich: '+(S.sync.lastError||'unbekannt'), true); }
    return {ok:false,error:S.sync.lastError};
  }
}
async function syncViaLanHelper(){
  const field=$('lanUrl');
  if(field){
    let raw=(field.value||'').trim();
    if(raw && !/^https?:\/\//i.test(raw)) raw='http://'+raw;
    if(raw){
      try{ const u=new URL(raw); if(u.protocol!=='http:' && u.protocol!=='https:') throw new Error(); S.sync.lanHelperUrl=(u.origin+u.pathname).replace(/\/+$/,''); }
      catch(e){ return showSyncMsg('Bitte eine gültige Adresse eingeben, z. B. http://192.168.1.20:8765', true); }
    }
  }
  await runLanSync({silent:false});
}
async function checkSyncStatus(){
  const url=helperUrl();
  if(!url) return showSyncMsg('Kein WLAN-Helfer eingerichtet. Ohne Helfer lässt sich der Live-Verbindungsstatus nicht prüfen; nutze die Abgleich-Datei.', true);
  if(mixedContentBlocked(url)) return showSyncMsg('Status nicht prüfbar: Eine HTTPS-App darf keine unverschlüsselte LAN-Adresse aufrufen. Nutze HTTPS für den Helfer.', true);
  showSyncMsg('Prüfe WLAN-Helfer …', false);
  try{
    const res=await fetchTimeout(url+'/health',{cache:'no-store'},6000);
    if(!res.ok) throw new Error('HTTP '+res.status);
    const info=await res.json().catch(()=>({}));
    let st=null;
    try{ const r2=await fetchTimeout(url+'/status',{cache:'no-store'},6000); if(r2.ok) st=await r2.json(); }catch(e){}
    const now=Date.now();
    for(const d of (S.devices||[])){
      if(d.id===S.deviceId) continue;
      const inbox=st && st.inboxes ? st.inboxes[d.id] : null;
      const activity=st && st.devices ? st.devices[d.id] : null;
      const stamps=[inbox&&inbox.lastPostAt, activity&&activity.lastSeenAt]
        .filter(Boolean).map(x=>new Date(x).getTime()).filter(Number.isFinite);
      const last=stamps.length?Math.max(...stamps):0;
      setPeerStatus(d.id,{
        reachable:last? (now-last < 10*60*1000) : false,
        lastPostAt:inbox?inbox.lastPostAt||null:null,
        lastSeenAt:activity?activity.lastSeenAt||null:null,
        queued:inbox?inbox.count||0:0
      });
    }
    await save();
    draw();
    const count=st&&st.devices?Object.keys(st.devices).length:0;
    showSyncMsg('WLAN-Helfer erreichbar'+(count?' · '+count+' Gerät(e) zuletzt gesehen':'')+'. „Erreichbar“ heißt: Das Gerät war in den letzten 10 Minuten beim Helfer – ein dauerhafter Live-Kontakt ist ohne geöffnete App nicht möglich.', false);
  }catch(e){
    for(const d of (S.devices||[])){ if(d.id!==S.deviceId) setPeerStatus(d.id,{reachable:false,lastError:e.message||'Helfer nicht erreichbar'}); }
    await save().catch(()=>{});
    draw();
    showSyncMsg('WLAN-Helfer nicht erreichbar: '+(e.message||'Fehler')+'. Die Abgleich-Datei funktioniert weiterhin.', true);
  }
}

function showSyncMsg(msg, warn){
  const el=$('syncMsg'); if(!el){ if(typeof toast==='function') toast(msg, warn?'warn':'ok'); else alert(msg); return; }
  el.innerHTML = `<div class="notice ${warn?'warn':'success'}" style="margin-top:8px">${esc(msg)}</div>`;
}
async function saveLanHelper(){
  let raw=($('lanUrl').value||'').trim();
  if(raw && !/^https?:\/\//i.test(raw)) raw='http://'+raw;
  let normalized='';
  if(raw){
    try{ const u=new URL(raw); if(u.protocol!=='http:' && u.protocol!=='https:') throw new Error(); normalized=(u.origin+u.pathname).replace(/\/+$/,''); }
    catch(e){ return showSyncMsg('Bitte eine gültige Adresse eingeben, z. B. http://192.168.1.20:8765', true); }
  }
  S.sync=S.sync||{}; S.sync.lanHelperUrl=normalized;
  await save(); draw();
  showSyncMsg(normalized?'Helfer-Adresse gespeichert.':'Helfer-Adresse entfernt.', false);
}

function im(input){
  const f=input.files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=async()=>{
    try{
      const raw=JSON.parse(r.result);
      if(!raw || typeof raw!=='object' || (!raw.days && !raw.soll && !raw.vac)) throw new Error('Format');
      try{ await idbPut('s_backup_before_import_'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-'), JSON.parse(JSON.stringify(S))); }
      catch(e){ throw new Error('Sicherheits-Backup konnte nicht angelegt werden. Import abgebrochen.'); }
      if(!confirm('Achtung: Die aktuellen Daten auf diesem Gerät werden durch das Backup ersetzt. Vorher wurde automatisch ein Sicherheits-Backup angelegt. Fortfahren?')){ input.value=''; return; }
      const localDeviceId=S.deviceId;
      const localDevices=S.devices||[];
      S = migrate(raw);
      // The device identity belongs to this device and must survive a data restore.
      S.deviceId=localDeviceId;
      for(const d of localDevices){ if(d&&d.id&&!(S.devices||[]).some(x=>x.id===d.id)) S.devices.push(d); }
      ensureThisDevice();
      await save(); go('home');
      if(typeof toast==='function') toast('Sicherung wiederhergestellt');
    }catch(e){ alert('Datei konnte nicht gelesen werden: '+(e.message||'Bitte eine gültige Backup-Datei auswählen.')); }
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

async function bestEffortAutoSync(){
  try{
    if(!S || !S.sync || !S.sync.lanHelperUrl) return;
    if(!navigator.onLine || S.sync.running) return;
    if(mixedContentBlocked(helperUrl())) return;
    await runLanSync({silent:true});
  }catch(e){ /* silent: offline/helper unavailable */ }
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
      await ensureDeviceKeys();
      S.sync=S.sync||{};
      S.sync.peerStatus={};
      S.sync.running=false;
      if(AUTH && !AUTH.deviceId) AUTH.deviceId=S.deviceId;
      await saveAuth();
      await save();
      draw();
      bestEffortAutoSync(); // no await: do not block UI
      window.addEventListener('online', ()=>{ if(isLoggedIn()) bestEffortAutoSync(); });
      document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible' && isLoggedIn()) bestEffortAutoSync(); });
    } else {
      drawAuth();
    }
    if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  }catch(e){
    console.error(e);
    const a=$('app'); if(a) a.innerHTML='<div class="card"><h2>Fehler beim Laden</h2><p class="small">Bitte Seite neu laden. Wenn das nicht hilft, sag Bescheid.</p></div>';
  }
})();
