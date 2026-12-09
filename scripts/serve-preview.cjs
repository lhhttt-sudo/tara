const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { isIPv4 } = require('node:net');
const { resolve } = require('node:path');

const host = process.argv[2] || '127.0.0.1';
const port = Number(process.argv[3] || 49637);
const privateFile = process.argv[4];
if (!isIPv4(host) || !/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)) {
  throw Error('Choose the exact address of a loopback or private LAN interface');
}
if (!Number.isInteger(port) || port<1024 || port>65535)throw Error('Choose a port between 1024 and 65535');
if(privateFile&&host.startsWith('127.'))throw Error('The full-material network test uses a private interface, not loopback');
const html=readFileSync(privateFile?resolve(privateFile):resolve(__dirname,'../dist/index.html'));
if(privateFile&&!html.includes(Buffer.from('const LOCAL_MATERIALS = {')))throw Error('Expected a full-material candidate');
const sha=createHash('sha256').update(html).digest('hex');
createServer((request,response)=>{
  if(privateFile&&request.socket.remoteAddress!==host){
    response.writeHead(403).end('This preview accepts this Mac only.');
    return;
  }
  const path=request.url.split('?')[0];
  if (!['GET','HEAD'].includes(request.method) || !['/','/index.html'].includes(path)) {
    response.writeHead(404).end();
    return;
  }
  console.log(request.method,path,request.socket.remoteAddress);
  response.writeHead(200,{
    'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,'Cache-Control':'no-store'
  }).end(request.method==='GET'?html:undefined);
}).listen(port,host,()=>console.log('Tara preview http://'+host+':'+port+'/ · '+(privateFile?'this Mac only · ':'')+'SHA-256 '+sha));
