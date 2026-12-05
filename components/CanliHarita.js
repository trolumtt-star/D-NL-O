'use client';
// CANLI HARİTA (kütüphanesiz): OpenStreetMap karolarını kendisi dizer, kuryeyi ve teslimat adresini işaretler.
// Kurye yeni konuma KAYARAK gider (zıplamaz), harita sadece kurye kenara yaklaşınca kayar (sürekli yeniden yüklenmez).
import {useEffect,useRef,useState} from 'react';
const T=256;
const px=(lat,lng,z)=>{const n=2**z,s=Math.sin(lat*Math.PI/180);return {x:(lng+180)/360*n*T,y:(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n*T};};
function gorunumBul(noktalar,W,H){const l=noktalar.filter(Boolean);if(!l.length)return null;
 for(let z=17;z>=11;z--){const p=l.map(q=>px(q.lat,q.lng,z)),xs=p.map(q=>q.x),ys=p.map(q=>q.y);
  if(Math.max(...xs)-Math.min(...xs)<=W-90&&Math.max(...ys)-Math.min(...ys)<=H-110||z===11)return {z,cx:(Math.max(...xs)+Math.min(...xs))/2,cy:(Math.max(...ys)+Math.min(...ys))/2};}}
export default function CanliHarita({kurye,hedef,cikis,yon=0,yukseklik=340}){
 const kutu=useRef(null),[W,setW]=useState(0),[g,setG]=useState(null);
 useEffect(()=>{const o=()=>setW(kutu.current?.offsetWidth||0);o();addEventListener('resize',o);return()=>removeEventListener('resize',o);},[]);
 useEffect(()=>{if(!W)return;
  // İlk açılışta ya da kurye kenara yaklaşınca görünümü yeniden hesapla (kurye + teslimat adresi ekrana sığsın)
  if(!g){setG(gorunumBul([kurye,hedef],W,yukseklik));return;}
  if(kurye){const p=px(kurye.lat,kurye.lng,g.z),x=p.x-g.cx+W/2,y=p.y-g.cy+yukseklik/2;
   if(x<50||x>W-50||y<60||y>yukseklik-50)setG(gorunumBul([kurye,hedef],W,yukseklik));}},[W,kurye?.lat,kurye?.lng,hedef?.lat]);
 const ortala=()=>setG(gorunumBul([kurye,hedef],W,yukseklik));
 if(!g||!W)return <div ref={kutu} className="ch" style={{height:yukseklik}}/>;
 const x0=g.cx-W/2,y0=g.cy-yukseklik/2,n=2**g.z,karolar=[];
 for(let tx=Math.floor(x0/T);tx<=Math.floor((x0+W)/T);tx++)for(let ty=Math.floor(y0/T);ty<=Math.floor((y0+yukseklik)/T);ty++){if(ty<0||ty>=n)continue;const wx=((tx%n)+n)%n;
  karolar.push(<img key={g.z+'/'+tx+'/'+ty} alt="" draggable={false} src={`https://tile.openstreetmap.org/${g.z}/${wx}/${ty}.png`} style={{left:tx*T-x0,top:ty*T-y0}}/>);}
 const yer=q=>{if(!q)return null;const p=px(q.lat,q.lng,g.z);return {left:p.x-x0,top:p.y-y0};};
 const k=yer(kurye),h=yer(hedef),c=yer(cikis);
 return <div ref={kutu} className="ch" style={{height:yukseklik}}>
  <div className="ch-karo">{karolar}</div>
  {k&&h&&<svg className="ch-cizgi" width={W} height={yukseklik} aria-hidden="true"><line x1={k.left} y1={k.top} x2={h.left} y2={h.top}/></svg>}
  {c&&<div className="ch-isaret ch-cikis" style={c} title="İşletme"/>}
  {h&&<div className="ch-isaret ch-hedef" style={h} title="Teslimat adresi"><span>🏠</span></div>}
  {k&&<div className="ch-isaret ch-kurye" style={k}><i/><span style={{transform:`rotate(${yon}deg)`}}>
   <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 18-7-4-7 4z" fill="#fff"/></svg></span></div>}
  <button type="button" className="ch-ortala" onClick={ortala} aria-label="Haritayı ortala"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
  <a className="ch-telif" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></div>;}
