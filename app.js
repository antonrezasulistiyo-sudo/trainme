const $=s=>document.querySelector(s);
const load=(k,d)=>{try{return JSON.parse(localStorage[k])}catch{return d}};
const save=(k,v)=>{try{localStorage[k]=JSON.stringify(v)}catch{alert('Gagal menyimpan')}};
let G=load('garmin',null), C=load('cfg',{km:10,target:'00:55:00',date:'',days:4,hrmax:''}), tab=G?'today':'data';
const DAY=864e5, avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const sec=s=>s.split(':').map(Number).reduce((a,b)=>a*60+b,0);
const hms=s=>{s=Math.round(s);const h=s/3600|0,m=s%3600/60|0;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')};
const runs=(n)=>(G?.runs||[]).filter(r=>Date.now()-new Date(r.date)<n*DAY);

// Kemampuan sekarang: rumus Riegel dari lari terbaik 90 hari
// Waktu dari VO2max Garmin (persamaan Daniels-Gilbert), dicari dengan bagi dua
function fromVo2(){const v=G?.vo2;if(!v)return null;let a=8,b=600;
 for(let i=0;i<40;i++){const t=(a+b)/2,s=C.km*1000/t,need=-4.6+.182258*s+.000104*s*s,pct=.8+.1894393*Math.exp(-.012778*t)+.2989558*Math.exp(-.1932605*t);need>v*pct?a=t:b=t}return a*60}
function predict(){const x=[fromRuns(),fromVo2()].filter(Boolean);return x.length?Math.min(...x):null}
function fromRuns(){const p=runs(90).filter(r=>r.km>=3).map(r=>r.sec*Math.pow(C.km/r.km,1.06));return p.length?Math.min(...p):null}
function hr(){const z=(G?.zones||[]).find(x=>x.sport=='RUNNING')||(G?.zones||[])[0]||{};
 const seen=Math.max(0,...(G?.runs||[]).map(r=>r.maxHr||0));
 const max=+C.hrmax||z.maxHeartRateUsed||(seen>=160?seen:0);
 const rest=+C.rhr||Math.round(avg((G?.days||[]).map(d=>d.rhr).filter(Boolean)))||z.restingHeartRateUsed||60;
 return max?{max,rest,guess:!(+C.rhr||z.restingHeartRateUsed||(G?.days||[]).some(d=>d.rhr))}:null}
const bpm=p=>{const h=hr();return Math.round(h.rest+(h.max-h.rest)*p)};
// Beban latihan (TRIMP Banister): durasi dibobot intensitas HR
function trimp(r){const h=hr(),m=r.sec/60;if(!h||!r.avgHr)return m*1.4;
 const x=Math.max(0,Math.min(1,(r.avgHr-h.rest)/(h.max-h.rest)));return m*x*.64*Math.exp(1.92*x)}
const between=(a,b)=>(G?.runs||[]).filter(r=>{const n=Math.floor((Date.parse(iso(new Date()))-Date.parse(r.date))/DAY);return n>=a&&n<b}).reduce((s,r)=>s+trimp(r),0);
function loadStat(){const acute=between(0,7),chronic=between(0,28)/4;
 const enough=(G?.runs||[]).some(r=>Date.now()-new Date(r.date)>=21*DAY);
 const ratio=enough&&chronic?acute/chronic:null;
 const status=ratio===null?'Riwayat belum cukup':ratio>1.5?'Terlalu tinggi, istirahat dulu':ratio>1.3?'Tinggi, ringankan latihan':ratio<.8?'Rendah, boleh naik pelan-pelan':'Seimbang';
 return{acute,chronic,ratio,status}}
function loadCard(){const l=loadStat(),w=[7,6,5,4,3,2,1,0].map(i=>between(i*7,i*7+7)),top=Math.max(1,...w);
 return`<section><h2>Beban latihan</h2><p><b>${l.status}</b><br>7 hari: ${Math.round(l.acute)}. Rata-rata mingguan 28 hari: ${Math.round(l.chronic)}.${l.ratio?` Rasio ${l.ratio.toFixed(2)}.`:''}</p>
 ${l.chronic?`<p>Batas aman minggu berjalan sekitar ${Math.round(l.chronic*1.3)}, sisa ${Math.max(0,Math.round(l.chronic*1.3-l.acute))}.</p>`:''}
 <div style="display:flex;gap:4px;height:80px;align-items:flex-end">${w.map(v=>`<div title="${Math.round(v)}" style="flex:1;background:var(--cy);height:${v/top*100}%"></div>`).join('')}</div><small>8 minggu terakhir, kanan = 7 hari ini</small></section>`}

// Kesiapan: tidur, RHR, HRV, lonjakan beban
function ready(){const d=[...(G?.days||[])].sort((a,b)=>a.date.localeCompare(b.date));const t=d.at(-1);
 if(!t||Date.now()-new Date(t.date)>2*DAY)return{score:null,why:['Data belum ada atau sudah lama. Jalankan sync lagi.']};
 let s=100,why=[],seen=0;const base=k=>avg(d.slice(-29,-1).map(x=>x[k]).filter(Boolean));
 if(t.sleepH){seen++;if(t.sleepH<6){s-=30;why.push(`Tidur cuma ${t.sleepH} jam`)}else if(t.sleepH<7){s-=12;why.push(`Tidur ${t.sleepH} jam, agak kurang`)}}
 if(t.sleepScore&&t.sleepScore<60){s-=10;why.push('Skor tidur rendah')}
 if(t.rhr&&base('rhr')){seen++;const x=t.rhr-base('rhr');if(x>=7){s-=30;why.push('RHR jauh di atas biasanya')}else if(x>=4){s-=15;why.push('RHR sedikit naik')}}
 if(t.hrv&&base('hrv')){seen++;if(t.hrv<base('hrv')*.85){s-=20;why.push('HRV turun')}}
 const q=loadStat().ratio;
 if(q>1.5){s-=60;why.push('Beban latihan melonjak tajam')}else if(q>1.3){s-=35;why.push('Beban latihan tinggi')}
 if(!seen)return{score:null,why:['Data tidur, RHR, dan HRV kosong.']};
 return{score:Math.max(0,s),why:why.length?why:['Semua indikator normal']}}

const SLOTS={3:{2:'interval',4:'tempo',0:'long'},4:{2:'interval',4:'easy',6:'tempo',0:'long'},5:{1:'easy',2:'interval',4:'easy',5:'tempo',0:'long'}};
const TYPES={easy:'Easy run',strides:'Easy + strides',long:'Long run',sub:'Sub-threshold (Norwegian Singles)',race:'Hari lomba',rest:'Istirahat'};
const INT={easy:[.6,.7,2],strides:[.6,.7,2],long:[.6,.7,2],sub:[.8,.87,3],race:[.8,.9,4]};
const DIST={5:[8,12],10:[10,16],21.1:[12,20],42.2:[16,32]}; // [minggu blok, long run puncak km]
const noon=s=>new Date(s+'T12:00:00'), addD=(d,n)=>new Date(+d+n*DAY);
const tgl=d=>d.toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
const monday=()=>{const d=noon(iso(new Date()));return addD(d,-((d.getDay()+6)%7))};
function info(i){const mon=addD(monday(),i*7),[len]=DIST[C.km];if(!C.date)return{mon,phase:'base',i};
 const race=noon(C.date),left=Math.floor((race-mon)/DAY/7);
 return{mon,i,left,phase:left<0?'done':left>=len?'base':left<2?'taper':'build'}}
const total=()=>C.date?Math.max(1,Math.min(40,Math.floor((noon(C.date)-monday())/DAY/7)+1)):4;
// Pace easy dari hubungan pace dan HR kamu sendiri, bukan dari target lomba
const median=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
function easyPace(){const h=hr(), all=runs(90).filter(r=>r.km>=3), withHr=h?all.filter(r=>r.avgHr):[];
 const x=r=>(r.avgHr-h.rest)/(h.max-h.rest);
 const z2=withHr.filter(r=>x(r)>=.57&&x(r)<=.72);
 if(z2.length>=3)return{sec:median(z2.map(r=>r.sec/r.km)),src:`${z2.length} lari zona 2 kamu`};
 const usable=withHr.filter(r=>x(r)>.5);
 if(usable.length>=3)return{sec:median(usable.map(r=>r.sec/r.km*x(r)/.66)),src:`perkiraan dari pace dan HR ${usable.length} lari`};
 const now=predict()||sec(C.target);
 return{sec:now*Math.pow(10/C.km,1.06)/10*1.3,src:'perkiraan dari kemampuan (data HR per lari belum cukup)'}}
// Hari istirahat mingguan menentukan susunan latihan
const offDays=()=>C.off||[0,1,2,3,4,5,6].filter(d=>!SLOTS[C.days||4][d]);
function slots(){const run=[1,2,3,4,5,6,0].filter(d=>!offDays().includes(d)),o={};
 run.forEach(d=>o[d]='easy');const n=run.length;
 if(n)o[run[n-1]]='long';if(n>1)o[run[n>2?1:0]]='sub';return o}
function setType(key,t){const o=load('ov',{});o[key]=t;save('ov',o)}
// Sesi sub-threshold bergilir: rep, jarak patokan pace (km)
function nsm(w){const [min,dist]=[[4,15],[6,21.1],[10,30]][((Math.floor(w.mon/DAY/7)%3)+3)%3];
 const weekly=runs(28).reduce((a,r)=>a+r.sec,0)/240, work=Math.max(20,Math.min(30,weekly*.22))*(w.phase=='taper'?.6:1);
 // hasil tes 5K diutamakan; tanpa itu rata-rata dua perkiraan agar tidak terlalu optimis
 const t5=/^\d{1,2}:\d\d$/.test(C.t5||'')?sec(C.t5):0, est=[fromRuns(),fromVo2()].filter(Boolean);
 const sec_=t5?t5*Math.pow(dist/5,1.06)/dist:(avg(est)||sec0())*Math.pow(dist/C.km,1.06)/dist;
 return{min,reps:Math.max(2,Math.round(work/min)),sec:sec_}}
const sec0=()=>sec(C.target);
function session(type,w){const goal=sec(C.target),now=predict();
 const t=now?Math.min(now,Math.max(goal,now*.92)):goal, ten=t*Math.pow(10/C.km,1.06)/10, p=x=>hms(ten*x)+'/km';
 const E=easyPace(), ez=`${hms(E.sec-10)}-${hms(E.sec+10)}/km`;
 const L=Math.max(3,...runs(30).map(r=>r.km)), peak=DIST[C.km][1];
 let long=Math.min(Math.max(peak,L),L*1.05**w.i*(w.phase=='base'?1:1.05));
 if(w.i%4==3)long*=.8; if(w.phase=='base')long=Math.min(long,Math.max(L,peak*.7));
 if(w.phase=='taper')long*=w.left?.7:.5;
 const k=x=>Math.max(2,Math.floor(x*2)/2), e=k(long*.65);
 const S=nsm(w);
 const [km,text]={easy:[e,`${e} km santai, ${ez}. Masih bisa ngobrol.`],
  strides:[e,`${e} km santai ${ez}, tutup dengan 5 × 20 detik cepat tapi rileks.`],
  long:[k(long),`${k(long)} km santai, ${ez}.`],
  sub:[Math.round((3+S.reps*S.min*60/S.sec)*2)/2,`2 km pemanasan, ${S.reps} × ${S.min} menit di ${hms(S.sec-4)}-${hms(S.sec+4)}/km, jeda 60 detik, 1 km pendinginan. Tahan HR, harus terasa masih sanggup 2 rep lagi.`],
  race:[C.km,`${C.km} km, target ${hms(goal)} (${hms(goal/C.km)}/km). Jangan start terlalu cepat.`],
  rest:[0,'Tidak lari. Jalan santai atau mobilitas ringan.']}[type];
 const rg=(a,b)=>`${hms(a)}-${hms(b)}/km Pace`, q=x=>rg(ten*(x+.02),ten*(x-.02)), gp=goal/C.km;
 const wu='- 2km Z2 HR', cd='- 1km Z1 HR';
 const steps={easy:`- ${e}km Z2 HR`,strides:`- ${e}km Z2 HR\n\n5x\n- 20s ${q(.92)}\n- 1m Z1 HR`,long:`- ${k(long)}km Z2 HR`,
  sub:`${wu}\n\n${S.reps}x\n- ${S.min}m ${rg(S.sec+4,S.sec-4)}\n- 60s Z1 HR\n\n${cd}`,
  race:`- ${C.km}km ${rg(gp*1.02,gp*.98)}`,rest:''}[type];
 return{type,text,km,steps}}
function card(x,date,note=''){const z=INT[x.type],h=hr();
 const meter=z?`<div class="z">${[1,2,3,4,5].map(n=>`<i class="${n==z[2]?'z'+n:''}"></i>`).join('')}</div>
 <p class="hr">Zona ${z[2]} · ${h?x.type=='sub'?`${Math.round(h.max*z[0])}–${Math.round(h.max*z[1])} bpm (maks)`:`${bpm(z[0])}–${bpm(z[1])} bpm`:'HR maks belum terbaca, Sync ulang'}</p>`:'';
 return`<article class="s ${x.type}"><time>${tgl(date)}</time><h3>${TYPES[x.type]}</h3><p>${x.text}</p>${meter}${note}</article>`}
function week(i){const w=info(i),days=C.days,out=[];
 for(let n=0;n<7;n++){const date=addD(w.mon,n),key=iso(date);let t=slots()[date.getDay()]||'rest';
    if(C.date){if(key==C.date)t='race';else if(key>C.date)continue;else if(noon(C.date)-date<=1.5*DAY)t='rest'}
  const ov=load('ov',{})[key]; if(ov&&key!=C.date)t=ov;
  if(!TYPES[t])t='sub';
  out.push({date,key,x:session(t,w)})}
 return{w,out}}
const PHASE={base:'Jaga kebugaran',build:'Training block',taper:'Taper',done:'Selesai'};
async function send(){const today=iso(new Date()),end=iso(addD(noon(today),13));
 const span=[0,1,2].filter(i=>i<total()).flatMap(i=>week(i).out).filter(d=>d.key>=today&&d.key<=end);
 const rest=span.filter(d=>d.x.type=='rest').map(d=>d.key);
 const events=span.filter(d=>d.x.steps)
  .map(d=>({date:d.key,name:TYPES[d.x.type],description:d.x.steps}));
 const note=t=>{const el=$('#sent');if(el)el.textContent=t};
 if(!load('pw',''))return note('Isi password aplikasi di tab Data dulu.');
 if(G?.demo||!G)return note('Sync data Garmin asli dulu.');
 note('Mengirim...');
 try{const r=await fetch('api/intervals',{method:'POST',headers:{'Content-Type':'application/json','x-app-password':load('pw','')},body:JSON.stringify({events,rest})});
  const j=await r.json();if(!r.ok)throw Error(j.error);note(`${j.sent} latihan terkirim ke Intervals.icu.`)}
 catch(e){note('Gagal: '+e.message)}}
const opened=new Set([0]);
const menu=d=>`<select data-d="${d.key}">${Object.entries(TYPES).filter(([k])=>k!='race').map(([k,v])=>`<option value="${k}" ${k==d.x.type?'selected':''}>${v}</option>`).join('')}</select>`;
function render(){document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==tab));
 const r=ready(),h=hr(),now=predict(),left=C.date?Math.ceil((noon(C.date)-noon(iso(new Date())))/DAY):null;
 $('#hd').innerHTML=`<div class="ring" style="--v:${r.score||0}"><b>${r.score??'--'}</b></div><div><h1>Kesiapan</h1><p>${left>=0&&left!==null?`${left} hari menuju lomba`:'Tanggal lomba belum diisi'}${G?.demo?' (data contoh)':''}</p></div>`;
 const app=$('#app');
 if(tab=='today'){const {w,out}=week(0),today=iso(new Date()),o=out.find(d=>d.key==today)||{date:new Date(),x:session('rest',w)};
  let rec=o.x.type;if(r.score!==null&&rec!='race'&&!load('ov',{})[today]){if(r.score<45)rec='rest';else if(r.score<70&&rec!='rest')rec='easy'}
  const show=t=>{$('#w').innerHTML=card(session(t,w),o.date,status({key:today,x:o.x}))};
  app.innerHTML=`<div id="w"></div><section><p>${r.why.join('. ')}${rec!=o.x.type?`. Jadwal asli: ${TYPES[o.x.type]}.`:''}</p><label>Ganti latihan</label><select id="pick">${Object.entries(TYPES).filter(([k])=>k!='race').map(([k,v])=>`<option value="${k}" ${k==rec?'selected':''}>${v}</option>`).join('')}</select></section>`+loadCard();
  show(rec);$('#pick').onchange=e=>{setType(today,e.target.value);render()}}
 if(tab=='plan'){let html=`<section><h2>${C.km} km, target ${hms(sec(C.target))}</h2><p>${now?`Perkiraan sekarang ${hms(now)}.`:'Belum ada data untuk perkiraan.'}${now&&sec(C.target)<now*.92?' Target terlalu agresif, pace latihan dibatasi.':''}</p>
  <p>VO2max Garmin: ${G?.vo2?Math.round(G.vo2*10)/10:'tidak terbaca'}. Lari 90 hari: ${runs(90).length}.</p><p>Pace easy ${hms(easyPace().sec)}/km, dari ${easyPace().src}.</p>
  ${h?`<p>HR maks ${h.max}, RHR ${h.rest}${h.guess?' (asumsi, isi di tab Data)':''}</p>${[1,2,3,4,5].map(n=>`<span class="chip z${n}">Z${n} ${bpm(.4+n*.1)}–${bpm(.5+n*.1)}</span>`).join('')}`:'<p>HR maks belum terbaca dari Garmin. Sync ulang, atau isi manual di tab Data.</p>'}</section>`;
  for(let i=0;i<total();i++){const {w,out}=week(i);html+=`<details data-i="${i}" ${opened.has(i)?'open':''}><summary>${PHASE[w.phase]}: ${tgl(w.mon)} – ${tgl(addD(w.mon,6))}</summary>${out.map(d=>card(d.x,d.date,(i?'':status(d))+(d.x.type=='race'||d.key<iso(new Date())?'':menu(d)))).join('')}</details>`}
  app.innerHTML=`<section><button id="send">Kirim 14 hari ke Intervals.icu</button><p id="sent"></p></section>`+html+`<section><h2>Dasar penyusunan</h2><ul>
  <li>Mayoritas lari intensitas ringan (Seiler, 2010).</li><li>Sesi cepat: Norwegian Singles (sirpoc / J. Copeland), diringkas jadi 1 kali seminggu.</li><li>Zona HR metode cadangan detak jantung (Karvonen, 1957).</li>
  <li>Perkiraan waktu dari VO2max: persamaan Daniels–Gilbert.</li><li>Satu lari tidak melonjak lebih dari 10% dari lari terjauh 30 hari (Frandsen dkk., BJSM 2025).</li>
  <li>Taper mengurangi volume sekitar 2 minggu (Bosquet dkk., 2007).</li><li>Konversi waktu antar jarak: rumus Riegel.</li></ul><p>Angka km, pace, dan jumlah repetisi adalah turunan aplikasi ini, bukan resep dari studi tersebut.</p></section>`;
  $('#send').onclick=send;
  document.querySelectorAll('[data-d]').forEach(el=>el.onchange=()=>{setType(el.dataset.d,el.value);const y=window.scrollY;render();window.scrollTo(0,y)});
  document.querySelectorAll('[data-i]').forEach(el=>el.ontoggle=()=>opened[el.open?'add':'delete'](+el.dataset.i))}
 if(tab=='data'){const f=(id,l,t,v)=>`<label>${l}</label><input id="${id}" type="${t}" value="${v??''}">`;
  app.innerHTML=`<section><h2>Sync Garmin</h2>${f('pw','Password aplikasi','password',load('pw',''))}<button id="sync">Sync dari Garmin</button><p>${msg}</p></section>
  <section><h2>Target</h2><label>Jarak</label><select id="km">${[[5,'5K'],[10,'10K'],[21.1,'Half marathon'],[42.2,'Marathon']].map(([v,t])=>`<option value="${v}" ${v==C.km?'selected':''}>${t}</option>`).join('')}</select>
  ${f('target','Target waktu (jam:menit:detik)','text',C.target)}${f('date','Tanggal lomba','date',C.date)}
  ${f('t5','Hasil lomba/tes 5K terbaru, menit:detik (opsional)','text',C.t5)}<label>Hari istirahat mingguan</label>${[1,2,3,4,5,6,0].map(d=>`<label class="ck"><input type="checkbox" name="off" value="${d}" ${offDays().includes(d)?'checked':''}> ${['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][d]}</label>`).join('')}
  ${f('hrmax','HR maksimum (opsional)','number',C.hrmax)}${f('rhr','RHR (opsional)','number',C.rhr)}<button id="ok">Simpan target</button></section>`;
  $('#sync').onclick=()=>{save('pw',$('#pw').value);sync()};
  $('#ok').onclick=()=>{const v=id=>$('#'+id).value.trim();if(!/^\d{1,2}:\d\d:\d\d$/.test(v('target')))return alert('Format waktu: 00:55:00');
   C={km:+v('km'),target:v('target'),date:v('date'),off:[...document.querySelectorAll('[name=off]:checked')].map(e=>+e.value),t5:v('t5'),hrmax:v('hrmax'),rhr:v('rhr')};save('cfg',C);save('ov',{});tab='plan';render()}}}
// Cocokkan jadwal dengan lari Garmin pada tanggal yang sama
function status(d){const today=iso(new Date()), log=load('log',{});
 // rencana hari lewat dibekukan agar tidak berubah setelah sync
 if(d.key>=today||!log[d.key]){log[d.key]={type:d.x.type,km:d.x.km};save('log',log)}
 const plan=log[d.key], done=(G?.runs||[]).filter(r=>r.date==d.key), km=done.reduce((a,r)=>a+r.km,0);
 if(!done.length)return plan.type=='rest'||d.key>today?'':`<p class="st">${d.key<today?'✕ Terlewat':'○ Belum dikerjakan'}</p>`;
 const sec=done.reduce((a,r)=>a+r.sec,0), h=hr(), bpmAvg=done[0].avgHr;
 const full=plan.type!='rest'&&(!plan.km||km>=plan.km*.8);
 const hard=['easy','strides','long'].includes(plan.type)&&h&&bpmAvg>bpm(.72);
 return`<p class="st">${plan.type=='rest'?'Lari di hari istirahat':full?'✓ Selesai':'◐ Sebagian'}: ${km.toFixed(1)} km, ${hms(sec/km)}/km${bpmAvg?`, HR ${Math.round(bpmAvg)}`:''}${hard?'. HR di atas zona santai':''}</p>`}
document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)sync()});
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;render()});
async function sync(){const pw=load('pw','');if(!pw)return;
 try{msg='Menyinkronkan...';if(tab=='data')render();
  const r=await fetch('api/garmin?today='+iso(new Date()),{headers:{'x-app-password':pw}});const j=await r.json();
  if(!r.ok)throw Error(j.error);if(!j.runs.length&&!j.days.length)throw Error('Data kosong. '+j.errors.join('; '));
  G=j;save('garmin',G);msg=`Tersinkron: ${j.runs.length} lari, ${j.days.length} hari. ${j.errors.join('; ')}`}
 catch(e){msg='Sync gagal: '+e.message}
 render()}
let msg='';
render();sync();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
