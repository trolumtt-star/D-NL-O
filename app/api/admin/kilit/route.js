// Admin kilit ekranı: durum, elle kilitleme, kurtarma koduyla kilit açma, kurtarma kodu üretme, acil kilit linki
import {NextResponse} from 'next/server';import {requireAdmin} from '@/lib/admin';import {kilitDurum,kilitle,kilitAc,kodDurum,kodUret,kumandaAcik,otoKilitAcik} from '@/lib/adminKalkan';import {imzala} from '@/lib/entegrasyon';import {SITE} from '@/lib/site';
export const dynamic='force-dynamic';
const hata=(m,s=400)=>NextResponse.json({error:m},{status:s});
const tok=req=>(req.headers.get('authorization')||'').replace('Bearer ','');
export async function GET(req){try{await requireAdmin(req,{kilitServis:true});}catch(e){return hata(e.message,401);}
 const k=await kilitDurum();return NextResponse.json({kilitli:!!k,kilit:k?{sebep:k.sebep,zaman:k.zaman,konum:k.konum,cihaz:k.cihaz,ip:k.ip}:null,kod:await kodDurum(),kumanda:kumandaAcik(),otoKilit:otoKilitAcik()});}
export async function POST(req){const x=await req.json().catch(()=>({}));
 try{
  if(x.islem==='kilitle'){await requireAdmin(req,{kilitServis:true});await kilitle('Admin elle kilitledi',req,tok(req));return NextResponse.json({ok:true});}
  if(x.islem==='ac'){await requireAdmin(req,{kilitServis:true});await kilitAc(x.kod,req);return NextResponse.json({ok:true});}
  if(x.islem==='kod_uret'){await requireAdmin(req);const {kumandaDogru}=await import('@/lib/kumanda');const kodlar=await kodUret(x.eskiKod,{parmakIzi:kumandaDogru(req)});return NextResponse.json({ok:true,kodlar});}
  if(x.islem==='acil_link'){await requireAdmin(req);return NextResponse.json({ok:true,url:SITE+'/api/acil-kilit?t='+imzala('acil-kilit')});}
  return hata('Geçersiz işlem');}catch(e){return hata(e.message,/Yetkisiz|Giriş/.test(e.message)?401:400);}}
