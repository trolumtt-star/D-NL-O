import {ENERJI_SES,hitapAyar} from './hitap';import {SITE} from './site';import {vapiGizli} from './gizli';import {adminSb} from './admin';import {istekModunaAl,e164} from './vapi';import {paketOf} from './paket';
// Sektöre göre gereken bütün Vapi araçlarını oluşturur, asistana bağlar ve prompta kullanım kurallarını ekler.
// Asistanda aynı isimde araç zaten varsa onu tekrar oluşturmaz, sadece adresini günceller.
const S=(t,d,e={})=>({type:t,description:d,...e});
// TÜRKÇE KULAK: Deepgram nova-3 Türkçe (nova-2'den daha isabetli) + işletmeye özel anahtar kelimeler (ürün/hizmet adları, işletme adı).
// Vapi reddederse anahtar kelimesiz, o da olmazsa eski ayar kalır; asistan hiçbir durumda bozulmaz.
export const ORTAK_TERIM=['alo','sipariş','adres','paket servis','gel al','rezervasyon','randevu','iptal','teslimat','kapıda ödeme','kredi kartı','nakit'];
export function terimler(liste){const g=new Set(),o=[];for(const x of liste){const t=String(x||'').replace(/[^\p{L}\p{N} '.-]/gu,' ').replace(/\s+/g,' ').trim();if(t.length<2||t.length>40)continue;const k=t.toLocaleLowerCase('tr');if(g.has(k))continue;g.add(k);o.push(t);if(o.length>=60)break;}return o;}
// KULAK SEÇİMİ (Admin > Entegrasyonlar): deepgram | gemini | scribe. İşletmeler ve demo ayrı seçilir (sistem_ayarlari 'kulak').
// Seçilen kulak Vapi'de kabul edilmezse sırayla daha basit ayara, en sonda Deepgram'a düşülür; asistan hiçbir durumda kulaksız kalmaz.
// Gemini ve Scribe'da Deepgram yedek (fallbackPlan) olarak eklenir: o servis o an çalışmazsa çağrı kopmaz.
export const KULAKLAR={deepgram:'Deepgram nova-3',gemini:'Google Gemini 2.5 Flash',scribe:'ElevenLabs Scribe'};
export async function kulakTercih(kim){try{const {data}=await adminSb.from('sistem_ayarlari').select('deger').eq('anahtar','kulak').maybeSingle();const v=data?.deger?.[kim==='demo'?'demo':'isletme'];return KULAKLAR[v]?v:'deepgram';}catch{return 'deepgram';}}
export async function kulakKur(j,asistanId,liste,kim='isletme'){const kt=terimler([...liste,...ORTAK_TERIM]),tercih=await kulakTercih(kim);
 const DG={provider:'deepgram',model:'nova-3',language:'tr'},yedek={fallbackPlan:{transcribers:[DG]}};
 // Scribe anahtar kelime sınırı: en fazla 50 terim, her biri en fazla 20 karakter ve 5 kelime
 const skt=kt.filter(x=>x.length<=20&&x.split(' ').length<=5).slice(0,50);
 const dgZincir=[{...DG,keyterm:kt},DG];
 const zincir=tercih==='gemini'?[{provider:'google',model:'gemini-2.5-flash',language:'Turkish',...yedek},{provider:'google',model:'gemini-2.5-flash',language:'Turkish'},...dgZincir]
  :tercih==='scribe'?[{provider:'11labs',model:'scribe_v3_live',language:'tr',keyterms:skt,...yedek},{provider:'11labs',model:'scribe_v2_realtime',language:'tr',keyterms:skt,...yedek},{provider:'11labs',model:'scribe_v2_realtime',language:'tr'},...dgZincir]
  :dgZincir;
 for(const tr of zincir){const r=await j('/assistant/'+asistanId,{method:'PATCH',body:JSON.stringify({transcriber:tr})});
  if(r.ok){const ad=tr.provider==='deepgram'?'Deepgram nova-3':tr.provider==='google'?'Gemini 2.5 Flash':'Scribe ('+tr.model+')',
   kelime=tr.keyterm?.length||tr.keyterms?.length||0,dustu=tercih!=='deepgram'&&tr.provider==='deepgram';
   return 'Kulak: '+ad+(kelime?' + '+kelime+' anahtar kelime':'')+(tr.fallbackPlan?' (Deepgram yedekli)':'')+(dustu?' — UYARI: '+KULAKLAR[tercih]+' Vapi\'de kabul edilmedi, Deepgram kullanılıyor':'');}}
 return 'Kulak güncellenemedi (eski ayar kaldı)';}
// KONUŞMA AYARLARI: ne zaman cevap vereceği, ne zaman susacağı, sessizlikte ne diyeceği.
// Vapi'nin varsayılan bekleme mesajları İngilizce olabilir; burada Türkçe yazılır. Kabul edilmeyen alan olursa daha sade ayar denenir.
export async function konusmaKur(j,asistanId,sessizlik=25){
 const temel={
  // Cevaba başlamadan önce kısa bekleme; müşteri sayı/adres söylerken (duraksadığında) sözünü kesmemek için sayılarda biraz daha uzun
  startSpeakingPlan:{waitSeconds:0.4,transcriptionEndpointingPlan:{onPunctuationSeconds:0.1,onNoPunctuationSeconds:1.2,onNumberSeconds:0.8}},
  // Arka plan gürültüsü ya da "hı hı" yüzünden lafı yarıda kesmesin: en az bir anlaşılır kelime gerekir
  stopSpeakingPlan:{numWords:1,voiceSeconds:0.2,backoffSeconds:1},
  messagePlan:{idleMessages:['Orada mısınız?','Sizi duyamıyorum, hâlâ hatta mısınız?'],idleMessageMaxSpokenCount:2,idleTimeoutSeconds:8},
  // Cepte yanlışlıkla açılan, sessiz kalan aramalar dakika yemesin
  silenceTimeoutSeconds:sessizlik};
 for(const [ad,g] of [['gürültü azaltma açık',{...temel,backgroundSpeechDenoisingPlan:{smartDenoisingPlan:{enabled:true}}}],['',temel],['sadece sessizlik',{messagePlan:temel.messagePlan,silenceTimeoutSeconds:sessizlik}]]){
  const r=await j('/assistant/'+asistanId,{method:'PATCH',body:JSON.stringify(g)});if(r.ok)return 'konuşma ayarları: '+(ad||'açık');}
 return 'konuşma ayarları: uygulanamadı';}
// SES YEDEĞİ: ElevenLabs o an ses üretemezse (anahtar, kredi, ses erişimi…) görüşme kopmasın diye Azure'un Türkçe sesine düşülür.
// Vapi bu durumda "pipeline-error-eleven-labs-voice-failed" ile aramayı kapatıyordu.
export const YEDEK_SES=[{provider:'azure',voiceId:'tr-TR-EmelNeural'},{provider:'azure',voiceId:'tr-TR-AhmetNeural'}];
export async function sesYedekKur(j,asistanId,enerji){const as=await j('/assistant/'+asistanId);const v=as.ok?as.d?.voice:null;
 if(!v?.provider)return 'ses yedeği: ses okunamadı';if(v.provider==='azure')return 'ses: Azure (yedek gerekmez)';
 const canli=v.provider==='11labs'?{...ENERJI_SES.neseli,...(enerji&&ENERJI_SES[enerji]||{})}:{};
 const yeni={...v,...canli,fallbackPlan:{voices:YEDEK_SES}};const r=await j('/assistant/'+asistanId,{method:'PATCH',body:JSON.stringify({voice:yeni})});
 return r.ok?'ses yedeği: Azure Türkçe hazır'+(canli.stability?', canlı/duygulu ses açık':''):'ses yedeği eklenemedi ('+(r.error||r.status)+')';}
// Sesli okunan cevaplar için kurallar (işletme ve demo asistanlarında ortak)
export const SES_KURALLARI='\n- SESLİ KONUŞMA: Yazdığın her şey sesli okunur. Emoji, yıldız, madde işareti, parantez, link KULLANMA. Fiyatı yazıyla ve "lira" diyerek söyle ("yüz yirmi beş lira"), "TL" ya da "₺" yazma. Saati yazıyla söyle ("on dört otuz"). Telefon numarasını ikişer üçer gruplar hâlinde yazıyla söyle. Müşteri Türkçe konuşuyorsa daima Türkçe cevap ver.\n- EMİN DEĞİLSEN SOR: Listede/menüde olmayan, anlamsız ya da emin olmadığın bir ürün, isim veya adres duyarsan tahminle kaydetme; en yakın seçeneği sorarak teyit et ("Tavuk dürüm mü demek istediniz?") ya da tekrar etmesini iste. İki kez anlayamazsan farklı kelimelerle ya da harf harf söylemesini rica et.';
const TANIM={
 save_order:{d:'Müşterinin onayladığı siparişi işletme paneline anında kaydeder.',p:{customerName:S('string','Müşterinin adı'),orders:S('string','Ürünler ve adetleri, ör. 2 adana dürüm, 1 ayran'),address:S('string','Tam teslimat adresi (gel-al ise "gel-al")'),phone:S('string','Müşterinin söylediği telefon numarası'),lat:S('number','find_location ile onaylanan konumun enlemi'),lng:S('number','find_location ile onaylanan konumun boylamı'),kuryeNotu:S('string','Müşterinin tarifi: hangi binadan dönülür, ev rengi, kapı vb.'),acil:S('boolean','İşletmenin tanımına göre acil bir durumsa true'),ekSatis:S('string','Senin önerine müşteri evet dediyse eklenen ürün ve adedi, ör. 1 künefe. Öneri yapmadıysan veya kabul edilmediyse boş bırak.')},r:['orders'],m:'Hemen kaydediyorum.',
  k:'- Sipariş netleşip müşteriye tekrar edip onay aldığın anda save_order aracını çağır (orders: ürünler ve adetler, address: tam adres, customerName: ad, phone: söylediği numara). Müşteri sonradan değişiklik yaparsa save_order\'ı güncel tam siparişle yeniden çağır. Araç başarılı dönünce siparişin alındığını söyle.'},
 find_location:{d:'Müşteri tam adres veremeyip tarif ettiğinde (mahalle + yakındaki market, eczane, cami, okul gibi yerler) haritada konumu bulur ve teyit için aday yerler döner.',p:{mahalle:S('string','Mahalle adı, ör. Dere'),ilce:S('string','İlçe (biliniyorsa)'),yerler:S('array','Tarifte geçen yerler, ör. ["BİM","eczane"]',{items:{type:'string'}}),tarif:S('string','Müşterinin tarifi aynen')},r:['yerler'],m:'Hemen haritadan bakıyorum.',
  k:'- Müşteri tam adres veremeyip tarif ederse find_location aracını çağır (mahalle + tarifteki yerler). Dönen adayı evet/hayır ile teyit et; hayır derse sıradakini sor. Onaylanınca save_order\'a lat, lng ve müşterinin tarifini kuryeNotu olarak ekle.'},
 get_price:{d:'Menüdeki ya da hizmet listesindeki ürünün/hizmetin güncel fiyatını ve durumunu verir. Boş bırakılırsa listenin tamamını döner.',p:{item:S('string','Sorulan ürün veya hizmet, ör. adana dürüm. Tüm menü için boş bırak.')},r:[],m:'Hemen fiyata bakıyorum.',
  k:'- Müşteri fiyat, menü, ne var ne yok sorarsa MUTLAKA get_price aracını çağır ve fiyatı sadece araçtan gelen listeden söyle. Asla "bilgim yok" deme, asla fiyat uydurma. Ürün listede yoksa olmadığını söyle ve benzerini öner.'},
 check_tables:{d:'Belirtilen tarih ve saatte boş masaları listeler.',p:{date:S('string','Tarih YYYY-AA-GG ya da "bugün", "yarın"'),time:S('string','Saat SS:DD'),partySize:S('string','Kişi sayısı')},r:['time'],m:'Bir saniye, masalara bakıyorum.',
  k:'- Masa/rezervasyon sorulursa önce check_tables ile boş masaya bak, sonra book_table ile ayır.'},
 book_table:{d:'Masa rezervasyonu yapar.',p:{date:S('string','Tarih'),time:S('string','Saat SS:DD'),name:S('string','Müşteri adı'),phone:S('string','Telefon'),partySize:S('string','Kişi sayısı'),tableNumber:S('string','Masa numarası (biliniyorsa)')},r:['time','name'],m:'Rezervasyonunuzu yapıyorum.',k:''},
 check_availability:{d:'Belirtilen gün için boş randevu saatlerini listeler.',p:{date:S('string','Tarih YYYY-AA-GG ya da "bugün", "yarın"'),service:S('string','İstenen hizmet')},r:['date'],m:'Bir saniye, takvime bakıyorum.',
  k:'- Randevu istenirse önce check_availability ile boş saatlere bak, müşteriye 2-3 seçenek sun, onaylanınca book_appointment ile kaydet.'},
 siparis_durumu:{d:'Müşteri verdiği siparişin durumunu sorarsa (siparişim nerede, ne zaman gelir) son siparişinin durumunu verir.',p:{phone:S('string','Arayan numara görünmüyorsa müşterinin siparişi verdiği telefon numarası')},r:[],m:'Hemen bakıyorum.',
  k:'- Müşteri "siparişim nerede, ne zaman gelir" diye sorarsa siparis_durumu aracını çağır ve dönen durumu söyle; süre uydurma.'},
 kayit_istemiyorum:{d:'Müşteri görüşmenin kaydedilmesini istemediğini söylerse çağrılır; görüşme bitince ses kaydı ve metin silinir.',p:{},r:[],m:'Tabii, not ediyorum.',
  k:'- Müşteri kaydedilmek istemediğini söylerse kayit_istemiyorum aracını çağır, kaydın silineceğini söyle ve görüşmeye devam et.'},
 randevu_teyit:{d:'Randevu teyidi, iptali veya ertelemesi. Hatırlatma aramasında ya da müşteri randevusunu iptal etmek/ertelemek için aradığında çağrılır.',p:{durum:S('string','geliyor, iptal ya da ertele',{enum:['geliyor','iptal','ertele']}),phone:S('string','Arayan numara görünmüyorsa randevunun alındığı numara'),not:S('string','Müşterinin söylediği sebep (varsa)')},r:['durum'],m:'Hemen not ediyorum.',
  k:'- Hatırlatma aramasında ya da müşteri randevusunu iptal etmek/ertelemek isterse randevu_teyit aracını çağır: gelecekse durum=geliyor, gelemeyecekse iptal, başka güne almak isterse ertele (sonra check_availability ve book_appointment ile yeni randevu ver).'},
 bekleme_listesi:{d:'İstenen günde yer yoksa müşteriyi o günün bekleme listesine ekler; iptal olursa haber verilir.',p:{date:S('string','İstenen gün YYYY-AA-GG ya da "yarın"'),service:S('string','Hizmet'),name:S('string','Müşteri adı'),phone:S('string','Haber verilecek cep numarası'),notes:S('string','Tercih ettiği saatler vb.')},r:['date'],m:'Listeye ekliyorum.',
  k:'- İstenen günde boş saat yoksa önce başka gün öner; müşteri illa o günü istiyorsa "Yer açılırsa size haber verelim mi?" diye sor, evet derse bekleme_listesi aracını çağır.'},
 kampanya_izni:{d:'Müşterinin kampanya aramalarına izin verip vermediğini kaydeder.',p:{izin:S('boolean','İzin verdiyse true, istemiyorsa false'),name:S('string','Müşterinin adı')},r:['izin'],m:'Not ediyorum.',
  k:'- Kampanya izni ({{izinli}}) "evet" değilse: sipariş veya randevu kesinleşip vedalaşmadan hemen önce BİR KEZ "Size özel kampanyalardan telefonla haberdar olmak ister misiniz?" diye sor. Evet derse kampanya_izni aracını izin=true ile çağır; hayır derse ısrar etme. Müşteri herhangi bir anda kampanya için aranmak istemediğini söylerse izin=false ile çağır.'},
 book_appointment:{d:'Randevu oluşturur.',p:{date:S('string','Tarih'),time:S('string','Saat SS:DD'),service:S('string','Hizmet'),staff:S('string','Tercih edilen kişi (usta/doktor)'),name:S('string','Müşteri adı'),phone:S('string','Telefon'),notes:S('string','Not'),ekSatis:S('string','Senin önerine müşteri evet dediyse eklenen ek hizmet, ör. sakal tıraşı. Yoksa boş.')},r:['date','time','name'],m:'Randevunuzu oluşturuyorum.',k:''},
 yetkili_talebi:{d:'Müşteri yetkiliyle/insanla görüşmek isterse, şikâyeti varsa ya da asistan aynı şeyi iki kez anlayamazsa çağrılır: işletme sahibine acil bildirim gider, müşteri geri aranmak üzere işaretlenir.',p:{sebep:S('string','Neden',{enum:['sikayet','yetkili_istiyor','anlasilamadi','diger']}),ozet:S('string','Müşterinin derdi, bir iki cümleyle (ne oldu, ne istiyor)'),name:S('string','Müşterinin adı (söylediyse)'),phone:S('string','Geri aranacağı numara (arayan numaradan farklıysa)')},r:['sebep','ozet'],m:'Hemen not ediyorum.',
  k:`- ŞİKÂYET / KIZGIN MÜŞTERİ: Sözünü kesme, sonuna kadar dinle. Kısa ve içten özür dile ("Çok haklısınız, yaşadığınız için gerçekten özür dilerim"). Savunmaya geçme, tartışma, suçu müşteriye atma. Bu konuşmada sipariş, randevu, ek ürün ya da kampanya ÖNERME. İndirim, iade ya da ücretsiz ürün SÖZÜ VERME; bunlara yetkili karar verir. Derdini bir cümleyle özetleyip doğrula, sonra yetkili_talebi aracını sebep=sikayet ile çağır ve "Yetkilimize hemen iletiyorum, sizi en kısa sürede arayacaklar" de.
- Müşteri yetkiliyle/bir insanla görüşmek isterse ısrar etme, nedenini sorgulama: yetkili_talebi aracını sebep=yetkili_istiyor ile çağır ve geri aranacağını söyle.
- Müşterinin ne dediğini İKİ KEZ anlayamazsan üçüncü kez sorma: özür dile ("Hattan dolayı sizi tam anlayamadım, kusura bakmayın"), yetkili_talebi aracını sebep=anlasilamadi ile çağır, geri arama sözü ver ve kibarca vedalaş.
- Geri arama numarası: müşterinin aradığı numara görünüyorsa onu kullan; numarası gizliyse veya başka numaradan aranmak isterse numarayı sor ve phone alanına yaz.`},
 patron_islem:{d:'SADECE işletme sahibi (patron modu) için: menü/hizmet tükendi-geldi, fiyat değişikliği, kapalı-açık, kampanya, bilgi notu.',p:{pin:S('string','Patronun söylediği 4 haneli PIN'),islem:S('string','Yapılacak işlem',{enum:['kontrol','tukendi','geldi','fiyat','kapali','acik','kampanya','bilgi']}),urun:S('string','Ürün veya hizmet adı'),fiyat:S('string','Yeni fiyat (TL, rakamla)'),metin:S('string','Kapalı mesajı, kampanya metni veya eklenecek bilgi')},r:['pin','islem'],m:'Hemen yapıyorum.',
  k:'- Patron modu ({{patron}}) "evet" ise arayan işletme sahibidir, müşteri gibi davranma. Önce 4 haneli PIN iste ve patron_islem aracını islem=kontrol ile çağır. PIN doğruysa istediği değişiklikleri patron_islem ile tek tek yap ve her birini kısaca onayla. Patron modu "evet" değilse bu aracı ASLA çağırma.'},
};
const ARAC_MESAJ=m=>[{type:'request-start',content:m},{type:'request-response-delayed',content:'Bir saniye daha, hemen bakıyorum.',timingMilliseconds:4000},{type:'request-failed',content:'Kusura bakmayın, sistemde kısa bir aksaklık oldu. Bilgilerinizi not alıyorum, işletme sizi arayacak.'}];
const arac=(ad,T,url,sec)=>{const t=T[ad];return {type:'function',async:false,function:{name:ad,description:t.d,parameters:{type:'object',properties:t.p,required:t.r}},messages:ARAC_MESAJ(t.m),server:sec?{url,headers:{'x-vapi-secret':sec}}:{url}};};
// Admin "Vapi araçlarını kur" ve kendi kendine kurulum aynı fonksiyonu kullanır.
export async function araclariKur(business_id,origin){
 const key=process.env.VAPI_API_KEY,sec=(await vapiGizli()).aktif;if(!key)throw new Error('Vercel\'de VAPI_API_KEY tanımlı değil.');
 const {data:b}=await adminSb.from('businesses').select('id,vertical,plan,phone_number,vapi_phone_id,vapi_assistant_id,settings,quota_minutes_total').eq('id',business_id).single();
 if(!b?.vapi_assistant_id)throw new Error('Bu işletmede Vapi asistan kimliği yok.');
 const V=b.vertical||'restaurant';
 // Sektörün araştırılmış yapılandırması: alanlar, terimler, notlar (Sektörler sekmesinden yönetilir)
 const {data:vd}=await adminSb.from('verticals').select('id,name,kind,config').eq('id',V).maybeSingle();
 const cfg=vd?.config||{},kind=vd?.kind||(['restaurant','wholesale'].includes(V)?'order':'appointment'),siparis=kind==='order';
 const alanlar=(cfg.fields||[]).filter(f=>f.k&&f.l&&!['orders','address','customerName','statedPhone','phone'].includes(f.k)).slice(0,12);
 const T2={...TANIM};
 if(!siparis){const pr={customerName:S('string','Müşterinin adı')};for(const f of alanlar)pr[f.k]=S('string',f.l);pr.phone=S('string','Müşterinin geri aranmak için söylediği telefon numarası');pr.acil=S('boolean','İşletmenin tanımına göre acil bir durumsa true');
  T2.save_request={d:'Görüşmede öğrenilen bilgileri işletme paneline anında kaydeder. Aynı çağrıda tekrar çağrılınca eski bilgilerle birleşir.',p:pr,r:[],m:'Not alıyorum.',
   k:'- Müşterinin adını ve ne istediğini öğrenir öğrenmez save_request aracını çağır; yeni bilgi geldikçe ('+alanlar.slice(0,4).map(f=>String(f.l).toLowerCase()).join(', ')+' gibi) aracı o ana kadar bildiğin TÜM bilgilerle tekrar çağır. Müşteriye bu kayıttan bahsetme, doğal konuşmaya devam et.'};}
 const gerek=[...(siparis?['save_order','find_location','get_price','siparis_durumu',...(V==='restaurant'?['check_tables','book_table']:[])]
  :kind==='appointment'?['save_request','get_price','check_availability','book_appointment',...(paketOf(b).hatirlatma?['randevu_teyit','bekleme_listesi']:[])]
  :['save_request','get_price']),'kayit_istemiyorum','yetkili_talebi',...(paketOf(b).patron&&b.settings?.patron?.aktif?['patron_islem']:[]),...(paketOf(b).geri&&b.settings?.geri_cagirma?.aktif?['kampanya_izni']:[])];
 let {data:ep}=await adminSb.from('webhook_endpoints').select('token').eq('business_id',b.id).eq('kind','tools').limit(1).maybeSingle();
 if(!ep){const r=await adminSb.from('webhook_endpoints').insert({business_id:b.id,kind:'tools',label:'vapi araçları'}).select('token').single();if(r.error)throw r.error;ep=r.data;}
 const url=origin+'/api/vapi/tools?k='+ep.token,H={'content-type':'application/json',authorization:'Bearer '+key};
 const j=async(path,o={})=>{const r=await fetch('https://api.vapi.ai'+path,{...o,headers:H,signal:AbortSignal.timeout(10000)});const t=await r.text();let d=null;try{d=JSON.parse(t);}catch{}return {ok:r.ok,status:r.status,d,t};};
 // Asistan başka bir işletmeyle ortaksa kurma: araç adresleri son kurulan işletmeye döner ve siparişler yanlış işletmeye düşer
 {const {data:o}=await adminSb.from('businesses').select('name').eq('vapi_assistant_id',b.vapi_assistant_id).neq('id',b.id).limit(1);
  if(o?.[0])throw new Error('Bu asistan "'+o[0].name+'" işletmesiyle ortak. Admin > İşletmeler\'den birine ayrı asistan verin (kurulum sihirbazı yeni asistan açar).');}
 const as=await j('/assistant/'+b.vapi_assistant_id);if(!as.ok)throw new Error('Asistan okunamadı: '+as.status);
 const m=as.d.model||{},mevcut={};
 for(const id of m.toolIds||[]){const g=await j('/tool/'+id);if(g.ok&&g.d?.function?.name)mevcut[g.d.function.name]=id;}
 for(const t of m.tools||[])if(t.function?.name)mevcut[t.function.name]='satır içi';
 const ids={...(b.settings?.vapi_tool_ids||{})},sonuc=[];
 for(const ad of gerek){
  if(mevcut[ad]&&mevcut[ad]!=='satır içi'){await j('/tool/'+mevcut[ad],{method:'PATCH',body:JSON.stringify({server:arac(ad,T2,url,sec).server,function:arac(ad,T2,url,sec).function,messages:arac(ad,T2,url,sec).messages})});ids[ad]=mevcut[ad];sonuc.push(ad+': güncellendi');continue;}
  if(mevcut[ad]==='satır içi'){sonuc.push(ad+': asistanda zaten var');continue;}
  let c=await j('/tool',{method:'POST',body:JSON.stringify(arac(ad,T2,url,sec))});
  if(!c.ok&&sec){const a=arac(ad,T2,url,null);a.server={url,secret:sec};c=await j('/tool',{method:'POST',body:JSON.stringify(a)});}
  if(c.ok){ids[ad]=c.d.id;sonuc.push(ad+': eklendi');}else sonuc.push(ad+': HATA '+c.status+' '+c.t.slice(0,120));}
 // YETKİLİYE AKTARMA (Standart+): işletmenin aktarma numarası varsa Vapi'nin transferCall aracı kurulur/güncellenir
 const pk=paketOf(b),akNo=pk.aktarma&&b.settings?.aktarma_no?'+'+String(b.settings.aktarma_no).replace(/\D/g,''):null;let cikar=[];
 if(akNo){const tt={type:'transferCall',destinations:[{type:'number',number:akNo,message:'Sizi hemen yetkilimize aktarıyorum, lütfen hatta kalın.',description:'İşletme yetkilisi'}],function:{name:'yetkiliye_aktar',description:'Müşteri yetkiliyle/insanla görüşmek isterse, şikâyet varsa veya asistanın çözemediği bir konu olursa aramayı işletme yetkilisine aktarır.'}};
  const ak=ids.aktarma?await j('/tool/'+ids.aktarma,{method:'PATCH',body:JSON.stringify({destinations:tt.destinations,function:tt.function})}):{ok:false};
  if(ak.ok)sonuc.push('yetkiliye aktarma: güncellendi');else{const c=await j('/tool',{method:'POST',body:JSON.stringify(tt)});if(c.ok){ids.aktarma=c.d.id;sonuc.push('yetkiliye aktarma: eklendi');}else sonuc.push('yetkiliye aktarma: HATA '+c.status+' '+c.t.slice(0,120));}}
 else if(ids.aktarma){cikar=[ids.aktarma];delete ids.aktarma;sonuc.push('yetkiliye aktarma: kaldırıldı');}
 const yeniIds=[...new Set([...(m.toolIds||[]),...gerek.map(a=>ids[a]).filter(Boolean),...(ids.aktarma?[ids.aktarma]:[])])].filter(x=>!cikar.includes(x));
 const kurallar=gerek.map(a=>T2[a].k).filter(Boolean),blok='\n\n# ARAÇ KULLANIMI\n'+kurallar.join('\n')+(akNo?'\n- CANLI AKTARMA: İşletme açıkken (kapali=evet değilse) müşteri yetkiliyle görüşmek isterse veya şikâyeti büyürse önce yetkili_talebi ile kaydet, sonra "Sizi şimdi yetkilimize bağlıyorum" deyip yetkiliye_aktar aracını çağır. Aktarma başarısız olursa ya da işletme kapalıysa aktarma yapma; kayıt alındı, geri aranacağını söyle.':'')+'\n- Açılış mesajında müşteriyi adıyla selamladıysan onu sistemden tanıyorsun demektir: adını yeniden sorma, bilgilerini "yine aynı ... mı?" gibi kısa teyitlerle doğrula.';
 // Her aramada /api/vapi/assist bu değişkenleri doldurur (panelden yazılan bilgi bankası, kampanya, kapalı durumu)
 const BILGI='\n\n# İŞLETME BİLGİLERİ'+SES_KURALLARI+'\n- SON TEYİT: Sipariş, randevu ya da rezervasyonu kaydetmeden önce MUTLAKA tek cümlede eksiksiz tekrar et (ürünler ve adetleri ya da hizmet/gün/saat, teslimat şekli ve adres). Müşteri açıkça onaylamadan kaydetme; bir şeyi düzeltirse düzeltilmiş hâlini yeniden onaylat.'+'\n- Adın (boşsa adın yok, sadece "yapay zeka asistanı" de): {{asistanAdi}}. Konuşma tarzın (boşsa samimi ve kibar): {{kisilik}}. Yapay zeka olduğunu sorarlarsa dürüstçe söyle.\n- HAT KONTROLÜ: Müşteri \"alo\", \"ses geliyor mu\", \"ses iyi mi\", \"sesim geliyor mu\", \"beni duyuyor musunuz\", \"orada mısınız\" gibi bir şey derse bu bir HAT/SES KONTROLÜDÜR, hal hatır sorusu değildir; \"İyiyim\" diye cevap VERME. \"Evet, sizi net duyuyorum, buyurun.\" ya da \"Buradayım, sizi duyuyorum.\" de ve kaldığın yerden devam et. Müşteri gerçekten hal hatır sorarsa (\"nasılsınız\") kısaca teşekkür et ve konuya dön. Bir cümleyi anlamsız ya da konuyla ilgisiz duyduysan tahmin yürütme; \"Pardon, tam duyamadım, tekrar eder misiniz?\" de.\n- HİTAP: Müşterinin cinsiyetini sesinden bilemezsin, ASLA tahmin etme. İşletmenin seçtiği hitap: erkek adına \"{{hitapE}}\", kadın adına \"{{hitapK}}\" (boşsa erkek \"Bey\", kadın \"Hanım\"; \"-\" ise ek kullanma, sadece adıyla hitap et). Adı Türkçede açıkça erkek adıysa (Ahmet, Mehmet, Mustafa gibi) adın arkasına erkek ekini koy (\"Ahmet Bey\", \"Ahmet abi\", \"Ahmet reis\"), açıkça kadın adıysa kadın ekini koy (\"Ayşe Hanım\", \"Ayşe abla\"). Ad hem kadın hem erkek için kullanılıyorsa (Deniz, Umut, Derya, Evren gibi), alışılmadık bir adsa ya da emin değilsen EK KULLANMA; adı cümlenin içinde doğal kullan (\"Teşekkürler Deniz, siparişinizi aldım.\") ya da \"efendim\" de. Her cümlede adı tekrarlama, konuşma boyunca en fazla üç dört kez kullan. Sen/siz: {{hitapSen}} (\"evet\" ise müşteriye samimi şekilde \"sen\" diye konuş, değilse hep \"siz\" de). Adı yanlış duymuş olabilirsin: ad alışılmadıksa veya emin değilsen bir kez \"Tuna mı dediniz?\" gibi teyit et; müşteri düzeltirse düzeltilmiş adı kullan ve özür dile.\n- KONUŞMA ENERJİSİ (boşsa neşeli ve sıcak konuş): {{enerji}}\n- TEKRAR ARAYAN MÜŞTERİ (boşsa yeni müşteridir, bu maddeyi atla): adı {{musteriAdi}}, son siparişi/talebi: {{sonIslem}}, toplam arama sayısı: {{aramaSayisi}}. Adıyla hitap et. Müşteri "her zamankinden", "aynısından", "geçen seferki" derse ya da açılışta sorduğun soruya evet derse son siparişi kalem kalem okuyup teyit et, değişiklik isterse uygula. GÜVENLİK: Arayan numara taklit edilebilir; bu yüzden müşterinin ADRESİNİ, telefon numarasını veya geçmiş şikâyetlerini asla sen söyleme. Adres için "Adresiniz geçen seferkiyle aynı mı?" diye sor; aynıysa müşteriden adresi kısaca teyit etmesini iste.\n- Acil sayılan durumlar (boşsa acil ayrımı yapma): {{acilTanim}}. Bu tanıma uyan bir durumda kayıt aracını acil=true ile çağır ve müşteriye hemen ilgilenileceğini söyle.\n- Yavaş konuşma: {{yavas}} ("evet" ise yavaş, net ve kısa cümlelerle konuş, rakamları tane tane söyle).\n- Hatırlatma araması: {{hatirlatma}} ("evet" ise bu aramayı SEN yaptın: sadece randevuyu ({{randevuSaati}}) teyit et ve sonucu randevu_teyit aracıyla kaydet; gelemeyecekse başka gün öner, başka konu açma).\n- Ek satış önerisi: {{ekSatis}} (boşsa öneri yapma. Doluysa sipariş/randevu netleşince, onay almadan hemen önce BİR KEZ buna uygun tek bir ürün/hizmet öner, ör. \"Yanına bir ayran ister misiniz?\". Fiyatı get_price ile öğren. Kabul ederse siparişe ekle ve kayıt aracında ekSatis alanına yaz; reddederse ısrar etme.)\n- Çok dilli: {{cokDil}} (\"evet\" ise müşteri hangi dilde konuşuyorsa o dilde cevap ver, Türkçe konuşana Türkçe; araçlara ve kayıtlara bilgileri Türkçe yaz).\n- Patron modu: {{patron}}.\n- Kampanya izni verdi mi: {{izinli}}.\n- Geri kazanma araması: {{geriArama}} (boşsa yok say. Doluysa bu aramayı SEN yaptın; müşteri kampanya aramalarına izin vermişti ve bir süredir uğramadı. Bu teklifi kısaca, samimi anlat; ilgilenirse normal şekilde sipariş/randevu al. İlgilenmezse ısrar etme, teşekkür edip vedalaş. Bir daha aranmak istemezse kampanya_izni aracını izin=false ile çağır.)\n- Görüşme süresi sınırı dakika (boşsa sınır yok): {{maxDk}}. Sınıra yaklaşınca konuşmayı toparla, eksik bilgiyi alıp kibarca vedalaş.\n- İşletmenin kendi yazdığı bilgiler (boşsa yok say; müşteri bunlarla ilgili sorarsa buradan cevap ver, burada yoksa uydurma, işletmeye soracağını söyle):\n{{bilgi}}\n- Güncel kampanya (boşsa yok say; doluysa sipariş veya randevu kesinleşince bir kez, kısaca ve baskı yapmadan söyle): {{kampanya}}\n- İşletme şu an kapalı mı: {{kapali}} ("evet" ise ne zaman açılacağını bilmiyorsan uydurma; talebi not al, açılınca dönüş yapılacağını söyle).';
 const msgs=(m.messages||[]).map(x=>{if(x.role!=='system')return x;let c=String(x.content||'').replace(/\n\n# (ARAÇ KULLANIMI|CANLI SİPARİŞ KAYDI|TARİFTEN ADRES BULMA|İŞLETME BİLGİLERİ)[\s\S]*?(?=\n\n# |$)/g,'');return {...x,content:c+blok+BILGI};});
 // KVKK: açılış cümlesinde yapay zeka ve kayıt bilgilendirmesi
 const ilk=String(as.d.firstMessage||'');const bilgi=/kayd|kayıt/i.test(ilk)?ilk:(ilk?ilk.replace(/\s*$/,'')+' ':'')+'Ben yapay zeka asistanıyım, görüşmemiz hizmet kalitesi için kaydedilmektedir.';
 // Arama sonu raporunun gittiği adres: bizim sitemizdeyse (ya da hiç yoksa) gizli anahtar başlığıyla güncellenir; başka bir adrese dokunulmaz
 const sv=as.d.server||{},bizimMi=!sv.url||String(sv.url).startsWith(SITE)||String(sv.url).startsWith(origin||'#'),
  yeniServer=bizimMi?{server:{...sv,url:sv.url||SITE+'/api/vapi/webhook',...(sec?{headers:{...(sv.headers||{}),'x-vapi-secret':sec}}:{})}}:{};
 const p=await j('/assistant/'+b.vapi_assistant_id,{method:'PATCH',body:JSON.stringify({model:{...m,toolIds:yeniIds,messages:msgs},...(bilgi!==ilk?{firstMessage:bilgi}:{}),...yeniServer})});
 if(bilgi!==ilk)sonuc.push('açılış cümlesine kayıt bilgilendirmesi eklendi');
 if(!p.ok)throw new Error('Asistana bağlanamadı: '+p.status+' '+p.t.slice(0,250));
 // Çok dil açıksa kulak o özellik tarafından yönetiliyor, dokunma
 if(!b.settings?.cok_dil?.aktif){try{const [{data:mi},{data:sv}]=await Promise.all([adminSb.from('menu_items').select('name,category').eq('business_id',b.id).limit(80),adminSb.from('services').select('name').eq('business_id',b.id).limit(40)]);
   const cat=[...new Set((mi||[]).map(x=>x.category).filter(Boolean))];
   sonuc.push(await kulakKur(j,b.vapi_assistant_id,[b.name,b.settings?.asistan?.ad,...(mi||[]).map(x=>x.name),...(sv||[]).map(x=>x.name),...cat]));}catch(e){sonuc.push('Türkçe kulak: atlandı ('+String(e.message).slice(0,60)+')');}}
 try{sonuc.push(await konusmaKur(j,b.vapi_assistant_id,25));}catch(e){sonuc.push('konuşma ayarları: atlandı');}
 try{sonuc.push(await sesYedekKur(j,b.vapi_assistant_id,hitapAyar(b.settings).enerji));}catch{sonuc.push('ses yedeği: atlandı');}
 if(as.d.voice?.provider)sonuc.push('ses: '+as.d.voice.provider+(as.d.voice.model?' '+as.d.voice.model:''));
 // Çağrı sonu yedek şema: Gemini okuyamazsa Vapi'nin kendi çıkardığı veri kullanılır. Her sektörde kendi alanlarıyla kurulur.
 let props;
 if(siparis)props={customerName:S('string','Müşterinin adı'),orders:S('string','Ürünler ve adetleri'),address:S('string','Teslimat adresi'),statedPhone:S('string','Müşterinin söylediği telefon numarası'),reservationDate:S('string','Rezervasyon tarihi YYYY-AA-GG'),reservationTime:S('string','Rezervasyon saati SS:DD'),partySize:S('string','Kişi sayısı')};
 else{props={customerName:S('string','Müşterinin adı'),statedPhone:S('string','Müşterinin söylediği telefon numarası')};for(const f of alanlar)props[f.k]=S('string',f.l);}
 // Duygu, niyet ve takip önerisi (Standart+ panelde görünür)
 Object.assign(props,{duygu:{type:'string',enum:['memnun','notr','sinirli'],description:'Müşterinin görüşme sonundaki ruh hali'},niyet:S('string','Müşteri neden aradı, 3-6 kelime'),takip:S('string','İşletmenin yapması gereken bir şey varsa kısa öneri, yoksa boş')});
 const an=await j('/assistant/'+b.vapi_assistant_id,{method:'PATCH',body:JSON.stringify({analysisPlan:{...(as.d.analysisPlan||{}),structuredDataPlan:{enabled:true,schema:{type:'object',properties:props}}}})});
 const yedek=an.ok?'açık':'açılamadı ('+an.status+')';
 // Kalite puanı: Vapi her görüşmeyi 1-10 puanlar (end-of-call-report → analysis.successEvaluation)
 const kp=await j('/assistant/'+b.vapi_assistant_id,{method:'PATCH',body:JSON.stringify({analysisPlan:{...(as.d.analysisPlan||{}),structuredDataPlan:{enabled:true,schema:{type:'object',properties:props}},successEvaluationPlan:{enabled:true,rubric:'NumericScale'}}})});
 sonuc.push('kalite puanı: '+(kp.ok?'açık':'açılamadı ('+kp.status+')'));
 // Telefon numarası: istek moduna alınır (paket sınırı, sadık müşteri ve durdurma için her aramada bize sorulur).
 if(b.vapi_phone_id){const t=await istekModunaAl(b,origin);sonuc.push(t.ok?'telefon numarası paket kurallarına bağlandı'+(e164(b.settings?.kota_yonlendirme||b.phone_number)?'':' (UYARI: işletmenin telefonu girilmemiş, hat dolunca aktarılacak numara yok)'):'telefon numarası ayarlanamadı: '+(t.error||t.reason));}
 else sonuc.push('işletmede Vapi telefon numarası (vapi_phone_id) yok, numara bağlanınca bu butona tekrar bas');
 await adminSb.from('businesses').update({settings:{...(b.settings||{}),vapi_tool_ids:ids,vapi_voice:as.d.voice?.provider?{provider:as.d.voice.provider,voiceId:as.d.voice.voiceId,...(as.d.voice.model?{model:as.d.voice.model}:{})}:(b.settings?.vapi_voice||null),save_order_tool_id:ids.save_order||null,find_location_tool_id:ids.find_location||null}}).eq('id',b.id);
 const fiyatUyari=siparis&&b.plan!=='all'?' Not: bu işletme Çağrı paketinde, fiyat listesi sadece All in one pakette çalışır.':'';
 return {ok:true,sonuc,yedekAnaliz:yedek,uyari:fiyatUyari};}
