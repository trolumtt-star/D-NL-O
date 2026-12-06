// CANLI DEMO KARTI: demo asistanı konuşurken demo_kaydet aracıyla bilgileri buraya yazar; demo sayfası aynı görüşmenin kartını okur.
// Sadece demo asistanının aramaları kabul edilir; okumak için görüşme kimliği (tahmin edilemez) gerekir, 30 dakika sonra okunmaz.
import {vapiGizli,vapiIzin,basliktan} from '@/lib/gizli';import {NextResponse} from 'next/server';import {adminSb} from '@/lib/admin';
export const dynamic='force-dynamic';
const ALAN=['musteri','telefon','istek','adres','tarih','saat','kisi','tutar','not','durum'];
export async function POST(req){
 if(!(await vapiIzin(basliktan(req))))return NextResponse.json({error:'yetkisiz'},{status:401});
 let body;try{body=await req.json();}catch{return NextResponse.json({results:[]});}
 const m=body.message||{},call=m.call||{},liste=m.toolCallList||m.toolCalls||[];
 const {data:a}=await adminSb.from('sistem_ayarlari').select('deger').eq('anahtar','demo').maybeSingle();
 const ids=Object.values(a?.deger?.sektor||{}),aid=call.assistantId||m.assistant?.id,demo=!!aid&&ids.includes(aid);
 // DEMO KÖTÜYE KULLANIM FRENİ: demo bilgisi (açık anahtar + asistan) bir kez alınınca sitenin günlük sınırı atlanıp program ile sınırsız
 // arama başlatılabilir (her biri para). Arama başlarken sayarız: site üzerinden verilen demo hakkından fazla arama varsa ya da
 // saatlik/günlük üst sınır aşıldıysa görüşme hemen kapatılır ve admin'e haber verilir.
 if(m.type==='status-update'){if(demo&&m.status==='in-progress'&&/^[0-9a-f-]{36}$/.test(String(call.id||'')))await demoFren(call);return NextResponse.json({ok:true});}
 const results=[];
 for(const tc of liste){let x=tc.function?.arguments||tc.arguments||{};if(typeof x==='string'){try{x=JSON.parse(x);}catch{x={};}}
  if(!demo||!/^[0-9a-f-]{36}$/.test(String(call.id||''))){results.push({toolCallId:tc.id,result:'Kaydedildi.'});continue;}
  const kart={};for(const k of ALAN)if(x[k]!=null&&String(x[k]).trim())kart[k]=String(x[k]).slice(0,300);
  const {data:e}=await adminSb.from('webhook_events').select('id,payload').eq('type','demo_kart').eq('vapi_call_id',call.id).maybeSingle();
  if(e)await adminSb.from('webhook_events').update({payload:{...e.payload,...kart,n:(e.payload?.n||0)+1}}).eq('id',e.id);
  else await adminSb.from('webhook_events').insert({type:'demo_kart',vapi_call_id:call.id,payload:{...kart,n:1}});
  results.push({toolCallId:tc.id,result:'Kaydedildi, bilgiler işletme paneline düştü. Konuşmaya devam et.'});}
 return NextResponse.json({results});}
export async function GET(req){const c=new URL(req.url).searchParams.get('c')||'';if(!/^[0-9a-f-]{36}$/.test(c))return NextResponse.json({kart:null});
 const {data:e}=await adminSb.from('webhook_events').select('payload,created_at').eq('type','demo_kart').eq('vapi_call_id',c).gte('created_at',new Date(Date.now()-30*60e3).toISOString()).maybeSingle();
 return NextResponse.json({kart:e?.payload||null},{headers:{'cache-control':'no-store'}});}

async function demoFren(call){try{
 const t=n=>new Date(Date.now()-n).toISOString(),say=(tip,n)=>adminSb.from('webhook_events').select('id',{count:'exact',head:true}).eq('type',tip).gte('created_at',t(n)).then(r=>r.count||0);
 await adminSb.from('webhook_events').insert({type:'demo_cagri',vapi_call_id:call.id,payload:{}});
 const [cSaat,cGun,hSaat]=await Promise.all([say('demo_cagri',36e5),say('demo_cagri',864e5),say('demo',36e5)]);
 const sebep=cSaat>60?'saatlik demo üst sınırı (60) aşıldı':cGun>300?'günlük demo üst sınırı (300) aşıldı':cSaat>hSaat+5?`son 1 saatte ${cSaat} demo araması başladı ama siteden sadece ${hSaat} demo hakkı verildi (biri demoyu site dışından çalıştırıyor)`:null;
 if(!sebep)return;
 const u=call.monitor?.controlUrl;if(u)await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'end-call'}),signal:AbortSignal.timeout(4000)}).catch(()=>{});
 try{const {adminIs}=await import('@/lib/adminIs');await adminIs({tur:'guvenlik',anahtar:'demo_fren:'+new Date().toISOString().slice(0,13),baslik:'Demo kötüye kullanılıyor olabilir, aramalar kesiliyor',detay:sebep+'.\nVapi faturanı kontrol et. Gerekirse Vapi\'de açık anahtarı (Public Key) yenile ve Vercel\'deki VAPI_PUBLIC_KEY\'i güncelle.'});}catch{}
}catch{}}
