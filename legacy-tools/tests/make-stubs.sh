#!/usr/bin/env bash
# Cria módulos "falsos" (express, bcryptjs, ...) para testar o server.js endurecido SEM instalar nada.
# Uso: copiar server.js endurecido para uma pasta de teste e correr este script nessa pasta:
#   mkdir /tmp/ht && cp server.js /tmp/ht/ && cp make-stubs.sh test-hardening.cjs /tmp/ht/ && cd /tmp/ht && bash make-stubs.sh && node test-hardening.cjs
set -euo pipefail
rm -rf node_modules data; mkdir -p node_modules; cd node_modules
for m in express cors bcryptjs body-parser multer jsonwebtoken node-fetch; do mkdir -p $m; echo "{\"name\":\"$m\",\"main\":\"index.js\"}" > $m/package.json; done
cat > express/index.js <<'JS'
const routes=[];
function express(){const app={};for(const m of ['get','post','put','delete','use'])app[m]=(...a)=>{routes.push({m,a});return app;};app.set=()=>app;app.listen=(p,cb)=>{cb&&cb();return {close(){}}};return app;}
express.static=()=>()=>{};express.__routes=routes;module.exports=express;
JS
echo "module.exports=()=>()=>{};" > cors/index.js
echo "module.exports={json:()=>()=>{},urlencoded:()=>()=>{}};" > body-parser/index.js
echo "module.exports={hash:async(p)=>'HASH:'+p,compare:async(p,h)=>h==='HASH:'+p};" > bcryptjs/index.js
echo "const m=()=>({single:()=>()=>{}});m.diskStorage=()=>({});module.exports=m;" > multer/index.js
echo "module.exports={sign:()=>'tok',verify:()=>({userId:1})};" > jsonwebtoken/index.js
echo "module.exports=async()=>({ok:true,json:async()=>({})});" > node-fetch/index.js
echo "stubs criados"
