'use client';
// Admin paneli telefonda (Kumanda'ya kayıtlı cihazda) açıkken: tehlikeli bir butona basılınca sunucu "sadece Kumanda" der;
// bu yardımcı isteği yakalar, ne yapılacağını gösterir, parmak izi / Face ID ister ve işlemi Kumanda üzerinden yaptırır.
// Kayıtlı olmayan cihazda (bilgisayar) hiçbir şey değişmez: hata mesajı aynen görünür.
const b2u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const u2b=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
const cevap=(j,s=200)=>new Response(JSON.stringify(j),{status:s,headers:{'content-type':'application/json'}});
export function kumandaKur(){if(typeof window==='undefined'||window.__kumanda)return;window.__kumanda=true;
 const orj=window.fetch.bind(window);
 window.fetch=async(u,o={})=>{const r=await orj(u,o);let url='';try{url=new URL(typeof u==='string'?u:u.url,location.origin).pathname;}catch{return r;}
  if(r.ok||!url.startsWith('/api/admin/'))return r;let j;try{j=await r.clone().json();}catch{return r;}
  if(!/Dinlio Kumanda/.test(j?.error||''))return r;let cid=null;try{cid=localStorage.getItem('kumanda_cihaz');}catch{}if(!cid||!window.PublicKeyCredential)return r;
  const h=new Headers(o.headers||{}),auth=h.get('authorization')||'';let body={};try{body=o.body?JSON.parse(o.body):{};}catch{}
  const k=async b=>{const x=await orj('/api/kumanda',{method:'POST',headers:{'content-type':'application/json',authorization:auth},body:JSON.stringify(b)});const y=await x.json().catch(()=>({}));if(!x.ok)throw new Error(y.error||'Kumanda hatası');return y;};
  try{const s=await k({islem:'istek',m:(o.method||'GET').toUpperCase(),p:url,body});if(s.cevap)return cevap({error:s.cevap},400);
   if(!confirm('🔐 PARMAK İZİ ONAYI\n\n'+s.kart.ozet+'\n\nOnaylıyor musun?'))return cevap({error:'Vazgeçildi, işlem yapılmadı.'},400);
   const c=await navigator.credentials.get({publicKey:{challenge:u2b(s.challenge),allowCredentials:s.ids.map(id=>({type:'public-key',id:u2b(id)})),userVerification:'required',timeout:60000}});
   const rr=c.response,son=await k({islem:'onayla',istekId:s.id,id:c.id,cdj:b2u(rr.clientDataJSON),authData:b2u(rr.authenticatorData),sig:b2u(rr.signature)});
   return cevap(son.sonuc||{ok:true});}
  catch(e){return cevap({error:e?.name==='NotAllowedError'?'Parmak izi onayı iptal edildi, işlem yapılmadı.':(e?.message||'Onay başarısız')},400);}};}
