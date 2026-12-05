// KUMANDA BOTU: admin'in yazdığı cümleyi ("Lezzet Döner'i sil", "Zurna'ya 500 dakika ver") izinli işlemlerden birine çevirir.
// Bot HİÇBİR ŞEYİ kendi başına yapmaz: ne anladığını onay kartında gösterir, admin parmak iziyle onaylayınca sunucu işlemi yapar.
// Gizli bilgi (şifre, anahtar) asla yapay zekaya gönderilmez; bu tür işlemler botta yok.
import {adminSb} from './admin';import {geminiJSON} from './gemini';import {kumandaBaslik} from './kumanda';
export const ISLEMLER={
 isletme_sil:'Bir işletmeyi ve bütün verisini sil (silmeden önce yedek alınır)',
 kota:'İşletmenin aylık dakika kotasını değiştir',
 durdur:'İşletmenin hizmetini durdur (askıya al)',
 ac:'Durdurulmuş işletmeyi tekrar aç',
 odeme_onayla:'Havale ile gelen dakika siparişini onayla (kod ile)',
 odeme_iptal:'Dakika siparişini iptal et (kod ile)',
 talep_sil:'Siteden gelen bir işletme talebini sil',
 butce:'Teklif asistanının arama bütçesine dolar ekle',
 butce_sifirla:'Teklif asistanı bütçesini sıfırla',
 gizli_uret:'Vapi gizli anahtarını yenile',
 yedek_indir:'En son veritabanı yedeğini indir',
 kurtarma_kod:'Yeni 10 kurtarma kodu üret (eskiler geçersiz olur)',
 acil_link:'Acil kilit linkini göster',
 kilitle:'Admin panelini hemen kilitle',
 kilit_ac:'Kilitli admin panelini aç',
 cihaz_sil:'Kumanda\'ya kayıtlı bir telefonu sil'};
const SEMA={type:'OBJECT',properties:{islem:{type:'STRING',enum:[...Object.keys(ISLEMLER),'yok']},isletme:{type:'STRING'},dakika:{type:'NUMBER'},usd:{type:'NUMBER'},kod:{type:'STRING'},talep:{type:'STRING'},cihaz:{type:'STRING'},cevap:{type:'STRING'}},required:['islem']};
const temiz=s=>String(s||'').replace(/[%,()]/g,' ').trim().slice(0,60);
async function isletmeBul(ad,id){if(id){const {data:b}=await adminSb.from('businesses').select('id,name,username,status,quota_minutes_total,plan').eq('id',String(id)).maybeSingle();return b?{b}:{hata:'İşletme bulunamadı.'};}
 const a=temiz(ad);if(!a)return {hata:'Hangi işletme? Adını yaz.'};
 const {data}=await adminSb.from('businesses').select('id,name,username,status,quota_minutes_total,plan').or(`name.ilike.%${a}%,username.ilike.%${a}%`).limit(6);
 if(!data?.length)return {hata:`"${a}" adında işletme bulamadım.`};
 const tam=data.filter(b=>String(b.name||'').toLocaleLowerCase('tr')===a.toLocaleLowerCase('tr'));if(tam.length===1)return {b:tam[0]};
 if(data.length>1)return {hata:'Birden fazla işletme buldum, hangisi? '+data.map(b=>`"${b.name}"`).join(', ')};return {b:data[0]};}

// Cümleyi anla → onay kartı için {eylem, ozet, tehlike} ya da {cevap}
export async function anla(mesaj){
 const m=String(mesaj||'').slice(0,500);if(!m.trim())return {cevap:'Ne yapmamı istiyorsun?'};
 const {data,error}=await geminiJSON([{text:`Sen Dinlio AI admininin telefonundaki komut botusun. Admin Türkçe ve günlük dille yazar ("kanka şu işletmeyi sil", "zurnaya 500 dk ver").
Yapabildiğin işlemler (başka hiçbir şey yapamazsın):\n${Object.entries(ISLEMLER).map(([k,v])=>'- '+k+': '+v).join('\n')}
Kuralar: Mesajı bu işlemlerden birine çevir ve alanları doldur (isletme: işletme adı, dakika: sayı, usd: sayı, kod: sipariş kodu, talep: talep sahibinin/işletmenin adı, cihaz: telefon adı).
Uymuyorsa ya da emin değilsen islem="yok" yap ve cevap alanına kısa Türkçe açıklama yaz (neler yapabildiğini söyle). Şifre, anahtar, kart bilgisi isteyen ya da veren mesajlarda islem="yok" yap ve bunların burada yazılmaması gerektiğini söyle.
Mesaj: """${m.replace(/"""/g,'"')}"""`}],SEMA,15000);
 if(error||!data)return {cevap:'Şu an anlayamadım ('+(error||'boş cevap').slice(0,80)+'). Biraz sonra tekrar dene.'};
 return hazirla(data);}

// Yapılandırılmış komuttan sunucu adımını ve onay metnini çıkarır
export async function hazirla(k){const i=k.islem;
 if(!ISLEMLER[i])return {cevap:k.cevap||('Bunu yapamıyorum. Yapabildiklerim: '+Object.values(ISLEMLER).join(' · '))};
 const R=(eylem,ozet,tehlike='orta')=>({eylem:{...eylem,islem:i},ozet,tehlike});
 if(['isletme_sil','kota','durdur','ac'].includes(i)){const {b,hata}=await isletmeBul(k.isletme,k.isletme_id);if(hata)return {cevap:hata};
  if(i==='isletme_sil'){const {count}=await adminSb.from('calls').select('id',{count:'exact',head:true}).eq('business_id',b.id);
   return R({m:'DELETE',p:'/api/admin/business',body:{id:b.id}},`"${b.name}" (${b.username||'-'}) SİLİNECEK. ${count||0} arama/sipariş ve diğer bütün verisi gider. Silmeden önce yedek alınır, 30 gün içinde geri yüklenebilir. Sahibinin giriş hesabı da silinir.`,'yuksek');}
  if(i==='kota'){const d=Math.round(+k.dakika||0);if(d<0||d>100000||!d)return {cevap:'Kaç dakika? Örnek: "Lezzet Döner kotası 500 dakika olsun".'};
   return R({m:'PATCH',p:'/api/admin/business',body:{id:b.id,quota_minutes_total:d}},`"${b.name}" aylık kotası ${b.quota_minutes_total} dk → ${d} dk olacak.`);}
  if(i==='durdur')return R({m:'PATCH',p:'/api/admin/business',body:{id:b.id,status:'suspended'}},`"${b.name}" DURDURULACAK. Asistanı çağrı almayı bırakır, paneli kilitlenir.`,'yuksek');
  return R({m:'PATCH',p:'/api/admin/business',body:{id:b.id,status:'active'}},`"${b.name}" tekrar AÇILACAK.`);}
 if(i==='odeme_onayla'||i==='odeme_iptal'){const kod=String(k.kod||'').replace(/[^\w-]/g,'').slice(0,40);if(!kod)return {cevap:'Sipariş kodunu yaz.'};
  const {data:o}=await adminSb.from('dakika_siparisleri').select('kod,dakika,toplam_tl,durum,business_id').eq('kod',kod).maybeSingle();if(!o)return {cevap:`"${kod}" kodlu sipariş yok.`};
  const {data:b}=await adminSb.from('businesses').select('name').eq('id',o.business_id).maybeSingle();
  return R({m:'POST',p:'/api/admin/odeme',body:{islem:i==='odeme_onayla'?'onayla':'iptal',kod}},`${b?.name||'İşletme'} · ${o.dakika||'?'} dk · ${o.toplam_tl??'?'} TL · durum: ${o.durum}. Bu sipariş ${i==='odeme_onayla'?'ONAYLANACAK (dakikalar hemen eklenir). Parayı hesabında gördüysen onayla.':'İPTAL edilecek.'}`,i==='odeme_onayla'?'yuksek':'orta');}
 if(i==='talep_sil'&&k.talep_id){const {data:t}=await adminSb.from('business_requests').select('id,business_name,contact_name').eq('id',String(k.talep_id)).maybeSingle();if(!t)return {cevap:'Talep bulunamadı.'};
  return R({m:'DELETE',p:'/api/admin/request',body:{id:t.id}},`"${t.business_name||t.contact_name}" talebi silinecek.`);}
 if(i==='talep_sil'){const a=temiz(k.talep||k.isletme);if(!a)return {cevap:'Hangi talep? İşletme ya da kişi adını yaz.'};
  const {data:l}=await adminSb.from('business_requests').select('id,business_name,contact_name,status').or(`business_name.ilike.%${a}%,contact_name.ilike.%${a}%`).limit(5);
  if(!l?.length)return {cevap:`"${a}" ile eşleşen talep yok.`};if(l.length>1)return {cevap:'Birden fazla talep var, hangisi? '+l.map(t=>`"${t.business_name||t.contact_name}"`).join(', ')};
  return R({m:'DELETE',p:'/api/admin/request',body:{id:l[0].id}},`"${l[0].business_name||l[0].contact_name}" talebi silinecek.`);}
 if(i==='butce'){const u=Math.round(+k.usd||0);if(u<1||u>1000)return {cevap:'1 ile 1000 dolar arası bir tutar yaz.'};return R({m:'POST',p:'/api/admin/teklif',body:{islem:'butce_ekle',usd:u}},`Teklif asistanı bütçesine ${u} $ eklenecek (bu kadar arama parası harcanabilir).`,'yuksek');}
 if(i==='butce_sifirla')return R({m:'POST',p:'/api/admin/teklif',body:{islem:'butce_sifirla'}},'Teklif asistanı bütçesi sıfırlanacak.');
 if(i==='gizli_uret')return R({m:'POST',p:'/api/admin/entegrasyon',body:{islem:'gizli_uret'}},'Vapi gizli anahtarı yenilenecek. Eski anahtar 2 saat daha çalışır, asistanlar otomatik güncellenir.','yuksek');
 if(i==='yedek_indir')return R({ozel:'yedek_indir'},'En son veritabanı yedeğinin indirme linki bu telefonda açılacak (2 dk geçerli).');
 if(i==='kurtarma_kod')return R({ozel:'kurtarma_kod'},'10 YENİ kurtarma kodu üretilecek, ESKİ KODLARIN HEPSİ GEÇERSİZ olacak. Kodları hemen kâğıda yazman gerekecek.','yuksek');
 if(i==='acil_link')return R({ozel:'acil_link'},'Acil kilit linki gösterilecek.');
 if(i==='kilitle')return R({ozel:'kilitle'},'Admin paneli HEMEN KİLİTLENECEK ve bütün admin oturumları kapanacak.','yuksek');
 if(i==='kilit_ac')return R({ozel:'kilit_ac'},'Kilitli admin paneli açılacak. Kilidi sen koymadıysan önce Google şifreni değiştir!','yuksek');
 if(i==='cihaz_sil'){const {data:l}=await adminSb.from('kumanda_cihaz').select('id,ad,olusturma');const a=temiz(k.cihaz).toLocaleLowerCase('tr');
  const s=(l||[]).filter(c=>!a||String(c.ad).toLocaleLowerCase('tr').includes(a));if(!s.length)return {cevap:'Kayıtlı telefonlar: '+((l||[]).map(c=>c.ad).join(', ')||'yok')};
  if(s.length>1)return {cevap:'Hangisi? '+s.map(c=>`"${c.ad}"`).join(', ')};return R({ozel:'cihaz_sil',id:s[0].id},`"${s[0].ad}" telefonu Kumanda'dan silinecek. O telefondan bir daha onay verilemez.`,'yuksek');}
 return {cevap:'Bunu yapamıyorum.'};}

// Onaylanan eylemi yap. req: telefondan gelen istek (yetki ve konum başlıkları aynen aktarılır)
export const ROTA={'/api/admin/business':()=>import('@/app/api/admin/business/route'),'/api/admin/request':()=>import('@/app/api/admin/request/route'),'/api/admin/odeme':()=>import('@/app/api/admin/odeme/route'),
 '/api/admin/teklif':()=>import('@/app/api/admin/teklif/route'),'/api/admin/entegrasyon':()=>import('@/app/api/admin/entegrasyon/route'),'/api/admin/kilit':()=>import('@/app/api/admin/kilit/route'),
 '/api/admin/yedek':()=>import('@/app/api/admin/yedek/route'),'/api/admin/silinenler':()=>import('@/app/api/admin/silinenler/route'),'/api/admin/numara':()=>import('@/app/api/admin/numara/route'),
 '/api/admin/endpoint':()=>import('@/app/api/admin/endpoint/route'),'/api/admin/test-call':()=>import('@/app/api/admin/test-call/route'),
 '/api/admin/canli-siparis':()=>import('@/app/api/admin/canli-siparis/route'),'/api/admin/deneme':()=>import('@/app/api/admin/deneme/route'),'/api/admin/guvenlik':()=>import('@/app/api/admin/guvenlik/route'),'/api/admin/isler':()=>import('@/app/api/admin/isler/route'),'/api/admin/kapasite':()=>import('@/app/api/admin/kapasite/route'),'/api/admin/leads/enrich':()=>import('@/app/api/admin/leads/enrich/route'),'/api/admin/leads':()=>import('@/app/api/admin/leads/route'),'/api/admin/push':()=>import('@/app/api/admin/push/route'),'/api/admin/saha':()=>import('@/app/api/admin/saha/route'),'/api/admin/seslendir':()=>import('@/app/api/admin/seslendir/route'),'/api/admin/shopier-bagla':()=>import('@/app/api/admin/shopier-bagla/route'),'/api/admin/shopier-kesif':()=>import('@/app/api/admin/shopier-kesif/route'),'/api/admin/shopier-urun-test':()=>import('@/app/api/admin/shopier-urun-test/route'),'/api/admin/sistem':()=>import('@/app/api/admin/sistem/route'),'/api/admin/vapi-numbers':()=>import('@/app/api/admin/vapi-numbers/route'),'/api/admin/vertical':()=>import('@/app/api/admin/vertical/route')};
// Admin panelinin kendisinden gelen tehlikeli istek (telefonda panel açıkken butona basıldı): ne yapılacağını açıklar
export async function panelIstegi(req,{m,p,body}){if(!ROTA[p]||!['POST','PATCH','DELETE'].includes(m))return {cevap:'Bu işlem henüz Kumanda\'ya bağlanmadı ('+p+'). Bana söyle, ekleyeyim.'};
 const {tehlikeliMi}=await import('./kumanda');const th=await tehlikeliMi(new Request(new URL(p,req.url),{method:m,headers:{'content-type':'application/json'},body:JSON.stringify(body||{})}));
 if(!th)return {cevap:'Bu işlem parmak izi gerektirmiyor, panelden normal yapılır.'};
 let ek='';try{if(body?.id&&p==='/api/admin/business'){const {data:b}=await adminSb.from('businesses').select('name').eq('id',body.id).maybeSingle();ek=b?.name?' · İşletme: '+b.name:'';}
  if(body?.kod)ek+=' · Kod: '+String(body.kod).slice(0,40);if(body?.usd)ek+=' · '+body.usd+' $';if(m==='PATCH'&&p==='/api/admin/business')ek+=' · Yeni değerler: '+Object.entries(body).filter(([k])=>!['id','password'].includes(k)).map(([k,v])=>k+'='+String(v).slice(0,30)).join(', ');}catch{}
 return {eylem:{m,p,body:body||{},islem:'panel'},ozet:th+ek,tehlike:m==='DELETE'||/silme|Ödeme|anahtar|kurtarma/i.test(th)?'yuksek':'orta'};}
export async function yap(req,e){
 if(e.ozel){const K=await import('./adminKalkan');
  if(e.ozel==='kurtarma_kod')return {kodlar:await K.kodUret(null,{parmakIzi:true}),mesaj:'Yeni kodlar hazır. Hemen kâğıda yaz.'};
  if(e.ozel==='acil_link'){const {imzala}=await import('./entegrasyon');const {rpBilgi}=await import('./kumanda');return {link:rpBilgi(req).origin+'/api/acil-kilit?t='+imzala('acil-kilit'),mesaj:'Acil kilit linkin:'};}
  if(e.ozel==='kilitle'){await K.kilitle('Admin Kumanda\'dan kilitledi',req,(req.headers.get('authorization')||'').replace('Bearer ',''));return {mesaj:'🔒 Panel kilitlendi.'};}
  if(e.ozel==='kilit_ac'){await K.kilitAc(null,req,{parmakIzi:true});return {mesaj:'🔓 Panel açıldı.'};}
  if(e.ozel==='cihaz_sil'){await adminSb.from('kumanda_cihaz').delete().eq('id',e.id);return {mesaj:'Telefon silindi.'};}
  if(e.ozel==='yedek_indir'){const {yedekListe,yedekLink}=await import('./yedek');const l=(await yedekListe()).filter(x=>x.ad.startsWith('dinlio-yedek-'));if(!l.length)throw new Error('Hiç yedek yok.');return {link:await yedekLink(l[0].ad),mesaj:'Yedek linki (2 dk geçerli):'};}
  throw new Error('Bilinmeyen işlem');}
 const yukle=ROTA[e.p];if(!yukle)throw new Error('İzinsiz adres');const h=(await yukle())[e.m];if(!h)throw new Error('İzinsiz yöntem');
 const bas=new Headers();for(const k of ['authorization','user-agent','x-forwarded-for','x-vercel-ip-country','x-vercel-ip-city','x-forwarded-host','host'])if(req.headers.get(k))bas.set(k,req.headers.get(k));
 bas.set('content-type','application/json');bas.set('x-kumanda',kumandaBaslik(e.m,e.p));
 const r=await h(new Request(new URL(e.p,req.url),{method:e.m,headers:bas,body:JSON.stringify(e.body||{})}));let j={};try{j=await r.json();}catch{}
 if(!r.ok||j.error)throw new Error(j.error||('İşlem başarısız ('+r.status+')'));return {mesaj:'✅ Tamamlandı.',sonuc:j};}
