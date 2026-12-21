const B='https://personal.connectapi.garmin.com';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const {GARMIN_PERSONAL_API_KEY:key,APP_PASSWORD:pw}=process.env;
 if(!key||!pw)return res.status(500).json({error:'Isi GARMIN_PERSONAL_API_KEY dan APP_PASSWORD di Vercel, lalu redeploy.'});
 if(req.headers['x-app-password']!==pw)return res.status(401).json({error:'Password aplikasi salah.'});
 const t=await fetch(B+'/personalapitoken-service/personal-api/personal-api-key/token',{method:'POST',headers:{Authorization:'ApiKey '+key}});
 if(!t.ok)return res.status(502).json({error:`Garmin menolak API key (HTTP ${t.status}). Mungkin kedaluwarsa.`});
 const token=(await t.text()).trim(), errors=[];
 const get=async p=>{try{const r=await fetch(B+p,{headers:{Authorization:'Bearer '+token}});
   if(r.status===204)return null;if(!r.ok)throw r.status;return await r.json()}catch(e){errors.push(`${p.split('?')[0]}: ${e}`);return null}};
 const end=/^\d{4}-\d\d-\d\d$/.test(req.query.today)?req.query.today:new Date().toISOString().slice(0,10);
 const ago=n=>new Date(Date.parse(end)-n*864e5).toISOString().slice(0,10);
 const dates=[...Array(28)].map((_,i)=>ago(27-i));
 const [acts,sum,hrv]=await Promise.all([
  get(`/activitylist-service/activities/search/activities?start=0&limit=200&startDate=${ago(90)}&endDate=${end}&activityType=running`),
  get(`/usersummary-service/v2/dailysummaries?startDate=${ago(27)}&endDate=${end}`),
  get(`/hrv-service/hrv/daily/${ago(27)}/${end}`)]);
 const sleep=[];
 for(let i=0;i<28;i+=7)sleep.push(...await Promise.all(dates.slice(i,i+7).map(d=>get('/sleep-service/sleep/dailySleep?date='+d))));
 const zones=await get('/biometric-service/heartRateZones/v2');
 const vm=await get(`/metrics-service/metrics/maxmet/daily/${ago(90)}/${end}`);
 const vo2=(Array.isArray(vm)?vm:[]).map(v=>v.generic).filter(g=>g?.vo2MaxPreciseValue||g?.vo2MaxValue).sort((a,b)=>String(a.calendarDate).localeCompare(b.calendarDate)).map(g=>g.vo2MaxPreciseValue||g.vo2MaxValue).pop()||null;
 const list=x=>Array.isArray(x)?x:x?.values||x?.dailySummaries||[];
 const days=dates.map((date,i)=>{const s=sleep[i]?.dailySleepDTO||{};
  const u=list(sum).find(x=>x.calendarDate===date)||{}, h=(hrv?.hrvSummaries||[]).find(x=>x.calendarDate===date)||{};
  return{date,rhr:u.restingHeartRate||u.values?.restingHeartRate||sleep[i]?.restingHeartRate||null,
   sleepH:s.sleepTimeSeconds?Math.round(s.sleepTimeSeconds/360)/10:null,
   sleepScore:s.sleepScores?.overall?.value||null,hrv:h.lastNightAvg||null}}).filter(d=>d.rhr||d.sleepH||d.hrv);
 const runs=list(acts).filter(a=>a.distance).map(a=>({date:a.startTimeLocal.slice(0,10),km:Math.round(a.distance/10)/100,sec:a.duration,maxHr:a.maxHR,avgHr:a.averageHR}));
 res.status(200).json({days,runs,vo2,zones:Array.isArray(zones)?zones:[],errors:errors.slice(0,5)});
};
