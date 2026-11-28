const assert=(c,n)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)process.exitCode=1;};
const {spawnSync}=require('node:child_process');const fs=require('node:fs');
const run=(env)=>{fs.rmSync('data',{recursive:true,force:true});return spawnSync('node',['-e',"require('./server.js');setTimeout(()=>process.exit(0),300)"],{env:{PATH:process.env.PATH,...env},encoding:'utf8',timeout:15000});};
const GOOD='x'.repeat(40);
let r=run({});assert(r.status===1&&/FATAL: JWT_SECRET/.test(r.stderr),'JWT_SECRET ausente => servidor recusa arrancar (exit 1)');
r=run({JWT_SECRET:'secreto_do_criativoao'});assert(r.status===1,'JWT_SECRET = valor antigo público => recusa arrancar');
r=run({JWT_SECRET:'y'.repeat(31)});assert(r.status===1,'JWT_SECRET com 31 caracteres => recusa arrancar');
r=run({JWT_SECRET:GOOD});assert(r.status===0,'JWT_SECRET válido => arranca');
let u=JSON.parse(fs.readFileSync('data/users.json','utf8'));assert(Array.isArray(u)&&u.length===0,'sem BOOTSTRAP_ADMIN_PASSWORD => NÃO cria admin/admin123 (users=[])');
r=run({JWT_SECRET:GOOD,BOOTSTRAP_ADMIN_PASSWORD:'curta'});u=JSON.parse(fs.readFileSync('data/users.json','utf8'));assert(u.length===0,'BOOTSTRAP com <12 caracteres => ignorado');
r=run({JWT_SECRET:GOOD,BOOTSTRAP_ADMIN_PASSWORD:'uma-password-longa-123'});u=JSON.parse(fs.readFileSync('data/users.json','utf8'));assert(u.length===1&&u[0].username==='admin'&&u[0].password==='HASH:uma-password-longa-123'&&!JSON.stringify(u).includes('admin123'),'BOOTSTRAP válido => cria 1 admin com essa password (hash), sem "admin123"');
// --- testes em processo: rotas
async function inproc(env){
  Object.assign(process.env,{JWT_SECRET:GOOD,BOOTSTRAP_ADMIN_PASSWORD:'uma-password-longa-123',...env});
  for(const k of Object.keys(require.cache))if(k.includes('server.js'))delete require.cache[k];
  fs.rmSync('data',{recursive:true,force:true});
  const ex=require('express');ex.__routes.length=0;require('./server.js');await new Promise(r=>setTimeout(r,300));return ex.__routes;
}
const mkres=()=>{const r={code:200,body:null,status(c){r.code=c;return r},json(b){r.body=b;return r}};return r;};
(async()=>{
  let routes=await inproc({});
  const save=routes.find(x=>x.m==='post'&&x.a[0]==='/api/github/save-file');
  const up=routes.find(x=>x.m==='post'&&x.a[0]==='/api/github/upload-image');
  const guardS=save.a[2], guardU=up.a[2];
  assert(typeof guardS==='function'&&save.a.length===4,'save-file tem 4 handlers (path, auth, GUARD, handler)');
  let res=mkres();let nexted=false;guardS({user:{role:'admin'}},res,()=>nexted=true);
  assert(res.code===410&&!nexted,'flag OFF (defeito): até ADMIN recebe 410 em save-file');
  res=mkres();nexted=false;guardU({user:{role:'escritor'}},res,()=>nexted=true);
  assert(res.code===410&&!nexted,'flag OFF: ESCRITOR recebe 410 em upload-image');
  routes=await inproc({LEGACY_GITHUB_ROUTES:'on'});
  const s2=routes.find(x=>x.m==='post'&&x.a[0]==='/api/github/save-file');
  res=mkres();nexted=false;s2.a[2]({user:{role:'escritor'}},res,()=>nexted=true);
  assert(res.code===403&&!nexted,'flag ON: ESCRITOR recebe 403 (o ataque original fica fechado)');
  res=mkres();nexted=false;s2.a[2]({user:{role:'admin'}},res,()=>nexted=true);
  assert(nexted&&res.code===200,'flag ON: admin passa o guard');
  const handler=s2.a[3];
  for(const [p,label] of [['/index.html','index.html da raiz'],['/script.js','script.js'],['/assets/novels/../../index.html','path traversal'],['/assets/novels/1/evil.js','js dentro de novels'],['/.github/workflows/x.yml','workflow'],['/assets/css/obra.css','css']]){
    res=mkres();await handler({body:{path:p,content:'x',message:'m'},user:{role:'admin'}},res);
    assert(res.code===400,`flag ON, admin, caminho "${label}" => 400 bloqueado`);
  }
  for(const p of ['/assets/novels/1/index.html','/assets/novels/MUNH/capitulo-3.html','/assets/data/obras.json','/assets/novels/7/images/123-capa.png']){
    res=mkres();await handler({body:{path:p,content:'x',message:'m'},user:{role:'admin'}},res);
    assert(res.code!==400,`caminho legítimo "${p}" passa a validação (resposta ${res.code}: falha esperada mais adiante por falta de GITHUB_*)`);
  }
  // login rate limit
  const login=routes.find(x=>x.m==='post'&&x.a[0]==='/api/login').a[1];
  const codes=[];for(let i=0;i<10;i++){const r=mkres();await login({body:{username:'admin',password:'errada'},ip:'1.2.3.4'},r);codes.push(r.code);}
  assert(codes.slice(0,8).every(c=>c===401)&&codes[8]===429&&codes[9]===429,'login: 8 falhas => 401; a 9.ª e 10.ª => 429. '+JSON.stringify(codes));
  let r2=mkres();await login({body:{username:'admin',password:'uma-password-longa-123'},ip:'9.9.9.9'},r2);
  assert(r2.code===200&&r2.body&&r2.body.token,'login correto de outro IP continua a funcionar');
  r2=mkres();await login({body:{username:{$ne:1},password:'x'},ip:'8.8.8.8'},r2);
  assert(r2.code===400,'login com username não-string => 400');
})();
