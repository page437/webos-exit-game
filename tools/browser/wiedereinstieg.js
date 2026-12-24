const net=require('net'),{chromium}=require('playwright');const R=require('path').join(__dirname,'../../');const {start}=require(R+'service/server');const out=process.argv[2];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const s=await start({port:0,gameDirs:[R+'games'],tvDir:R+'app',saveFile:out+'/back.json'}),e=s.engine,err=[];
const key=k=>tv.evaluate(k=>{const x=new Event('keydown',{cancelable:true});x.keyCode=k;document.dispatchEvent(x)},k);let frozen=false;const px=net.createServer(c=>{const u=net.connect(s.port,'127.0.0.1');c.on('data',d=>{if(!frozen)u.write(d)});u.on('data',d=>{if(!frozen)c.write(d)});c.on('error',()=>{});u.on('error',()=>{});c.on('close',()=>{if(!frozen)u.destroy()});u.on('close',()=>c.destroy())}).listen(0);await wait(100);
const b=await chromium.launch({executablePath:process.env.CHROME});const tv=await b.newPage({viewport:{width:1920,height:1080}});tv.on('pageerror',x=>err.push(x.message));await tv.goto('http://127.0.0.1:'+s.port+'/tv/index.html');await tv.waitForSelector('.tile');
e.tvAction({do:'choose',game:'schnelltest'});await wait(300);await tv.screenshot({path:out+'/lobby.png'});
const url=p=>'http://127.0.0.1:'+p+'/?k='+e.s.key;const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:780}});const p=await c.newPage();p.on('pageerror',x=>err.push(x.message));return p};
const join=async(p,port,n)=>{await p.goto(url(port));await p.fill('input',n);await p.click('text=Mitspielen');await wait(600)};
const anna=await mk(),ben=await mk();await join(anna,s.port,'Anna');await join(ben,px.address().port,'Ben');e.tvAction({do:'start'});await wait(500);const id=e.s.players[0].id,bid=e.s.players[1].id;
// Browser zu, gleiche Seite neu
const ctx=anna.context();await anna.close();await wait(500);console.log('Anna weg:',!e.online[id]);const a2=await ctx.newPage();await a2.goto(url(s.port));await wait(900);console.log('Browser neu geöffnet, gleich wieder drin:',!!e.online[id],e.s.players.length===2);
await wait(4500);// Ben antwortet mindestens einmal, dann Akku leer
frozen=true;const t=Date.now();while(e.online[bid]&&Date.now()-t<30000)await wait(200);console.log('Leerer Akku erkannt nach',Math.round((Date.now()-t)/1000),'s');await wait(300);await tv.screenshot({path:out+'/weg.png'});
await key(19);await wait(500);await tv.screenshot({path:out+'/pause.png'});
const neu=await mk();await neu.goto(url(s.port));await neu.waitForSelector('text=Warst du schon dabei');await neu.screenshot({path:out+'/neu.png'});await neu.click('button:text-is("Ben")');await wait(900);await neu.screenshot({path:out+'/drin.png'});
console.log('Ben mit Ersatzhandy zurück:',!!e.online[bid],e.s.players.length===2,'Fehler:',err);await b.close();process.exit(0)})().catch(x=>{console.log(x);process.exit(1)});
