const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TARA_PLAYWRIGHT || 'playwright');
const manifest = require('./materials.json');
const release = require('./release-artwork.json');
const published = require('./user-sticker-sources.json');
const scenes = require('./scenes.json');
const catalog = require('./skill-catalog.json');

const fixture = {
  from:'小林',
  to:'小周',
  wish:'愿你走过的每一条夜路都有灯，转过每一处街角都能闻到面包香。要是今天忙到忘了抬头，记得先吃饭、再看月亮。明年的周五，我们还去那家店，慢慢把没讲完的事，一件件讲完。',
  egg:''
};

async function exercise(page,test) {
  return page.evaluate(async ({item,skill,text,pair,prop,keep,fixture})=>{
    const check=(pass,message)=>{if(!pass)throw Error(message);};
    const painted=[];
    const images=[];
    const fill=CanvasRenderingContext2D.prototype.fillText;
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(image instanceof HTMLImageElement)images.push(image.src);
      return draw.call(this,image,...args);
    };
    CanvasRenderingContext2D.prototype.fillText=function(line,...args){
      painted.push(line);
      return fill.call(this,line,...args);
    };
    async function poster(selector,button){
      const image=document.querySelector(selector);
      if(!image.getAttribute('src')){
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Poster did not load')),3500);
          image.addEventListener('load',()=>{clearTimeout(timer);resolve();},{once:true});
        });
      }
      await image.decode();
      check(image.naturalWidth===1080 && image.src.startsWith('data:image/png;base64,'),'Invalid PNG');
      check(!document.querySelector(button).disabled,'Save option remained disabled');
      const withoutWhitespace=value=>value.replace(/\s/g,'');
      check(withoutWhitespace(painted.join('')).includes(withoutWhitespace(text)),'Canvas omitted or altered the action');
      check(!painted.some(line=>/^[、。，．：；？！）》」』】]/u.test(line)),'Closing punctuation at the start of a line');
      check(!prop||images.includes(RELEASE_ARTWORK.props[prop]),'Canvas omitted the paired prop');
      return image.src;
    }
    function linkData(data){
      const url=document.querySelector('#share-link')?.value;
      if(!url)return validate(decode(encode(data)));
      const hash=new URL(url).hash;
      return validate(decode(hash.slice(hash.indexOf('=')+1)));
    }
    function checkPicture(selector,thumbnail=false){
      const image=document.querySelector(selector);
      const artwork=findSticker(item);
      const expected=thumbnail&&artwork?.thumb||artwork?.src||'';
      check((image?.getAttribute('src')||'')===expected,'Rendered picture differs from the selected asset');
    }
    function checkProp(selector){
      const image=document.querySelector(selector+' .scene-prop img');
      check((image?.getAttribute('src')||'')===(prop?RELEASE_ARTWORK.props[prop]:''),'Wrong prop on '+selector);
    }
    try{
      draft={...fixture,skill,pair,sticker:item};
      composeArtwork=null;
      renderCompose();
      check(document.querySelector('#selected-action').textContent===text,'Compose wording is incorrect');
      checkPicture('#compose-polaroid img',true);
      document.querySelector('#generate').click();
      const createPoster=document.querySelector('#prepare-gift-poster');
      if(createPoster)createPoster.click();
      else{
        document.querySelector('#tap-open-env').click();
        document.querySelector('#share-previewed').click();
      }
      const giftPng=await poster('#gift-poster','#save-poster');
      const outbound=linkData(gift);
      check(outbound.skill===skill && outbound.sticker===item && (outbound.pair||'')===pair,'Gift link changed the selection');

      receiveGift(outbound);
      check(getComputedStyle(document.querySelector('#guest-card h1')).visibility==='hidden','Action was visible on the sealed screen');
      document.querySelector('#tap-open-env').click();
      check(document.querySelector('#guest-card .letter-invitation').textContent===text,'Received action changed');
      check(document.querySelector('#guest-card .gift-blessing').textContent===fixture.wish,'Received blessing changed');
      checkPicture('#guest-card img');
      checkProp('#guest-card');
      check(document.documentElement.scrollWidth===innerWidth,'Horizontal overflow');
      document.querySelector('[data-reply-mode=skill]').click();
      replySticker=item;
      replySkill=skill;
      replyPair=pair;
      showStickerChoice('reply');
      check(document.querySelector('[data-reply-skill][aria-pressed=true] strong').textContent===text,'Reply preview changed the action');
      checkPicture('#reply-polaroid img',true);
      painted.length=0;
      images.length=0;
      document.querySelector('#reply-submit').click();
      document.querySelector('#prepare-receipt-poster').click();
      const replyPng=await poster('#receipt-poster','#save-receipt');
      const returned=linkData(receipt);
      check(returned.mode==='skill' && returned.skill===skill && returned.sticker===item && (returned.pair||'')===pair,'Reply link changed the selection');
      return keep?{giftPng,replyPng}:null;
    }finally{
      CanvasRenderingContext2D.prototype.fillText=fill;
      CanvasRenderingContext2D.prototype.drawImage=draw;
    }
  }, {...test,fixture});
}

async function run() {
  const [html, output] = process.argv.slice(2);
  if(!html||!output)throw Error('Usage: node scripts/check-matrix.cjs BUILD_HTML OUTPUT_DIR');
  await fs.mkdir(output,{recursive:true});
  const site=/^https?:\/\//.test(html)?new URL(html).href:pathToFileURL(path.resolve(html)).href;
  const browser=await chromium.launch({channel:'chrome'});
  const failures=[];
  const rows=[];
  async function tab(width){
    const context=await browser.newContext({viewport:{width,height:width===320?568:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.on('pageerror',error=>failures.push(error.message));
    page.on('request',request=>{
      if(!/^(file|data|blob):/.test(request.url())&&new URL(request.url()).origin!==new URL(site).origin)failures.push('External request: '+request.url());
    });
    await page.goto(site);
    return page;
  }
  try{
    const pages=await Promise.all([tab(390),tab(320),tab(390),tab(320)]);
    const skills=await pages[0].evaluate(()=>SKILLS.map(({id,action})=>({id,action})));
    const legacy=await pages[0].evaluate(()=>LEGACY_SKILLS.map(({id,action})=>({id,action})));
    const stickers=await pages[0].evaluate(()=>STICKERS.map(({id})=>id));
    const inventory=[...manifest.teamFolder.filter(item=>item.role==='sticker'), ...manifest.addOns,...release.stickers];
    const hasPrivateMaterials=stickers.includes('cat');
    const expected=stickers.length?[...release.stickers,...published]:[];
    if(hasPrivateMaterials)expected.push(...inventory);
    assert.deepEqual(stickers,[...new Set(expected.map(item=>item.id))]);
    assert.deepEqual(skills,catalog.map(({id,action})=>({id,action})));
    const items=['',...stickers];
    const tests=items.flatMap(item=>{
      const entry=inventory.find(row=>row.id===item);
      const best=skills.find(({id})=>entry?.pairs[id]||scenes[item+'/'+id])?.id||skills[0].id;
      const legacyScenes=process.env.TARA_LEGACY_SCENES=== '1'?legacy.filter(({id})=>scenes[item+'/'+id]):[];
      return [...skills,...legacyScenes].map(({id,action})=>{
        const related=id==='tara-knowledge'?'idea':id==='tara-small-talk'?'hello':'';
        const custom=entry?.pairs[related]||entry?.pairs[id];
        const keep=Boolean(process.env.TARA_KEEP_ALL)||id===best||
          ['cat/tara-first-internship','weather/tara-balcony','weather/tara-campus-dating'].includes(item+'/'+id);
        const configured=scenes[item+'/'+id]||scenes[item+'/'+related];
        const pair=custom||configured?item+'/'+id:'';
        const prop=stickers.length?configured?.prop||'':'';
        return {item,skill:id,text:custom||action,pair,prop,edited:Boolean(custom),source:entry?.source||entry?.file||published.find(row=>row.id===item)?.file||'',keep};
      });
    });
    let cursor=0;
    await Promise.all(pages.map(async page=>{
      while(cursor<tests.length){
        const test=tests[cursor++];
        try {
          const actual=await exercise(page,test);
          const slug=(test.item||'no-image')+'-'+test.skill;
          if(actual)for(const [prefix,data] of Object.entries(actual)){
            await fs.writeFile(path.join(output,slug+'-'+prefix+'.png'),Buffer.from(data.split(',')[1],'base64'));
          }
          rows.push({...test,width:page.viewportSize().width,pass:true});
          if(rows.length%72===0)console.log('Verified',rows.length,'of',tests.length);
        }catch(error){throw Error((test.item||'no-image')+'/'+test.skill+' '+error.message);}
      }
    }));
    assert.deepEqual(failures,[]);
    assert.equal(rows.length,tests.length);
    const all=[...skills,...legacy];
    rows.sort((a,b)=>items.indexOf(a.item)-items.indexOf(b.item)||all.findIndex(s=>s.id===a.skill)-all.findIndex(s=>s.id===b.skill));
    const quote=value=>'"'+String(value).replace(/"/g,'""')+'"';
    const header=['sticker','source_file','skill','copy_key','copy_source','action','prop','viewport','compose','read','gift_png','reply_png'];
    const csv=[header.join(','),...rows.map(test=>[test.item||'no-image',test.source,test.skill,test.pair||'skill/'+test.skill,
      test.edited?'编辑配对':'Skill 原句',test.text,test.prop,test.width,'PASS','PASS','PASS','PASS'].map(quote).join(','))];
    await fs.writeFile(path.join(output,'matrix.csv'),csv.join('\n')+'\n');
    console.log('Verified',rows.length,'gift and Skill reply combinations;',rows.filter(test=>test.edited).length,'authored pair texts');
  }finally{await browser.close();}
}

run().catch(error=>{console.error(error);process.exitCode=1;});
