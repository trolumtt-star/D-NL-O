'use client';
// Admin → Genel bakış → Silinenler: son 30 günde silinen her kayıt ve silmeden önce alınan işletme yedekleri. Tek tuşla geri yükleme.
import {useEffect,useState} from 'react';
const kb=n=>n>1e6?(n/1e6).toFixed(1)+' MB':Math.max(1,Math.round(n/1e3))+' KB';
export default function AdminSilinenler({tok}){
 const [d,setD]=useState(null),[m,setM]=useState(''),[bz,setBz]=useState(0),[ac,setAc]=useState(false);
 const H=async()=>({'content-type':'application/json',authorization:'Bearer '+await tok()});
 const yukle=async()=>{try{const r=await fetch('/api/admin/silinenler',{headers:await H()});const j=await r.json();if(!r.ok)throw new Error(j.error);setD(j);}catch(e){setM(e.message);}};
 useEffect(()=>{if(ac&&!d)yukle();},[ac]);
 const geri=async x=>{if(!confirm(`${x.tur} geri yüklensin mi?\n${x.ozet||''}`))return;setBz(x.id);setM('');
  try{const r=await fetch('/api/admin/silinenler',{method:'POST',headers:await H(),body:JSON.stringify({islem:'geri',id:x.id})});const j=await r.json();if(!r.ok)throw new Error(j.error);setM('Geri yüklendi ✓');yukle();}catch(e){setM(e.message);}setBz(0);};
 const indir=async ad=>{try{const r=await fetch('/api/admin/silinenler',{method:'POST',headers:await H(),body:JSON.stringify({islem:'indir',ad})});const j=await r.json();if(!r.ok)throw new Error(j.error);location.href=j.url;}catch(e){setM(e.message);}};
 return <div className="card sec2"><h2>🗑 Silinenler</h2>
  <p className="mut" style={{fontSize:'.85rem'}}>Panelde ya da sistemde silinen her kayıt (işletme, sipariş, randevu, menü ürünü…) silinmeden hemen önce kopyalanır ve 30 gün saklanır. Bir işletme silinmeden önce de o işletmenin bütün verisi ayrı bir yedek dosyasına alınır; yedek alınamazsa silme yapılmaz.</p>
  {!ac?<button className="g" onClick={()=>setAc(true)}>Silinenleri göster</button>:!d?<p className="mut">{m||'Yükleniyor…'}</p>:<>
   {m&&<p className="mut">{m}</p>}
   {d.yedekler.length>0&&<><h3 style={{marginTop:8}}>Silmeden önce alınan işletme yedekleri</h3>
    <div className="row" style={{justifyContent:'flex-start',gap:8,flexWrap:'wrap'}}>{d.yedekler.slice(0,8).map(x=><button key={x.ad} className="g" onClick={()=>indir(x.ad)}>⬇ {x.ad.slice(13,29)} · {kb(x.boyut)}</button>)}</div></>}
   <h3 style={{marginTop:12}}>Son silinen kayıtlar</h3>
   {!d.liste.length?<p className="mut">Son 30 günde silinen kayıt yok.</p>:<div style={{display:'grid',gap:6,maxHeight:420,overflowY:'auto'}}>
    {d.liste.map(x=><div key={x.id} className="row" style={{justifyContent:'space-between',gap:8,fontSize:'.88rem',borderBottom:'1px solid rgba(127,127,127,.2)',paddingBottom:6}}>
     <span><b>{x.tur}</b>{x.ozet?' · '+x.ozet:''}{x.isletme?<span className="mut"> · {x.isletme}{x.isletmeSilindi?' (silinmiş)':''}</span>:null}<br/><span className="mut" style={{fontSize:'.78rem'}}>{new Date(x.zaman).toLocaleString('tr-TR')} · silen: {x.silen==='service_role'?'sistem/admin':x.silen==='authenticated'?'işletme paneli':x.silen}</span></span>
     <button className="g" disabled={bz===x.id} onClick={()=>geri(x)}>{bz===x.id?'…':'Geri yükle'}</button></div>)}</div>}</>}</div>;}
