// Dinlio Kumanda: admin'in telefonundaki gizli uygulama (ana ekrana eklenir). Arama motorlarına kapalı.
export const metadata={title:'Kumanda',manifest:'/kumanda.webmanifest',robots:{index:false,follow:false},appleWebApp:{capable:true,title:'Kumanda',statusBarStyle:'black-translucent'}};
export const viewport={themeColor:'#07090f',width:'device-width',initialScale:1,viewportFit:'cover'};
export default function L({children}){return children;}
