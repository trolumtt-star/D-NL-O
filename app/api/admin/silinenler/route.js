// Admin → Silinenler: son 30 günde silinen kayıtlar (veritabanı her silmeden önce kopyalar) ve silmeden önce alınan işletme yedekleri. Geri yükleme.
import {NextResponse} from 'next/server';import {adminSb,requireAdmin} from '@/lib/admin';import {yedekListe,yedekLink} from '@/lib/yedek';
export const dynamic='force-dynamic';
const hata=(m,s=400)=>NextResponse.json({error:m},{status:s});
const TABLO=['businesses','calls','appointments','reservations','menu_items','services','resources','watch_items','calisanlar','leads','bekleme_listesi','business_requests','dakika_siparisleri','musteri_izin','kuryeler','kurye_isletme'];
const AD={businesses:'İşletme',calls:'Arama/sipariş',appointments:'Randevu',reservations:'Rezervasyon',menu_items:'Menü ürünü',services:'Hizmet',resources:'Çalışan/kaynak',watch_items:'Takip ürünü',calisanlar:'Panel çalışanı',leads:'Müşteri adayı',bekleme_listesi:'Bekleme listesi',business_requests:'İşletme talebi',dakika_siparisleri:'Dakika siparişi',musteri_izin:'Müşteri izni',kuryeler:'Kurye',kurye_isletme:'Kurye bağlantısı'};
const etiket=(t,k)=>String(k?.name||k?.customer_name||k?.title||k?.business_name||k?.ad||k?.orders||k?.service||'').slice(0,80);
export async function GET(req){try{await requireAdmin(req);}catch(e){return hata(e.message,401);}
 const u=new URL(req.url),t=u.searchParams.get('tablo');
 let q=adminSb.from('silinenler').select('id,tablo,kayit_id,business_id,kayit,silen_rol,zaman').order('zaman',{ascending:false}).limit(150);if(TABLO.includes(t))q=q.eq('tablo',t);
 const [{data,error},yl]=await Promise.all([q,yedekListe().catch(()=>[])]);if(error)return hata(error.message);
 const ids=[...new Set((data||[]).map(x=>x.business_id).filter(Boolean))];const {data:bz}=ids.length?await adminSb.from('businesses').select('id,name').in('id',ids):{data:[]};
 const bAd=Object.fromEntries((bz||[]).map(b=>[b.id,b.name]));const silBiz=Object.fromEntries((data||[]).filter(x=>x.tablo==='businesses').map(x=>[x.kayit_id,x.kayit?.name]));
 return NextResponse.json({liste:(data||[]).map(x=>({id:x.id,tablo:x.tablo,tur:AD[x.tablo]||x.tablo,ozet:etiket(x.tablo,x.kayit),isletme:bAd[x.business_id]||silBiz[x.business_id]||'',isletmeSilindi:!!x.business_id&&!bAd[x.business_id],silen:x.silen_rol,zaman:x.zaman})),
  yedekler:yl.filter(x=>x.ad.startsWith('dinlio-silme-')).slice(0,30)});}
export async function POST(req){try{await requireAdmin(req);}catch(e){return hata(e.message,401);}
 const x=await req.json().catch(()=>({}));
 if(x.islem==='indir'){try{return NextResponse.json({url:await yedekLink(x.ad)});}catch(e){return hata(e.message);}}
 if(x.islem!=='geri')return hata('Geçersiz işlem');
 const {data:s}=await adminSb.from('silinenler').select('*').eq('id',+x.id).maybeSingle();if(!s)return hata('Kayıt bulunamadı (30 günden eski olabilir).');
 if(!TABLO.includes(s.tablo))return hata('Bu kayıt türü geri yüklenemez.');
 if(s.business_id&&s.tablo!=='businesses'){const {data:b}=await adminSb.from('businesses').select('id').eq('id',s.business_id).maybeSingle();if(!b)return hata('Önce bu kaydın işletmesini geri yükleyin.');}
 const {error}=await adminSb.from(s.tablo).upsert(s.kayit,{onConflict:'id'});
 if(error)return hata('Geri yüklenemedi: '+error.message+(s.tablo==='businesses'?' (İşletmenin giriş hesabı da silindiyse sahibi için Kullanıcılar\'dan yeni hesap açıp işletmeye bağlamak gerekir.)':''));
 await adminSb.from('silinenler').delete().eq('id',s.id);
 return NextResponse.json({ok:true});}
