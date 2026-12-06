const c=require('./core.js'),a=require('assert');
a.equal(c.dur('15:00','22:00',30),390);a.equal(c.dur('22:00','06:00',0),480);
a.equal(c.autoPause('2026-08-31','10:00','17:00'),0);a.equal(c.autoPause('2026-09-01','10:00','17:00'),30);a.equal(c.autoPause('2026-09-01','10:00','16:00'),0);
const s=c.defaults(),r=c.rows(s);
a.equal(r[0].diff,-900);a.equal(r[1].saldo,-900-252);
a.equal(r[5].ok,false); // Juli unvollständig
s.incomplete={};s.days.push({date:'2026-02-01',start:'10:00',end:'12:00',pause:0});
a.equal(c.rows(s)[0].i,120); // Tagesdaten ersetzen Monatssumme, keine Doppelzählung
a.equal(c.vacLeft(s.vac).left,23);
console.log('Alle Tests OK');
