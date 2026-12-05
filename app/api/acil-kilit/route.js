// ACİL KİLİT LİNKİ: telefonundaki nota kaydettiğin bu linkle, panele giremesen bile admin panelini anında kilitlersin.
// Link açılınca hemen kilitlemez (e-posta tarayıcıları linkleri önceden açabiliyor); sayfadaki butona basınca kilitler.
import {NextResponse} from 'next/server';import {imzaDogru} from '@/lib/entegrasyon';import {kilitle} from '@/lib/adminKalkan';
export const dynamic='force-dynamic';
const sayfa=(govde,s=200)=>new NextResponse(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Acil kilit</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0d;color:#fff;font:17px/1.5 system-ui,sans-serif"><main style="max-width:420px;padding:28px;text-align:center">${govde}</main></body></html>`,{status:s,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex'}});
export async function GET(req){const t=new URL(req.url).searchParams.get('t')||'';
 if(!imzaDogru('acil-kilit',t))return sayfa('<h1>Geçersiz link</h1>',404);
 return sayfa(`<h1 style="font-size:26px">Admin panelini kilitle</h1><p style="color:#bbb">Bütün admin işlemleri durur. Açmak için panele girip kâğıttaki kurtarma kodunu yazman gerekir.</p><form method="post"><input type="hidden" name="t" value="${t.replace(/[^\w-]/g,'')}"><button style="margin-top:18px;width:100%;height:56px;border:0;border-radius:14px;background:#e11d48;color:#fff;font-size:18px;font-weight:700">Şimdi kilitle</button></form>`);}
export async function POST(req){let t='';try{t=String((await req.formData()).get('t')||'');}catch{}
 if(!imzaDogru('acil-kilit',t))return sayfa('<h1>Geçersiz link</h1>',404);
 await kilitle('Acil kilit linkiyle kilitlendi',req,null);
 return sayfa('<h1 style="font-size:26px">🔒 Panel kilitlendi</h1><p style="color:#bbb">Şimdi Google şifreni değiştir ve Google hesabında "tüm cihazlardan çıkış" yap. Sonra admin paneline girip kurtarma koduyla kilidi aç.</p>');}
