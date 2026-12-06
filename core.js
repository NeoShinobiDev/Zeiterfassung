// Kernlogik: alles in ganzen Minuten
const MONTHS=['2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01'];
const hm=t=>{const[a,b]=t.split(':');return +a*60+ +b};
const dur=(s,e,p)=>{let a=hm(s),b=hm(e);if(b<=a)b+=1440;return b-a-(+p||0)};
const autoPause=(d,s,e)=>d<'2026-09-01'?0:(dur(s,e,0)>360?30:0);
const fmt=m=>m==null?'–':(m/60).toFixed(2).replace('.',',');
const mOf=d=>d.slice(0,7);
const H=h=>Math.round(h*60);
function defaults(){return{schema:1,updatedAt:null,
 soll:{'2026-02':H(112),'2026-03':H(123.2),'2026-04':H(112),'2026-05':H(100.8),'2026-06':H(117.8),'2026-07':H(128.8),'2026-08':H(117.6),'2026-09':H(123.2),'2026-10':H(123.2),'2026-11':H(117.6),'2026-12':H(123.2)},
 hist:{'2026-02':H(97),'2026-03':H(119),'2026-04':H(116),'2026-05':H(103),'2026-06':H(113)},
 incomplete:{'2026-07':true},
 days:[['2026-07-02','17:00','22:00'],['2026-07-03','17:00','22:00'],['2026-07-05','10:00','17:00'],['2026-07-06','16:00','22:00'],['2026-07-07','19:00','22:00']].map(([date,start,end])=>({date,start,end,pause:0,note:''})),
 closures:['2026-12-24','2026-12-25','2026-12-26','2026-12-31','2027-01-01'].map(date=>({date,ausfall:null,vor:0,nach:0,ausgl:0,note:''})),
 vac:{jahr:24,zusatz:6,base:7,entries:[]}}}
function ist(s,m){const d=s.days.filter(x=>mOf(x.date)==m);return d.length?d.reduce((a,x)=>a+dur(x.start,x.end,x.pause),0):(s.hist[m]??null)}
function rows(s){let c=0;return MONTHS.map(m=>{const so=s.soll[m]??null,i=ist(s,m),ok=so!=null&&i!=null&&!s.incomplete[m];const diff=ok?i-so:null;const prev=c;if(ok)c+=diff;return{m,so,i,diff,prev,saldo:c,ok}})}
function vacLeft(v){const j=v.entries.filter(e=>e.type=='jahr').length,z=v.entries.filter(e=>e.type=='zusatz').length;return{j,z,left:v.jahr+v.zusatz-v.base-j-z}}
if(typeof module!='undefined')module.exports={dur,autoPause,rows,defaults,vacLeft,fmt,MONTHS};
