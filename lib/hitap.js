// HİTAP ve ENERJİ: işletme müşteriye nasıl hitap edileceğini (Ahmet Bey / Ahmet abi / Ahmet reis / kendi yazdığı) ve
// asistanın ne kadar neşeli konuşacağını seçer. Varsayılan: Bey/Hanım, "siz", neşeli.
export const HITAP_HAZIR={
 resmi:{ad:'Ahmet Bey / Ayşe Hanım',erkek:'Bey',kadin:'Hanım',sen:false},
 abi:{ad:'Ahmet abi / Ayşe abla',erkek:'abi',kadin:'abla',sen:false},
 reis:{ad:'Ahmet reis / Ayşe Hanım',erkek:'reis',kadin:'Hanım',sen:true},
 hocam:{ad:'Ahmet hocam / Ayşe hocam',erkek:'hocam',kadin:'hocam',sen:false},
 sade:{ad:'Sadece adıyla (Ahmet / Ayşe)',erkek:'',kadin:'',sen:false}};
export const ENERJI={
 neseli:'NEŞELİ ve ENERJİK konuş: güler yüzlü, heyecanlı, içten bir esnaf gibi. Selamlarda ve onaylarda ünlem kullan ("Hoş geldiniz!", "Harika seçim!", "Hemen hazırlıyoruz!"). Müşterinin siparişine sevinç göster ama abartma, her cümlede değil; müşteri şikâyet ediyor ya da üzgünse neşeyi bırak, sakin ve anlayışlı ol.',
 normal:'Sıcak ve güler yüzlü konuş, ölçülü bir enerjiyle. Ara sıra ünlem kullanabilirsin.',
 sakin:'Sakin, yumuşak ve güven veren bir tonla konuş; ünlem kullanma, acele ettirme.'};
// ElevenLabs'te düşük "stability" = daha duygulu, daha canlı ses. Flash modelinde gecikme eklemez.
export const ENERJI_SES={neseli:{stability:0.32,similarityBoost:0.8,useSpeakerBoost:true},normal:{stability:0.45,similarityBoost:0.8,useSpeakerBoost:true},sakin:{stability:0.65,similarityBoost:0.8,useSpeakerBoost:true}};
const ek=s=>String(s||'').replace(/[{}%<>"\n\r]/g,'').trim().slice(0,15);
export function hitapAyar(st){const h=st?.hitap||{};const hz=HITAP_HAZIR[h.tur]||null;
 return {tur:h.tur&&(hz||h.tur==='ozel')?h.tur:'resmi',erkek:hz?hz.erkek:h.tur==='ozel'?ek(h.erkek):'Bey',kadin:hz?hz.kadin:h.tur==='ozel'?ek(h.kadin):'Hanım',
  sen:hz?hz.sen:!!h.sen,enerji:ENERJI[h.enerji]?h.enerji:'neseli'};}
// Kod tarafında (açılış cümlesi) sadece açıkça erkek/kadın olan yaygın adlara ek konur; emin olunamayan adda sadece ad söylenir.
const E=new Set('ahmet mehmet mustafa ali hüseyin hasan ibrahim ismail osman yusuf murat ömer ramazan halil süleyman abdullah mahmut recep salih fatih kadir emre hakan serkan burak oğuz kemal orhan erkan erdem gökhan volkan sinan tolga onur yasin enes furkan berk kerem emir yiğit mert can cem efe arda baran kaan tuncay levent cengiz bülent selim sedat şükrü veli bayram adem yunus metin kenan tamer ercan cihan barış uğur ferhat taner turgut halit nihat necati fikret faruk tarık zafer ilker ilhan ertan hamza bilal muhammed eyüp yakup davut idris rıza şahin tayfun koray alper ozan serdar egemen doğan alp hüsnü irfan hilmi ercüment gürkan'.split(' '));
const K=new Set('ayşe fatma emine hatice zeynep elif merve büşra esra özlem sevgi hülya gül gülsüm sultan şerife hacer meryem yasemin melek dilek derya aslı ebru tuğba kübra seda selin ceren gizem pınar didem burcu nur nurcan sibel songül filiz serpil nermin sevim leyla esma rabia sümeyye betül hande irem ece damla buse cansu melis aleyna azra zehra ilknur gülay hanife havva nazlı nesrin şule tülay yeliz canan arzu bahar ayten aysel ayla birsen dilara elçin gamze hilal ipek kader lale mine neslihan nilay öznur reyhan saadet şeyma tuba zeliha'.split(' '));
export function cinsiyet(ad){const a=String(ad||'').trim().split(/\s+/)[0].toLocaleLowerCase('tr');return E.has(a)?'e':K.has(a)?'k':'';}
export function hitapAd(ad,h){const ilk=String(ad||'').trim().split(/\s+/)[0];if(!ilk)return '';const c=cinsiyet(ilk),s=c==='e'?h.erkek:c==='k'?h.kadin:'';
 const buyuk=ilk[0].toLocaleUpperCase('tr')+ilk.slice(1);return s?buyuk+' '+s:buyuk;}
// Asistan değişkenleri (prompttaki {{hitapE}} {{hitapK}} {{hitapSen}} {{enerji}})
export const hitapDegisken=h=>({hitapE:h.erkek||'-',hitapK:h.kadin||'-',hitapSen:h.sen?'evet':'',enerji:ENERJI[h.enerji]});
