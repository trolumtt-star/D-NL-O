'use client';
// DİNLİO KUMANDA (telefon). Yazışarak komut ver, bot ne anladığını kartta gösterir, parmak izi / Face ID ile onaylarsın.
import {useEffect,useRef,useState} from 'react';import {sb} from '@/lib/supabase';
const b2u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const u2b=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
const C={bg:'#07090f',kart:'#111522',cizgi:'rgba(255,255,255,.1)',yazi:'#EEF2FF',soluk:'#9AA3BA',mavi:'#5B8CFF',kirmizi:'#FF4D5E'};
const btn=(ek={})=>({height:48,padding:'0 18px',border:0,borderRadius:14,background:C.mavi,color:'#fff',fontWeight:700,fontSize:16,cursor:'pointer',...ek});
const HIZLI=[['Paneli kilitle',{islem:'kilitle'}],['Acil kilit linki',{islem:'acil_link'}],['Son yedeği indir',{islem:'yedek_indir'}],['Yeni kurtarma kodları',{islem:'kurtarma_kod'}]];
export default function Kumanda(){
 const [oturum,setOturum]=useState(undefined),[mfa,setMfa]=useState(false),[kod2,setKod2]=useState(''),[d,setD]=useState(null),[hata,setHata]=useState('');
 const [benim,setBenim]=useState(null),[ad,setAd]=useState(''),[kkod,setKkod]=useState(''),[bz,setBz]=useState(false);
 const [mesajlar,setMesajlar]=useState([{kim:'bot',metin:'Selam reis. Ne yapayım? Örnek: "Lezzet Döner\'i sil", "Zurna\'nın kotası 500 dakika olsun", "ABC123 ödemesini onayla", "paneli kilitle".'}]),[giris,setGiris]=useState('');
 const alt=useRef(null);
 const tok=async()=>(await sb.auth.getSession()).data.session?.access_token;
 const api=async(body)=>{const r=await fetch('/api/kumanda',{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+await tok()},body:body?JSON.stringify(body):undefined});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Hata '+r.status);return j;};
 const yukle=async()=>{try{setD(await api());setHata('');}catch(e){setHata(e.message);}};
 useEffect(()=>{try{setBenim(localStorage.getItem('kumanda_cihaz'));}catch{}
  sb.auth.getSession().then(async({data})=>{if(!data.session){setOturum(null);return;}const {data:al}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
   if(al?.nextLevel==='aal2'&&al.currentLevel!=='aal2'){setMfa(true);setOturum(data.session);return;}setOturum(data.session);yukle();});},[]);
 useEffect(()=>{alt.current?.scrollIntoView({behavior:'smooth'});},[mesajlar]);
 const ekle=m=>setMesajlar(l=>[...l,m]);
 // Giriş sitenin normal giriş sayfasından döner (izinli dönüş adresi); oradan tekrar Kumanda'ya yönlenir
 const google=()=>{try{localStorage.setItem('kumanda_don','1');}catch{}sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/login?g=1',queryParams:{prompt:'select_account'}}});};
 const kodGir=async e=>{e.preventDefault();setHata('');const {data:fs}=await sb.auth.mfa.listFactors();const f=(fs?.totp||[]).find(x=>x.status==='verified');if(!f)return setHata('Doğrulama cihazı bulunamadı.');
  const {error}=await sb.auth.mfa.challengeAndVerify({factorId:f.id,code:kod2.replace(/\D/g,'')});if(error)return setHata('Kod hatalı.');setMfa(false);yukle();};
 const kaydet=async e=>{e.preventDefault();setBz(true);setHata('');
  try{if(!window.PublicKeyCredential)throw new Error('Bu tarayıcı parmak izi onayını desteklemiyor. Safari (iPhone) ya da Chrome (Android) kullan.');
   const s=await api({islem:'kayit_baslat',kod:kkod});
   const c=await navigator.credentials.create({publicKey:{challenge:u2b(s.challenge),rp:{id:s.rpId,name:'Dinlio Kumanda'},user:{id:new TextEncoder().encode(s.kullanici),name:'Dinlio Admin',displayName:'Dinlio Admin'},
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},
    excludeCredentials:(s.mevcut||[]).map(id=>({type:'public-key',id:u2b(id)})),timeout:60000}});
   const r=c.response;if(!r.getPublicKey)throw new Error('Telefonun tarayıcısı eski. iOS 16+ ya da güncel Chrome gerekli.');
   await api({islem:'kayit_bitir',istekId:s.id,id:c.id,cdj:b2u(r.clientDataJSON),spki:b2u(r.getPublicKey()),alg:r.getPublicKeyAlgorithm(),ad:ad||'Telefon'});
   localStorage.setItem('kumanda_cihaz',c.id);setBenim(c.id);setKkod('');yukle();}
  catch(e){setHata(e.name==='NotAllowedError'?'Parmak izi onayı iptal edildi ya da süre doldu.':e.message);}setBz(false);};
 const gonder=async(metin,komut)=>{if(bz)return;if(metin)ekle({kim:'ben',metin});setGiris('');setBz(true);
  try{const j=await api(komut?{islem:'hizli',komut}:{islem:'anla',mesaj:metin});if(j.cevap)ekle({kim:'bot',metin:j.cevap});else ekle({kim:'bot',kart:{...j.kart,istekId:j.id,challenge:j.challenge,ids:j.ids,durum:'bekliyor'}});}
  catch(e){ekle({kim:'bot',metin:'⚠️ '+e.message});}setBz(false);};
 const kartGuncelle=(istekId,ek)=>setMesajlar(l=>l.map(m=>m.kart?.istekId===istekId?{...m,kart:{...m.kart,...ek}}:m));
 const onayla=async k=>{kartGuncelle(k.istekId,{durum:'onaylaniyor'});
  try{const c=await navigator.credentials.get({publicKey:{challenge:u2b(k.challenge),allowCredentials:k.ids.map(id=>({type:'public-key',id:u2b(id)})),userVerification:'required',timeout:60000}});
   const r=c.response;const j=await api({islem:'onayla',istekId:k.istekId,id:c.id,cdj:b2u(r.clientDataJSON),authData:b2u(r.authenticatorData),sig:b2u(r.signature)});
   kartGuncelle(k.istekId,{durum:'tamam'});ekle({kim:'bot',metin:j.mesaj||'✅ Tamamlandı.',link:j.link,kodlar:j.kodlar});yukle();}
  catch(e){kartGuncelle(k.istekId,{durum:'hata'});ekle({kim:'bot',metin:'⚠️ '+(e.name==='NotAllowedError'?'Parmak izi onayı iptal edildi. İşlem yapılmadı.':e.message)});}};
 const sayfa=(ic)=><main style={{minHeight:'100dvh',background:C.bg,color:C.yazi,font:'16px/1.5 system-ui,-apple-system,sans-serif',padding:'max(20px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))',boxSizing:'border-box'}}>{ic}</main>;
 const baslik=<div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}><div style={{width:34,height:34,borderRadius:10,background:C.mavi,display:'grid',placeItems:'center',fontWeight:800}}>K</div><div><b style={{fontSize:18}}>Kumanda</b><div style={{fontSize:12,color:C.soluk}}>Dinlio admin · parmak iziyle onay</div></div></div>;
 if(oturum===undefined)return sayfa(<p style={{color:C.soluk}}>Yükleniyor…</p>);
 if(oturum===null)return sayfa(<>{baslik}<p style={{color:C.soluk}}>Admin Google hesabınla gir.</p><button style={btn({width:'100%',background:'#fff',color:'#111'})} onClick={google}>Google ile giriş</button></>);
 if(mfa)return sayfa(<>{baslik}<form onSubmit={kodGir}><label style={{display:'block',color:C.soluk,marginBottom:6}}>Doğrulama kodu</label>
  <input value={kod2} onChange={e=>setKod2(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} style={{width:'100%',height:52,borderRadius:14,border:'1px solid '+C.cizgi,background:C.kart,color:C.yazi,fontSize:22,letterSpacing:'.4em',textAlign:'center',boxSizing:'border-box'}}/>
  <button style={btn({width:'100%',marginTop:10})}>Doğrula</button></form>{hata&&<p style={{color:C.kirmizi}}>{hata}</p>}</>);
 if(!d)return sayfa(<>{baslik}<p style={{color:hata?C.kirmizi:C.soluk}}>{hata||'Yükleniyor…'}</p>{hata&&<button style={btn({background:'transparent',border:'1px solid '+C.cizgi})} onClick={async()=>{await sb.auth.signOut();location.reload();}}>Çıkış yap</button>}</>);
 const kayitli=benim&&d.cihazlar.some(c=>c.id===benim);
 if(!kayitli)return sayfa(<>{baslik}<div style={{background:C.kart,borderRadius:18,padding:18,border:'1px solid '+C.cizgi}}>
  <b>Bu telefonu Kumanda'ya kaydet</b><p style={{color:C.soluk,fontSize:14}}>Kayıttan sonra tehlikeli admin işlemleri (silme, ödeme onayı, kota, anahtar, yedek…) sadece bu telefondan, parmak izi / Face ID ile yapılır. Kayıt için kâğıttaki <b>kurtarma kodlarından birini</b> yaz (kod harcanır).</p>
  <form onSubmit={kaydet} style={{display:'grid',gap:10}}>
   <input value={ad} onChange={e=>setAd(e.target.value)} placeholder="Telefon adı (ör. iPhone'um)" maxLength={40} style={{height:48,borderRadius:12,border:'1px solid '+C.cizgi,background:'#0b0e17',color:C.yazi,padding:'0 12px',fontSize:16}}/>
   <input value={kkod} onChange={e=>setKkod(e.target.value)} placeholder="Kurtarma kodu: ABCD-EFGH-JKLM" autoComplete="off" spellCheck={false} style={{height:48,borderRadius:12,border:'1px solid '+C.cizgi,background:'#0b0e17',color:C.yazi,padding:'0 12px',fontSize:16,textTransform:'uppercase',letterSpacing:'.08em'}}/>
   <button disabled={bz||!kkod} style={btn()}>{bz?'Bekle…':'Parmak iziyle kaydet'}</button></form>
  {!d.kod.kalan&&<p style={{color:C.kirmizi,fontSize:14}}>Henüz kurtarma kodun yok. Önce bilgisayarda Admin → Genel bakış → Kalkan ve kurtarma'dan oluştur.</p>}
  {hata&&<p style={{color:C.kirmizi}}>{hata}</p>}</div>
  {d.cihazlar.length>0&&<p style={{color:C.soluk,fontSize:13,marginTop:12}}>Kayıtlı telefonlar: {d.cihazlar.map(c=>c.ad).join(', ')}</p>}</>);
 return sayfa(<div style={{display:'flex',flexDirection:'column',height:'calc(100dvh - max(20px,env(safe-area-inset-top)) - max(16px,env(safe-area-inset-bottom)))'}}>{baslik}
  {d.kilitli&&<div style={{background:'rgba(255,77,94,.15)',border:'1px solid '+C.kirmizi,borderRadius:14,padding:12,marginBottom:10,fontSize:14}}>🔒 Panel kilitli: {d.kilitSebep}<br/><button style={btn({height:40,marginTop:8,background:C.kirmizi})} onClick={()=>gonder('',{islem:'kilit_ac'})}>Parmak iziyle kilidi aç</button></div>}
  <div style={{flex:1,overflowY:'auto',display:'flex',flexDirection:'column',gap:10,paddingBottom:8}}>
   {mesajlar.map((m,i)=>m.kart?<div key={i} style={{alignSelf:'stretch',background:C.kart,border:'1px solid '+(m.kart.tehlike==='yuksek'?C.kirmizi:C.cizgi),borderRadius:18,padding:16}}>
     <div style={{fontSize:12,fontWeight:700,letterSpacing:'.08em',color:m.kart.tehlike==='yuksek'?C.kirmizi:C.mavi}}>{m.kart.tehlike==='yuksek'?'DİKKAT · ONAY GEREKİYOR':'ONAY GEREKİYOR'}</div>
     <p style={{margin:'8px 0 12px'}}>{m.kart.ozet}</p>
     {m.kart.durum==='bekliyor'?<div style={{display:'flex',gap:8}}><button style={btn({flex:1,background:m.kart.tehlike==='yuksek'?C.kirmizi:C.mavi})} onClick={()=>onayla(m.kart)}>Parmak iziyle onayla</button><button style={btn({background:'transparent',border:'1px solid '+C.cizgi})} onClick={()=>kartGuncelle(m.kart.istekId,{durum:'vazgecildi'})}>Vazgeç</button></div>
      :<p style={{margin:0,color:C.soluk,fontSize:14}}>{({onaylaniyor:'Onaylanıyor…',tamam:'✅ Yapıldı',hata:'⚠️ Yapılmadı',vazgecildi:'Vazgeçildi'})[m.kart.durum]}</p>}</div>
    :<div key={i} style={{alignSelf:m.kim==='ben'?'flex-end':'flex-start',maxWidth:'86%',background:m.kim==='ben'?C.mavi:C.kart,borderRadius:16,padding:'10px 14px',whiteSpace:'pre-wrap',wordBreak:'break-word'}}>
     {m.metin}{m.link&&<><br/><a href={m.link} target="_blank" rel="noopener noreferrer" style={{color:'#BFD0FF',wordBreak:'break-all'}}>{m.link.length>70?m.link.slice(0,70)+'…':m.link}</a></>}
     {m.kodlar&&<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:4,marginTop:8,fontFamily:'ui-monospace,monospace'}}>{m.kodlar.map(k=><span key={k}>{k}</span>)}</div>}</div>)}
   {bz&&<div style={{color:C.soluk,fontSize:14}}>…</div>}<div ref={alt}/></div>
  <div style={{display:'flex',gap:6,overflowX:'auto',padding:'6px 0'}}>{HIZLI.map(([t,k])=><button key={t} onClick={()=>gonder(t,k)} style={{flex:'none',height:36,padding:'0 12px',borderRadius:999,border:'1px solid '+C.cizgi,background:'transparent',color:C.yazi,fontSize:13}}>{t}</button>)}</div>
  <form onSubmit={e=>{e.preventDefault();if(giris.trim())gonder(giris.trim());}} style={{display:'flex',gap:8}}>
   <input value={giris} onChange={e=>setGiris(e.target.value)} placeholder="Ne yapayım?" maxLength={500} style={{flex:1,height:50,borderRadius:14,border:'1px solid '+C.cizgi,background:C.kart,color:C.yazi,padding:'0 14px',fontSize:16}}/>
   <button disabled={bz||!giris.trim()} style={btn({width:64})} aria-label="Gönder">➤</button></form></div>);}
