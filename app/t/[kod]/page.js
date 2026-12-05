'use client';
// Müşterinin canlı takip sayfası: "Siparişiniz yolda". Giriş yok, uygulama yok. Kurye konumu sadece paket yoldayken görünür.
// 5 saniyede bir yenilenir; kurye haritada kayarak ilerler, yönü ve kalan mesafe/süre gösterilir.
import {useEffect,useRef,useState} from 'react';import '@/components/go.css';import {Motor,Konfeti} from '@/components/GoIkon';import CanliHarita from '@/components/CanliHarita';
const AD={bekliyor:['Siparişiniz hazırlanıyor','Kurye birazdan yola çıkacak.',0],kabul:['Kurye paketinizi almaya gidiyor','Az sonra yola çıkacak.',0],yolda:['Siparişiniz yolda!','Kuryeniz size doğru geliyor.',1],teslim:['Teslim edildi','Afiyet olsun!',2],iptal:['Sipariş iptal edildi','Detay için işletmeyi arayın.',-1]};
const km=(a,b)=>{const R=6371,r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng),h=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const yonBul=(a,b)=>{const r=x=>x*Math.PI/180,y=Math.sin(r(b.lng-a.lng))*Math.cos(r(b.lat)),x=Math.cos(r(a.lat))*Math.sin(r(b.lat))-Math.sin(r(a.lat))*Math.cos(r(b.lat))*Math.cos(r(b.lng-a.lng));return (Math.atan2(y,x)*180/Math.PI+360)%360;};
const mesafe=k=>k<1?Math.max(10,Math.round(k*1000/10)*10)+' m':(Math.round(k*10)/10).toLocaleString('tr-TR')+' km';
export default function Takip({params}){
 const [d,setD]=useState(null),[err,setErr]=useState(''),[kurye,setKurye]=useState(null),[yon,setYon]=useState(0),[ilk,setIlk]=useState(null),[alindi,setAlindi]=useState(0),[simdi,setSimdi]=useState(Date.now());
 const son=useRef(null);
 useEffect(()=>{let dur=false;const cek=async()=>{try{const r=await fetch('/api/takip?k='+encodeURIComponent(params.kod),{cache:'no-store'});const j=await r.json();if(!r.ok){setErr(j.error||'Bulunamadı');dur=true;return;}setD(j);
   if(j.konum){const p=son.current;if(p&&km(p,j.konum)>0.008)setYon(yonBul(p,j.konum));if(!p||km(p,j.konum)>0.003){son.current=j.konum;setKurye(j.konum);}
    setAlindi(Date.now()-(j.konumYas||0)*1000);if(j.hedef)setIlk(v=>v??km(j.konum,j.hedef));}
   else if(j.durum!=='yolda'){setKurye(null);son.current=null;}
   if(j.durum==='teslim'||j.durum==='iptal')dur=true;}catch{}};
  cek();const i=setInterval(()=>{if(!dur&&document.visibilityState==='visible')cek();},5000);
  const v=()=>{if(document.visibilityState==='visible'&&!dur)cek();};document.addEventListener('visibilitychange',v);
  const s=setInterval(()=>setSimdi(Date.now()),1000);return()=>{clearInterval(i);clearInterval(s);document.removeEventListener('visibilitychange',v);};},[params.kod]);
 if(err)return <div className="go"><div className="tk-hero"><div className="go-radar" style={{width:96,height:96}}><span style={{fontSize:'2rem'}}>🔗</span></div><h1>Takip linki</h1><p className="go-mut" style={{marginTop:8}}>{err}</p></div></div>;
 if(!d)return <div className="go"><div className="tk-hero"><div className="go-radar"><Motor s={56}/></div><p className="go-mut">Yükleniyor…</p></div></div>;
 const a=AD[d.durum]||AD.bekliyor,adim=a[2],uzak=kurye&&d.hedef?km(kurye,d.hedef):null;
 // Şehir içi motor ~22 km/s ortalama; yakınken en az 1 dk
 const dk=uzak!=null?Math.max(1,Math.round(uzak*1.3/22*60)):null;
 const ilerle=adim>=2?100:adim===1?(uzak!=null&&ilk?Math.max(18,Math.min(92,100-uzak/ilk*82)):50):8;
 const yas=alindi?Math.max(0,Math.round((simdi-alindi)/1000)):null;
 return <div className="go">
  <div className="go-top"><div className="go-logo" style={{fontSize:'1.05rem'}}><span className="go-mark" style={{width:34,height:34}}><Motor s={22}/></span><span>{d.isletme}</span></div>
   {adim===1&&<span className="go-pill"><span className="go-dot k"/>Canlı</span>}</div>
  <div className={'tk-hero'+(adim===1?' yolda':adim===2?' teslim':'')}>
   {adim===2&&<Konfeti n={22}/>}
   {adim===2?<div className="go-tik" style={{width:84,height:84,fontSize:'2.4rem'}}>✓</div>:adim<0?<div style={{fontSize:'2.6rem'}}>✖</div>:<div className="go-radar" style={{width:110,height:110,margin:'0 auto'}}><Motor s={60}/></div>}
   <h1>{uzak!=null&&uzak<0.15&&adim===1?'Kuryeniz kapıda!':a[0]}</h1><p className="go-mut" style={{marginTop:6}}>{a[1]}{d.kurye&&adim>=0&&adim<2?' Kurye: '+d.kurye:''}</p>
   {adim===1&&dk&&<div className="tk-eta"><span className="go-mut">Tahmini varış</span><b>~{dk} dk</b></div>}
   {adim>=0&&<><div className={'tk-yol'+(adim===1?' akar':'')}><div className="serit"/><div className="dolu" style={{width:ilerle+'%'}}/><div className="motor" style={{left:Math.min(ilerle,94)+'%'}}><Motor s={46}/></div><span className="ev">🏠</span></div>
    <div className="tk-et"><span className="ok">Hazırlanıyor</span><span className={adim>=1?'ok':''}>Yolda</span><span className={adim>=2?'ok':''}>Teslim</span></div></>}</div>
  {adim===1&&kurye&&<div style={{marginTop:12}}>
   <CanliHarita kurye={kurye} hedef={d.hedef} cikis={d.cikis} yon={yon}/>
   <div className="tk-bilgi">
    <div><b>{uzak!=null?mesafe(uzak):'—'}</b><small>Kalan mesafe</small></div>
    <div><b>{dk?'~'+dk+' dk':'—'}</b><small>Tahmini süre</small></div>
    <div><b>{yas==null?'—':yas<5?'Şimdi':yas+' sn'}</b><small>Son konum</small></div></div>
   {!d.hedef&&<p className="go-mut" style={{fontSize:'.8rem',marginTop:8}}>Adresiniz haritada bulunamadığı için sadece kuryenin konumu gösteriliyor.</p>}</div>}
  {!kurye&&adim===1&&<div className="go-card" style={{marginTop:12}}><p className="go-mut">Kuryenin konumu birazdan haritada görünecek. Kuryenin uygulaması kapalıysa ya da telefonunun konumu kapalıysa harita görünmeyebilir.</p></div>}
  <p className="tk-alt">Bu sipariş <b>Dinlio AI</b> ile alındı · uygulama komisyonu yok</p></div>;}
