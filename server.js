const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const SENHA=process.env.SENHA_ADMIN||'';
const R=4500,BOTS=20,COMIDA=2500,TAU=Math.PI*2,MAX=30;
const rnd=(a,b)=>a+Math.random()*(b-a),raio=s=>14+Math.min(12,s.massa/25);
const ponto=(m=R-200)=>{const a=rnd(0,TAU),d=Math.sqrt(Math.random())*m;return{x:Math.cos(a)*d,y:Math.sin(a)*d}};
let cobras=[],comida=[],id=0;
const novaComida=(p,v=1)=>comida.push({x:p.x|0,y:p.y|0,v,c:`hsl(${rnd(0,360)|0},95%,62%)`});
function nova(nome,skin,massa){
  const p=ponto(),a=rnd(0,TAU),s={id:++id,nome,skin,massa,x:p.x,y:p.y,a,quer:a,pts:[],pensa:0,protecao:3,vel:1};
  for(let i=0;i<16;i++)s.pts.push({x:p.x-Math.cos(a)*i*7,y:p.y-Math.sin(a)*i*7});
  cobras.push(s);return s;
}
function mover(s,dt){
  if(s.bot){
    if((s.pensa-=dt)<=0){
      s.pensa=rnd(.2,.5);
      const f=comida.find(f=>Math.abs(f.x-s.x)<300&&Math.abs(f.y-s.y)<300);
      s.quer=f?Math.atan2(f.y-s.y,f.x-s.x):s.quer+rnd(-1,1);
      if(Math.hypot(s.x,s.y)>R-300)s.quer=Math.atan2(-s.y,-s.x);
    }
  }
  s.nitro=!!s.quernitro&&(s.nitro?s.massa>0:s.massa>=10);
  if(s.nitro&&!s.imortal)s.massa=Math.max(0,s.massa-7*dt);
  const dif=Math.atan2(Math.sin(s.quer-s.a),Math.cos(s.quer-s.a));
  s.a+=Math.max(-4*dt,Math.min(4*dt,dif));
  s.v=(s.nitro?290:s.bot?120:150)*s.vel;
  s.x+=Math.cos(s.a)*s.v*dt;s.y+=Math.sin(s.a)*s.v*dt;
  if(s.imortal){const d=Math.hypot(s.x,s.y);if(d>R){s.x*=R/d;s.y*=R/d}}
  s.protecao-=dt;
  const n=Math.min(180,16+(s.massa/2|0));
  while(s.pts.length<n)s.pts.push({...s.pts[s.pts.length-1]});
  s.pts.length=n;s.pts[0]={x:s.x,y:s.y};
  for(let i=1;i<n;i++){const p=s.pts[i],q=s.pts[i-1],dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy);if(d>7){p.x=q.x+dx/d*7;p.y=q.y+dy/d*7}}
  const r=raio(s)+10;
  for(let i=comida.length-1;i>=0;i--){
    const f=comida[i];
    if(Math.abs(f.x-s.x)<r&&Math.abs(f.y-s.y)<r){s.massa+=f.v;s.pontos=(s.pontos||0)+f.v;comida.splice(i,1)}
  }
}
function bateu(s){
  if(s.imortal)return null;
  if(Math.hypot(s.x,s.y)>R)return{};
  if(s.protecao>0)return null;
  for(const o of cobras){
    if(o===s||o.morta)continue;
    const lim=(raio(s)+raio(o))*.75;
    if(o.pts.some(p=>Math.hypot(p.x-s.x,p.y-s.y)<lim))return{por:o};
  }
  return null;
}
function matar(s,por){
  s.morta=true;
  for(let i=0;i<s.pts.length;i+=3)novaComida(s.pts[i],3);
  if(por&&!por.bot){por.abates++;por.pontos+=50}
  if(s.ws){s.ws.cobra=null;envia(s.ws,{t:'fim',pontos:s.pontos,abates:s.abates})}
}
const envia=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});fs.createReadStream(path.join(__dirname,'index.html')).pipe(r)});
const wss=new WebSocketServer({server:srv,maxPayload:1024});
wss.on('connection',ws=>{
  ws.on('error',()=>{});
  ws.on('close',()=>{if(ws.cobra)matar({...ws.cobra,ws:null});cobras=cobras.filter(s=>s!==ws.cobra)});
  ws.on('message',m=>{
    let d;try{d=JSON.parse(m)}catch{return}
    if(!d)return;
    const c=ws.cobra;
    if(d.t==='entrar'&&!c){
      if(cobras.filter(s=>!s.bot).length>=MAX)return ws.close();
      ws.cobra=nova(String(d.nome||'Jogador').slice(0,14),d.skin>=0&&d.skin<8?d.skin|0:0,0);
      Object.assign(ws.cobra,{ws,pontos:0,abates:0});
    }else if(d.t==='ir'&&c){
      if(Number.isFinite(d.a))c.quer=d.a;
      c.quernitro=!!d.n;
    }else if(d.t==='admin'){
      if(!SENHA||d.senha!==SENHA)return envia(ws,{t:'aviso',m:'Senha errada'});
      ws.admin=true;envia(ws,{t:'admin'});
    }else if(d.t==='painel'&&ws.admin&&c){
      if(d.acao==='imortal')c.imortal=!c.imortal;
      if(d.acao==='vel')c.vel=c.vel>=3?1:c.vel+.5;
      if(d.acao==='matar'){for(const s of cobras)if(s!==c)matar(s,c);cobras=cobras.filter(s=>!s.morta)}
      envia(ws,{t:'aviso',m:`Imortal: ${c.imortal?'sim':'não'} | Velocidade: ${c.vel}x`});
    }
  });
});
let n=0;
setInterval(()=>{
  const dt=.033;
  while(cobras.filter(s=>s.bot).length<BOTS)nova('Bot',1+(Math.random()*6|0),rnd(10,90)).bot=true;
  for(const s of cobras)mover(s,dt);
  for(const s of cobras){const m=bateu(s);if(m)matar(s,m.por)}
  cobras=cobras.filter(s=>!s.morta);
  while(comida.length<COMIDA)novaComida(ponto(R-60));
  if(++n%2)return;
  for(const s of cobras){
    if(!s.ws)continue;
    const perto=p=>Math.abs(p.x-s.x)<1200&&Math.abs(p.y-s.y)<800;
    envia(s.ws,{t:'estado',eu:s.id,pontos:s.pontos,abates:s.abates,
      cobras:cobras.filter(o=>o===s||o.pts.some(perto)).map(o=>[o.id,o.nome,o.skin,o.massa|0,o.a,o.v|0,o.nitro?1:0,o.pts.filter((_,i)=>i%2===0).flatMap(p=>[p.x|0,p.y|0])]),
      comida:comida.filter(perto).map(f=>[f.x,f.y,f.v,f.c])});
  }
},33);
srv.listen(process.env.PORT||3000,()=>console.log('COBRA DV online'));
