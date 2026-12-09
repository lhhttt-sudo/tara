// 无依赖构建：校验单 HTML 的内联 JS，再复制到 Sites 静态发布目录。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'materials.json'),'utf8'));
const release = require('./release-artwork.json');
const scenes = require('./scenes.json');
const skills = require('./skill-catalog.json');
const thumbs = require('./sticker-thumbnails.json');
const textOnly=process.argv.includes('--text-only');
const visuals=textOnly?[]:require('./skill-visuals.json');
if(!textOnly&&(visuals.length!==skills.length||visuals.some((v,i)=>v.skillId!==skills[i].id)))throw Error('Skill visual order mismatch');
const visualData=visuals.map(item=>{const bytes=fs.readFileSync(path.join(root,'assets/skill-cards',item.file));if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw Error('Skill artwork mismatch '+item.file);return {...item,src:'assets/skill-cards/'+item.file};});
const stickers=textOnly?[]:require('./user-stickers.json');
if(new Set(stickers.map(item=>item.id)).size!==stickers.length||
 stickers.some(item=>!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(item.src)))throw Error('Invalid published sticker catalog');
function withThumbnail(item){
  if(!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(thumbs[item.id]||''))throw Error('Missing thumbnail for '+item.id);
  return {...item,thumb:thumbs[item.id]};
}
const entries = [...manifest.teamFolder.filter(entry=>entry.role==='sticker'), ...manifest.addOns, ...release.stickers];
const pairs = Object.fromEntries(entries.flatMap(entry=>Object.entries(entry.pairs).map(
  ([skill, text])=>[entry.id+'/'+skill, text]
)));
const compatibleCopy={idea:'tara-knowledge',hello:'tara-small-talk'};
for(const entry of entries){
  for(const [legacy,formal] of Object.entries(compatibleCopy)){
    if(!entry.pairs[legacy])continue;
    const oldKey=entry.id+'/'+legacy,nextKey=entry.id+'/'+formal;
    pairs[nextKey]=entry.pairs[legacy];
    if(scenes[oldKey]&&!scenes[nextKey])scenes[nextKey]=scenes[oldKey];
  }
}
if (/data:image\/[^;]+;base64,[A-Za-z0-9+/]{32}/.test(source)) {
  throw new Error('Artwork must come through the build manifest');
}
function inline(file){
  const bytes=fs.readFileSync(path.join(root,'assets/original',file));
  if(createHash('sha256').update(bytes).digest('hex')!==release.sha256[file])throw Error('Unreviewed asset '+file);
  return 'data:image/webp;base64,'+bytes.toString('base64');
}
const artwork=textOnly?null:{
  stickers:release.stickers.map(({file,pairs,...item})=>withThumbnail({...item,src:inline(file)})),
  props:Object.fromEntries(Object.entries(release.props).map(([id,file])=>[id,inline(file)]))
};
let html=source;
for(const [name, data] of Object.entries({FORMAL_SKILLS:skills,ACTION_PAIRS:pairs,SCENES:scenes,RELEASE_ARTWORK:artwork,USER_STICKERS:stickers.map(withThumbnail),SKILL_VISUALS:visualData})){
  const marker='const '+name+' = null;';
  if(html.split(marker).length!==2)throw Error('Expected one '+name+' build marker');
  html=html.replace(marker,()=> 'const '+name+' = '+JSON.stringify(data).replace(/</g,'\\u003c')+';');
}
if(textOnly)html=html.replace('<title>Tara · 来信候选 04</title>','<title>Tara · 轻量来信 04</title>');
for (const [i, script] of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].entries()) {
  new vm.Script(script[1], { filename: `inline-${i}.js` });
}
const folder=path.join(root,textOnly?'outputs/text-only':'dist');
fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder,'index.html'),html);
if(!textOnly){const artFolder=path.join(folder,'assets/skill-cards');fs.mkdirSync(artFolder,{recursive:true});for(const item of visuals)fs.copyFileSync(path.join(root,'assets/skill-cards',item.file),path.join(artFolder,item.file));}
console.log('HTML and skill artwork written to '+folder);

