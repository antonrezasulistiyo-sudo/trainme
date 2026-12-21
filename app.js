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
function predict(){const p=runs(90).filter(r=>r.km>=3).map(r=>r.sec*Math.pow(C.km/r.km,1.06));return p.length?Math.min(...p):null}
function hr(){const max=+C.hrmax||Math.max(0,...(G?.runs||[]).map(r=>r.maxHr||0))||null;
 const rest=avg((G?.days||[]).map(d=>d.rhr).filter(Boolean));return max&&rest?{max,rest}:null}
const zone=(a,b)=>{const h=hr();if(!h)return'HR belum tersedia';const f=p=>Math.round(h.rest+(h.max-h.rest)*p);return`HR ${f(a)}–${f(b)} bpm`};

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
 <div style="display:flex;gap:4px;height:80px;align-items:flex-end">${w.map(v=>`<div title="${Math.round(v)}" style="flex:1;background:var(--trk);height:${v/top*100}%"></div>`).join('')}</div><small>8 minggu terakhir, kanan = 7 hari ini</small></section>`}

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

const TYPES={easy:'Easy run',long:'Long run',tempo:'Tempo',interval:'Interval',rest:'Istirahat'};
function session(type,week=1,f=1){const now=predict(),goal=sec(C.target)/C.km;
 // pace latihan dimulai dari kemampuan sekarang, maksimal 8% lebih cepat
 const cur=now?now/C.km:goal*1.08, race=Math.max(goal,cur*.92), p=x=>hms(race*x)+'/km';
 const base=Math.max(3,Math.min(12,runs(28).reduce((a,r)=>a+r.km,0)/4/C.days||4));
 const g=(1+.07*(week-1))*(week%4==0?.75:1)*f, km=x=>Math.round(x*g*2)/2;
 return{easy:`${km(base)} km santai, ${zone(.6,.7)}, sekitar ${p(1.28)}`,
 long:`${km(base*1.5)} km, ${zone(.6,.75)}, sekitar ${p(1.3)}`,
 tempo:`2 km pemanasan, ${km(base*.6)} km di ${p(1.06)} (${zone(.8,.88)}), 1 km pendinginan`,
 interval:`2 km pemanasan, ${Math.max(3,Math.round(5*g))} × 800 m di ${p(.96)}, jeda jog 2 menit, 1 km pendinginan`,
 rest:'Tidak lari. Jalan santai atau mobilitas ringan.'}[type]}
const SLOTS={3:{2:'interval',4:'tempo',0:'long'},4:{2:'interval',4:'easy',6:'tempo',0:'long'},5:{1:'easy',2:'interval',4:'easy',5:'tempo',0:'long'}};

function render(){document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==tab));
 const r=ready(),now=predict(),goal=sec(C.target);
 $('#hd').innerHTML=`<div class="big">${r.score??'--'}</div><h2>Kesiapan hari ini${G?.demo?' (data contoh)':''}</h2>`;
 const app=$('#app');
 if(tab=='today'){const plan=SLOTS[C.days][new Date().getDay()]||'rest';let rec=plan,f=1;
  if(r.score!==null){if(r.score<45)rec='rest';else if(r.score<70&&plan!='rest'){rec='easy';f=.8}}
  app.innerHTML=`<section><h1>${TYPES[rec]}</h1><p id="w">${session(rec,weekNow(),f)}</p><small>${r.why.join('. ')}${rec!=plan?`. Jadwal asli: ${TYPES[plan]}.`:''}</small>
  <label>Pilih latihan sendiri</label><select id="pick">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${k==rec?'selected':''}>${v}</option>`).join('')}</select></section>`+loadCard();
  $('#pick').onchange=e=>{$('#w').textContent=session(e.target.value,weekNow(),f);$('h1').textContent=TYPES[e.target.value]}}
 if(tab=='plan'){const n=weeks();let h=`<section><h2>Target ${C.km} km dalam ${hms(goal)}</h2><p>${now?`Perkiraan kemampuan sekarang ${hms(now)}.`:'Belum ada lari minimal 3 km untuk perkiraan.'} ${now&&goal<now*.92?'Target ini terlalu agresif untuk satu blok, jadi pace latihan dibatasi.':''}</p>`;
  for(let w=1;w<=n;w++){const taper=w==n&&n>2;h+=`<details ${w==weekNow()?'open':''}><summary>Minggu ${w}${taper?' (taper)':''}</summary>${Object.entries(SLOTS[C.days]).sort((a,b)=>(a[0]||7)-(b[0]||7)).map(([d,t])=>`<p><b>${['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][d]}: ${TYPES[t]}</b><br>${session(t,Math.min(w,8),taper?.5:1)}</p>`).join('')}</details>`}
  app.innerHTML=h+'</section>'}
 if(tab=='data'){app.innerHTML=`<section><h2>Sync otomatis</h2><label>Password aplikasi</label><input type="password" id="pw" value="${load('pw','')}"><button id="sync">Sync dari Garmin</button><small>${msg}</small></section><section><h2>Atau impor file</h2><label>Pilih file garmin.json hasil sync</label><input type="file" id="file" accept=".json"><button id="demo">Coba dengan data contoh</button></section>
  <section><h2>Target</h2><label>Jarak</label><select id="km">${[[5,'5K'],[10,'10K'],[21.1,'Half marathon'],[42.2,'Marathon']].map(([v,t])=>`<option value="${v}" ${v==C.km?'selected':''}>${t}</option>`).join('')}</select>
  <label>Target waktu (jam:menit:detik)</label><input id="target" value="${C.target}"><label>Tanggal lomba</label><input id="date" type="date" value="${C.date}">
  <label>Hari lari per minggu</label><select id="days">${[3,4,5].map(v=>`<option ${v==C.days?'selected':''}>${v}</option>`).join('')}</select>
  <label>HR maksimum (kosongkan untuk ambil dari Garmin)</label><input id="hrmax" type="number" value="${C.hrmax}"><button id="ok">Simpan target</button></section>`;
  $('#sync').onclick=()=>{save('pw',$('#pw').value);sync()};
  $('#file').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(!Array.isArray(j.runs)||!Array.isArray(j.days))throw 0;G=j;save('garmin',G);tab='today';render()}catch{alert('File bukan garmin.json yang valid')}};
  $('#demo').onclick=()=>{const ago=n=>iso(new Date(Date.now()-n*DAY));G={demo:true,days:[...Array(28)].map((_,i)=>({date:ago(27-i),rhr:54+i%3,sleepH:6.5+i%3*.5,hrv:50+i%5})),runs:[2,5,7,10,14,18,23].map(n=>({date:ago(n),km:5+n%3,sec:(5+n%3)*370,maxHr:186,avgHr:150}))};tab='today';render()};
  $('#ok').onclick=()=>{const t=$('#target').value.trim();if(!/^\d{1,2}:\d\d:\d\d$/.test(t))return alert('Format waktu: 00:55:00');
   C={km:+$('#km').value,target:t,date:$('#date').value,days:+$('#days').value,hrmax:$('#hrmax').value,start:iso(new Date())};save('cfg',C);tab='plan';render()}}}
function weeks(){const s=C.start?new Date(C.start):new Date();return C.date?Math.max(1,Math.min(24,Math.ceil((new Date(C.date)-s)/DAY/7))):8}
function weekNow(){return C.start?Math.max(1,Math.min(weeks(),Math.floor((Date.now()-new Date(C.start))/DAY/7)+1)):1}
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
