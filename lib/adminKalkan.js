// ADMİN KALKANI: admin paneline biri sızarsa (Google hesabı + doğrulama kodu ele geçirilse bile) şüpheli davranışı yakalayıp paneli KİLİTLER.
// Kilitliyken hiçbir admin işlemi çalışmaz (API'de burada, veritabanında is_admin() içinde admin_kilitli() ile), bütün admin oturumları kapatılır.
// Kilidi açmak için: Google ile giriş + 2 adımlı kod + KAĞIDA YAZILI KURTARMA KODU. Kurtarma kodu sitede hiçbir yerde düz hâlde durmaz (sadece özeti).
// Kilit sebepleri: yurt dışından erişim, admin hesabına yeni doğrulama cihazı eklenmesi, kısa sürede çok sayıda hassas işlem, acil kilit linki, elle kilit.
import crypto from 'crypto';import {adminSb} from './admin';import {istekBilgi} from './adminGiris';
const AY=k=>adminSb.from('sistem_ayarlari').select('deger').eq('anahtar',k).maybeSingle().then(r=>r.data?.deger||null);
const YAZ=(k,v)=>adminSb.from('sistem_ayarlari').upsert({anahtar:k,deger:v},{onConflict:'anahtar'});
export const PUAN_SINIR=40,PENCERE=10*60e3;
// AÇMA/KAPAMA (Vercel ortam değişkenleri; panelden değiştirilemez): şimdilik ikisi de KAPALI, altyapı hazır bekliyor.
// KUMANDA_AKTIF=1 → tehlikeli işlemler sadece telefondaki Kumanda'dan. OTO_KILIT=1 → şüpheli davranışta panel otomatik kilitlenir (kapalıyken sadece bildirim gelir).
export const kumandaAcik=()=>process.env.KUMANDA_AKTIF==='1';export const otoKilitAcik=()=>process.env.OTO_KILIT==='1';
async function uyar(baslik,detay,req){try{const b=istekBilgi(req),{adminIs}=await import('./adminIs');await adminIs({tur:'guvenlik',anahtar:'supheli:'+baslik+':'+new Date().toISOString().slice(0,13),baslik,detay:detay+`\n${b.sehir||'?'}, ${b.ulke||'?'} · ${b.cihaz} · IP ${b.ip}\nSen değilsen: Admin → Bütün oturumları kapat, Google şifreni değiştir.`});}catch{}}
// Otomatik kilit açıksa kilitler, kapalıysa sadece uyarır
async function supheli(sebep,req,token){if(otoKilitAcik()){await kilitle(sebep,req,token);throw Object.assign(new Error('Panel kilitli'),{kilit:true});}await uyar('Admin panelinde şüpheli hareket',sebep,req);}
// Hassas işlemlerin ağırlığı: her yazma 1, silme 3; yedek, gizli anahtar, entegrasyon, numara ve güvenlik uçları ekstra
function puan(req){const m=req.method||'GET';if(m==='GET'||m==='HEAD'||m==='OPTIONS')return 0;const p=new URL(req.url).pathname;
 let n=m==='DELETE'?3:1;if(/\/yedek/.test(p))n+=4;if(/\/(entegrasyon|guvenlik|numara|kilit)/.test(p))n+=2;if(/\/business/.test(p)&&m==='DELETE')n+=3;return n;}

export async function kilitDurum(){const k=await AY('admin_kilit');return k?.aktif?k:null;}
export async function kilitle(sebep,req,token){
 const b=req?istekBilgi(req):{};const simdi=new Date().toISOString();
 const onceki=await kilitDurum();if(onceki)return onceki;
 const k={aktif:true,sebep:String(sebep).slice(0,300),zaman:simdi,ip:b.ip||'',konum:[b.sehir,b.ulke].filter(Boolean).join(', '),cihaz:b.cihaz||'',hatali:0};
 await YAZ('admin_kilit',k);
 // Bütün admin oturumlarını kapat (yenileme anahtarları iptal; açık sekmeler de kilit yüzünden hiçbir şey yapamaz)
 if(token)try{await adminSb.auth.admin.signOut(token,'global');}catch{}
 try{const {adminIs}=await import('./adminIs');await adminIs({tur:'guvenlik',anahtar:'kilit:'+simdi,baslik:'🚨 ADMİN PANELİ KİLİTLENDİ',
  detay:`Sebep: ${k.sebep}\nKonum: ${k.konum||'?'} · Cihaz: ${k.cihaz||'?'} · IP: ${k.ip||'?'}\nSen değilsen: Google şifreni değiştir, Google'da "Tüm cihazlardan çıkış yap" de. Kilidi açmak için admin paneline girip kâğıttaki kurtarma kodlarından birini yaz.`});}catch{}
 return k;}

// Her admin isteğinde: kilitliyse durdur; değilse davranışı izle, gerekirse kilitle
export async function kalkan(req,user,token){
 const k=await kilitDurum();if(k)throw Object.assign(new Error('Panel kilitli: '+k.sebep),{kilit:true});
 // Tehlikeli işlemler: telefonda Kumanda kuruluysa sadece oradan (parmak iziyle) yapılabilir
 if(kumandaAcik()){const {tehlikeliMi,kumandaDogru}=await import('./kumanda');const th=await tehlikeliMi(req);
  if(th&&!kumandaDogru(req)){const {count}=await adminSb.from('kumanda_cihaz').select('id',{count:'exact',head:true});
   if(count>0)throw new Error(`"${th}" artık sadece telefondaki Dinlio Kumanda'dan yapılabilir (parmak izi onayıyla).`);}}
 const b=istekBilgi(req);
 if(b.ulke&&b.ulke!=='TR'&&!process.env.ADMIN_YURTDISI_SERBEST)await supheli(`Yurt dışından (${b.ulke}) admin erişimi`,req,token);
 const p=puan(req);
 // Yeni doğrulama cihazı (Authenticator) eklenmiş mi? Saldırgan kendi cihazını eklerse yakalanır. Yazma işlemlerinde bakılır.
 if(p>0)try{const {data:mf}=await adminSb.auth.admin.mfa.listFactors({userId:user.id});const ids=(mf?.factors||[]).filter(f=>f.status==='verified').map(f=>f.id).sort();
  const kayit=await AY('admin_kalkan')||{};
  if(Array.isArray(kayit.faktor)&&ids.some(i=>!kayit.faktor.includes(i))){await YAZ('admin_kalkan',{...kayit,faktor:ids});await supheli('Admin hesabına yeni bir 2 adımlı doğrulama cihazı eklendi',req,token);}
  const t=Date.now(),olay=[...(Array.isArray(kayit.olay)?kayit.olay:[]).filter(o=>t-o[0]<PENCERE),[t,p]].slice(-300);
  const top=olay.reduce((s,o)=>s+o[1],0);await YAZ('admin_kalkan',{...kayit,faktor:ids,olay});
  if(top>=PUAN_SINIR){await YAZ('admin_kalkan',{...kayit,faktor:ids,olay:[]});await supheli(`10 dakikada çok fazla hassas işlem (puan ${top})`,req,token);}
 }catch(e){if(e.kilit)throw e;}}

// ---- KURTARMA KODLARI (10 adet, tek kullanımlık, ABCD-EFGH-JKLM biçiminde) ----
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const yeniKod=()=>{const r=crypto.randomBytes(12);let s='';for(let i=0;i<12;i++){s+=ABC[r[i]%ABC.length];if(i===3||i===7)s+='-';}return s;};
const norm=k=>String(k||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const ozet=(tuz,k)=>crypto.createHash('sha256').update(tuz+':'+norm(k)).digest('hex');
export async function kodDurum(){const d=await AY('admin_kurtarma');return {var:!!d?.kodlar?.length,kalan:(d?.kodlar||[]).filter(x=>!x.k).length,tarih:d?.tarih||null};}
// Kodu doğrular ve harcar (tek kullanımlık). true/false
export async function kodKullan(kod){const d=await AY('admin_kurtarma');if(!d?.kodlar?.length||norm(kod).length!==12)return false;
 const h=ozet(d.tuz,kod),i=d.kodlar.findIndex(x=>!x.k&&crypto.timingSafeEqual(Buffer.from(x.h),Buffer.from(h)));
 if(i<0)return false;d.kodlar[i].k=new Date().toISOString();await YAZ('admin_kurtarma',d);return true;}
// Yeni kodlar: daha önce kod oluşturulduysa (ve kalan varsa) eski kodlardan biri istenir; böylece panele sızan biri kodları değiştiremez
export async function kodUret(eskiKod,{parmakIzi=false}={}){const d=await kodDurum();
 if(!parmakIzi&&d.kalan>0&&!(await kodKullan(eskiKod)))throw new Error('Yeni kod üretmek için elindeki kurtarma kodlarından birini yaz.');
 const tuz=crypto.randomBytes(16).toString('hex'),kodlar=Array.from({length:10},yeniKod);
 await YAZ('admin_kurtarma',{tuz,tarih:new Date().toISOString(),kodlar:kodlar.map(k=>({h:ozet(tuz,k)}))});return kodlar;}
// Kilidi aç: kurtarma kodu şart. 5 hatalı denemeden sonra 1 saat bekletir.
export async function kilitAc(kod,req,{parmakIzi=false}={}){const k=await AY('admin_kilit');if(!k?.aktif)return {ok:true};
 if(parmakIzi){await YAZ('admin_kilit',{aktif:false,sonKilit:{sebep:k.sebep,zaman:k.zaman},acildi:new Date().toISOString(),acan:'Kumanda (parmak izi)'});await YAZ('admin_kalkan',{...(await AY('admin_kalkan')||{}),olay:[]});return {ok:true};}
 if(k.hatali>=5&&Date.now()-new Date(k.sonHata||0).getTime()<36e5)throw new Error('Çok fazla hatalı kod denendi. 1 saat sonra tekrar dene.');
 if(!(await kodKullan(kod))){const h=(k.hatali>=5?0:k.hatali||0)+1;await YAZ('admin_kilit',{...k,hatali:h,sonHata:new Date().toISOString()});
  if(h>=3)try{const {adminIs}=await import('./adminIs');const b=istekBilgi(req);await adminIs({tur:'guvenlik',anahtar:'kilitkod:'+new Date().toISOString().slice(0,13),baslik:'Kilitli panelde hatalı kurtarma kodu denemeleri',detay:`${h} hatalı deneme · ${b.sehir||'?'}, ${b.ulke||'?'} · ${b.cihaz} · IP ${b.ip}`});}catch{}
  throw new Error('Kurtarma kodu yanlış ya da daha önce kullanılmış.');}
 await YAZ('admin_kilit',{aktif:false,sonKilit:{sebep:k.sebep,zaman:k.zaman},acildi:new Date().toISOString()});
 await YAZ('admin_kalkan',{...(await AY('admin_kalkan')||{}),olay:[]});
 return {ok:true};}
