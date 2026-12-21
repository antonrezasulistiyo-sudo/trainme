module.exports=async(req,res)=>{
 const {INTERVALS_API_KEY:key,APP_PASSWORD:pw}=process.env;
 if(req.method!=='POST')return res.status(405).json({error:'Gunakan POST.'});
 if(!pw||req.headers['x-app-password']!==pw)return res.status(401).json({error:'Password aplikasi salah.'});
 if(!key)return res.status(500).json({error:'Isi INTERVALS_API_KEY di Vercel, lalu redeploy.'});
 const list=Array.isArray(req.body?.events)?req.body.events.slice(0,21):[];
 const events=list.map(e=>({category:'WORKOUT',type:'Run',start_date_local:e.date+'T00:00:00',name:e.name,description:e.description,uid:'lintasan-'+e.date}));
 const auth={Authorization:'Basic '+Buffer.from('API_KEY:'+key).toString('base64')};
 const rest=(Array.isArray(req.body?.rest)?req.body.rest:[]).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort();
 if(rest.length){const base='https://intervals.icu/api/v1/athlete/0/events';
  const g=await fetch(`${base}?oldest=${rest[0]}&newest=${rest.at(-1)}`,{headers:auth});
  if(g.ok)for(const e of await g.json())
   if(rest.some(d=>e.uid==='lintasan-'+d))await fetch(`${base}/${e.id}`,{method:'DELETE',headers:auth})}
 const r=await fetch('https://intervals.icu/api/v1/athlete/0/events/bulk?upsertOnUid=true',{method:'POST',
  headers:{Authorization:'Basic '+Buffer.from('API_KEY:'+key).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify(events)});
 if(!r.ok)return res.status(502).json({error:`Intervals.icu menolak (HTTP ${r.status}).`});
 res.status(200).json({sent:events.length});
};
