const c=require('./core.js');
const a=require('assert');

function ok(name,fn){ try{ fn(); console.log('OK  '+name); } catch(e){ console.error('FEHLT  '+name); throw e; } }

ok('Pausenregel vor/ab 01.09.2026', ()=>{
  a.equal(c.autoPause('2026-08-31','10:00','17:00'),0);
  a.equal(c.autoPause('2026-09-01','10:00','17:00'),30);
  a.equal(c.autoPause('2026-09-01','10:00','16:00'),0);
});

ok('Dauer über Mitternacht', ()=>{
  a.equal(c.dur('15:00','22:00',30),390);
  a.equal(c.dur('22:00','06:00',0),480);
});

ok('Schema-1-Migration erhält Daten und trennt Urlaub', ()=>{
  const old={
    schema:1,
    soll:{'2026-02':6720,'2026-03':7392,'2026-04':6720,'2026-05':6048,'2026-06':7068,'2026-07':7728,'2026-08':7056,'2026-09':7392,'2026-10':7392,'2026-11':7056,'2026-12':7392},
    hist:{'2026-02':5820,'2026-03':7140,'2026-04':6960,'2026-05':6180,'2026-06':6780},
    incomplete:{'2026-07':true},
    days:[{date:'2026-07-02',start:'17:00',end:'22:00',pause:0,note:''}],
    closures:[{date:'2026-12-24',ausfall:null,vor:0,nach:120,ausgl:0,note:'Heiligabend'}],
    vac:{jahr:24,zusatz:6,base:7,entries:[{date:'2026-08-10',type:'jahr'}]}
  };
  const s=c.migrate(old);
  a.equal(s.schema,3);
  a.equal(s.vac.baseLegacyTotal,7);
  a.equal(s.vac.baseJahr,null);
  a.equal(s.vac.baseZusatz,null);
  a.equal(s.vac.entries.length,1);
  a.equal(s.vac.entries[0].type,'jahr');
  a.ok(s.vac.entries[0].id);
  // "nach" wurde in ausgl übernommen
  a.equal(s.closures[0].ausgl,120);
  a.equal(s.closures[0].vor,0);
  a.equal(s.closures[0].note,'Heiligabend');
  // IDs/Meta vorhanden
  a.ok(s.deviceId);
  a.equal(typeof s.revision,'number');
  a.ok(s.updatedAt);
  a.ok(s.days[0].id);
  a.ok(s.closures[0].id);
  // neue Felder vorhanden
  a.deepEqual(s.notes, []);
  a.deepEqual(s.reminders, []);
});

ok('Migration ist idempotent für Schema 3', ()=>{
  const s=c.defaults();
  const s2=c.migrate(JSON.parse(JSON.stringify(s)));
  a.equal(s2.schema,3);
  a.equal(s2.days.length, s.days.length);
  a.equal(s2.vac.jahr,24);
  a.deepEqual(s2.notes, []);
  a.deepEqual(s2.reminders, []);
});

ok('Keine Doppelzählung: Tageseinträge ersetzen historische Summe', ()=>{
  const s=c.defaults();
  // 2026-02 hat hist 5820, aber keine days -> hist zählt
  a.equal(c.ist(s,'2026-02'),5820);
  // füge Tageseintrag hinzu -> nur Tage zählen
  s.days.push({id:'x',date:'2026-02-01',start:'10:00',end:'12:00',pause:0,kind:'work'});
  a.equal(c.ist(s,'2026-02'),120);
});

ok('Unvollständiger Monat zählt nicht im Saldo', ()=>{
  const s=c.defaults();
  const r=c.rows(s);
  const july=r.find(x=>x.m==='2026-07');
  a.equal(july.ok,false);
  a.equal(july.diff,null);
  // Saldo bleibt beim Stand von Juni
  const june=r.find(x=>x.m==='2026-06');
  a.equal(july.saldo, june.saldo);
});

ok('Urlaub getrennt + Aufteilung offen', ()=>{
  const s=c.defaults();
  // defaults: 7 legacy genommen, keine Aufteilung
  const vl=c.vacLeft(s.vac);
  a.equal(vl.knownSplit,false);
  a.equal(vl.legacy,0); // defaults setzt legacy 0, aber wir testen explizit
  // Simuliere Altfall
  s.vac.baseLegacyTotal=7; s.vac.baseJahr=null; s.vac.baseZusatz=null;
  const vl2=c.vacLeft(s.vac);
  a.equal(vl2.knownSplit,false);
  a.equal(vl2.leftTotal, 30-7);
  a.equal(vl2.takenTotal,7);
  // Aufteilung eintragen
  s.vac.baseJahr=5; s.vac.baseZusatz=2;
  const vl3=c.vacLeft(s.vac);
  a.equal(vl3.knownSplit,true);
  a.equal(vl3.takenJ,5);
  a.equal(vl3.takenZ,2);
  a.equal(vl3.leftJ,19);
  a.equal(vl3.leftZ,4);
  a.equal(vl3.leftTotal,23);
});

ok('Urlaubseinträge pro Jahr getrennt zählbar', ()=>{
  const s=c.defaults();
  s.vac.baseJahr=0; s.vac.baseZusatz=0; s.vac.baseLegacyTotal=0;
  s.vac.entries=[
    {id:'1',date:'2026-08-01',type:'jahr'},
    {id:'2',date:'2026-08-02',type:'zusatz'},
    {id:'3',date:'2027-01-05',type:'jahr'}
  ];
  const a26=c.vacStats(s.vac,2026);
  const a27=c.vacStats(s.vac,2027);
  a.equal(a26.j,1); a.equal(a26.z,1); a.equal(a26.total,2);
  a.equal(a27.j,1); a.equal(a27.z,0); a.equal(a27.total,1);
});

ok('Doppelbuchung Urlaub verhindert', ()=>{
  const s=c.defaults();
  s.vac.entries=[{id:'1',date:'2026-08-01',type:'jahr'}];
  const conflicts=c.validateVacEntry(s,{date:'2026-08-01',type:'zusatz'}, null);
  a.ok(conflicts.length>0);
  // gleicher Eintrag beim Bearbeiten ist ok
  const conflicts2=c.validateVacEntry(s,{date:'2026-08-01',type:'jahr'}, '1');
  a.equal(conflicts2.length,0);
});

ok('Arbeitstag-Konflikt mit Urlaub/Schließtag, aber geteilter Dienst erlaubt', ()=>{
  const s=c.defaults();
  s.vac.entries=[{id:'v1',date:'2026-08-01',type:'jahr'}];
  s.closures.push({id:'c1',date:'2026-12-24',ausfall:null,vor:0,ausgl:0,note:''});
  a.ok(c.validateDayEntry(s,{date:'2026-08-01',start:'10:00',end:'12:00'}, null).length>0);
  a.ok(c.validateDayEntry(s,{date:'2026-12-24',start:'10:00',end:'12:00'}, null).length>0);
  // gleicher Tag, anderer Eintrag = geteilter Dienst -> erlaubt
  s.days.push({id:'d1',date:'2026-09-10',start:'09:00',end:'12:00',pause:0,kind:'work'});
  a.equal(c.validateDayEntry(s,{date:'2026-09-10',start:'17:00',end:'20:00'}, null).length,0);
});

ok('Schließtag ist kein Urlaub / Konflikte', ()=>{
  const s=c.defaults();
  s.closures.push({id:'c1',date:'2026-12-24',ausfall:null,vor:0,ausgl:0,note:''});
  const vacConflict=c.validateVacEntry(s,{date:'2026-12-24',type:'jahr'}, null);
  a.ok(vacConflict.some(x=>x.includes('Schließtag')));
  const cloConflict=c.validateClosure(s,{date:'2026-08-01',ausfall:null,vor:0,ausgl:0}, null);
  a.equal(cloConflict.length,0);
  s.vac.entries.push({id:'v1',date:'2026-08-01',type:'jahr'});
  const cloConflict2=c.validateClosure(s,{date:'2026-08-01',ausfall:null,vor:0,ausgl:0}, null);
  a.ok(cloConflict2.some(x=>x.includes('Urlaub')));
});

ok('Schließtage: Rest nachzuarbeiten und Summe', ()=>{
  const r=c.closureRemaining({ausfall:480,vor:120,ausgl:60});
  a.equal(r.rest,300);
  const r2=c.closureRemaining({ausfall:null,vor:0,ausgl:0});
  a.equal(r2.rest,null);
  const totals=c.closureTotals([
    {ausfall:480,vor:120,ausgl:60},
    {ausfall:300,vor:300,ausgl:0},
    {ausfall:null,vor:0,ausgl:0}
  ]);
  a.equal(totals.ausfall,780);
  a.equal(totals.vor,420);
  a.equal(totals.ausgl,60);
  a.equal(totals.rest,300);
  a.equal(totals.offen,1);
});

ok('Januar-2027-Vorschlag transparent', ()=>{
  const j=c.jan2027Suggestion();
  a.equal(j.workdays,11);
  a.deepEqual(j.holidays,['2027-01-01','2027-01-06']);
  a.equal(j.effectiveDays,9);
  a.equal(j.perDayMinutes,336); // 5,6*60
  a.equal(j.totalMinutes,3024); // 50,4*60
  a.ok(j.text.includes('50,40'));
});

ok('Resturlaub-Austritt Rechnung rein arithmetisch', ()=>{
  const e=c.exitCalc({anspruch2026:30,genommen2026:20,uebertrag2026nach2027:5,anspruch2027:2.5,genommen2027:0});
  a.equal(e.rest2026,5);
  a.equal(e.rest2027,7.5);
  a.equal(e.totalRest,12.5);
  // unvollständig => null
  const e2=c.exitCalc({anspruch2026:30,genommen2026:null,uebertrag2026nach2027:5,anspruch2027:2.5,genommen2027:0});
  a.equal(e2.rest2026,null);
  a.equal(e2.totalRest,null);
});

ok('CSV enthält Urlaub und Schließtage', ()=>{
  const s=c.defaults();
  s.vac.entries=[{id:'1',date:'2026-08-03',type:'zusatz',note:'Arzt'}];
  s.notes=[{id:'n1',date:'2026-08-03',title:'Test',text:'Hallo'}];
  s.reminders=[{id:'r1',date:'2026-08-04',time:'09:00',title:'Backup',note:'',done:false}];
  const csv=c.toCSV(s);
  a.ok(csv.includes('Arbeitstag'));
  a.ok(csv.includes('Zusatzurlaub'));
  a.ok(csv.includes('Schließtag'));
  a.ok(csv.includes('2026-08-03'));
  a.ok(csv.includes('Notiz Datum'));
  a.ok(csv.includes('Erinnerung Datum'));
  a.ok(csv.includes('Backup'));
});

ok('Kalender-Events fassen Einträge pro Datum zusammen', ()=>{
  const s=c.defaults();
  s.vac.entries=[{id:'1',date:'2026-12-24',type:'jahr',note:''}];
  s.notes=[{id:'n1',date:'2026-12-24',title:'Geschenke',text:''}];
  s.reminders=[{id:'r1',date:'2026-12-24',time:'08:00',title:'Früh los',note:'',done:false}];
  const ev=c.eventsForDate(s,'2026-12-24');
  const types=ev.map(x=>x.type);
  a.ok(types.includes('closure'));
  a.ok(types.includes('vac'));
  a.ok(types.includes('note'));
  a.ok(types.includes('rem'));
  const dots=c.monthDots(s,'2026-12');
  a.ok((dots['2026-12-24']||[]).includes('closure'));
  a.ok((dots['2026-12-24']||[]).includes('note'));
});

console.log('Alle Tests OK');
