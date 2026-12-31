// אימות תו-מול-תו של טקסט קריאת התורה מול ספריא (endpoint v2, מסלול קוד נפרד)
const fs=require('fs'), https=require('https'), path=require('path');
global.window={}; require('/workspace/sidduron/js/torah-readings.js');
const T=global.window.TORAH_READINGS;
const CACHE='/tmp/verify-cache.json';
let cache={}; try{cache=JSON.parse(fs.readFileSync(CACHE,'utf8'));}catch(e){}
const started=Date.now(), BUDGET=95000;
function get(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':'sidduron-verify/1.0'}},(r)=>{const ch=[];r.on('data',c=>ch.push(Buffer.from(c)));r.on('end',()=>{const b=Buffer.concat(ch).toString('utf8');if(/\uFFFD/.test(b)){rej(new Error('FFFD in response'));return;}try{res(JSON.parse(b));}catch(e){rej(e);}});}).on('error',rej);});}
const norm=s=>String(s).replace(/\{פ\}|\{ס\}/g,'').replace(/[\u00a0\u200b]/g,' ').replace(/\s+/g,' ').trim();
function flat(x,out=[]){ if(Array.isArray(x)) x.forEach(y=>flat(y,out)); else if(typeof x==='string') out.push(x); return out; }
(async()=>{
  const names=Object.keys(T.parshiot); let checked=0, mismatch=0, pending=0; const bad=[];
  for(const name of names){
    for(const al of T.parshiot[name].aliyot){
      const ref=al.ref;
      if(!cache[ref]){
        if(Date.now()-started>BUDGET){ pending++; continue; }
        const url='https://www.sefaria.org/api/texts/'+encodeURIComponent(ref.replace(/ /g,'.').replace(':','.').replace(/-/g,'-'))+'?context=0';
        try{ const d=await get(url); cache[ref]=flat(d.he||[]); fs.writeFileSync(CACHE,JSON.stringify(cache)); }
        catch(e){ bad.push(ref+' fetch:'+e.message); pending++; continue; }
      }
      const src=cache[ref];
      if(!src||src.length!==al.verses.length){ bad.push(ref+' length '+ (src?src.length:'null') +' vs '+al.verses.length); mismatch++; continue; }
      for(let i=0;i<src.length;i++){
        if(norm(src[i])!==norm(al.verses[i])){ bad.push(ref+' verse '+(i+1)); mismatch++; break; }
      }
      checked++;
    }
  }
  fs.writeFileSync(CACHE,JSON.stringify(cache));
  console.log(JSON.stringify({checked,pending,mismatch,samples:bad.slice(0,5)}));
})();
