'use strict';
// Dungeonbound automated regression tests and heuristic adventurers.
// Node.js only. No browser, external packages, game edits or real save access.
const fs=require('fs'),vm=require('vm'),path=require('path');
const args=process.argv.slice(2);
function arg(name,def){const i=args.indexOf('--'+name);if(i<0)return def;const n=Number(args[i+1]);if(!Number.isSafeInteger(n)||n<1)throw Error('Invalid --'+name);return n;}
const runs=arg('runs',60), floors=arg('floors',50), generations=arg('generations',500), seed=arg('seed',20261223), maxTurns=arg('turns',2000);
function stringArg(name,def){const i=args.indexOf('--'+name);if(i<0)return def;if(!args[i+1])throw Error('Missing --'+name);return args[i+1];}
const sourcePath=path.resolve(stringArg('source','src/game.js'));
const outputPath=path.resolve(stringArg('output','dungeonbound-tactical-report.json'));
const source=fs.readFileSync(sourcePath,'utf8');
const sourceHash=require('crypto').createHash('sha256').update(source).digest('hex');
const marker=/\}\)\(\);\s*$/;
if(!marker.test(source))throw Error('Unsupported game wrapper. No files changed.');
const hooks=`
// Test-only bindings, injected into the in-memory copy.
const simOriginalRender=render;
const tactical=typeof combatRange==='function';
const telemetry={basic:0,ability:0,ranged:0,hits:0,directDamageDealt:0,attackDamageTaken:0,statusDamageTaken:0,hazardDamageTaken:0,potionsUsed:0,potionHealing:0,retreats:0,bossKills:0};
const originalKill=kill;kill=e=>{if(e?.boss)telemetry.bossKills++;return originalKill(e);};
const originalFight=fight;fight=(e,skill)=>{if(e&&e.hp>0){telemetry[skill?'ability':'basic']++;if(dist(e,s)>1)telemetry.ranged++;}return originalFight(e,skill);};
const originalPotion=potion;potion=()=>{const before=s.potions,healed=Math.max(0,Math.min(potionHealing(),stats().max-s.hp));const out=originalPotion();if(s.potions<before){telemetry.potionsUsed++;telemetry.potionHealing+=healed;}return out;};
render=()=>{};draw=()=>{};renderBestiary=()=>{};renderFeature=()=>{};
scheduleSave=()=>{};
addFloatingText=()=>{};addAttackEffect=()=>{};addDeathParticles=()=>{};flashEnemy=()=>{};
globalThis.gameTest={
 get state(){return s},get map(){return map},get seen(){return seen},get enemies(){return enemies},get items(){return items},get hazards(){return hazards},get features(){return features},get rooms(){return rooms},get ended(){return ended},get logs(){return logs},get active(){return activeFeature},get registry(){return monsterRegistry},get gear(){return gear},get classes(){return classes},
 start(cls){selected=cls;newRun()},generateFloor(n){s.floor=n;generate()},stats,move,attack,ability,potion,interact,equip,chooseUpgrade,showLevelUp,featureOptions,resolveFeature,openFeature,closeFeature,featurePoint,featureThreat,featureNearby,hasLineOfSight,monsterAttackRange,saveState,loadState,triggerHazard,hazardReady,hazardDamage,makeEnemy,kill,enemyTurn,turn,renderReal:simOriginalRender,
 tactical,telemetry,potionHealing,
 targets(skill=false){return tactical?combatTargets(skill):enemies.filter(e=>dist(e,s)<=(skill?classes[s.cls].ability.range:1)&&hasLineOfSight(s.x,s.y,e.x,e.y)).sort((a,b)=>a.hp-b.hp);},
 damage(e,skill=false){return tactical?combatDamage(e,skill,1):Math.max(1,stats().atk+1-e.def)+(skill?classes[s.cls].ability.power+(s.arcanePower||0):0);},
 incoming(e,ranged){return tactical?reduceAttack(incomingAttack(e,ranged,0),false):Math.max(1,Math.floor(Math.max(1,e.atk-stats().def)*(ranged?.8:1)*(1-stats().damageReduction/100)));},
 canTarget(e,skill=false){return tactical?canTarget(e,skill):dist(e,s)<=(skill?classes[s.cls].ability.range:1)&&hasLineOfSight(s.x,s.y,e.x,e.y);},
 clearShot(a,b){return tactical?projectileClear(a,b):hasLineOfSight(a.x,a.y,b.x,b.y);},
 statusTick(){return s.statuses.reduce((n,v)=>{let d=v.type==='bleed'?Math.ceil(Math.sqrt(stats().max*.35)):v.damage||statusDefinitions[v.type]?.damage||0;return n+(tactical?classStatusDamage(d):d);},0);},
 safe(){return safeHazardRoutes(new Set(hazards.map(h=>hazardKey(h.x,h.y))),{x:rooms[0].cx,y:rooms[0].cy})},
 // Controlled fixtures for targeted tests only, never used by adventurers.
 arena(){enemies=[];hazards=[];indexHazards();features=[];indexFeatures();items=[];map=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>x>0&&x<W-1&&y>0&&y<H-1?1:0));seen=map.map(r=>r.map(()=>false));s.x=8;s.y=8;reveal();},
 setWall(x,y){map[y][x]=0;reveal();},
 clearEnemies(){enemies=[]}, relocate(x,y){s.x=x;s.y=y;reveal()}, addEnemy(name,x,y,boss=false){const e=makeEnemy(name,x,y,boss,true);enemies.push(e);return e;},
};
`;
function engine(initialSeed){
 let r=initialSeed>>>0,clock=1000,saved=null;const elements=new Map();
 const noop=()=>{};const element=()=>{const classes=new Set();return {style:{},dataset:{},innerHTML:'',textContent:'',clientWidth:640,clientHeight:440,scrollHeight:0,addEventListener:noop,focus:noop,querySelectorAll:()=>[],classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle:(x,b)=>{const on=b===undefined?!classes.has(x):b;on?classes.add(x):classes.delete(x);return on;}}};};
 const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element,querySelectorAll:()=>[],addEventListener:noop,hidden:false};
 const math=Object.create(Math);math.random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296};
 const context=vm.createContext({Math:math,Date:{now:()=>clock+=150},performance:{now:()=>clock},document,window:{addEventListener:noop,dungeonbound:{save:async d=>{saved=JSON.stringify(d)},load:async()=>saved?{exists:true,game:JSON.parse(saved)}:{exists:false},deleteSave:async()=>{saved=null}}},setTimeout:()=>1,clearTimeout:noop,requestAnimationFrame:noop,console});
 // Instrument the real damage applications, without altering gameplay or random draws.
 let instrumented=source;
 for(const [from,to] of [
  ['e.hp-=n;', 'e.hp-=n;telemetry.hits++;telemetry.directDamageDealt+=actualDamage;'],
  ['s.hp-=n;', 's.hp-=n;telemetry.attackDamageTaken+=incomingDamage;'],
  ['target.hp-=damage;', "target.hp-=damage;if(target.name==='You')telemetry.statusDamageTaken+=statusDamage;"],
  ['target.hp=Math.max(0,target.hp-damage);','target.hp=Math.max(0,target.hp-damage);if(player)telemetry.hazardDamageTaken+=actual;']
 ]){if(instrumented.split(from).length!==2)throw Error('Unsupported damage hook: '+from);instrumented=instrumented.replace(from,to);}
 vm.runInContext(instrumented.replace(marker,hooks+'\n})();'),context,{filename:'src/game.js (isolated simulation)',timeout:10000});
 return {g:context.gameTest,elements};
}
const dirs=[[1,0],[-1,0],[0,1],[0,-1]], distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y), key=(x,y)=>x+','+y;
function assert(ok,msg){if(!ok)throw Error(msg)}
function invariants(g){const s=g.state,st=g.stats();for(const n of ['hp','gold','xp','level','potions','turn','floor'])assert(Number.isFinite(s[n]),'Invalid '+n);assert(s.gold>=0&&s.potions>=0,'Negative resources');assert(s.hp<=st.max,'HP exceeds max');assert(g.ended||s.hp>0,'Living player has nonpositive HP');assert(st.dodgeChance<=60,'Dodge exceeds cap');assert(Object.values(s.upgradeRanks).every(n=>n>=0&&n<=10),'Upgrade rank invalid');assert(!g.ended||!s.pendingUpgrades,'Dead player has pending upgrades');assert(new Set(g.enemies.map(e=>key(e.x,e.y))).size===g.enemies.length,'Enemies overlap');for(const e of g.enemies)assert(e.hp>0&&Number.isFinite(e.hp)&&g.map[e.y]?.[e.x]!==0,'Invalid enemy');}
function floorCheck(g){const m=g.map,s=g.state;assert(m.flat().filter(t=>t===3).length===1,'Wrong stair count');assert(g.safe(),'Hazard-free routes disconnected');assert(g.enemies.filter(e=>e.boss).length===(s.floor%5===0?1:0),'Wrong boss count');assert(g.enemies.every(e=>g.registry[e.name].biome===biome(s.floor)),'Wrong biome enemy');assert(new Set(g.hazards.map(h=>key(h.x,h.y))).size===g.hazards.length,'Duplicate hazards');assert(g.features.filter(f=>f.kind==='merchant').length===([2,4].includes(s.floor%5)?1:0),'Missing/extra merchant');for(const f of g.features.filter(f=>f.kind==='merchant'))assert(f.stock.length===4&&new Set(f.stock.map(v=>v.name)).size===4,'Invalid merchant stock');invariants(g);}
function biome(f){return f<11?'forgotten':f<21?'roots':f<31?'frozen':f<41?'ashen':'abyss'}
const copy=v=>JSON.parse(JSON.stringify(v));
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,canonical(v[k])]));return v;}
function snapshot(g){return JSON.stringify(canonical({gold:g.state.gold,inventory:g.state.inventory,equipment:g.state.equipment,economy:g.state.economy,merchant:g.features.find(f=>f.kind==='merchant'),map:g.map}))}
function gearScore(it,style){return it? (it.atk||0)*(style==='aggressive'?4:2.5)+(it.def||0)*(style==='defensive'?5:3.5)+(it.hp||0)*.35+(it.vampirism||0)*1.5+(it.critChance||0)*.8+(it.critDamage||0)*.12+(it.poisonChance||0)*.1+(it.poisonDamage||0)*.6+(it.effect?3:0):0;}
function equipBest(g,style){const score=it=>gearScore(it,style);for(const slot of ['weapon','armor','ring','amulet']){let best=-1, value=score(g.state.equipment[slot]);g.state.inventory.forEach((it,i)=>{if(it.slot===slot&&score(it)>value){best=i;value=score(it)}});if(best>=0)g.equip(best);}}
function upgrades(g,style){let n=0;const weights={vitality:.7,might:4,fortitude:5,vampirism:3,brutality:.12,swiftness:1.5,arcanePower:1.4,fortune:.15,battleFocus:.7};if(style==='aggressive'){weights.might=6;weights.arcanePower=3;weights.fortitude=3}if(style==='explorer')weights.fortune=.65;if(style==='defensive')weights.fortitude=7;while(!g.ended&&g.state.pendingUpgrades){if(++n>100)throw Error('Upgrade loop');g.showLevelUp();if(!g.state.pendingUpgrades||g.ended)break;const c=g.state.pendingUpgradeChoices;if(!c?.length)throw Error('Missing upgrades');g.chooseUpgrade([...c].sort((a,b)=>b.value*(weights[b.id]||1)-a.value*(weights[a.id]||1))[0].id);}}
function route(g,targets,throughEnemies=false){const s=g.state,m=g.map, blocked=new Set(g.hazards.map(h=>key(h.x,h.y))), occupied=new Set(g.enemies.map(e=>key(e.x,e.y)));const q=[{x:s.x,y:s.y,first:null}], visited=new Set([key(s.x,s.y)]);for(let i=0;i<q.length;i++){const p=q[i];if(p.first&&targets.has(key(p.x,p.y)))return p.first;for(const [dx,dy] of dirs){const x=p.x+dx,y=p.y+dy,k=key(x,y);if(!m[y]?.[x]||visited.has(k)||blocked.has(k)||(!throughEnemies&&occupied.has(k)))continue;visited.add(k);q.push({x,y,first:p.first||[dx,dy]});}}return null;}
function around(g,p){return dirs.map(([dx,dy])=>({x:p.x+dx,y:p.y+dy})).filter(a=>g.map[a.y]?.[a.x]);}
function trade(g,style){const f=g.active;if(!f)return false;let count=0;while(g.active&&!g.ended&&count++<30){const opts=g.featureOptions(f).filter(o=>o.enabled);let option;if(f.kind==='merchant'){const s=g.state,st=g.stats();if(s.hp<st.max*.72)option=opts.find(o=>o.id==='heal');if(!option&&s.statuses.length)option=opts.find(o=>o.id==='cleanse');if(!option&&s.potions<3)option=opts.find(o=>o.id==='potion');if(!option){const rank=it=>(it?.atk||0)*3+(it?.def||0)*4+(it?.hp||0)*.3+(it?.vampirism||0)*1.5;option=opts.filter(o=>/^buy/.test(o.id)).find(o=>{const it=g.gear.find(v=>v.name===f.stock[Number(o.id.slice(3))].name);return rank(it)>rank(s.equipment[it.slot])+2});}if(!option)option=opts.find(o=>o.id===(style==='aggressive'?'contractatk':'contractdef')&&s.gold>150);if(!option)option=opts.find(o=>/^sell/.test(o.id)&&(()=>{const it=s.inventory[Number(o.id.slice(4))];const equipped=s.equipment[it.slot];return equipped&&gearScore(it,style)<=gearScore(equipped,style);})());if(!option)break;}else{const preferred=f.kind==='shrine'?(f.type==='chaos'?['rest','bless']:['bless','rest']):f.kind==='secret'?['claim','gold']:['trade','help','unlock','force','talk','salvage','listen'];option=preferred.map(id=>opts.find(o=>o.id===id)).find(Boolean);if(!option)break;}if(!g.resolveFeature(option.id))break;}g.closeFeature();return true;}
// Predict immediate enemy actions, not hypothetical future random outcomes.
function riskAt(g,p,omit=null){let total=g.statusTick();for(const e of g.enemies){if(e===omit||e.stunned>0||e.hp<=0)continue;const d=distance(e,p),range=g.monsterAttackRange(e);if(e.windup){if(d===1)total+=Math.ceil(g.incoming(e,false)*1.75);continue;}if(d===1||(d<=range&&g.clearShot(e,p)))total+=g.incoming(e,d>1);}return total;}
function retreat(g,style,risk,visits){const s=g.state;const options=dirs.map(([dx,dy])=>({dx,dy,x:s.x+dx,y:s.y+dy})).filter(p=>g.map[p.y]?.[p.x]&&!g.enemies.some(e=>e.x===p.x&&e.y===p.y)&&!g.hazards.some(h=>h.x===p.x&&h.y===p.y&&g.hazardReady(h)));
 const viable=options.map(p=>({...p,risk:riskAt(g,p),visits:visits.get(key(p.x,p.y))||0})).filter(p=>p.risk<risk&&p.visits<7).sort((a,b)=>a.risk-b.risk||a.visits-b.visits);
 if(!viable.length)return false;g.telemetry.retreats++;visits.set(key(viable[0].x,viable[0].y),(visits.get(key(viable[0].x,viable[0].y))||0)+1);g.move(viable[0].dx,viable[0].dy);return true;
}
function combatAction(g,style,visits){const s=g.state,st=g.stats(),risk=riskAt(g,s),basic=g.targets(false),special=s.abilityCooldown===0?g.targets(true):[];
 const rank=(e,skill)=>{const damage=g.damage(e,skill),kill=damage>=e.hp;return (kill?100:0)+(e.windup&&s.cls==='Fighter'&&skill?200:0)+(e.summonedBy?12:0)+Math.min(35,damage/Math.max(1,e.hp)*30)+(distance(e,s)===1?15:0);};
 const choose=(a,skill)=>[...a].sort((x,y)=>rank(y,skill)-rank(x,skill))[0];
 const e=choose(basic,false),a=choose(special,true),heal=Math.min(g.potionHealing(),st.max-s.hp),danger=s.hp<=risk+Math.max(2,st.max*.12),winding=g.enemies.some(e=>e.windup&&distance(e,s)===1);
 if(winding&&a?.windup&&s.cls==='Fighter'){g.ability(a);return true;}
 if(winding&&retreat(g,style,risk,visits))return true;
 if(danger&&e&&g.damage(e)>=e.hp&&riskAt(g,s,e)<s.hp){g.attack(e);return true;}
 if(danger&&a&&g.damage(a,true)>=a.hp&&riskAt(g,s,a)<s.hp){g.ability(a);return true;}
 if(s.potions>0&&s.hp<st.max*(style==='defensive'?.66:.54)&&heal>0&&(risk===0||heal>risk+1||(!e&&!a&&heal>0))){g.potion();return true;}
 if(danger&&risk>0&&retreat(g,style,risk,visits))return true;
 if(a&&(!e||g.damage(e)<e.hp||a.windup)){g.ability(a);return true;}
 if(e){g.attack(e);return true;}
 if(a){g.ability(a);return true;}
 if(s.potions>0&&s.hp<st.max*.35&&heal>0&&s.hp+heal>risk){g.potion();return true;}
 return false;
}
function sim(g,cls,style,runSeed){g.start(cls);let actions=0, previousFloor=0,seenFeatures=new Set(),visits=new Map(),reason='turn limit',floorStart=0, stalls=0,exitMode=false;const visitedFloors=[];
 while(!g.ended&&g.state.floor<=floors&&actions<maxTurns*floors){const s=g.state;if(s.floor!==previousFloor){if(previousFloor)visitedFloors.push({floor:previousFloor,actions:actions-floorStart});previousFloor=s.floor;floorStart=actions;seenFeatures=new Set();visits=new Map();stalls=0;exitMode=false;floorCheck(g);}if(actions-floorStart>=maxTurns){reason='floor action limit';break;}actions++;upgrades(g,style);if(g.ended)break;equipBest(g,style);const threatened=g.featureThreat();
 if(combatAction(g,style,visits))continue;
 if(g.active){trade(g,style);continue;}
 const stair=g.map.flatMap((r,y)=>r.map((v,x)=>v===3?{x,y}:null).filter(Boolean))[0];const boss=g.enemies.find(e=>e.boss);
 if(g.map[s.y][s.x]===3&&!boss){g.interact();continue;}
 const k=key(s.x,s.y);visits.set(k,(visits.get(k)||0)+1);if(visits.get(k)>6||actions-floorStart>Math.min(1200,maxTurns*.7))exitMode=true;
 if(exitMode){const step=route(g,new Set([key((boss||stair).x,(boss||stair).y)]),true);if(step){g.move(...step);stalls=0;}else{g.turn();if(++stalls>25){reason='navigation stalled';break;}}continue;}
 const targets=new Set();let f=null;const available=g.features.filter(o=>!o.used&&!seenFeatures.has(o)&&g.seen[g.featurePoint(o).y]?.[g.featurePoint(o).x]);
 if(!threatened){f=available.find(o=>distance(g.featurePoint(o),s)<=1);if(f){const wasOpen=f.open;g.openFeature(f);if(g.active){trade(g,style);seenFeatures.add(f);}else if(f.open===wasOpen)seenFeatures.add(f);continue;}}
 // Explore known treasure and features; avoid spending turns chasing unobserved targets.
 if(g.items.some(i=>i.x===s.x&&i.y===s.y)){g.interact();continue;}
 const loot=g.items.filter(i=>g.seen[i.y]?.[i.x]);for(const i of loot)if(key(i.x,i.y)!==k)targets.add(key(i.x,i.y));
 for(const o of threatened?[]:available)for(const p of around(g,g.featurePoint(o)))if(key(p.x,p.y)!==k)targets.add(key(p.x,p.y));
 let step=(visits.get(k)||0)>4?null:route(g,targets);
 if(!step&&boss&&distance(boss,s)<9)step=route(g,new Set(around(g,boss).map(p=>key(p.x,p.y))));
 if(!step&&(visits.get(k)||0)<=4){const frontier=new Set();for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map[y].length-1;x++)if(g.seen[y][x]&&g.map[y][x]&&(visits.get(key(x,y))||0)<2&&dirs.some(([dx,dy])=>g.map[y+dy]?.[x+dx]&&!g.seen[y+dy]?.[x+dx]))frontier.add(key(x,y));frontier.delete(k);if(style==='explorer'||!g.seen[stair.y][stair.x])step=route(g,frontier);}
 if(!step)step=route(g,new Set((boss?around(g,boss):[stair]).map(p=>key(p.x,p.y))));
 if(!step){const nearby=g.enemies.filter(e=>g.seen[e.y]?.[e.x]).sort((a,b)=>distance(a,s)-distance(b,s));for(const e of nearby){step=route(g,new Set(around(g,e).map(p=>key(p.x,p.y))));if(step)break;}}
 if(step){g.move(...step);stalls=0;}else{g.turn();if(++stalls>25){reason='navigation stalled';break;}}
 if(actions%25===0)invariants(g);
 }
 invariants(g);const s=g.state;return {seed:runSeed,class:cls,style,floor:s.floor,level:s.level,kills:s.kills,gold:s.gold,potions:s.potions,actions,hp:s.hp,maxHP:g.stats().max,reason:g.ended?'died':s.floor>floors?'completed':reason,economy:copy(s.economy),goldAcquired:s.gold+s.economy.spent-15,combat:copy(g.telemetry),lastLog:copy(g.logs),floorHistory:visitedFloors};}
async function main(){const report={configuration:{seed,runs,floors,generations,maxTurns,simulatorVersion:2,sourcePath,sourceHash},generation:{passed:0,failed:0,merchants:0,secrets:0},regression:[],runs:[],failures:[]};const test=async(name,fn)=>{try{await fn();report.regression.push({name,passed:true});console.log('PASS '+name)}catch(e){report.regression.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message)}};
 console.log('Dungeonbound simulation: isolated memory saves; rendering disabled.');
 const generationFloors=[1,2,4,5,10,11,12,15,20,21,22,25,30,31,32,35,40,41,42,45,50,100];
 for(let i=0;i<generations;i++){const n=seed+i;const f=generationFloors[i%generationFloors.length];try{const {g}=engine(n);g.start('Fighter');g.generateFloor(f);floorCheck(g);report.generation.passed++;report.generation.merchants+=g.features.filter(x=>x.kind==='merchant').length;report.generation.secrets+=g.features.filter(x=>x.kind==='secret').length;}catch(e){report.generation.failed++;report.failures.push({phase:'generation',seed:n,floor:f,error:e.message});}if((i+1)%100===0)console.log('Generation '+(i+1)+'/'+generations);}
 await test('Merchant purchase, stock, sale, save/load',async()=>{const {g,elements}=engine(seed);g.start('Fighter');g.generateFloor(2);g.clearEnemies();const f=g.features.find(f=>f.kind==='merchant');assert(f,'No shop');g.relocate(f.x,f.y);g.state.gold=10000;g.openFeature(f);const before=g.state.gold;const item=f.stock[0].name;assert(g.resolveFeature('buy0'),'Purchase failed');assert(g.state.gold<before&&g.state.inventory.some(it=>it.name===item)&&f.stock[0].sold,'Purchase state wrong');assert(!g.resolveFeature('buy0'),'Duplicate purchase');const purse=f.treasury;const i=g.state.inventory.findIndex(it=>it.name===item);assert(g.resolveFeature('sell'+i),'Sale failed');assert(f.treasury<purse,'Merchant purse unchanged');g.closeFeature();await g.saveState();const old=snapshot(g);g.state.gold=0;await g.loadState();assert(snapshot(g)===old,'Round trip differs: '+elements.get('saveStatus')?.textContent);});
 await test('Secret vault opens and rewards only once',()=>{const {g}=engine(seed+99);g.start('Ranger');let f;for(let i=0;i<80&&!f;i++){g.generateFloor(2+i);f=g.features.find(o=>o.kind==='secret');}assert(f,'No secret');g.clearEnemies();const p=around(g,f)[0];assert(p,'No entry');g.relocate(p.x,p.y);g.openFeature(f);assert(f.open&&g.safe(),'Vault failed to open safely');g.relocate(f.cx,f.cy);g.openFeature(f);assert(g.resolveFeature('claim')&&f.used,'Claim failed');assert(!g.resolveFeature('gold'),'Duplicate claim');});
 await test('Boss minions grant no gold or XP',()=>{const {g}=engine(seed+10);g.start('Mage');g.clearEnemies();const e=g.addEnemy('Goblin',g.state.x+1,g.state.y);e.summonedBy='test';const {gold,xp}=g.state;g.kill(e);assert(g.state.gold===gold&&g.state.xp===xp,'Minion rewards');});
 await test('All hazard types activate and persist',async()=>{const {g}=engine(seed+12);g.start('Fighter');const types=new Set();for(const f of [1,11,21,31,41]){g.generateFloor(f);g.clearEnemies();for(const h of g.hazards){if(types.has(h.type))continue;types.add(h.type);g.state.hp=g.stats().max;g.state.statuses=[];g.relocate(h.x,h.y);const hp=g.state.hp;g.triggerHazard(g.state);assert(g.state.hp<hp&&!g.hazardReady(h),'Hazard did not trigger');}g.state.hp=g.stats().max;await g.saveState();const old=JSON.stringify(canonical(g.hazards));await g.loadState();assert(JSON.stringify(canonical(g.hazards))===old,'Hazard save mismatch');}assert(types.size===10,'Not all hazards tested: '+types.size);});
 await test('Shrine and encounter resolution, duplicate protection',()=>{const {g}=engine(seed+13);g.start('Fighter');const types=new Set();for(let i=0;i<160&&types.size<9;i++){g.generateFloor(2+i%49);g.clearEnemies();g.state.gold=100000;g.state.potions=10;for(const f of g.features.filter(o=>o.kind==='shrine'||o.kind==='encounter')){if(types.has(f.type))continue;g.state.hp=Math.max(1,g.stats().max-1);g.relocate(f.x,f.y);g.openFeature(f);const o=g.featureOptions(f).find(o=>o.enabled);assert(o&&g.resolveFeature(o.id),'Unable to resolve '+f.type);assert(f.used&&!g.resolveFeature(o.id),'Repeat reward '+f.type);types.add(f.type);}}assert(types.size===9,'Missing feature types '+[...types]);});
 const probe=engine(seed).g;
 if(probe.tactical){
  await test('Basic attack ranges, blocked shots, invalid action costs',()=>{for(const cls of ['Fighter','Ranger','Mage']){const {g}=engine(seed+2);g.start(cls);g.arena();const s=g.state,r=g.classes[cls].range;const e=g.addEnemy('Goblin',s.x+r,s.y);assert(g.canTarget(e),'Range boundary '+cls);e.x++;assert(!g.canTarget(e),'Out of range '+cls);let turn=s.turn,cd=s.abilityCooldown;assert(!g.attack(e)&&s.turn===turn&&s.abilityCooldown===cd,'Invalid attack spent turn');if(r>1){e.x=s.x+r;g.setWall(s.x+1,s.y);assert(!g.canTarget(e),'Shot through wall');assert(!g.ability(e)&&s.turn===turn&&s.abilityCooldown===cd,'Invalid skill spent cooldown');}}});
  await test('Projectile interception and class damage formulas',()=>{const {g}=engine(seed+3);g.start('Ranger');g.arena();const s=g.state,a=g.addEnemy('Goblin',s.x+1,s.y),b=g.addEnemy('Goblin',s.x+4,s.y);assert(g.canTarget(a)&&!g.canTarget(b)&&!g.canTarget(b,true),'Interception');const close=g.damage(a);g.kill(a);assert(g.canTarget(b)&&g.damage(b)>close,'Deadeye distance bonus');g.start('Mage');g.arena();const m=g.addEnemy('Goblin',g.state.x+3,g.state.y);const before=g.damage(m);m.statuses=[{type:'burn',duration:3}];assert(g.damage(m)>before,'Spellweaving');});
  await test('Shield Bash, pin and ignition control effects',()=>{for(const cls of ['Fighter','Ranger','Mage']){let hit=false;for(let attempt=0;attempt<20&&!hit;attempt++){const {g}=engine(seed+100+attempt);g.start(cls);g.arena();const s=g.state,e=g.addEnemy('Orc',s.x+(cls==='Fighter'?1:3),s.y);e.hp=e.max=1000;const atk=e.atk,x=e.x, hp=s.hp;g.ability(e);assert(s.abilityCooldown===4,'Cooldown wrong');if(cls==='Fighter'&&e.weakened){assert(e.atk===atk&&e.weakened===2&&s.hp===hp,'Bash not temporary or stun failed');hit=true;}if(cls==='Ranger'&&e.pinned){assert(e.x===x&&e.pinned===1,'Pin movement');hit=true;}if(cls==='Mage'&&e.statuses.some(v=>v.type==='burn')){assert(e.statuses.find(v=>v.type==='burn').duration===2,'Ignition tick');hit=true;}}assert(hit,'No successful '+cls+' skill');}});
  await test('Telegraphed boss attack can be avoided',()=>{const {g}=engine(seed+5);g.start('Fighter');g.arena();const s=g.state,e=g.addEnemy('DUNGEON OVERLORD',s.x+1,s.y,true);e.bossTurns=2;const hp=s.hp;g.turn();assert(e.windup&&s.hp===hp,'Windup dealt damage');g.move(-1,0);assert(!e.windup&&s.hp===hp,'Retreat failed to dodge');});
  await test('Shield Bash lunge respects walls and spends exactly one turn',()=>{const {g}=engine(seed+25);g.start('Fighter');g.arena();const s=g.state,e=g.addEnemy('Goblin',s.x+2,s.y);e.hp=e.max=1000;const x=s.x,t=s.turn;g.setWall(x+1,s.y);assert(!g.canTarget(e,true)&&!g.ability(e)&&s.turn===t,'Lunge through wall');g.arena();const f=g.addEnemy('Goblin',s.x+2,s.y);f.hp=f.max=1000;assert(g.canTarget(f,true)&&g.ability(f)&&s.x===x+1&&s.turn===t+1&&s.guardUntil===s.turn,'Lunge/brace incorrect');});
  await test('Boss pursuit and shortened pin, Fighter kill recovery',()=>{const {g}=engine(seed+30);g.start('Ranger');g.arena();const s=g.state,b=g.addEnemy('DUNGEON OVERLORD',s.x+4,s.y,true);g.turn();assert(distance(b,s)===2,'Boss did not close distance');b.x=s.x+4;b.hp=b.max=1000;g.ability(b);assert(!b.pinned,'Boss pin did not expire');g.start('Fighter');g.arena();g.state.hp=20;g.state.atk=1000;const enemy=g.addEnemy('Goblin',g.state.x+1,g.state.y);let start=g.state.hp;for(let i=0;i<5&&enemy.hp>0;i++)g.attack(enemy);assert(enemy.hp<=0&&g.state.hp>start,'Kill recovery failed');const minion=g.addEnemy('Goblin',g.state.x+1,g.state.y);minion.summonedBy='test';start=g.state.hp;for(let i=0;i<5&&minion.hp>0;i++)g.attack(minion);assert(minion.hp<=0&&g.state.hp<=start,'Summon recovery exploit');});
  await test('Save/load preserves class migration and combat effects',async()=>{const {g}=engine(seed+7);g.start('Ranger');g.generateFloor(5);const e=g.enemies.find(e=>e.boss);e.windup=true;e.pinned=1;e.weakened=2;const hp=g.state.max;await g.saveState();await g.loadState();const restored=g.enemies.find(e=>e.boss);assert(restored.windup&&restored.pinned===1&&restored.weakened===2&&g.state.max===hp,'Combat save mismatch');delete g.state.combatVersion;g.state.max-=3;g.state.hp-=3;await g.saveState();await g.loadState();assert(g.state.max===hp&&g.state.combatVersion===1,'Legacy migration missing');await g.saveState();await g.loadState();assert(g.state.max===hp,'Migration applied twice');});
  await test('Fighter mitigation, temporary debuff expiry, no free invalid actions',()=>{const {g}=engine(seed+8);g.start('Fighter');g.arena();const s=g.state,e=g.addEnemy('Orc',s.x+3,s.y);e.weakened=3;e.pinned=3;for(let i=0;i<3;i++)g.turn();assert(e.weakened===0&&e.pinned===0,'Control never expires');s.statuses=[{type:'burn',duration:1,damage:10}];const hp=s.hp;g.turn();assert(hp-s.hp===7,'Iron Resolve affliction mitigation');});
 }
 const styles=['balanced','aggressive','defensive','explorer'],classes=['Fighter','Ranger','Mage'];
 for(let i=0;i<runs;i++){const n=seed+100000+i,cls=classes[i%3],style=styles[Math.floor(i/3)%4];try{const {g}=engine(n);const result=sim(g,cls,style,n);report.runs.push(result);console.log(`${i+1}/${runs} ${cls} ${style}: floor ${result.floor}, ${result.reason}, ${result.kills} kills`);}catch(e){report.failures.push({phase:'playthrough',seed:n,class:cls,style,error:e.stack});console.log('ERROR seed '+n+': '+e.message);}}
 const summary={};for(const cls of classes){const a=report.runs.filter(r=>r.class===cls);const avg=k=>a.length?+(a.reduce((n,r)=>n+r[k],0)/a.length).toFixed(2):null;summary[cls]={runs:a.length,meanFloor:avg('floor'),maxFloor:a.length?Math.max(...a.map(r=>r.floor)):null,meanKills:avg('kills'),deaths:a.filter(r=>r.reason==='died').length,completed:a.filter(r=>r.reason==='completed').length,stalled:a.filter(r=>!['died','completed'].includes(r.reason)).length};}report.summary=summary;
 const output=outputPath;fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({generation:report.generation,regression:report.regression,summary,errors:report.failures.length},null,2));console.log('Report: '+output);if(report.failures.length||report.regression.some(r=>!r.passed))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
