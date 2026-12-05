// Dinlio Kumanda API (telefondaki gizli admin uygulaması). Google + 2 adımlı admin oturumu şart; her işlem ayrıca parmak izi / Face ID ister.
import {NextResponse} from 'next/server';import {adminSb,requireAdmin} from '@/lib/admin';import {istekAc,cihazKaydet,onayDogrula,rpBilgi} from '@/lib/kumanda';import {anla,hazirla,yap,panelIstegi} from '@/lib/kumandaBot';
import {kodKullan,kodDurum,kilitDurum,kumandaAcik} from '@/lib/adminKalkan';import {istekBilgi} from '@/lib/adminGiris';
export const dynamic='force-dynamic';export const maxDuration=60;
const hata=(m,s=400)=>NextResponse.json({error:m},{status:s});
const kayitEt=async(tur,payload)=>{try{await adminSb.from('webhook_events').insert({type:'kumanda',payload:{tur,...payload}});}catch{}};
export async function GET(req){if(!kumandaAcik())return hata('Kumanda şu an kapalı.',404);let u;try{u=await requireAdmin(req,{kilitServis:true});}catch(e){return hata(e.message,401);}
 const {data:c}=await adminSb.from('kumanda_cihaz').select('id,ad,olusturma,son_kullanim').order('olusturma');const k=await kilitDurum();
 let ozet=null;if(new URL(req.url).searchParams.get('ozet')){const [{data:bz},{data:od},{data:tl}]=await Promise.all([
  adminSb.from('businesses').select('id,name,username,status,quota_minutes_total,quota_seconds_used,plan').order('created_at',{ascending:false}).limit(200),
  adminSb.from('dakika_siparisleri').select('kod,dakika,toplam_tl,yontem,durum,created_at,businesses(name)').in('durum',['bekliyor','bildirildi']).order('created_at',{ascending:false}).limit(30),
  adminSb.from('business_requests').select('id,business_name,contact_name,phone,business_type,status,created_at').in('status',['new']).order('created_at',{ascending:false}).limit(30)]);
  ozet={isletmeler:bz||[],odemeler:(od||[]).map(o=>({...o,isletme:o.businesses?.name||''})),talepler:tl||[]};}
 return NextResponse.json({ozet,cihazlar:c||[],kilitli:!!k,kilitSebep:k?.sebep||'',kod:await kodDurum(),rpId:rpBilgi(req).rpId,kullanici:u.id});}
export async function POST(req){if(!kumandaAcik())return hata('Kumanda şu an kapalı.',404);let u;try{u=await requireAdmin(req,{kilitServis:true});}catch(e){return hata(e.message,401);}
 const x=await req.json().catch(()=>({}));
 try{
  if(x.islem==='kayit_baslat'){const d=await kodDurum();if(!d.kalan)throw new Error('Önce bilgisayardaki admin panelinden kurtarma kodlarını oluştur (Genel bakış → Kalkan ve kurtarma).');
   if(!(await kodKullan(x.kod)))throw new Error('Kurtarma kodu yanlış ya da kullanılmış. Telefon kaydı için kâğıttaki kodlardan birini yaz.');
   const r=await istekAc('kayit');const {data:c}=await adminSb.from('kumanda_cihaz').select('id');return NextResponse.json({...r,rpId:rpBilgi(req).rpId,kullanici:u.id,mevcut:(c||[]).map(z=>z.id)});}
  if(x.islem==='kayit_bitir'){await cihazKaydet(req,x);const b=istekBilgi(req);await kayitEt('cihaz_eklendi',{ad:x.ad,konum:b.sehir+'/'+b.ulke,cihaz:b.cihaz});
   try{const {adminIs}=await import('@/lib/adminIs');await adminIs({tur:'guvenlik',anahtar:'kumanda_cihaz:'+Date.now(),baslik:'Kumanda\'ya yeni telefon eklendi',detay:`Ad: ${x.ad||'Telefon'} · ${b.sehir||'?'}, ${b.ulke||'?'} · ${b.cihaz}\nSen eklemediysen hemen Kumanda'dan sil ve paneli kilitle.`});}catch{}
   return NextResponse.json({ok:true});}
  if(x.islem==='anla'||x.islem==='hizli'||x.islem==='istek'){const r=x.islem==='anla'?await anla(x.mesaj):x.islem==='istek'?await panelIstegi(req,x):await hazirla(x.komut||{});if(!r.eylem)return NextResponse.json({cevap:r.cevap});
   const {data:c}=await adminSb.from('kumanda_cihaz').select('id');if(!c?.length)return NextResponse.json({cevap:'Önce bu telefonu Kumanda\'ya kaydet.'});
   const i=await istekAc('islem',r.eylem,r.ozet);return NextResponse.json({kart:{ozet:r.ozet,tehlike:r.tehlike,islem:r.eylem.islem},...i,ids:c.map(z=>z.id)});}
  if(x.islem==='onayla'){const s=await onayDogrula(req,x);const b=istekBilgi(req);
   try{const r=await yap(req,s.eylem);await kayitEt('islem',{islem:s.eylem.islem,ozet:s.ozet,ok:true,konum:b.sehir+'/'+b.ulke});return NextResponse.json({ok:true,...r});}
   catch(e){await kayitEt('islem',{islem:s.eylem.islem,ozet:s.ozet,ok:false,hata:String(e.message).slice(0,200)});throw e;}}
  return hata('Geçersiz işlem');}catch(e){return hata(e.message);}}
