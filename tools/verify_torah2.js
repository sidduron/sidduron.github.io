const fs=require('fs'), https=require('https');
global.window={}; require('/workspace/sidduron/js/torah-readings.js');
const T=global.window.TORAH_READINGS;
const CACHE='/tmp/verify2-cache.json';
let cache={}; try{cache=JSON.parse(fs.readFileSync(CACHE,'utf8'));}catch(e){}
const started=Date.now(), BUDGET=95000;
function get(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':'sidduron-verify/1.0'}},(r)=>{const ch=[];r.on('data',c=>ch.push(Buffer.from(c)));r.on('end',()=>{const b=Buffer.concat(ch).toString('utf8');if(/\uFFFD/.test(b)){rej(new Error('FFFD'));return;}try{res(JSON.parse(b));}catch(e){rej(e);}});}).on('error',rej);});}
const clean=v=>String(v).replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&thinsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
function flat(x,out=[]){ if(Array.isArray(x)) x.forEach(y=>flat(y,out)); else if(typeof x==='string') out.push(clean(x)); return out; }
(async()=>{
  let checked=0,pending=0,mismatch=0; const bad=[];
  for(const name of Object.keys(T.parshiot)) for(const al of T.parshiot[name].aliyot){
    const ref=al.ref;
    if(!cache[ref]){
      if(Date.now()-started>BUDGET){pending++;continue;}
      try{ const d=await get('https://www.sefaria.org/api/v3/texts/'+encodeURIComponent(ref)+'?version=hebrew');
        const v=(d.versions||[]).find(x=>x.language==='he')||(d.versions||[])[0];
        cache[ref]=flat(v.text); fs.writeFileSync(CACHE,JSON.stringify(cache));
      }catch(e){ bad.push(ref+' fetch'); pending++; continue; }
    }
    const src=cache[ref];
    if(!src||src.length!==al.verses.length){ bad.push(ref+' len'); mismatch++; continue; }
    for(let i=0;i<src.length;i++){ if(src[i]!==al.verses[i]){ bad.push(ref+' v'+(i+1)+' :: '+JSON.stringify(src[i].slice(0,40))+' vs '+JSON.stringify(al.verses[i].slice(0,40))); mismatch++; break; } }
    checked++;
  }
  fs.writeFileSync(CACHE,JSON.stringify(cache));
  console.log(JSON.stringify({checked,pending,mismatch,samples:bad.slice(0,4)},null,1));
})();
