// Run on Windows after npm run build. Uses a temporary database and browser profile.
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const dir=mkdtempSync(join(tmpdir(),'dashgen-test-'));
const children=[];
function start(cmd,args,cwd){
 const child=spawn(cmd,args,{cwd,windowsHide:true,env:{...process.env,DG_TEST:join(dir,'test.db'),NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','ignore','pipe']});
 child.stderr.on('data',x=>{if(x.toString().includes("FATAL")||!cmd.includes("msedge"))console.error(x.toString().slice(0,500))});
 child.on('exit',code=>console.log(cmd,code));children.push(child);
}
async function wait(fn){
 for(let i=0;i<80;i++){let result=await fn().catch(()=>false);if(result)return result;await sleep(250)}
 throw Error('Timed out: '+fn);
}
let ws;
try{
 for(const port of [8000,3000,9337]){
 if(await fetch('http://127.0.0.1:'+port).then(()=>true).catch(()=>false))throw Error('Stop existing server on '+port+' before smoke test');
 }
 start(resolve('../.venv/Scripts/python.exe'),['-c',"import accounts,os;accounts.db_path=os.environ['DG_TEST'];import uvicorn;uvicorn.run('main:app',host='127.0.0.1',port=8000)"],'../backend');
 start(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1'],'.');
 await wait(()=>fetch('http://127.0.0.1:8000/public',{headers:{'X-DashGen':'1'}}).then(r=>r.ok));
 await wait(()=>fetch('http://127.0.0.1:3000').then(r=>r.ok));
 start('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--no-first-run','--disable-background-networking','--disable-gpu','--user-data-dir='+dir,'--remote-debugging-port=9337','http://127.0.0.1:3000'],'.');
 const target=await wait(()=>fetch('http://127.0.0.1:9337/json/list').then(r=>r.json()).then(a=>a.find(t=>t.url.startsWith('http://127.0.0.1:3000'))));
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise(r=>ws.onopen=r);
 let id=0,callbacks={};
 ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id)callbacks[m.id](m.result);if(m.method==='Runtime.exceptionThrown')console.log(m.params.exceptionDetails.exception?.description)};
 function send(method,params={}){return new Promise((r,reject)=>{const timeout=setTimeout(()=>reject(Error('Browser did not respond')),6000);callbacks[++id]=v=>{clearTimeout(timeout);r(v)};ws.send(JSON.stringify({id,method,params}))})}
 await send('Runtime.enable');
 async function evaluate(expression){return (await send('Runtime.evaluate',{expression,returnByValue:true})).result.value}
 async function click(label){
 console.log(label);
 try{await wait(()=>evaluate("(()=>{let b=[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith("+JSON.stringify(label)+"));if(b){b.click();return true}})()"))}
 catch(e){console.log(await evaluate('document.body.innerText.slice(0,500)'));throw e}
 await sleep(500)
 }
 await click('Get started');
 await evaluate("document.querySelector('[name=email]').value='test@example.net';document.querySelector('[name=password]').value='sample password here';document.querySelector('form').requestSubmit()");
 await click('Select template');
 await click('Preview');
 await click('Use demo');
 await wait(()=>evaluate("document.querySelector('.grid-stack .plot svg')!=null"));
 await click('Unlock export');
 await click('success');
 await wait(()=>evaluate("document.body.innerText.includes('Download XLSX')"));
 await click('Builder');
 await click('Apply & save');
 console.log(await evaluate('document.body.innerText.slice(0,320)'));
 console.log('Browser smoke test passed')
}finally{ws?.close();for(const p of children)p.kill()}
