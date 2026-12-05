'use client';
// Admin kalkanı arayüzü. ekran=true: panel kilitliyken tam sayfa kilit ekranı. ekran=false: Genel bakış'taki "Kalkan ve kurtarma" kartı.
import {useEffect,useState} from 'react';
export default function AdminKilit({tok,ekran=false,acildi,cikis}){
 const [d,setD]=useState(null),[kod,setKod]=useState(''),[eski,setEski]=useState(''),[yeni,setYeni]=useState(null),[m,setM]=useState(''),[bz,setBz]=useState(''),[link,setLink]=useState('');
 const H=async()=>({'content-type':'application/json',authorization:'Bearer '+await tok()});
 const yukle=async()=>{try{const r=await fetch('/api/admin/kilit',{headers:await H()});const j=await r.json();if(!r.ok)throw new Error(j.error);setD(j);}catch(e){setM(e.message);}};
 useEffect(()=>{yukle();},[]);
 const is=async(islem,body={})=>{setBz(islem);setM('');try{const r=await fetch('/api/admin/kilit',{method:'POST',headers:await H(),body:JSON.stringify({islem,...body})});const j=await r.json();if(!r.ok)throw new Error(j.error);return j;}catch(e){setM(e.message);return null;}finally{setBz('');}};
 if(ekran)return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24}}><div className="card" style={{maxWidth:460,width:'100%'}}>
  <h2>🔒 Admin paneli kilitli</h2>
  {d?.kilit&&<p className="mut" style={{fontSize:'.9rem'}}>Sebep: <b>{d.kilit.sebep}</b><br/>{new Date(d.kilit.zaman).toLocaleString('tr-TR')} · {d.kilit.konum||'konum ?'} · {d.kilit.cihaz||''}</p>}
  <p className="mut" style={{fontSize:'.9rem'}}>Bu sen değilsen önce Google şifreni değiştir ve Google'da "tüm cihazlardan çıkış yap" de. Sonra kâğıda yazdığın kurtarma kodlarından birini gir. Her kod tek kullanımlık.</p>
  <form onSubmit={async e=>{e.preventDefault();const j=await is('ac',{kod});if(j)acildi?.();}}>
   <label>Kurtarma kodu<input value={kod} onChange={e=>setKod(e.target.value)} placeholder="ABCD-EFGH-JKLM" autoComplete="off" spellCheck={false} style={{letterSpacing:'.12em',textTransform:'uppercase'}}/></label>
   <button disabled={bz==='ac'||!kod} style={{marginTop:10,width:'100%'}}>{bz==='ac'?'Kontrol ediliyor…':'Kilidi aç'}</button></form>
  {m&&<p style={{color:'#b91c1c',marginTop:8}}>{m}</p>}
  <p className="mut" style={{fontSize:'.8rem',marginTop:14}}>Kodların hiçbiri yoksa: Supabase panelinden kilidi kaldırabilirsin (kurtarma rehberindeki son yol).</p>
  <button className="g" style={{marginTop:6}} onClick={cikis}>Çıkış yap</button></div></div>;
 return <div className="card sec2"><h2>🛡 Kalkan ve kurtarma</h2>
  <p className="mut" style={{fontSize:'.85rem'}}>{d?.otoKilit?'Panele biri sızarsa kalkan paneli otomatik kilitler ve bütün oturumları kapatır (yurt dışından erişim, yeni doğrulama cihazı, kısa sürede çok fazla hassas işlem). Kilidi kâğıttaki kurtarma koduyla açarsın.':'Şüpheli bir hareket olursa (yurt dışından erişim, hesabına yeni doğrulama cihazı eklenmesi, kısa sürede çok fazla hassas işlem) telefonuna bildirim gelir. Otomatik kilit şu an kapalı; istersen aşağıdan paneli elle kilitleyebilirsin. Kilidi kâğıttaki kurtarma koduyla açarsın.'}</p>
  {!d?<p className="mut">{m||'Yükleniyor…'}</p>:<>
   <h3 style={{marginTop:12}}>Kurtarma kodları</h3>
   {d.kod.var?<p style={{margin:'6px 0'}}><b>{d.kod.kalan}</b> / 10 kod kullanılmadı · oluşturma: {new Date(d.kod.tarih).toLocaleDateString('tr-TR')}{d.kod.kalan<=3&&<b style={{color:'#b91c1c'}}> · Az kaldı, yenile!</b>}</p>
    :<p style={{margin:'6px 0',color:'#b91c1c'}}><b>Henüz kurtarma kodun yok. Hemen oluştur:</b> kilitlenirsen panele dönmenin kolay yolu bu.</p>}
   {yeni?<div style={{marginTop:8,padding:14,borderRadius:12,border:'2px dashed #b91c1c'}}>
     <p style={{margin:'0 0 8px',fontWeight:700}}>Bu kodları ŞİMDİ kâğıda yaz. Bir daha gösterilmeyecek.</p>
     <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:6,fontFamily:'ui-monospace,monospace',fontSize:'1rem'}}>{yeni.map(k=><span key={k}>{k}</span>)}</div>
     <p className="mut" style={{fontSize:'.8rem',margin:'8px 0 0'}}>Fotoğrafını çekme, bulutta/Notlar'da saklama. Kâğıdı evde güvenli bir yere koy. Eski kodlar artık geçersiz.</p>
     <button style={{marginTop:8}} onClick={()=>setYeni(null)}>Yazdım, kapat</button></div>
   :<div className="row" style={{justifyContent:'flex-start',gap:8,flexWrap:'wrap',marginTop:6}}>
     {d.kod.kalan>0&&<input value={eski} onChange={e=>setEski(e.target.value)} placeholder="Mevcut kodlardan biri" autoComplete="off" style={{maxWidth:220}}/>}
     <button disabled={bz==='kod_uret'||(d.kod.kalan>0&&!eski)} onClick={async()=>{const j=await is('kod_uret',{eskiKod:eski});if(j){setYeni(j.kodlar);setEski('');yukle();}}}>{d.kod.var?'Yeni kodlar oluştur':'Kurtarma kodlarını oluştur'}</button></div>}
   {d.kumanda&&<><h3 style={{marginTop:16}}>📱 Telefon Kumandası</h3>
   <p className="mut" style={{fontSize:'.85rem'}}>Telefonunda <b>{typeof location!=='undefined'?location.origin:''}/kumanda</b> adresini aç, Google ile gir, kâğıttaki bir kurtarma koduyla telefonunu kaydet ve "Ana ekrana ekle". Kayıttan sonra tehlikeli işlemler (işletme silme, ödeme onayı, kota/paket/durum değişikliği, gizli anahtar, yedek indirme, kurtarma kodu, bütçe) bu panelde çalışmaz; sadece telefondan, yazışıp parmak izi / Face ID ile onaylayarak yapılır.</p></>}
   <h3 style={{marginTop:16}}>Acil kilit linki</h3>
   <p className="mut" style={{fontSize:'.85rem'}}>Panele giremesen bile bu linkle paneli tek tuşla kilitlersin. Telefonuna (Google hesabından ayrı bir yere) kaydet.</p>
   {link?<p style={{wordBreak:'break-all',fontFamily:'ui-monospace,monospace',fontSize:'.8rem'}}>{link}</p>
    :<button className="g" onClick={async()=>{const j=await is('acil_link');if(j)setLink(j.url);}}>Linki göster</button>}
   <h3 style={{marginTop:16}}>Şüphe mi var?</h3>
   <button className="g" style={{color:'#b91c1c'}} onClick={async()=>{if(!confirm('Panel hemen kilitlenecek ve bütün admin oturumları kapanacak. Açmak için kurtarma kodu gerekecek. Kurtarma kodların hazır mı?'))return;const j=await is('kilitle');if(j)cikis?.();}}>Paneli şimdi kilitle</button>
   {m&&<p className="mut" style={{marginTop:8}}>{m}</p>}</>}</div>;}
