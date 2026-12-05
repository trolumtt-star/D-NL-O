// DİNLİO KUMANDA: admin'in telefonundaki gizli uygulama. Tehlikeli admin işlemleri (silme, ödeme onayı, gizli anahtar, yedek indirme,
// kota/paket/durum değişikliği, kurtarma kodu, bütçe…) bilgisayardaki panelde ÇALIŞMAZ; sadece kayıtlı telefonda parmak izi / Face ID ile onaylanınca yapılır.
// Parmak izi = WebAuthn passkey: anahtar telefonun güvenli çipinde durur, Google hesabı ve doğrulama kodu çalınsa bile kopyalanamaz.
import crypto from 'crypto';import {adminSb} from './admin';import {imzala,imzaDogru} from './entegrasyon';
const b64u=b=>Buffer.from(b).toString('base64url');
export const rpBilgi=req=>{const host=(req.headers.get('x-forwarded-host')||req.headers.get('host')||'').split(',')[0].trim().split(':')[0];return {rpId:host,origin:'https://'+host};};

// ---------- 1) Hangi istek tehlikeli? (bilgisayardan gelirse reddedilir) ----------
const DEGISMEZ=['quota_minutes_total','plan','status','vapi_assistant_id','vapi_phone_id','vapi_phone_number','email'];
export async function tehlikeliMi(req){const m=req.method,p=new URL(req.url).pathname;if(m==='GET')return null;
 let x={};try{x=await req.clone().json();}catch{}
 if(p==='/api/admin/business'&&m==='DELETE')return 'İşletme silme';
 if(p==='/api/admin/request'&&m==='DELETE')return 'Talep silme';
 if(p==='/api/admin/endpoint')return m==='DELETE'?'Webhook silme':'Yeni webhook ekleme';
 // Genel kural: admin tarafındaki HER silme isteği ve adında sil/kaldır/temizle/sıfırla geçen her işlem
 if(m==='DELETE')return 'Silme işlemi';
 if(/sil|kaldir|temizle|sifirla/.test(String(x.islem||'')))return 'Silme / sıfırlama işlemi ('+String(x.islem).slice(0,30)+')';
 if(p==='/api/admin/entegrasyon'&&x.islem==='kanal_ekle')return 'Mesaj kanalı ekleme';
 if(p==='/api/admin/business'&&m==='PATCH'){if(x.password||x.reset)return 'Şifre sıfırlama / kota sıfırlama';
  if(x.id&&DEGISMEZ.some(k=>k in x)){const {data:b}=await adminSb.from('businesses').select(DEGISMEZ.join(',')).eq('id',x.id).maybeSingle();
   const fark=DEGISMEZ.filter(k=>k in x&&String(x[k]??'')!==String(b?.[k]??''));if(fark.length)return 'İşletmenin '+fark.join(', ')+' alanını değiştirme';}return null;}
 if(p==='/api/admin/entegrasyon'&&['gizli_uret','kanal_sil'].includes(x.islem))return 'Gizli anahtar / kanal işlemi';
 if(p==='/api/admin/kilit'&&['kod_uret','acil_link'].includes(x.islem))return 'Kurtarma kodu / acil link';
 if(p==='/api/admin/odeme'&&['onayla','iptal'].includes(x.islem))return 'Ödeme onayı / iptali';
 if(p==='/api/admin/yedek'&&x.islem==='indir')return 'Yedek indirme';
 if(p==='/api/admin/silinenler'&&x.islem==='indir')return 'Silme yedeği indirme';
 if(p==='/api/admin/teklif'&&['butce_ekle','butce_sifirla'].includes(x.islem))return 'Arama bütçesi';
 if(p==='/api/admin/numara'&&x.islem==='kaydet')return 'Numara havuzu ayarı';
 return null;}
// Kumanda'nın sunucu içinden yaptığı çağrıya eklenen imza (60 sn geçerli, dışarı hiç çıkmaz)
export const kumandaBaslik=(m,p)=>{const ts=Date.now();return ts+'.'+imzala('kumanda:'+ts+':'+m+':'+p);};
export function kumandaDogru(req){const h=req.headers.get('x-kumanda')||'',[ts,i]=h.split('.');if(!ts||!i||Math.abs(Date.now()-(+ts))>60e3)return false;
 return imzaDogru('kumanda:'+ts+':'+req.method+':'+new URL(req.url).pathname,i);}

// ---------- 2) Parmak izi (WebAuthn) ----------
export async function istekAc(tur,eylem=null,ozet=''){const challenge=b64u(crypto.randomBytes(32));
 const {data,error}=await adminSb.from('kumanda_istek').insert({tur,challenge,eylem,ozet,bitis:new Date(Date.now()+3*60e3).toISOString()}).select('id').single();if(error)throw error;
 // eski istekleri temizle
 adminSb.from('kumanda_istek').delete().lt('olusturma',new Date(Date.now()-864e5).toISOString()).then(()=>{},()=>{});
 return {id:data.id,challenge};}
async function istekAl(id,tur){const {data:s}=await adminSb.from('kumanda_istek').select('*').eq('id',id).maybeSingle();
 if(!s||s.tur!==tur||s.durum!=='bekliyor')throw new Error('Onay isteği bulunamadı ya da zaten kullanıldı.');if(new Date(s.bitis)<new Date())throw new Error('Onay süresi doldu (3 dk). Tekrar iste.');
 // tek kullanımlık: önce "kullanıldı" yap (aynı onay iki kez çalıştırılamaz)
 const {data:u}=await adminSb.from('kumanda_istek').update({durum:'kullanildi'}).eq('id',id).eq('durum','bekliyor').select('id');if(!u?.length)throw new Error('Onay zaten kullanıldı.');return s;}
function istemciVeri(cdj,tur,challenge,origin){const c=JSON.parse(Buffer.from(cdj,'base64url').toString());
 if(c.type!==tur)throw new Error('Geçersiz onay türü');if(c.challenge!==challenge)throw new Error('Onay eşleşmedi');if(c.origin!==origin)throw new Error('Onay başka bir siteden geldi');return c;}
export async function cihazKaydet(req,{istekId,id,cdj,spki,alg,ad}){const {rpId,origin}=rpBilgi(req);const s=await istekAl(istekId,'kayit');
 istemciVeri(cdj,'webauthn.create',s.challenge,origin);
 if(![-7,-257].includes(+alg)||!spki)throw new Error('Bu telefon desteklenmiyor (parmak izi anahtarı okunamadı).');
 crypto.createPublicKey({key:Buffer.from(spki,'base64url'),format:'der',type:'spki'});
 const {count}=await adminSb.from('kumanda_cihaz').select('id',{count:'exact',head:true});if((count||0)>=3)throw new Error('En fazla 3 telefon kaydedilebilir. Önce birini sil.');
 const {error}=await adminSb.from('kumanda_cihaz').insert({id:String(id).slice(0,300),spki,alg:+alg,rp_id:rpId,ad:String(ad||'Telefon').slice(0,40)});if(error)throw error;}
export async function onayDogrula(req,{istekId,id,cdj,authData,sig},tur='islem'){const {rpId,origin}=rpBilgi(req);const s=await istekAl(istekId,tur);
 const {data:c}=await adminSb.from('kumanda_cihaz').select('*').eq('id',String(id||'')).maybeSingle();if(!c)throw new Error('Bu telefon Kumanda\'ya kayıtlı değil.');
 if(c.rp_id!==rpId)throw new Error('Bu telefon başka bir site adresinde kaydedilmiş.');
 istemciVeri(cdj,'webauthn.get',s.challenge,origin);
 const ad=Buffer.from(authData,'base64url');if(ad.length<37)throw new Error('Geçersiz onay');
 if(!ad.subarray(0,32).equals(crypto.createHash('sha256').update(rpId).digest()))throw new Error('Onay bu site için değil');
 const bayrak=ad[32];if(!(bayrak&1)||!(bayrak&4))throw new Error('Parmak izi / Face ID doğrulanmadı');
 const veri=Buffer.concat([ad,crypto.createHash('sha256').update(Buffer.from(cdj,'base64url')).digest()]);
 const ok=crypto.verify('sha256',veri,{key:Buffer.from(c.spki,'base64url'),format:'der',type:'spki'},Buffer.from(sig,'base64url'));if(!ok)throw new Error('Parmak izi imzası geçersiz');
 const sayac=ad.readUInt32BE(33);if(sayac>0&&sayac<=+c.sayac)throw new Error('Onay tekrar kullanılmış olabilir (sayaç). Güvenlik için reddedildi.');
 await adminSb.from('kumanda_cihaz').update({sayac,son_kullanim:new Date().toISOString()}).eq('id',c.id);
 return s;}
