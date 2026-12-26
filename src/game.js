'use strict';
(() => {
const $=id=>document.getElementById(id),T=20;
const DUNGEON_WIDTH=60,DUNGEON_HEIGHT=40;
let W=DUNGEON_WIDTH,H=DUNGEON_HEIGHT;

function dungeonSize(floor){
 const tier=Math.min(5,Math.max(0,Math.floor(floor/10)));
 return {
  width:DUNGEON_WIDTH+tier*2,
  height:DUNGEON_HEIGHT+tier*2,
  rooms:22+tier,
  treasure:14+tier
 };
}
let VW=21,VH=15;
// DUNGEON BIOME REGISTRY
const biomes=[
 {
  id:'forgotten',
  name:'The Forgotten Depths',
  start:1,
  floor:'#56534f',
  wall:'#242126',
  stone:['#2b282c','#2e2a2d','#312c2e','#29262a','#2d292c'],
  tint:[255,250,238],
  warmth:[0,20,48]
 },
 {
  id:'roots',
  name:'The Hollow Roots',
  start:11,
  floor:'#505b43',
  wall:'#202a21',
  stone:['#29352a','#30392b','#35402e','#29332a','#30382b'],
  tint:[226,255,218],
  warmth:[0,8,30]
 },
 {
  id:'frozen',
  name:'The Frozen Catacombs',
  start:21,
  floor:'#657c8c',
  wall:'#202b38',
  stone:['#293746','#303e4d','#354554','#293541','#303d4b'],
  tint:[210,235,255],
  warmth:[20,8,0]
 },
 {
  id:'ashen',
  name:'The Ashen Depths',
  start:31,
  floor:'#51403b',
  wall:'#292024',
  stone:['#35282a','#3c2d2c','#42302d','#302527','#39292a'],
  tint:[255,225,200],
  warmth:[0,35,55]
 },
 {
  id:'abyss',
  name:'The Abyss',
  start:41,
  floor:'#50405e',
  wall:'#231c30',
  stone:['#30263c','#372b44','#3d304a','#2c2338','#35283f'],
  tint:[235,210,255],
  warmth:[5,25,0]
 }
];

// TEMPORARY BIOME DEVELOPMENT PREVIEW
let biomePreview=-1;

document.addEventListener('keydown',event=>{
 if(event.key.toLowerCase()!=='b'||event.repeat||activeFeature)return;
 if(!s||ended||$('game').classList.contains('hidden'))return;
 if(['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))return;

 biomePreview++;
 previewDecorations=null;

 if(biomePreview>=biomes.length){
  biomePreview=-1;
 }

 lightingCache.clear();
 terrainCacheKey='';

 render();

 if(biomePreview>=0){
  $('depth').textContent='PREVIEW · '+biomes[biomePreview].name;
 }
});

function getBiome(floor){
 for(let i=biomes.length-1;i>=0;i--){
  if(floor>=biomes[i].start)return biomes[i];
 }
 return biomes[0];
}

// CLASS REGISTRY
// Add future classes here; selection, abilities, and descriptions use this data.
const classes={
 Fighter:{icon:'⚔',description:'Frontline guardian · range 1',hp:50,atk:9,def:3,critBonus:5,range:1,
  passive:'Iron Resolve: 15% less attack damage, 30% less affliction damage, and restore 4% max HP (up to 6) on direct non-summoned kills.',
  ability:{name:'Shield Bash',power:10,range:2,cooldown:4,type:'Melee · Control',description:'Crush a nearby enemy with your shield, lunging one tile if the target is two tiles away.',effect:'Lunge only onto an unoccupied, hazard-free tile. Brace for 25% additional attack damage reduction during the following enemy phase, even on a miss. On hit, stun normal enemies for one turn and weaken attack by 3 for three enemy phases; interrupt a boss windup instead of stunning an ordinary boss attack.',special:'Save your bash to interrupt a heavy strike or survive a dangerous group.'}},
 Mage:{icon:'🔮',description:'Arcane spellcaster · range 3',hp:30,atk:8,def:1,critBonus:5,range:3,
  passive:'Spellweaving: ignore 35% of enemy defense; basic spells deal 20% more damage to burning enemies.',
  ability:{name:'Firebolt',power:12,range:4,cooldown:4,type:'Ranged · Arcane',description:'Launch a searing bolt of fire.',effect:'Ignites a surviving target for three turns. Fire damage scales slowly with your attack and Arcane Power (3–12 per turn).',special:'Ignite a resilient enemy, then follow with empowered basic spells.'}},
 Ranger:{icon:'🏹',description:'Mobile marksman · range 4',hp:34,atk:7,def:1,critBonus:10,range:4,
  passive:'Deadeye: basic shots deal 20% more damage at range 3–4, but 25% less against adjacent enemies.',
  ability:{name:'Piercing Shot',power:10,range:4,cooldown:4,type:'Ranged · Precision',description:'Fire a powerful armor-piercing arrow.',effect:'Ignores 50% of defense and pins a surviving normal enemy for two enemy phases (bosses resist after one). Pinned enemies cannot move but may still attack. No adjacent damage penalty on this ability.',special:'Pin an approaching enemy to create distance or line up your next shot.'}}
};
const COMBAT_VERSION=1;
const oldClassBases={Fighter:{hp:40,atk:7,def:2},Ranger:{hp:31,atk:7,def:1},Mage:{hp:24,atk:11,def:0}};
let selectedTarget=null;
function migrateCombat(){
 if(s.combatVersion===COMBAT_VERSION)return;
 const old=oldClassBases[s.cls],now=classes[s.cls];
 if(old&&now){s.max+=now.hp-old.hp;s.hp=Math.max(1,s.hp+now.hp-old.hp);s.atk=Math.max(0,s.atk+now.atk-old.atk);s.def=Math.max(0,s.def+now.def-old.def);}
 s.combatVersion=COMBAT_VERSION;
}
function combatRange(skill=false){return skill?classes[s.cls].ability.range:classes[s.cls].range;}
// Same supercover trace as visibility. Intermediate creatures stop projectiles.
function projectileClear(from,to){
 if(!hasLineOfSight(from.x,from.y,to.x,to.y))return false;
 let x=from.x,y=from.y,ix=0,iy=0;const dx=Math.abs(to.x-x),dy=Math.abs(to.y-y),sx=Math.sign(to.x-x),sy=Math.sign(to.y-y);
 while(ix<dx||iy<dy){const d=(1+2*ix)*dy-(1+2*iy)*dx;
  if(d===0){x+=sx;y+=sy;ix++;iy++;}else if(d<0){x+=sx;ix++;}else{y+=sy;iy++;}
  if(x===to.x&&y===to.y)return true;
  if(enemyAt(x,y))return false;
 }
 return true;
}
function bashLanding(e){
 if(dist(e,s)!==2)return null;
 return [[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>({x:s.x+dx,y:s.y+dy})).find(p=>dist(p,e)===1&&floorTile(p.x,p.y)&&!enemyAt(p.x,p.y)&&!hazardAt(p.x,p.y))||null;
}
function canTarget(e,skill=false){return !!(s&&e&&enemies.includes(e)&&e.hp>0&&dist(e,s)<=combatRange(skill)&&isVisible(e.x,e.y)&&projectileClear(s,e)&&(!(skill&&s.cls==='Fighter'&&dist(e,s)===2)||bashLanding(e)));}
function combatTargets(skill=false){return enemies.filter(e=>canTarget(e,skill)).sort((a,b)=>dist(a,s)-dist(b,s)||a.hp-b.hp);}
function selectCombatTarget(skill=false){return canTarget(selectedTarget,skill)?selectedTarget:combatTargets(skill)[0];}
function combatDamage(e,skill=false,randomBonus=0){
 const st=stats(),cls=s.cls,ability=classes[cls].ability;
 const armor=cls==='Mage'?Math.floor(e.def*.65):cls==='Ranger'&&skill?Math.floor(e.def*.5):e.def;
 let n=Math.max(1,st.atk+randomBonus-armor);
 if(skill)n+=ability.power+(s.arcanePower||0);
 else if(cls==='Ranger')n=Math.max(1,Math.floor(n*(dist(e,s)===1?.75:dist(e,s)>=3?1.2:1)));
 else if(cls==='Mage'&&e.statuses?.some(v=>v.type==='burn'))n=Math.ceil(n*1.2);
 return n;
}
function classStatusDamage(damage){return s.cls==='Fighter'?Math.max(1,Math.floor(damage*.7)):damage;}
function incomingAttack(e,ranged=false,randomBonus=0){
 const st=stats();const atk=Math.max(1,e.atk-(e.weakened>0?3:0));
 let n=Math.max(1,atk-st.def-randomBonus,s.floor>=11?Math.ceil(atk*((e.boss?.15:.10)+Math.min(.05,Math.max(0,s.floor-40)*.001))):1);
 if(ranged)n=Math.max(1,Math.floor(n*.8));
 return n;
}
function reduceAttack(n,includeBrace=true){return Math.max(1,Math.floor(n*(1-stats().damageReduction/100)*(s.cls==='Fighter'?.85:1)*(includeBrace&&s.cls==='Fighter'&&s.guardUntil===s.turn?.75:1)));}

const gear=[
 // EXISTING EQUIPMENT
 {name:'Iron Sword',slot:'weapon',atk:3,rarity:'Common'},
 {name:'Goblin Cleaver',slot:'weapon',atk:4,rarity:'Uncommon'},
 {name:'Steel Longsword',slot:'weapon',atk:6,rarity:'Rare'},
 {name:'Runeblade',slot:'weapon',atk:10,rarity:'Epic'},
 {name:'Shadowfang',slot:'weapon',atk:13,rarity:'Legendary'},
 {name:'Leather Armor',slot:'armor',def:2,rarity:'Common'},
 {name:'Chainmail',slot:'armor',def:4,rarity:'Uncommon'},
 {name:'Knight Plate',slot:'armor',def:7,rarity:'Rare'},
 {name:'Dragon Scale',slot:'armor',def:10,rarity:'Epic'},
 {name:'Copper Ring',slot:'ring',atk:1,rarity:'Common'},
 {name:'Ring of Vigor',slot:'ring',hp:8,rarity:'Rare'},
 {name:'Amulet of Power',slot:'amulet',atk:3,rarity:'Epic'},

 // BLOOD KING'S REGALIA
 {name:'Bloodletter',slot:'weapon',atk:8,vampirism:4,set:'Blood King',rarity:'Epic'},
 {name:"Blood King's Armor",slot:'armor',def:8,hp:12,set:'Blood King',rarity:'Epic'},
 {name:'Crimson Signet',slot:'ring',atk:2,vampirism:3,set:'Blood King',rarity:'Legendary'},
 {name:'Heart of the Blood King',slot:'amulet',hp:12,vampirism:5,set:'Blood King',rarity:'Legendary'},

 // VENOMFANG ARSENAL
 {name:'Venomfang',slot:'weapon',atk:7,poisonChance:25,poisonDamage:2,set:'Venomfang',rarity:'Epic'},
 {name:'Chitin Carapace',slot:'armor',def:8,hp:8,set:'Venomfang',rarity:'Epic'},
 {name:'Toxic Coil',slot:'ring',atk:2,poisonChance:10,set:'Venomfang',rarity:'Legendary'},
 {name:'Vial of the Broodmother',slot:'amulet',hp:8,poisonDamage:3,set:'Venomfang',rarity:'Legendary'},

 // GRIM REAPER'S VESTMENTS
 {name:"Reaper's Edge",slot:'weapon',atk:9,critChance:5,set:'Grim Reaper',rarity:'Epic'},
 {name:'Shroud of the Reaper',slot:'armor',def:6,critDamage:15,set:'Grim Reaper',rarity:'Epic'},
 {name:"Death's Eye",slot:'ring',critChance:7,set:'Grim Reaper',rarity:'Legendary'},
 {name:'Soul Pendant',slot:'amulet',critDamage:25,set:'Grim Reaper',rarity:'Legendary'},

 // AEGIS OF THE FALLEN
 {name:'Oathkeeper',slot:'weapon',atk:6,def:3,set:'Aegis',rarity:'Epic'},
 {name:'Aegis Plate',slot:'armor',def:11,hp:15,set:'Aegis',rarity:'Epic'},
 {name:"Guardian's Band",slot:'ring',def:3,hp:8,set:'Aegis',rarity:'Legendary'},
 {name:'Last Light',slot:'amulet',hp:15,def:2,set:'Aegis',rarity:'Legendary'},

 // STANDALONE LEGENDARY RELICS
 {name:'Doombringer',slot:'weapon',atk:15,critDamage:20,effect:'doombringer',rarity:'Legendary'},
 {name:'Phoenix Heart',slot:'amulet',hp:20,effect:'phoenix',rarity:'Legendary'},
 {name:'Crown of the Unbroken',slot:'ring',def:3,critChance:5,effect:'unbroken',rarity:'Legendary'},
 {name:'Voidwalker Mantle',slot:'armor',def:8,hp:10,effect:'voidwalker',rarity:'Legendary'}
];
let s=null,selected='Fighter',map=[],seen=[],rooms=[],enemies=[],items=[],decorations=[],logs=[],ended=false,saveTimer=null,processingEnemyTurn=false;
const storage=window.dungeonbound||{
 save:async data=>localStorage.setItem('dungeonbound-browser-save',JSON.stringify(data)),
 load:async()=>{const raw=localStorage.getItem('dungeonbound-browser-save');return raw?{exists:true,game:JSON.parse(raw)}:{exists:false}},
 deleteSave:async()=>localStorage.removeItem('dungeonbound-browser-save')
};

const rand=n=>Math.floor(Math.random()*n),pick=a=>a[rand(a.length)],dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
function pickGear(boss=false){
 const weights=boss?{Epic:80,Legendary:20}:{Common:60,Uncommon:25,Rare:10,Epic:4,Legendary:1};
 let total=Object.values(weights).reduce((a,b)=>a+b,0),roll=rand(total),rarity;
 for(let [name,weight] of Object.entries(weights)){roll-=weight;if(roll<0){rarity=name;break}}
 let pool=gear.filter(item=>item.rarity===rarity);
 return pick(pool.length?pool:gear);
}
function say(t){logs.push(t);logs=logs.slice(-25);let log=$('log');log.innerHTML=logs.map(x=>'<div>'+esc(x)+'</div>').join('');log.scrollTop=log.scrollHeight;}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function stats(){
 let a=Object.values(s.equipment).filter(Boolean);
 const bonus=key=>a.reduce((n,x)=>n+(Number(x[key])||0),0);
 const sets={};
 a.forEach(item=>{if(item.set)sets[item.set]=(sets[item.set]||0)+1});
 const count=set=>sets[set]||0;
 const blood=count('Blood King');
 const venom=count('Venomfang');
 const reaper=count('Grim Reaper');
 const aegis=count('Aegis');
 return{
  atk:s.atk+a.reduce((n,x)=>n+(x.atk||0),0)+(blood>=4?5:0)+expeditionBonus('atk'),
  def:s.def+a.reduce((n,x)=>n+(x.def||0),0)+(aegis>=2?3:0)+expeditionBonus('def'),
  max:s.max+a.reduce((n,x)=>n+(x.hp||0),0)+(aegis>=4?15:0),
  critChance:(s.critChance||0)+bonus('critChance')+(reaper>=2?5:0),
  critDamage:(s.critDamage||0)+bonus('critDamage')+(reaper>=4?30:0),
  dodgeChance:Math.min(60,Math.max(0,(s.dodgeChance||0)+bonus('dodgeChance'))),
  vampirism:(s.vampirism||0)+bonus('vampirism')+(blood>=2?5:0),
  poisonChance:bonus('poisonChance')+(venom>=2?15:0),
  poisonDamage:bonus('poisonDamage')+(venom>=4?3:0),
  damageReduction:Math.min(30,(aegis>=4?10:0)+(a.some(x=>x.effect==='voidwalker')?10:0)),
  setCounts:sets
 };
}
const statusDefinitions={
 burn:{name:'Burning',damage:3,duration:3},
 poison:{name:'Poisoned',damage:2,duration:4},
 bleed:{name:'Bleeding',duration:3}
};

function applyStatus(target,type,customDamage){
 if(target.name==='You'){
  const crown=Object.values(s.equipment||{}).find(it=>it&&it.effect==='unbroken');
  if(crown&&crown.unbrokenFloor!==s.floor){
   crown.unbrokenFloor=s.floor;
   say('CROWN OF THE UNBROKEN! Your first status effect this floor is resisted.');
   return;
  }
 }
 if(type==='stun'){
  target.stunned=1;
  say(target.name+' is stunned!');
  return;
 }
 let definition=statusDefinitions[type];
 if(!definition)return;
 if(!Array.isArray(target.statuses))target.statuses=[];
 let existing=target.statuses.find(effect=>effect.type===type);
 if(existing){
  existing.duration=definition.duration;
  if((type==='poison'||type==='burn')&&Number.isFinite(customDamage)){
   existing.damage=Math.max(existing.damage||definition.damage,customDamage);
  }
 }else{
  const effect={type,duration:definition.duration};
  if((type==='poison'||type==='burn')&&Number.isFinite(customDamage))effect.damage=Math.max(definition.damage,customDamage);
  target.statuses.push(effect);
 }
 say((target.name==='You'?'You are':' '+target.name+' is')+' now '+definition.name.toLowerCase()+'!');
}

function processStatuses(target){
 if(!Array.isArray(target.statuses))target.statuses=[];
 for(let effect of [...target.statuses]){
  if(!effect||typeof effect!=='object'||!statusDefinitions[effect.type]||!Number.isInteger(effect.duration)||effect.duration<=0){
   let index=target.statuses.indexOf(effect);
   if(index!==-1)target.statuses.splice(index,1);
   continue;
  }
  let definition=statusDefinitions[effect.type];
  let damage=effect.type==='bleed'
   ?Math.ceil(Math.sqrt(target.max*0.35))
   :(effect.type==='poison'||effect.type==='burn')&&Number.isFinite(effect.damage)
    ?Math.max(definition.damage,effect.damage)
    :definition.damage;
  if(target.name==='You')damage=classStatusDamage(damage);
  const statusDamage=Math.max(0,Math.min(target.hp,damage));
  target.hp-=damage;

  if(target.name==='You'){
   addFloatingText(s.x,s.y,'-'+statusDamage,effect.type);
   playerHitUntil=performance.now()+220;
  }else if(isVisible(target.x,target.y)){
   if(statusDamage>0)flashEnemy(target);
   addFloatingText(
    target.x,target.y,statusDamage,effect.type
   );
  }
  effect.duration--;
  say((target.name==='You'?'You take':target.name+' takes')+' '+damage+' '+({burn:'fire',poison:'poison',bleed:'bleeding'}[effect.type])+' damage!');
  if(effect.duration<=0){
   target.statuses.splice(target.statuses.indexOf(effect),1);
   say((target.name==='You'?'You are':target.name+' is')+' no longer '+definition.name.toLowerCase()+'.');
  }
  if(target.hp<=0)break;
 }
}

function floorTile(x,y){return x>0&&x<W-1&&y>0&&y<H-1&&map[y]?.[x]!==0}
function carve(x,y){if(x>0&&x<W-1&&y>0&&y<H-1)map[y][x]=1}
function connect(a,b){let x=a.cx,y=a.cy;while(x!==b.cx){x+=Math.sign(b.cx-x);carve(x,y)}while(y!==b.cy){y+=Math.sign(b.cy-y);carve(x,y)}}
function enemyAt(x,y){return enemies.find(e=>e.hp>0&&e.x===x&&e.y===y)}
function discoverMonster(e){
 if(!s||e.bestiaryRecorded)return;
 s.bestiary=s.bestiary||{};
 let entry=s.bestiary[e.name]||{discovered:false,encountered:0,defeated:0,elites:0,bosses:0};
 entry.discovered=true;
 entry.encountered++;
 if(e.elite)entry.elites++;
 if(e.boss)entry.bosses++;
 e.bestiaryRecorded=true;
 s.bestiary[e.name]=entry;
 if(entry.encountered===1)say('New bestiary entry: '+e.name+'!');
 renderBestiary();
}

function itemAt(x,y){return items.find(i=>i.x===x&&i.y===y)}
function placeItem(item,x,y){
 if(!floorTile(x,y)||map[y][x]===3||itemAt(x,y)||enemyAt(x,y)||hazardAt(x,y)||featureAt(x,y)||(x===s.x&&y===s.y))return false;
 items.push({...item,x,y});
 return true;
}
function placeNearbyItem(item,x,y){
 let spots=[];
 for(let r of rooms)for(let yy=r.y;yy<r.y+r.h;yy++)for(let xx=r.x;xx<r.x+r.w;xx++){
  if(floorTile(xx,yy)&&dist({x:xx,y:yy},{x,y})>0)spots.push({x:xx,y:yy});
 }
 spots.sort((a,b)=>dist(a,{x,y})-dist(b,{x,y}));
 for(let spot of spots)if(placeItem(item,spot.x,spot.y))return true;
 return false;
}
// BIOME-SPECIFIC PROCEDURAL ROOM THEMES
const biomeRoomThemes={
 roots:[
  {
   name:'Ancient Burial Garden',
   walls:['sarcophagus','sarcophagus','candle'],
   center:['bones'],
   details:['moss','rubble','skull']
  },
  {
   name:'Fungal Grove',
   walls:['moss','moss','candle'],
   center:['book','moss'],
   details:['sack','skull','rubble']
  },
  {
   name:'Rootbound Shrine',
   walls:['altar','candle','candle'],
   center:['ritualCircle'],
   details:['moss','scroll','crack']
  },
  {
   name:'Overgrown Sanctuary',
   walls:['armorStand','bookshelf','candle'],
   center:['rug'],
   details:['moss','rubble','scroll']
  },
  {
   name:'Tangled Hollow',
   walls:['chains','crate','crack'],
   center:['bones'],
   details:['cobweb','rubble','moss']
  }
 ],
 frozen:[
  {
   name:'Frozen Crypt',
   walls:['sarcophagus','sarcophagus','candle'],
   center:['bones'],
   details:['skull','moss','crack']
  },
  {
   name:'Crystal Cavern',
   walls:['crack','rubble','chains'],
   center:['iceFormation'],
   details:['moss','book','candle']
  },
  {
   name:'Frostbound Shrine',
   walls:['altar','candle','candle'],
   center:['ritualCircle'],
   details:['scroll','crack','moss']
  },
  {
   name:'Glacial Burial Chamber',
   walls:['sarcophagus','sarcophagus','sarcophagus'],
   center:['bones'],
   details:['skull','cobweb','rubble']
  },
  {
   name:'Abandoned Expedition Camp',
   walls:['crate','weaponRack','candle'],
   center:['sack'],
   details:['bones','brokenShield','moss']
  }
 ],
 ashen:[
  {
   name:'Crematorium',
   walls:['sarcophagus','altar','candle'],
   center:['bones'],
   details:['skull','moss','bloodstain']
  },
  {
   name:'Abandoned Forge',
   walls:['weaponRack','armorStand','barrel'],
   center:['table'],
   details:['brokenShield','rubble','candle']
  },
  {
   name:'Furnace Chamber',
   walls:['altar','bookshelf','barrel'],
   center:[],
   details:['ash','rubble','candle']
  },
  {
   name:'Charred Armory',
   walls:['weaponRack','armorStand','chains'],
   center:['charredBones'],
   details:['brokenShield','ash','candle']
  },
  {
   name:'Ember Sanctuary',
   walls:['barrel','candle','candle'],
   center:['ritualCircle'],
   details:['ash','skull']
  }
 ],
 abyss:[
  {
   name:'Hall of Sacrifice',
   walls:['sarcophagus','altar','candle'],
   center:['ritualCircle'],
   details:['bones','bloodstain','skull']
  },
  {
   name:'Chamber of Whispers',
   walls:['sarcophagus','bookshelf','candle'],
   center:['tendrils'],
   details:['cursedBones','moss']
  },
  {
   name:'Corrupted Sanctuary',
   walls:['altar','candle','candle'],
   center:['table'],
   details:['corruptCrystal','bloodstain']
  },
  {
   name:'Obsidian Shrine',
   walls:['sarcophagus','sarcophagus','candle'],
   center:['corruptAltar'],
   details:['moss','rubble','tendrils']
  },
  {
   name:'Eldritch Nest',
   walls:['chains','crate','barrel'],
   center:['tendrils'],
   details:['cursedBones','corruptCrystal','cobweb']
  }
 ]
};

// Temporary preview decorations, never included in saves.
let previewDecorations=null;
let previewDecorationMap=null;
let previewDecorationState=null;

function getRenderedDecorations(){
 if(biomePreview<0)return decorations;

 const biome=biomes[biomePreview];

 if(!previewDecorations||
    previewDecorationMap!==map||
    previewDecorationState!==s||
    previewDecorations.biome!==biome.id){

  previewDecorations={
   biome:biome.id,
   objects:buildDecorations(biome.id,true)
  };

  previewDecorationMap=map;
  previewDecorationState=s;
 }

 return previewDecorations.objects;
}

function generateDecorations(){
 decorations=buildDecorations(getBiome(s.floor).id);
 previewDecorations=null;
}

function buildDecorations(biomeId,preview=false){
 const result=[];

 // Preview randomness is independent of gameplay randomness.
 let seed=(
  Math.imul(s.floor+1,374761393)^
  Math.imul(W+1,668265263)^
  Math.imul(H+1,1274126177)
 )>>>0;

 const random=n=>{
  if(!preview)return rand(n);
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed/4294967296*n);
 };

 const choose=list=>list[random(list.length)];
 const occupied=new Set();
 const key=(x,y)=>x+','+y;
 const reserve=(x,y)=>occupied.add(key(x,y));

 reserve(s.x,s.y);
 for(const e of enemies)reserve(e.x,e.y);
 for(const it of items)reserve(it.x,it.y);
 if(preview)for(const h of hazards)reserve(h.x,h.y);

 const add=(type,x,y)=>{
  if(!floorTile(x,y)||map[y][x]!==1||
     occupied.has(key(x,y)))return false;
  result.push({type,x,y,variant:random(4)});
  reserve(x,y);
  return true;
 };

 // Sparse environmental details.
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  if(map[y][x]!==1||occupied.has(key(x,y)))continue;
  const roll=random(100);
  if(roll<2)add('crack',x,y);
  else if(roll<4)add('moss',x,y);
  else if(roll<5)add('rubble',x,y);
 }

 // Only place furniture against actual walls.
 const againstWall=(x,y)=>{
  return [[0,-1],[0,1],[-1,0],[1,0]].some(
   ([dx,dy])=>map[y+dy]?.[x+dx]===0
  );
 };

 const nearEntrance=(x,y,r)=>{
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const nx=x+dx,ny=y+dy;
   const outside=nx<r.x||nx>=r.x+r.w||
                 ny<r.y||ny>=r.y+r.h;
   if(outside&&map[ny]?.[nx]===1)return true;
  }
  return false;
 };

 const themes=[
  {
   name:'Crypt',
   walls:['sarcophagus','sarcophagus'],
   center:['bones'],
   details:['skull','candle','cobweb']
  },
  {
   name:'Library',
   walls:['bookshelf','bookshelf','bookshelf'],
   center:['table'],
   details:['book','scroll','candle']
  },
  {
   name:'Ritual Chamber',
   walls:['altar','candle','candle'],
   center:['ritualCircle'],
   details:['bloodstain','skull']
  },
  {
   name:'Armory',
   walls:['weaponRack','armorStand','weaponRack'],
   center:[],
   details:['brokenShield','crate']
  },
  {
   name:'Storage',
   walls:['barrel','barrel','crate','crate'],
   center:[],
   details:['sack','sack']
  },
  {
   name:'Prison',
   walls:['chains','chains'],
   center:[],
   details:['bones','skull','bloodstain']
  },
  {
   name:'Abandoned Chamber',
   walls:[],
   center:[],
   details:['rubble','cobweb']
  }
 ];

 for(let i=0;i<rooms.length;i++){
  const r=rooms[i];

  // Keep the starting room uncluttered.
  if(i===0)continue;

  const pool=biomeRoomThemes[biomeId]||themes;

  const theme=r.shape==='burial'
   ?pool[0]
   :choose(pool);
  const walls=[];
  const interior=[];
  const available=[];

  const center={
   x:Math.floor(r.x+r.w/2),
   y:Math.floor(r.y+r.h/2)
  };

  for(let y=r.y;y<r.y+r.h;y++){
   for(let x=r.x;x<r.x+r.w;x++){
    if(map[y]?.[x]!==1||
       occupied.has(key(x,y))||
       nearEntrance(x,y,r))continue;

    const spot={x,y};
    available.push(spot);

    if(againstWall(x,y))walls.push(spot);
    else interior.push(spot);
   }
  }

  // Arrange wall furnishings together.
  if(walls.length){
   const anchor=choose(walls);

   walls.sort((a,b)=>
    dist(a,anchor)-dist(b,anchor)
   );

   for(const type of theme.walls){
    while(walls.length){
     const spot=walls.shift();
     if(add(type,spot.x,spot.y))break;
    }
   }
  }

  // Place centerpiece objects near the room center.
  interior.sort((a,b)=>
   dist(a,center)-dist(b,center)
  );

  for(const type of theme.center){
   while(interior.length){
    const spot=interior.shift();
    if(add(type,spot.x,spot.y))break;
   }
  }

  // Scatter smaller details sparingly.
  for(const type of theme.details){
   const free=available.filter(spot=>
    !occupied.has(key(spot.x,spot.y))
   );

   if(!free.length)break;

   const spot=choose(free);
   add(type,spot.x,spot.y);
  }
 }
 return result;
}

// PROCEDURAL ROOM ARCHITECTURE
function carveRoom(r,forceRectangle=false){
 const roll=forceRectangle?0:rand(100);

 let shape=roll<47?'rectangle':
           roll<55?'pillared':
           roll<70?'l-shaped':
           roll<85?'cross':'burial';

 if(r.w<7||r.h<6)shape='rectangle';

 const mx=Math.floor(r.w/2);
 const my=Math.floor(r.h/2);
 const corner=rand(4);

 r.shape=shape;

 for(let dy=0;dy<r.h;dy++){
  for(let dx=0;dx<r.w;dx++){

   let open=true;

   if(shape==='pillared'){
    const pillarX=dx===1||dx===r.w-2;
    const pillarY=dy===1;
    if(pillarX&&pillarY)open=false;
   }

   if(shape==='l-shaped'){
    const left=dx<mx;
    const right=dx>mx;
    const top=dy<my;
    const bottom=dy>my;

    if(
     (corner===0&&left&&top)||
     (corner===1&&right&&top)||
     (corner===2&&left&&bottom)||
     (corner===3&&right&&bottom)
    )open=false;
   }

   if(shape==='cross'){
    open=Math.abs(dx-mx)<=1||
         Math.abs(dy-my)<=1;
   }

   if(shape==='burial'){
    const outerRow=dy===0||dy===r.h-1;
    if(outerRow&&dx%3===0)open=false;
   }

   // Preserve central connection axes.
   if(dx===mx||dy===my)open=true;

   if(open)carve(r.x+dx,r.y+dy);
  }
 }
}

// ENVIRONMENTAL HAZARDS — entry-triggered, nonblocking terrain.
const hazardRegistry=Object.freeze({
 pressure:{biome:'forgotten',name:'Pressure Plate',damage:3,reset:5,color:'#c5ad76',description:'A spring-loaded stone plate releases a concealed dart volley.'},
 spikes:{biome:'forgotten',name:'Spike Trap',damage:5,reset:0,color:'#b7b8c1',description:'A steel spike mechanism snaps upward once, then remains spent.'},
 spores:{biome:'roots',name:'Toxic Spores',damage:2,reset:6,status:'poison',color:'#98d66c',description:'A cluster of swollen fungal sacs releases a poisonous cloud.'},
 thorns:{biome:'roots',name:'Thorn Patch',damage:3,reset:5,status:'bleed',color:'#b4c76a',description:'Barbed roots tear into anything crossing their tangled growth.'},
 thinIce:{biome:'frozen',name:'Thin Ice',damage:4,reset:0,status:'chill',color:'#a7e6ff',description:'A fractured sheet of ice collapses underfoot, leaving a harmless broken surface.'},
 frost:{biome:'frozen',name:'Frost Vent',damage:3,reset:5,status:'chill',color:'#8bdcff',description:'A fissure exhales a sudden blast of bitter cold.'},
 embers:{biome:'ashen',name:'Burning Ground',damage:3,reset:5,status:'burn',color:'#ff9b46',description:'Glowing coals erupt beneath the feet of a passing creature.'},
 emberVent:{biome:'ashen',name:'Ember Vent',damage:5,reset:6,status:'burn',color:'#ff7442',description:'A volcanic opening periodically releases a burst of flame.'},
 curse:{biome:'abyss',name:'Cursed Ground',damage:3,reset:6,status:'curse',color:'#ca91f4',description:'An ancient sigil binds a random affliction to those who cross it.'},
 rift:{biome:'abyss',name:'Unstable Rift',damage:5,reset:7,status:'curse',color:'#e899f3',description:'A rupture in the stone lashes out with corrupted energy.'}
});
let hazards=[];
let hazardIndex=new Map();
const hazardKey=(x,y)=>y*W+x;
function indexHazards(){hazardIndex=new Map(hazards.map(h=>[hazardKey(h.x,h.y),h]));}
function hazardAt(x,y){return hazardIndex.get(hazardKey(x,y));}
function hazardDamage(type,floor=s.floor){return hazardRegistry[type].damage+Math.min(4,Math.floor((floor-1)/10));}
function hazardReady(h){return !h.spent&&s.turn>=h.readyTurn;}
const hazardDirections=[[1,0],[-1,0],[0,1],[0,-1]];
// All untrapped walkable tiles must remain connected, not just the stairs.
function safeHazardRoutes(blocked,start){
 if(!start||!floorTile(start.x,start.y)||blocked.has(hazardKey(start.x,start.y)))return false;
 let total=0;
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(floorTile(x,y)&&!blocked.has(hazardKey(x,y)))total++;
 const visited=new Set([hazardKey(start.x,start.y)]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const {x,y}=queue[i];
  for(const [dx,dy] of hazardDirections){
   const nx=x+dx,ny=y+dy,key=hazardKey(nx,ny);
   if(!floorTile(nx,ny)||blocked.has(key)||visited.has(key))continue;
   visited.add(key);queue.push({x:nx,y:ny});
  }
 }
 return visited.size===total;
}
function generateHazards(){
 hazards=[];indexHazards();
 const pool=Object.keys(hazardRegistry).filter(t=>hazardRegistry[t].biome===getBiome(s.floor).id);
 const blocked=new Set(),occupied=new Set([...enemies,...items,...decorations].map(o=>hazardKey(o.x,o.y)));
 const limit=Math.min(12,4+Math.floor((s.floor-1)/5));
 // One per selected room; no entrance, corridor, start room or final stair room.
 const candidates=rooms.slice(1,-1);
 for(let i=candidates.length-1;i>0;i--){const j=rand(i+1);[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
 for(const r of candidates){
  if(hazards.length>=limit)break;
  const spots=[];
  for(let y=r.y+1;y<r.y+r.h-1;y++)for(let x=r.x+1;x<r.x+r.w-1;x++){
   const key=hazardKey(x,y);
   if(map[y]?.[x]!==1||occupied.has(key)||dist({x,y},s)<5||(x===r.cx&&y===r.cy))continue;
   if(!hazardDirections.every(([dx,dy])=>map[y+dy]?.[x+dx]===1))continue;
   if(hazards.some(h=>dist(h,{x,y})<3))continue;
   spots.push({x,y});
  }
  while(spots.length){
   const spot=spots.splice(rand(spots.length),1)[0],key=hazardKey(spot.x,spot.y);
   blocked.add(key);
   if(!safeHazardRoutes(blocked,{x:s.x,y:s.y})){blocked.delete(key);continue;}
   // Alternate types so every sufficiently populated floor has both hazards.
   const type=pool[(hazards.length+s.floor)%pool.length];
   hazards.push({...spot,type,readyTurn:0,spent:false});break;
  }
 }
 indexHazards();
}
function restoreHazards(data){
 hazards=[];const occupied=new Set(),biome=getBiome(s.floor).id;
 // Old saves remain exactly as they were. New hazards arrive on descent.
 if(Array.isArray(data))for(const h of data){
  if(!h||!Object.hasOwn(hazardRegistry,h.type)||hazardRegistry[h.type].biome!==biome||!Number.isInteger(h.x)||!Number.isInteger(h.y)||!floorTile(h.x,h.y)||map[h.y][h.x]!==1)continue;
  const key=hazardKey(h.x,h.y);if(occupied.has(key))continue;
  if(decorations.some(d=>d.x===h.x&&d.y===h.y)||itemAt(h.x,h.y))continue;
  occupied.add(key);
  hazards.push({x:h.x,y:h.y,type:h.type,spent:hazardRegistry[h.type].reset===0&&h.spent===true,readyTurn:Number.isSafeInteger(h.readyTurn)?Math.max(0,Math.min(h.readyTurn,s.turn+hazardRegistry[h.type].reset)):0});
 }
 indexHazards();
}
function chillPlayer(source){
 if(s.abilityCooldown<=0||s.turn-(s.lastChillTurn??-3)<3)return false;
 s.lastChillTurn=s.turn;s.abilityCooldown++;
 addFloatingText(s.x,s.y,'CHILLED','stun');
 say(source+' chills you, delaying your class ability by 1 turn!');return true;
}
function triggerHazard(target){
 const h=hazardAt(target.x,target.y);
 if(!h||!hazardReady(h))return;
 const def=hazardRegistry[h.type],player=target===s;
 // Shared state: the first creature to enter consumes the charge.
 h.spent=def.reset===0;h.readyTurn=s.turn+def.reset;
 const damage=hazardDamage(h.type),actual=Math.min(target.hp,damage);
 target.hp=Math.max(0,target.hp-damage);
 const visible=player||isVisible(target.x,target.y);
 if(visible){
  say(def.name+' hits '+(player?'you':target.name)+' for '+actual+' damage!');
  addFloatingText(target.x,target.y,'-'+actual,player?'incoming':'damage');
  if(player)playerHitUntil=performance.now()+220;else flashEnemy(target);
 }
 if(target.hp<=0){
  if(player){if(!triggerPhoenixHeart())die();}
  else kill(target);
  return;
 }
 if(def.status==='chill'){
  if(player)chillPlayer(def.name);
 }else if(def.status){
  const type=def.status==='curse'?pick(['poison','burn','bleed']):def.status;
  applyStatus(player?{name:'You',statuses:s.statuses}:target,type);
 }
}

// Pixel-art terrain glyphs, painted into cached terrain. Small motes animate above it.
function drawHazard(ctx,px,py,type,ready=true,spent=false){
 const d=hazardRegistry[type];
 ctx.save();
 const r=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(px+x,py+y,w,h);};
 const line=(c,pts,w=1)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(px+x+.5,py+y+.5):ctx.moveTo(px+x+.5,py+y+.5));ctx.stroke();};
 // Universal corner marks identify hazards even in monochrome.
 r('#211b20',1,1,3,1);r('#211b20',1,1,1,3);r('#211b20',16,18,3,1);r('#211b20',18,16,1,3);
 const mark=ready?d.color:'#746e71';
 r(mark,2,2,3,1);r(mark,2,2,1,3);r(mark,15,17,3,1);r(mark,17,15,1,3);
 if(!ready)ctx.globalAlpha=.68;
 switch(type){
 case 'pressure':
  r('#211e24',4,4,12,12);r('#6b6461',5,5,10,10);r('#92877b',6,6,8,7);r('#544b49',6,13,8,2);
  r('#b7aa8c',6,6,8,1);r('#393238',8,9,4,2);r(mark,9,9,2,1);r('#2e282a',5,5,1,1);r('#2e282a',14,14,1,1);break;
 case 'spikes':
  r('#32292b',3,5,14,10);r('#716267',4,6,12,8);
  for(let y=7;y<=12;y+=5)for(let x=5;x<=13;x+=4){r('#201c23',x,y,3,2);if(!spent){r('#9ea5ac',x+1,y-2,1,3);r('#e1e3df',x+1,y-3,1,1);}}break;
 case 'spores':
  r('#30442c',4,12,12,4);
  for(const [x,y] of [[4,8],[9,5],[13,10]]){r('#536037',x+1,y+3,2,4);r('#3a6a39',x,y+1,5,3);r('#85ac53',x+1,y,3,3);r('#e0d98a',x+2,y,1,1);}break;
 case 'thorns':
  line('#283d2d',[[3,13],[7,8],[11,12],[16,6]],3);line('#748048',[[3,12],[7,7],[11,11],[16,5]]);
  for(const [x,y] of [[5,10],[8,8],[11,11],[14,8]]){r('#c1ae78',x,y-3,1,3);r('#84494a',x+1,y+1,2,1);}break;
 case 'thinIce':
  r('#486b82',3,4,14,12);r(spent?'#263c52':'#83bbd2',4,5,12,10);r('#d0eff7',5,5,10,1);
  line('#284e67',[[9,5],[8,9],[11,11],[9,15]]);line('#284e67',[[4,11],[8,9],[13,8],[16,10]]);if(spent)r('#192b3d',8,9,4,4);break;
 case 'frost':
  r('#273c50',4,10,12,6);r('#6796b0',5,9,10,2);r('#b6e7f8',6,8,8,1);r('#46758f',6,12,8,2);
  for(const [x,y] of [[6,5],[10,3],[14,6]]){r('#8ccde7',x,y,1,4);r('#e4fbff',x,y,1,1);}break;
 case 'embers':
  r('#3e2526',3,6,14,9);r('#6c362a',5,5,10,11);
  for(const [x,y] of [[4,8],[8,6],[12,10],[7,13],[14,7]]){r('#b64b28',x,y,3,2);r('#ffb344',x+1,y,1,1);}break;
 case 'emberVent':
  r('#35262b',3,10,14,6);r('#91563a',4,9,12,2);r('#2b2027',5,11,10,3);
  r('#a73924',7,5,6,7);r('#ed762a',8,3,4,8);r('#ffd17c',9,6,2,5);break;
 case 'curse':
  line('#6e4189',[[4,10],[10,4],[16,10],[10,16],[4,10]]);line('#cd87e6',[[6,10],[10,6],[14,10],[10,14],[6,10]]);
  r('#58386f',8,8,4,4);r('#f3c2fb',9,9,2,2);r('#b56ad1',9,3,2,1);r('#b56ad1',9,16,2,1);break;
 case 'rift':
  line('#24192e',[[6,4],[10,7],[8,11],[13,15]],5);line('#71449c',[[6,4],[10,7],[8,11],[13,15]],3);line('#e5a1fa',[[6,4],[10,7],[8,11],[13,15]]);
  r('#aa65cb',3,7,2,1);r('#aa65cb',14,10,2,1);break;
 }
 ctx.restore();
}
function animateHazard(ctx,px,py,h){
 if(!hazardReady(h))return;
 const frame=(Math.floor(performance.now()/125)+h.x*3+h.y*5)%8;
 if(frame>3)return;
 ctx.save();ctx.globalAlpha=.55+frame*.12;ctx.fillStyle=hazardRegistry[h.type].color;
 ctx.fillRect(px+3,py+3,1,1);ctx.fillRect(px+16,py+16,1,1);
 if(!['pressure','spikes','thinIce'].includes(h.type))ctx.fillRect(px+8+frame,py+6-frame,1,1);
 ctx.restore();
}
let hazardGuideFloor=null;
function renderHazardGuide(){
 const root=$('hazardGuide');if(!root||hazardGuideFloor===s.floor)return;
 hazardGuideFloor=s.floor;
 root.innerHTML='<div class="bestiary-heading"><span class="ruby">◆</span><div><h2>Hazard Guide</h2><p>Recognize marked terrain before crossing it.</p></div></div><p class="hazard-intro">Hazards trigger on entry, not while waiting. Enemies can trigger them too. Bright corner marks indicate an armed hazard; dim marks indicate recovery or a spent trap. Every generated floor retains connected safe routes.</p>'+biomes.map(b=>{
  const entries=Object.entries(hazardRegistry).filter(([,d])=>d.biome===b.id).map(([type,d])=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=20;
   const ctx=canvas.getContext('2d');ctx.fillStyle=b.floor;ctx.fillRect(0,0,20,20);drawHazard(ctx,0,0,type);
   const effect={poison:'Poison (2 damage/turn, 4 turns)',bleed:'Bleeding (3 turns, scales with maximum HP)',burn:'Burn (3 damage/turn, 3 turns)',chill:'Player ability cooldown +1, at most once every 3 turns (enemies take damage only)',curse:'Random poison, burn or bleed'}[d.status]||'Physical damage only';
   const damage=hazardDamage(type,Math.max(s.floor,b.start));
   return '<article class="hazard-card"><img alt="" src="'+canvas.toDataURL()+'"><div><h3>'+esc(d.name)+'</h3><p>'+esc(d.description)+'</p><p class="hazard-mechanics">'+damage+' direct damage · '+(d.reset?d.reset+'-turn recovery':'Single use')+'</p><p>'+esc(effect)+'</p></div></article>';
  }).join('');
  return '<section class="hazard-group"><h3>'+esc(b.name)+'</h3>'+entries+'</section>';
 }).join('')+'<p class="bestiary-footnote">Direct damage ignores armor and dodge; damage increases by 1 every ten floors, capped at +4. Values are for the current depth or the biome’s first floor, whichever is deeper. Status effects use normal combat rules. Previewing a biome with B never changes actual hazard types.</p>';
}

// EXPLORATION ECONOMY — finite, persistent opportunities.
const economyRarity={Common:75,Uncommon:125,Rare:235,Epic:420,Legendary:850};
const shrineNames={vitality:'Shrine of Vitality',fortune:'Shrine of Fortune',sacrifice:'Shrine of Sacrifice',restoration:'Shrine of Restoration',chaos:'Shrine of Chaos'};
const encounterNames={traveler:'Wounded Traveler',cache:'Cursed Cache',pilgrim:'Lost Pilgrim',reliquary:'Forgotten Reliquary'};
let features=[],activeFeature=null;
let featureIndex=new Map();
const econKeys=['bought','sold','spent','earned','shrines','encounters','secrets','vitality','fortune','sacrifice'];
function normalizeEconomy(){
 const old=s.economy||{};
 s.economy=Object.fromEntries(econKeys.map(k=>[k,Number.isSafeInteger(old[k])&&old[k]>=0?old[k]:0]));
 for(const [k,cap] of Object.entries({vitality:6,fortune:4,sacrifice:5}))s.economy[k]=Math.min(cap,s.economy[k]);
 const b=s.expeditionBuff;if(!b||!['atk','def'].includes(b.stat)||!Number.isInteger(b.amount)||b.amount<2||b.amount>5||!Number.isInteger(b.until)||b.until<s.floor||b.until>s.floor+1)s.expeditionBuff=null;
}
function economy(){if(!s.economy)normalizeEconomy();return s.economy;}
function econPrice(base,floor=s.floor){return Math.max(1,Math.round(base*(1+.055*(floor-1))/5)*5);}
function expeditionBonus(stat){const b=s.expeditionBuff;return b&&b.stat===stat&&b.until>=s.floor?b.amount:0;}
function potionHealing(){return Math.max(20,Math.ceil(stats().max*.26));}
function featurePoint(f){return f.kind==='secret'&&f.open?{x:f.cx,y:f.cy}:f;}
function indexFeatures(){featureIndex=new Map(features.map(f=>{const p=featurePoint(f);return [hazardKey(p.x,p.y),f]}));}
function featureAt(x,y){return featureIndex.get(hazardKey(x,y));}
function featureName(f){return f.kind==='merchant'?'The Wayfarer':f.kind==='shrine'?shrineNames[f.type]:f.kind==='encounter'?encounterNames[f.type]:f.open?'Forgotten Vault':'Sealed Stone';}
function featureNearby(){
 // Interact with the occupied tile first, then with an adjacent visible object.
 return [s,...hazardDirections.map(([dx,dy])=>({x:s.x+dx,y:s.y+dy}))].map(p=>featureAt(p.x,p.y)).find(f=>f&&(!f.used||f.kind==='merchant')&&isVisible(featurePoint(f).x,featurePoint(f).y));
}
function rewardGear(min='Rare',max='Rare'){
 const ranks=Object.keys(economyRarity),lo=ranks.indexOf(min),hi=ranks.indexOf(max);
 return pick(gear.filter(g=>ranks.indexOf(g.rarity)>=lo&&ranks.indexOf(g.rarity)<=hi)).name;
}
function gearByName(name){return gear.find(g=>g.name===name);}
function stockForFloor(floor){
 const weights=floor<6?[45,40,15,0,0]:floor<11?[20,40,33,7,0]:floor<21?[8,30,45,17,0]:[5,18,45,29,3];
 const rarities=Object.keys(economyRarity),stock=[];
 for(let i=0;i<4;i++){
  let r=rand(100),rank=0;for(;rank<weights.length-1;rank++){r-=weights[rank];if(r<0)break;}
  let pool=gear.filter(g=>g.rarity===rarities[rank]&&!stock.some(v=>v.name===g.name));
  // Prefer a slot not yet represented, without forcing rare items to appear early.
  const unused=pool.filter(g=>!stock.some(v=>gearByName(v.name).slot===g.slot));
  if(unused.length)pool=unused;
  if(!pool.length)pool=gear.filter(g=>rarities.indexOf(g.rarity)<=rank&&!stock.some(v=>v.name===g.name));
  if(!pool.length)pool=gear.filter(g=>rarities.indexOf(g.rarity)<=(floor<6?2:floor<21?3:4)&&!stock.some(v=>v.name===g.name));
  if(!pool.length)continue;
  stock.push({name:pick(pool).name,sold:false});
 }
 return stock;
}
function findSecret(){
 // A genuine 3×3 sealed annex, with a single wall door and no other connection.
 const candidates=[];
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
  if(map[y][x]!==0)continue;
  for(const [dx,dy] of hazardDirections){
   const ax=x-dx,ay=y-dy,cx=x+2*dx,cy=y+2*dy;
   if(map[ay]?.[ax]!==1||hazardAt(ax,ay)||itemAt(ax,ay)||features.some(f=>dist(f,{x:ax,y:ay})<3)||dist({x:ax,y:ay},s)<6)continue;
   if(cx<3||cy<3||cx>W-4||cy>H-4)continue;
   let ok=true;
   for(let yy=cy-2;yy<=cy+2;yy++)for(let xx=cx-2;xx<=cx+2;xx++)if(map[yy][xx]!==0)ok=false;
   if(!ok)continue;
   if(hazardDirections.filter(([a,b])=>map[y+b]?.[x+a]===1).length!==1)continue;
   candidates.push({kind:'secret',x,y,cx,cy,open:false,used:false});
  }
 }
 if(!candidates.length)return null;
 return {...pick(candidates),reward:rewardGear('Rare',s.floor>=16&&rand(100)<35?'Epic':'Rare')};
}
function generateFeatures(){
 closeFeature();features=[];indexFeatures();economy();
 const occupied=new Set([...items,...decorations,...enemies,...hazards,s].map(o=>hazardKey(o.x,o.y)));
 const place=(f,roomPool)=>{
  const spots=[];
  for(const r of roomPool)for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){
   if(map[y]?.[x]!==1||occupied.has(hazardKey(x,y))||dist({x,y},s)<2)continue;
   if(hazardDirections.filter(([dx,dy])=>map[y+dy]?.[x+dx]===1).length<2)continue;
   if(features.some(other=>dist(other,{x,y})<4))continue;
   spots.push({x,y});
  }
  if(!spots.length)return false;
  const pos=pick(spots);features.push({...f,...pos});occupied.add(hazardKey(pos.x,pos.y));indexFeatures();return true;
 };
 const shopFloor=[2,4].includes(s.floor%5);
 if(shopFloor){
  const shop={kind:'merchant',stock:stockForFloor(s.floor),discount:rand(4),potions:2,heal:true,cleanse:true,contract:true,treasury:econPrice(140)};
  // Starting chamber has no initial enemies. Fall back to another room only if necessary.
  shop.discount=rand(shop.stock.length);
  if(place(shop,rooms.slice(0,1)))say('A Wayfarer trades in the starting chamber.');
  else if(place(shop,rooms.slice(1,-1)))say('A Wayfarer is trading somewhere on this floor.');
 }
 const interior=rooms.slice(1,-1);
 if(!shopFloor||rand(100)<45)place({kind:'shrine',type:pick(Object.keys(shrineNames)),used:false,reward:rewardGear('Rare','Rare'),roll:rand(100)},interior);
 if(s.floor>1&&rand(100)<65)place({kind:'encounter',type:pick(Object.keys(encounterNames)),used:false,reward:rewardGear(s.floor<6?'Uncommon':'Rare',s.floor>=11&&rand(100)<25?'Epic':'Rare')},interior);
 if(s.floor>1&&rand(100)<50){const secret=findSecret();if(secret)features.push(secret);}
 indexFeatures();
}
function restoreFeatures(data){
 closeFeature();features=[];indexFeatures();normalizeEconomy();
 const validPos=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>0&&y>0&&x<W-1&&y<H-1;
 const occupied=new Set();
 if(!Array.isArray(data))return;
 for(const f of data.slice(0,8)){
  if(!f||!validPos(f.x,f.y)||occupied.has(hazardKey(f.x,f.y)))continue;
  const p={kind:f.kind,x:f.x,y:f.y};
  if(f.kind==='secret'){
   if(!validPos(f.cx,f.cy)||Math.abs(f.cx-f.x)+Math.abs(f.cy-f.y)!==2||(f.cx!==f.x&&f.cy!==f.y)||!gearByName(f.reward)||f.cx<2||f.cy<2||f.cx>=W-2||f.cy>=H-2)continue;
   const open=f.open===true;let ok=map[f.y][f.x]===(open?1:0);
   for(let y=f.cy-1;y<=f.cy+1;y++)for(let x=f.cx-1;x<=f.cx+1;x++)if(map[y][x]!== (open?1:0))ok=false;
   if(!ok)continue;
   Object.assign(p,{cx:f.cx,cy:f.cy,open,used:open&&f.used===true,reward:f.reward});
  }else{
   if(map[f.y][f.x]!==1||hazardAt(f.x,f.y))continue;
   if(f.kind==='merchant'){
    const stock=Array.isArray(f.stock)?f.stock.filter((v,i,a)=>v&&gearByName(v.name)&&a.findIndex(w=>w?.name===v.name)===i).slice(0,4).map(v=>({name:v.name,sold:v.sold===true})):[];
    Object.assign(p,{stock,discount:Number.isInteger(f.discount)?Math.max(0,Math.min(stock.length-1,f.discount)):0,potions:Number.isInteger(f.potions)?Math.max(0,Math.min(2,f.potions)):0,heal:f.heal===true,cleanse:f.cleanse===true,contract:f.contract===true,treasury:Number.isSafeInteger(f.treasury)?Math.max(0,Math.min(econPrice(140),f.treasury)):0});
   }else if((f.kind==='shrine'&&Object.hasOwn(shrineNames,f.type))||(f.kind==='encounter'&&Object.hasOwn(encounterNames,f.type))){
    if(!gearByName(f.reward))continue;
    Object.assign(p,{type:f.type,used:f.used===true,reward:f.reward,roll:Number.isInteger(f.roll)?Math.max(0,Math.min(99,f.roll)):99});
   }else continue;
  }
  const q=featurePoint(p),key=hazardKey(q.x,q.y);if(occupied.has(key))continue;
  occupied.add(key);occupied.add(hazardKey(f.x,f.y));features.push(p);
 }
 indexFeatures();
}
function featureThreat(){return enemies.some(e=>e.hp>0&&(dist(e,s)<=3||(dist(e,s)<=7&&hasLineOfSight(e.x,e.y,s.x,s.y))));}
function spendGold(n){if(s.gold<n)return false;s.gold-=n;economy().spent+=n;return true;}
function gainGold(n){s.gold+=n;economy().earned+=n;}
function giveGear(name){const g=gearByName(name);if(g)s.inventory.push({...g});}
function recoverHealth(amount){const healed=Math.max(0,Math.min(stats().max-s.hp,amount));s.hp+=healed;return healed;}
function featureCost(f,index){const g=gearByName(f.stock[index].name);return econPrice(economyRarity[g.rarity]*(index===f.discount ? .8 : 1));}
function saleValue(it){return Math.max(1,Math.floor(econPrice(economyRarity[it.rarity]||75)*.25));}
function closeFeature(){const wasOpen=!!activeFeature;activeFeature=null;$('explorationOverlay').classList.add('hidden');$('game').inert=false;if(wasOpen&&!ended&&!$('game').classList.contains('hidden'))$('interact').focus();}
function openFeature(f){
 if(!s||ended||s.pendingUpgrades>0||f.used||!features.includes(f)||dist(featurePoint(f),s)>1||!isVisible(featurePoint(f).x,featurePoint(f).y))return;
 if(featureThreat()){say('Clear nearby enemies before investigating.');return;}
 if(f.kind==='secret'&&!f.open){
  // Door and its isolated annex are carved only when discovered.
  carve(f.x,f.y);for(let y=f.cy-1;y<=f.cy+1;y++)for(let x=f.cx-1;x<=f.cx+1;x++)carve(x,y);
  f.open=true;indexFeatures();economy().secrets++;terrainCacheKey='';reveal();say('A concealed passage opens into a forgotten vault!');turn();return;
 }
 activeFeature=f;renderFeature();$('game').inert=true;$('explorationOverlay').classList.remove('hidden');$('explorationClose').focus();
}
function featureOptions(f){
 const e=economy(),price=n=>econPrice(n),max=stats().max,cost=Math.max(1,Math.ceil(max*.20)),gold=s.gold;
 const rows=[];
 const option=(id,title,detail,enabled,apply)=>rows.push({id,title,detail,enabled,apply});
 const paid=(id,title,detail,n,enabled,apply)=>option(id,title,detail+' · '+n+' G',enabled&&gold>=n,()=>{if(!spendGold(n))return false;apply();return true;});
 if(f.kind==='merchant'){
  f.stock.forEach((v,i)=>{const g=gearByName(v.name);paid('buy'+i,(i===f.discount?'◆ SALE · ':'')+g.name+' ['+g.rarity+']',g.slot.toUpperCase()+' · '+gearDetails(g)+' · Equipped: '+(s.equipment[g.slot]?.name||'None')+(v.sold?' · SOLD':''),featureCost(f,i),!v.sold,()=>{v.sold=true;giveGear(g.name);e.bought++;say('Purchased '+g.name+'.');});});
  paid('potion','Healing potion','Restore '+potionHealing()+' HP when used · '+f.potions+' remaining',price(45),f.potions>0,()=>{f.potions--;s.potions++;e.bought++;say('Purchased a healing potion.');});
  paid('heal','Field treatment','Restore up to '+Math.ceil(max*.30)+' HP · once per shop',price(65),f.heal&&s.hp<max,()=>{f.heal=false;say('The Wayfarer restores '+recoverHealth(Math.ceil(max*.30))+' HP.');});
  paid('cleanse','Purifying draught','Remove active damage-over-time effects · once per shop',price(35),f.cleanse&&s.statuses.length>0,()=>{f.cleanse=false;s.statuses=[];say('Your afflictions fade.');});
  const boost=Math.min(5,2+Math.floor(s.floor/15));
  for(const [stat,label] of [['atk','Hone your blade'],['def','Reinforce your armor']])paid('contract'+stat,label,'+'+boost+' '+(stat==='atk'?'Attack':'Defense')+' through floor '+(s.floor+1)+' · choose one preparation per shop',price(120),f.contract&&!expeditionBonus('atk')&&!expeditionBonus('def'),()=>{f.contract=false;s.expeditionBuff={stat,amount:boost,until:s.floor+1};say('Wayfarer preparation: +'+boost+' '+stat.toUpperCase()+'.');});
  s.inventory.forEach((it,i)=>{const n=saleValue(it);option('sell'+i,'Sell '+it.name,'Receive '+n+' G · merchant purse '+f.treasury+' G',f.treasury>=n,()=>{if(f.treasury<n)return false;f.treasury-=n;s.inventory.splice(i,1);gainGold(n);e.sold++;say('Sold '+it.name+' for '+n+' gold.');return true;});});
 }else if(f.kind==='shrine'){
  if(f.type==='vitality')paid('bless','Vitality blessing','Permanent +5 base maximum HP and +5 current HP · '+e.vitality+'/6 used',price(160),e.vitality<6,()=>{s.max+=5;s.hp+=5;e.vitality++;});
  if(f.type==='fortune')paid('bless','Fortune blessing','Permanent +8 fortune (kill gold; half bonus on gold chests) · '+e.fortune+'/4 used',price(120),e.fortune<4,()=>{s.fortune+=8;e.fortune++;});
  if(f.type==='sacrifice')option('bless','Blood offering','Lose '+cost+' HP (cannot be fatal); gain permanent +1 attack · '+e.sacrifice+'/5 used',e.sacrifice<5&&s.hp>cost,()=>{s.hp-=cost;s.atk++;e.sacrifice++;return true;});
  if(f.type==='restoration')paid('bless','Restoration','Heal up to '+Math.ceil(max*.35)+' HP and cleanse afflictions',price(75),s.hp<max||s.statuses.length>0,()=>{recoverHealth(Math.ceil(max*.35));s.statuses=[];});
  if(f.type==='chaos')paid('bless','Invoke chaos','50% Rare gear · 30% '+price(150)+' G · 20% lose '+cost+' HP. Cannot be fatal.',price(100),s.hp>cost,()=>{if(f.roll<50){giveGear(f.reward);say('The shrine yields '+f.reward+'.');}else if(f.roll<80){gainGold(price(150));say('Gold pours from the altar.');}else{s.hp-=cost;say('The shrine claims '+cost+' HP.');}});
  // A shrine always offers a modest alternative if its main blessing is capped or unaffordable.
  option('rest','Quiet prayer','Restore up to '+Math.ceil(max*.08)+' HP; consumes this shrine',s.hp<max,()=>{recoverHealth(Math.ceil(max*.08));return true;});
 }else if(f.kind==='encounter'){
  if(f.type==='traveler'){
   const count=gearByName(f.reward).rarity==='Uncommon'?1:2;
   option('help','Share supplies','Give '+count+' potion(s); receive '+f.reward,s.potions>=count,()=>{s.potions-=count;giveGear(f.reward);return true;});
   option('listen','Hear their story','Receive '+price(35)+' G and leave the traveler in peace',true,()=>{gainGold(price(35));return true;});
  }else if(f.type==='cache'){
   option('force','Break the curse','Lose '+cost+' HP for '+f.reward+' and '+price(45)+' G; cannot be fatal',s.hp>cost,()=>{s.hp-=cost;giveGear(f.reward);gainGold(price(45));return true;});
   option('salvage','Salvage the outer compartment','Receive '+price(60)+' G without injury',true,()=>{gainGold(price(60));return true;});
  }else if(f.type==='pilgrim'){
   paid('trade','Offer supplies','Receive 2 potions and restore up to '+Math.ceil(max*.15)+' HP',price(85),true,()=>{s.potions+=2;recoverHealth(Math.ceil(max*.15));});
   option('talk','Accept a parting gift','Receive 1 potion',true,()=>{s.potions++;return true;});
  }else if(f.type==='reliquary'){
   paid('unlock','Offer gold to the reliquary','Receive '+f.reward+' and 1 potion',price(145),true,()=>{giveGear(f.reward);s.potions++;});
   option('salvage','Gather loose treasure','Receive '+price(55)+' G',true,()=>{gainGold(price(55));return true;});
  }
 }else if(f.kind==='secret'){
  option('claim','Claim the relic','Receive '+f.reward+' and 1 potion',true,()=>{giveGear(f.reward);s.potions++;return true;});
  option('gold','Take the coin hoard','Receive '+price(160)+' G instead',true,()=>{gainGold(price(160));return true;});
 }
 return rows;
}
const featureLore={vitality:'The stone pulses like a living heart.',fortune:'Gilded offerings glimmer beneath the dust.',sacrifice:'A crimson basin demands a measured offering.',restoration:'Cool water gathers in a silver basin.',chaos:'The altar whispers three possible fates.',traveler:'A wounded adventurer offers a token of gratitude.',cache:'A black seal binds the valuable contents of a chest.',pilgrim:'A weary pilgrim carries supplies for the descent.',reliquary:'A forgotten relic rests behind an ancient offering bowl.'};
function renderFeature(){
 const f=activeFeature;if(!f)return;
 $('explorationTitle').textContent=featureName(f);$('explorationFunds').textContent=s.gold+' G · '+s.hp+' / '+stats().max+' HP · '+s.potions+' potions';
 $('explorationIntro').textContent=f.kind==='merchant'?'Limited stock. Prices reflect the depth of the dungeon. Sell unequipped gear, but the Wayfarer has a finite purse.':f.kind==='secret'?'A hidden chamber rewards your careful exploration. Choose equipment and a potion, or the coin hoard.':featureLore[f.type]+' Choose one offering, or leave it untouched.';
 const rows=featureOptions(f),html=row=>'<button class="exploration-option" data-feature-action="'+esc(row.id)+'"'+(row.enabled?'':' disabled')+'><strong>'+esc(row.title)+'</strong><small>'+esc(row.detail)+'</small></button>';
 $('explorationOptions').innerHTML=f.kind==='merchant'?'<h3>Wares & services</h3>'+rows.filter(r=>!r.id.startsWith('sell')).map(html).join('')+'<h3>Sell unequipped gear</h3>'+(rows.some(r=>r.id.startsWith('sell'))?rows.filter(r=>r.id.startsWith('sell')).map(html).join(''):'<p class="muted">Nothing to sell.</p>'):rows.map(html).join('');
}
function resolveFeature(id){
 const f=activeFeature;if(!f||ended||s.pendingUpgrades||f.used||!features.includes(f)||dist(featurePoint(f),s)>1||featureThreat()){closeFeature();return false;}
 const row=featureOptions(f).find(r=>r.id===id);if(!row||!row.enabled)return false;
 if(!row.apply())return false;
 if(f.kind==='merchant'){render();renderFeature();scheduleSave();return true;}
 f.used=true;const e=economy();if(f.kind==='shrine')e.shrines++;else if(f.kind==='encounter')e.encounters++;
 say(featureName(f)+' has been resolved.');closeFeature();turn();return true;
}
function drawFeature(ctx,px,py,f,biome){
 const r=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(px+x,py+y,w,h);};
 const gold='#d1ad64',bright='#f7dea2',dark='#33272b';
 ctx.save();
 if(f.kind==='secret'&&!f.open){
  // A small deliberate masonry clue, not a glowing treasure marker.
  r('#65544a',6,7,8,8);r('#30292b',7,8,6,6);r('#9c855d',9,8,2,6);r('#9c855d',7,10,6,2);r('#d2b77b',9,10,2,2);
 }else if(f.kind==='merchant'){
  r('#1c151b',2,17,16,2);r('#382830',4,7,12,10);r('#6b4654',5,4,10,9);r('#aa7882',7,2,6,3);r('#251d25',7,6,6,5);r('#e0c18c',8,8,1,1);r('#e0c18c',11,8,1,1);
  r('#37291f',2,12,16,5);r('#966b43',3,12,14,2);r('#583d2d',4,15,12,3);r(gold,3,11,4,2);r('#719d87',13,9,3,3);r('#bcc6b1',14,8,1,1);
 }else if(f.kind==='shrine'){
  const colors={vitality:'#e05b68',fortune:'#e7c15c',sacrifice:'#af3b50',restoration:'#77cddd',chaos:'#ad76e3'};const c=f.used?'#6b6568':colors[f.type];
  r('#201a23',3,16,14,3);r('#534958',4,14,12,3);r('#887889',5,13,10,1);r('#3d3544',6,7,8,6);r('#71647a',6,6,8,2);r(c,8,3,4,9);r(c,6,5,8,5);r(f.used?'#817b81':'#f1e1d4',9,4,2,3);r(dark,8,12,4,2);
 }else if(f.kind==='encounter'&&['traveler','pilgrim'].includes(f.type)){
  r('#251b20',3,17,14,2);r('#514659',5,8,10,9);r('#85718a',6,5,8,8);r('#a28c9e',8,3,4,3);r('#382d38',8,7,4,3);r('#c5b093',9,8,2,1);r('#6d5039',14,7,2,10);r('#c8a66d',14,6,3,1);if(!f.used)r(bright,4,4,2,2);
 }else{
  r('#221a20',2,16,16,3);r('#4f302f',3,7,14,9);r('#985c44',4,8,12,7);r(f.used?'#594a43':gold,3,7,14,2);r('#36232a',4,11,12,1);r(gold,9,10,3,4);r(f.used?'#3b3233':bright,10,11,1,2);if(f.used){r('#201b21',4,6,12,4);r('#5d4944',4,5,12,1);}
 }
 // Small interaction glint only for unspent, visible floor objects.
 if(!f.used&&f.kind!=='secret'){r(gold,1,1,2,1);r(gold,1,1,1,3);r(gold,17,16,2,1);r(gold,18,14,1,3);}
 ctx.restore();
}
function renderExplorationGuide(){
 const e=economy(),p=features.filter(f=>{const q=featurePoint(f);return seen[q.y]?.[q.x]&&(f.kind!=='secret'||f.open);});
 $('explorationGuide').innerHTML='<div class="bestiary-heading"><span class="ruby">◆</span><div><h2>Exploration</h2><p>Trade, bargains and hidden vaults.</p></div></div><div class="exploration-record"><b>RUN RECORD</b><p>Purchases: '+e.bought+' · Sold: '+e.sold+'</p><p>Gold spent: '+e.spent+' · Gold earned from trade/events: '+e.earned+'</p><p>Shrines: '+e.shrines+' · Encounters: '+e.encounters+' · Secrets opened: '+e.secrets+'</p></div>'+(s.expeditionBuff&&s.expeditionBuff.until>=s.floor?'<p class="expedition-buff">Preparation: +'+s.expeditionBuff.amount+' '+s.expeditionBuff.stat.toUpperCase()+' through floor '+s.expeditionBuff.until+'</p>':'')+'<h3>Known opportunities on this floor</h3>'+(p.length?p.map(f=>'<p>'+esc(featureName(f))+' · '+(f.used?'Resolved':'Available')+'</p>').join(''):'<p class="muted">Nothing discovered yet.</p>')+'<h3>The Wayfarer</h3><p>Merchants appear on floors 2 and 4 of each five-floor cycle. They have finite gear, two potions, treatment, cleansing and an optional preparation lasting through the next floor. They buy unequipped gear at 25% of standard price, within their purse limit.</p><h3>Healing potions</h3><p>Restore 20 HP or 26% of maximum HP, whichever is greater (currently '+potionHealing()+' HP).</p><h3>Ancient shrines</h3><p>Choose one blessing or a small free prayer. Permanent vitality, fortune and sacrifice blessings are limited per run.</p><h3>Hidden vaults</h3><p>Look for a small golden cross carved into masonry. Stand beside it and press E. Not every floor contains a vault.</p><h3>Chance encounters</h3><p>Trade health, gold or supplies for rewards. All choices state their costs; leaving costs nothing. Clear enemies nearby before interacting.</p>';
}

function generate(){
 closeFeature();selectedTarget=null;features=[];indexFeatures();
 hazards=[];indexHazards();
 const size=dungeonSize(s.floor);
 W=size.width;
 H=size.height;
 enemyHitEffects=new WeakMap();
 enemyHitUntil=0;
 deathParticles=[];
 lightingCache.clear();
 attackEffects=[];
 playerHitUntil=0;
 floatingText=[];
 map=Array.from({length:H},()=>Array(W).fill(0));seen=Array.from({length:H},()=>Array(W).fill(false));rooms=[];enemies=[];items=[];
 for(let tries=0;tries<350&&rooms.length<size.rooms;tries++){
  let w=5+rand(7),h=4+rand(6),x=1+rand(W-w-2),y=1+rand(H-h-2);
  if(rooms.some(r=>x<r.x+r.w+1&&x+w+1>r.x&&y<r.y+r.h+1&&y+h+1>r.y))continue;
  let r={x,y,w,h,cx:x+Math.floor(w/2),cy:y+Math.floor(h/2)};
  carveRoom(r,rooms.length===0);
  if(rooms.length)connect(rooms[rooms.length-1],r);
  rooms.push(r);
 }
 if(rooms.length<2){
  rooms=[{x:2,y:3,w:8,h:7,cx:6,cy:6},{x:19,y:12,w:9,h:7,cx:23,cy:15}];
  for(let r of rooms)for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)carve(x,y);
  connect(rooms[0],rooms[1]);
 }
 // Reduce isolated single-tile walls.
 const isolatedWalls=[];

 for(let y=1;y<H-1;y++){
  for(let x=1;x<W-1;x++){
   if(map[y][x]!==0)continue;

   let isolated=true;

   for(let dy=-1;dy<=1;dy++){
    for(let dx=-1;dx<=1;dx++){
     if(dx===0&&dy===0)continue;
     if(map[y+dy][x+dx]===0)isolated=false;
    }
   }

   if(isolated&&rand(100)<75){
    isolatedWalls.push({x,y});
   }
  }
 }

 for(const wall of isolatedWalls){
  carve(wall.x,wall.y);
 }

 s.x=rooms[0].cx;s.y=rooms[0].cy;
 let last=rooms[rooms.length-1];

 if(s.floor%5===0){
  carveRoom(last,true);
 }

 map[last.cy][last.cx]=3;
 let types=getMonsterPool(getBiome(s.floor).id);
 if(s.floor===1)types=types.filter(n=>['Goblin','Skeleton','Cave Spider'].includes(n));
 else if(s.floor===2)types=types.filter(n=>n!=='Wraith');
 for(let i=1;i<rooms.length;i++){
  const r=rooms[i];
  const spots=[];

  for(let y=r.y;y<r.y+r.h;y++){
   for(let x=r.x;x<r.x+r.w;x++){
    if(map[y][x]===1&&!enemyAt(x,y)){
     spots.push({x,y});
    }
   }
  }

  if(spots.length){
   const spot=pick(spots);
   enemies.push(
    makeEnemy(pick(types),spot.x,spot.y)
   );
  }
 }
 if(s.floor%5===0){enemies.push(makeEnemy(getBiomeBoss(getBiome(s.floor).id),last.cx,last.cy,true));say('A terrible presence guards the stairs!')}
 for(let i=0;i<size.treasure;i++){let r=pick(rooms),x=r.x+rand(r.w),y=r.y+rand(r.h);if(map[y][x]===1&&dist({x,y},s)>2)placeItem({type:rand(s.floor<=5?3:6)?'chest':'potion'},x,y)}
 generateDecorations();
 generateHazards();
 generateFeatures();
 reveal();
}
const eliteModifiers=[
 {id:'brutal',name:'Brutal',description:'Deals increased damage.'},
 {id:'armored',name:'Armored',description:'Has increased defense and health.'},
 {id:'swift',name:'Swift',description:'Moves and attacks aggressively.'},
 {id:'vampiric',name:'Vampiric',description:'Restores health when dealing damage.'},
 {id:'cursed',name:'Cursed',description:'Can inflict status effects.'}
];

// MONSTER REGISTRY - single source of truth for spawning, combat, saves and Bestiary.
const monsterRegistry=Object.freeze({
 "Goblin": {
  "biome": "forgotten",
  "hp": 12,
  "atk": 4,
  "xp": 12,
  "kind": "none",
  "chance": 0,
  "abilityName": "None",
  "description": "A scavenger that hunts in the dark.",
  "def": 1
 },
 "Skeleton": {
  "biome": "forgotten",
  "hp": 16,
  "atk": 5,
  "xp": 16,
  "kind": "none",
  "chance": 0,
  "abilityName": "None",
  "description": "An animated warrior bound to the dungeon.",
  "def": 2
 },
 "Cave Spider": {
  "biome": "forgotten",
  "hp": 10,
  "atk": 6,
  "xp": 14,
  "kind": "poison",
  "chance": 25,
  "abilityName": "Venom",
  "description": "A lurking predator whose venom weakens its prey.",
  "def": 0
 },
 "Orc": {
  "biome": "forgotten",
  "hp": 22,
  "atk": 7,
  "xp": 22,
  "kind": "none",
  "chance": 0,
  "abilityName": "None",
  "description": "A brutal warrior with powerful attacks.",
  "def": 2
 },
 "Dark Acolyte": {
  "biome": "forgotten",
  "hp": 17,
  "atk": 8,
  "xp": 23,
  "kind": "rangedBurn",
  "chance": 25,
  "abilityName": "Dark Fire",
  "description": "A servant of forbidden powers.",
  "def": 1
 },
 "Wraith": {
  "biome": "forgotten",
  "hp": 20,
  "atk": 8,
  "xp": 28,
  "kind": "bleed",
  "chance": 20,
  "abilityName": "Spectral Rend",
  "description": "A restless spirit that drains the living.",
  "def": 3
 },
 "DUNGEON OVERLORD": {
  "biome": "forgotten",
  "hp": 75,
  "atk": 12,
  "xp": 120,
  "kind": "boss",
  "chance": 0,
  "boss": true,
  "abilityName": "Crushing Strike",
  "pulse": "Dark Pulse",
  "pulseStatus": "curse",
  "minion": "Goblin",
  "description": "The ancient ruler of the Forgotten Depths.",
  "def": 5
 },
 "Sporeling": {
  "biome": "roots",
  "hp": 12,
  "atk": 4,
  "def": 0,
  "xp": 14,
  "kind": "poison",
  "chance": 30,
  "abilityName": "Spore Cloud",
  "description": "A walking fungal colony that scatters poisonous spores with every swipe."
 },
 "Root Stalker": {
  "biome": "roots",
  "hp": 17,
  "atk": 6,
  "def": 1,
  "xp": 19,
  "kind": "swift",
  "chance": 0,
  "abilityName": "Root Skitter",
  "description": "A knot of living roots that scuttles through the undergrowth on hooked limbs."
 },
 "Thornback": {
  "biome": "roots",
  "hp": 24,
  "atk": 5,
  "def": 3,
  "xp": 24,
  "kind": "bleed",
  "chance": 25,
  "abilityName": "Barbed Claws",
  "description": "A squat beast armored in thorny bark; its barbs tear through exposed flesh."
 },
 "Rotcrawler": {
  "biome": "roots",
  "hp": 15,
  "atk": 6,
  "def": 1,
  "xp": 18,
  "kind": "poison",
  "chance": 40,
  "abilityName": "Rot Venom",
  "description": "A pale burrowing scavenger whose venom carries the rot of the ancient forest."
 },
 "Hollow Druid": {
  "biome": "roots",
  "hp": 16,
  "atk": 5,
  "def": 1,
  "xp": 24,
  "kind": "rangedPoison",
  "chance": 25,
  "abilityName": "Spore Bolt",
  "description": "An ancient keeper consumed by the roots, hurling toxic spores from afar."
 },
 "Ancient Ent": {
  "biome": "roots",
  "hp": 31,
  "atk": 5,
  "def": 4,
  "xp": 31,
  "kind": "regen",
  "chance": 0,
  "abilityName": "Root Renewal",
  "description": "A walking tree husk that slowly repairs its splintered bark while in combat."
 },
 "Frost Revenant": {
  "biome": "frozen",
  "hp": 18,
  "atk": 6,
  "def": 1,
  "xp": 21,
  "kind": "chill",
  "chance": 30,
  "abilityName": "Grave Chill",
  "description": "A long-dead warrior animated by ice, with a touch that delays active class abilities."
 },
 "Ice Crawler": {
  "biome": "frozen",
  "hp": 13,
  "atk": 6,
  "def": 1,
  "xp": 18,
  "kind": "swift",
  "chance": 0,
  "abilityName": "Ice Skitter",
  "description": "A many-legged crystal predator that darts across the frozen stone."
 },
 "Frozen Knight": {
  "biome": "frozen",
  "hp": 26,
  "atk": 6,
  "def": 4,
  "xp": 29,
  "kind": "heavy",
  "chance": 20,
  "abilityName": "Glacial Cleave",
  "description": "A frostbound guardian whose heavy sword can deliver crushing blows."
 },
 "Crystal Golem": {
  "biome": "frozen",
  "hp": 34,
  "atk": 5,
  "def": 5,
  "xp": 34,
  "kind": "none",
  "chance": 0,
  "abilityName": "Crystal Armor",
  "description": "A dense assemblage of ancient ice crystals; slow but exceptionally durable."
 },
 "Frost Witch": {
  "biome": "frozen",
  "hp": 15,
  "atk": 5,
  "def": 1,
  "xp": 25,
  "kind": "rangedChill",
  "chance": 30,
  "abilityName": "Frost Bolt",
  "description": "A spectral witch who hurls chilling bolts through clear corridors."
 },
 "Glacial Wraith": {
  "biome": "frozen",
  "hp": 20,
  "atk": 7,
  "def": 2,
  "xp": 28,
  "kind": "bleed",
  "chance": 25,
  "abilityName": "Rime Shards",
  "description": "A torn spirit carrying razor-sharp shards of frozen burial stone."
 },
 "Cinder Imp": {
  "biome": "ashen",
  "hp": 13,
  "atk": 6,
  "def": 0,
  "xp": 18,
  "kind": "burn",
  "chance": 30,
  "abilityName": "Cinder Claws",
  "description": "A small ember-born trickster whose claws leave smoldering wounds."
 },
 "Ash Revenant": {
  "biome": "ashen",
  "hp": 20,
  "atk": 7,
  "def": 2,
  "xp": 24,
  "kind": "bleed",
  "chance": 25,
  "abilityName": "Charred Blade",
  "description": "A skeletal soldier emerging from centuries of ash, wielding a jagged blade."
 },
 "Hellhound": {
  "biome": "ashen",
  "hp": 19,
  "atk": 7,
  "def": 1,
  "xp": 25,
  "kind": "swift",
  "chance": 0,
  "abilityName": "Pursuit",
  "description": "A coal-black hound that closes the distance with terrifying speed."
 },
 "Magma Golem": {
  "biome": "ashen",
  "hp": 36,
  "atk": 6,
  "def": 4,
  "xp": 37,
  "kind": "burn",
  "chance": 30,
  "abilityName": "Molten Fists",
  "description": "A towering mass of volcanic rock with molten seams running through its body."
 },
 "Ember Cultist": {
  "biome": "ashen",
  "hp": 17,
  "atk": 6,
  "def": 1,
  "xp": 27,
  "kind": "rangedBurn",
  "chance": 30,
  "abilityName": "Ember Bolt",
  "description": "A devoted pyromancer who casts burning bolts from a distance."
 },
 "Infernal Knight": {
  "biome": "ashen",
  "hp": 28,
  "atk": 8,
  "def": 3,
  "xp": 36,
  "kind": "heavy",
  "chance": 25,
  "abilityName": "Hellforged Cleave",
  "description": "A horned knight clad in scorched plate and armed with a furnace-hot greatsword."
 },
 "Voidling": {
  "biome": "abyss",
  "hp": 15,
  "atk": 7,
  "def": 1,
  "xp": 21,
  "kind": "swift",
  "chance": 0,
  "abilityName": "Void Skitter",
  "description": "A small many-eyed creature that slithers quickly between pockets of darkness."
 },
 "Flesh Horror": {
  "biome": "abyss",
  "hp": 30,
  "atk": 7,
  "def": 2,
  "xp": 34,
  "kind": "bleed",
  "chance": 30,
  "abilityName": "Rending Maw",
  "description": "An unsettling mass of flesh and teeth that rends armor with hooked claws."
 },
 "Abyssal Watcher": {
  "biome": "abyss",
  "hp": 18,
  "atk": 6,
  "def": 2,
  "xp": 29,
  "kind": "rangedCurse",
  "chance": 25,
  "abilityName": "Baleful Gaze",
  "description": "A hovering eye that projects a malignant curse through unobstructed space."
 },
 "Corrupted Knight": {
  "biome": "abyss",
  "hp": 31,
  "atk": 8,
  "def": 4,
  "xp": 39,
  "kind": "heavy",
  "chance": 25,
  "abilityName": "Obsidian Cleave",
  "description": "An armored champion whose fractured sword channels the power of the void."
 },
 "Soul Eater": {
  "biome": "abyss",
  "hp": 22,
  "atk": 7,
  "def": 2,
  "xp": 32,
  "kind": "drain",
  "chance": 0,
  "abilityName": "Soul Drain",
  "description": "A drifting specter that restores its own health by stealing vitality."
 },
 "Eldritch Abomination": {
  "biome": "abyss",
  "hp": 38,
  "atk": 7,
  "def": 3,
  "xp": 44,
  "kind": "curse",
  "chance": 30,
  "abilityName": "Unholy Touch",
  "description": "A many-limbed nightmare whose touch inflicts a random debilitating affliction."
 },
 "Rootbound Colossus": {
  "biome": "roots",
  "hp": 87,
  "atk": 13,
  "def": 6,
  "xp": 135,
  "kind": "boss",
  "chance": 0,
  "abilityName": "Rootbreaker",
  "description": "A colossal ancient tree animated by the decay beneath its roots.",
  "boss": true,
  "pulse": "Spore Eruption",
  "pulseStatus": "poison",
  "minion": "Sporeling"
 },
 "Frostbound Monarch": {
  "biome": "frozen",
  "hp": 93,
  "atk": 13,
  "def": 7,
  "xp": 145,
  "kind": "boss",
  "chance": 0,
  "abilityName": "Glacial Judgment",
  "description": "The frozen ruler of a buried kingdom, bound to its throne by eternal ice.",
  "boss": true,
  "pulse": "Rime Tempest",
  "pulseStatus": "bleed",
  "minion": "Ice Crawler"
 },
 "Infernal Tyrant": {
  "biome": "ashen",
  "hp": 98,
  "atk": 15,
  "def": 6,
  "xp": 155,
  "kind": "boss",
  "chance": 0,
  "abilityName": "Hellfire Cleave",
  "description": "An infernal warlord forged in the furnaces beneath the forgotten world.",
  "boss": true,
  "pulse": "Inferno Pulse",
  "pulseStatus": "burn",
  "minion": "Cinder Imp"
 },
 "The Hollow Sovereign": {
  "biome": "abyss",
  "hp": 108,
  "atk": 15,
  "def": 7,
  "xp": 170,
  "kind": "boss",
  "chance": 0,
  "abilityName": "Reality Rend",
  "description": "An ancient sovereign whose crown is a rift into the endless darkness.",
  "boss": true,
  "pulse": "Void Cataclysm",
  "pulseStatus": "curse",
  "minion": "Voidling"
 }
});
function getMonsterPool(biomeId){
 return Object.keys(monsterRegistry).filter(name=>{
  const m=monsterRegistry[name];
  return m.biome===biomeId&&!m.boss;
 });
}
function getBiomeBoss(biomeId){
 return Object.keys(monsterRegistry).find(name=>{
  const m=monsterRegistry[name];return m.biome===biomeId&&m.boss;
 })||'DUNGEON OVERLORD';
}
function monsterStatsAt(name,floor){
 const m=monsterRegistry[name];
 if(!m)throw Error('Unknown monster: '+name);
 const k=Math.max(0,floor-1);
 return {hp:m.hp+k*4,atk:m.atk+Math.floor(Math.min(k,40)*.8+Math.max(0,k-40)*.65),def:m.def,xp:m.xp+floor*3};
}
function monsterAttackRange(e){
 return monsterRegistry[e.name]?.kind.startsWith('ranged')?3:1;
}
function monsterAbilityText(m){
 const chance=m.chance+'% on hit';
 switch(m.kind){
  case 'boss':return m.abilityName+' (warns for one turn, then +75% damage if still adjacent; retreat or interrupt with Shield Bash) · '+m.pulse+' (every 4th action: '+(m.pulseStatus==='curse'?'random poison, burn or bleed':m.pulseStatus)+') · Summon '+m.minion+' (up to 2 on every 5th action; maximum 4 living summons). Bosses close up to two tiles when at least three tiles away and resist pinning after one enemy phase.';
  case 'poison':return m.abilityName+' · Poison, '+chance;
  case 'burn':return m.abilityName+' · Burn, '+chance;
  case 'bleed':return m.abilityName+' · Bleed, '+chance;
  case 'curse':return m.abilityName+' · Random poison, burn or bleed, '+chance;
  case 'chill':return m.abilityName+' · '+chance+' to extend an active ability cooldown by 1 turn, at most once every 3 turns.';
  case 'swift':return m.abilityName+' · Moves up to 2 tiles per turn while pursuing.';
  case 'regen':return m.abilityName+' · Restores up to 4 HP every 3 turns while within 3 tiles and in line of sight.';
  case 'heavy':return m.abilityName+' · '+m.chance+'% chance of +25% damage on a successful hit.';
  case 'drain':return m.abilityName+' · Heals for 25% of actual damage dealt.';
  case 'rangedPoison':case 'rangedBurn':case 'rangedChill':case 'rangedCurse':{
   const effect=m.kind.slice(6).toLowerCase();
   return m.abilityName+' · Attacks up to 3 tiles away with an unobstructed shot (80% damage at range). '+m.chance+'% chance of '+(effect==='chill'?'delaying an active class ability by 1 turn, at most once every 3 turns':effect==='curse'?'a random poison, burn or bleed':effect)+' on hit.';
  }
  default:return m.abilityName==='None'?'None':m.abilityName+' · Naturally high defense.';
 }
}
function healMonster(e,amount,label){
 const healed=Math.max(0,Math.min(e.max-e.hp,Math.floor(amount)));
 if(!healed)return;
 e.hp+=healed;
 if(isVisible(e.x,e.y)){
  addFloatingText(e.x,e.y,'+'+healed,'healing');
  say(e.name+' '+label+' '+healed+' HP.');
 }
}
function applyMonsterStatus(kind){
 const type=kind==='curse'?pick(['poison','burn','bleed']):kind;
 if(['poison','burn','bleed'].includes(type)){
  applyStatus({name:'You',statuses:s.statuses},type);
 }
}

function makeEnemy(name,x,y,boss=false,forceNormal=false){
 let {hp,atk,def,xp}=monsterStatsAt(name,s.floor);
 let elite=!boss&&!forceNormal&&rand(100)<(s.floor===1?5:s.floor===2?8:12);
 let modifier=elite?pick(eliteModifiers):null;
 if(modifier){
  if(modifier.id==='brutal')atk=Math.ceil(atk*1.35);
  if(modifier.id==='armored'){hp=Math.ceil(hp*1.25);def+=2}
 }
 return{name,title:modifier?modifier.name+' '+name:name,x,y,hp,max:hp,atk,def,xp,boss,elite,modifiers:modifier?[modifier.id]:[],bossTurns:0,statuses:[]};
}
const VISION_RADIUS=4;

function hasLineOfSight(x0,y0,x1,y1){
 let x=x0,y=y0;
 const dx=Math.abs(x1-x0),dy=Math.abs(y1-y0);
 const sx=Math.sign(x1-x0),sy=Math.sign(y1-y0);
 let ix=0,iy=0;

 while(ix<dx||iy<dy){
  const decision=(1+2*ix)*dy-(1+2*iy)*dx;

  if(decision===0){
   // Prevent vision through sealed diagonal corners.
   if(map[y]?.[x+sx]===0&&map[y+sy]?.[x]===0)return false;
   x+=sx;y+=sy;ix++;iy++;
  }else if(decision<0){
   x+=sx;ix++;
  }else{
   y+=sy;iy++;
  }

  // The blocking wall itself remains visible.
  if(x===x1&&y===y1)return true;

  // Nothing beyond a solid wall can be seen.
  if(map[y]?.[x]===0)return false;
 }
 return true;
}

function isVisible(x,y){
 return dist({x,y},s)<=VISION_RADIUS&&
        hasLineOfSight(s.x,s.y,x,y);
}

function reveal(){
 const minX=Math.max(0,s.x-VISION_RADIUS);
 const maxX=Math.min(W-1,s.x+VISION_RADIUS);
 const minY=Math.max(0,s.y-VISION_RADIUS);
 const maxY=Math.min(H-1,s.y+VISION_RADIUS);

 for(let y=minY;y<=maxY;y++){
  for(let x=minX;x<=maxX;x++){
   if(isVisible(x,y))seen[y][x]=true;
  }
 }
}
let saveQueue=Promise.resolve();
function saveState(){
 if(!s||ended)return saveQueue;
 let data=JSON.parse(JSON.stringify({state:s,logs,dungeon:{map,seen,rooms,enemies,items,decorations,hazards,features}}));
 saveQueue=saveQueue.catch(()=>{}).then(()=>storage.save(data));
 saveQueue.then(()=>$('saveStatus').textContent='Game saved locally.').catch(e=>say('Save error: '+e.message));
 return saveQueue;
}
function scheduleSave(){
 clearTimeout(saveTimer);
 saveTimer=setTimeout(()=>{
  saveTimer=null;
  saveState();
 },500);
}
async function loadState(){
 try{await saveQueue.catch(()=>{});let result=await storage.load();if(!result.exists){$('saveStatus').textContent='No saved adventure found yet.';return}
 // Support both original and expanded dungeon saves.
 const savedMap=result.game.dungeon?.map;
 W=DUNGEON_WIDTH;
 H=DUNGEON_HEIGHT;

 const validSizes=[[32,22]];
 for(let tier=0;tier<=5;tier++){
  validSizes.push([
   DUNGEON_WIDTH+tier*2,
   DUNGEON_HEIGHT+tier*2
  ]);
 }

 if(Array.isArray(savedMap)){
  const dimensions=validSizes.find(([w,h])=>
   savedMap.length===h&&
   savedMap.every(row=>Array.isArray(row)&&row.length===w)
  );

  if(dimensions){
   [W,H]=dimensions;
  }
 }

 closeFeature();
 selectedTarget=null;
 s=result.game.state;
 if(!s||typeof s!=='object'||Array.isArray(s))throw Error('Save data is not valid.');
 normalizeEconomy();
 s.bestiary=s.bestiary&&typeof s.bestiary==='object'&&!Array.isArray(s.bestiary)?s.bestiary:{};
 for(const [name,entry] of Object.entries(s.bestiary)){
  if(!monsterInfo[name]||!entry||typeof entry!=='object'||Array.isArray(entry)){delete s.bestiary[name];continue}
  entry.discovered=!!entry.discovered;
  for(const key of ['encountered','defeated','elites','bosses']){
   entry[key]=Number.isSafeInteger(entry[key])&&entry[key]>=0?entry[key]:0;
  }
 }
 s.abilityCooldown=Number.isFinite(s.abilityCooldown)?Math.max(0,s.abilityCooldown):0;
 s.turn=Number.isSafeInteger(s.turn)&&s.turn>=0?s.turn:0;
 s.guardUntil=Number.isSafeInteger(s.guardUntil)&&s.guardUntil>=s.turn&&s.guardUntil<=s.turn+1?s.guardUntil:undefined;
 s.lastChillTurn=Number.isSafeInteger(s.lastChillTurn)&&s.lastChillTurn>=0&&s.lastChillTurn<=s.turn?s.lastChillTurn:undefined;
 s.ascensionDryStreak=Number.isFinite(s.ascensionDryStreak)?s.ascensionDryStreak:0;
 s.upgradeRanks=s.upgradeRanks&&typeof s.upgradeRanks==='object'&&!Array.isArray(s.upgradeRanks)?s.upgradeRanks:{};
 s.pendingUpgrades=Number.isFinite(s.pendingUpgrades)?s.pendingUpgrades:0;
 s.vampirism=s.vampirism||0;s.critDamage=s.critDamage||0;s.critChance=s.critChance||0;
 s.dodgeChance=s.dodgeChance||0;s.arcanePower=s.arcanePower||0;s.fortune=s.fortune||0;
 s.pendingEnemyTurn=!!s.pendingEnemyTurn;
 s.statuses=Array.isArray(s.statuses)?s.statuses:[];
 enemies.forEach(e=>{e.statuses=Array.isArray(e.statuses)?e.statuses:[]});
 logs=result.game.logs||[];ended=false;
 // Migrate older saves to the current class roster.
 if(s.cls==='Warrior'||s.cls==='Rogue'||s.cls==='Paladin'||s.cls==='Necromancer')s.cls='Fighter';
 // Basic defensive validation before restoring game state.
 if(!classes[s.cls]||!Number.isFinite(s.hp)||s.hp<0||!Number.isInteger(s.floor)||s.floor<1||!Number.isInteger(s.level)||s.level<1||!Number.isInteger(s.x)||s.x<=0||s.x>=W-1||!Number.isInteger(s.y)||s.y<=0||s.y>=H-1||!Number.isFinite(s.xp)||s.xp<0||!Number.isFinite(s.max)||s.max<=0||!Number.isFinite(s.atk)||!Number.isFinite(s.def)||s.atk<0||s.def<0||
 !Number.isFinite(s.gold)||s.gold<0||
 !Number.isInteger(s.potions)||s.potions<0||
 !Number.isInteger(s.pendingUpgrades)||s.pendingUpgrades<0||
 !Number.isInteger(s.abilityCooldown)||s.abilityCooldown<0||
 !Array.isArray(s.inventory)||!s.equipment||typeof s.equipment!=='object'||Array.isArray(s.equipment))throw Error('Save data is not valid.');
 const validGear=it=>it&&typeof it==='object'&&gear.some(g=>
  g.name===it.name&&g.slot===it.slot&&g.rarity===it.rarity&&
  ['atk','def','hp','critChance','critDamage','vampirism','poisonChance','poisonDamage'].every(k=>(it[k]||0)===(g[k]||0))&&
  (it.set||null)===(g.set||null)&&(it.effect||null)===(g.effect||null)
 );
 s.inventory=s.inventory.filter(validGear);
 const validSlots=['weapon','armor','ring','amulet'];
 for(const slot of validSlots){
  if(!validGear(s.equipment[slot])||s.equipment[slot]?.slot!==slot)s.equipment[slot]=null;
 }
 for(const slot of Object.keys(s.equipment)){
  if(!validSlots.includes(slot))delete s.equipment[slot];
 }
 if(s.hp>stats().max)throw Error('Save health exceeds maximum health.');
 migrateCombat();
 const d=result.game.dungeon;
 if(d&&Array.isArray(d.map)&&d.map.length===H&&d.map.every(row=>Array.isArray(row)&&row.length===W&&row.every(tile=>Number.isInteger(tile)&&[0,1,3].includes(tile)))&&Array.isArray(d.seen)&&d.seen.length===H&&d.seen.every(row=>Array.isArray(row)&&row.length===W&&row.every(cell=>typeof cell==='boolean'))&&Array.isArray(d.enemies)&&Array.isArray(d.items)){
  map=d.map;seen=d.seen;
  rooms=Array.isArray(d.rooms)?d.rooms.filter(r=>
   r&&typeof r==='object'&&
   Number.isInteger(r.x)&&Number.isInteger(r.y)&&
   Number.isInteger(r.w)&&Number.isInteger(r.h)&&
   r.x>0&&r.y>0&&r.w>0&&r.h>0&&
   r.x+r.w<=W-1&&r.y+r.h<=H-1
  ):[];
  enemies=d.enemies.filter(e=>
   e&&typeof e==='object'&&
   Object.prototype.hasOwnProperty.call(monsterRegistry,e.name)&&
   Number.isInteger(e.x)&&e.x>0&&e.x<W-1&&
   Number.isInteger(e.y)&&e.y>0&&e.y<H-1&&
   Number.isFinite(e.hp)&&e.hp>0&&
   Number.isFinite(e.atk)&&e.atk>=0&&
   Number.isFinite(e.def)&&e.def>=0&&
   Number.isFinite(e.xp)&&e.xp>=0
  );
  const occupiedItems=new Set();
  items=d.items.filter(it=>{
   if(!it||typeof it!=='object'||!Number.isInteger(it.x)||!Number.isInteger(it.y)||it.x<=0||it.x>=W-1||it.y<=0||it.y>=H-1||map[it.y][it.x]!==1||!['potion','chest','boss','gear'].includes(it.type))return false;
   if(it.type==='gear'&&!validGear(it.item))return false;
   let key=it.x+','+it.y;
   if(occupiedItems.has(key))return false;
   occupiedItems.add(key);
   return true;
  });
  const enemyBaseHP=Object.fromEntries(Object.entries(monsterRegistry).map(([name,m])=>[name,m.hp]));
  enemies.forEach(e=>{
   let base=enemyBaseHP[e.name];
   e.max=Number.isFinite(e.max)&&e.max>0?e.max:base!==undefined?base+(s.floor-1)*4:Math.max(1,e.hp);
   e.statuses=Array.isArray(e.statuses)?e.statuses:[];
   for(const key of ['pinned','weakened'])if(e[key]!==undefined)e[key]=Number.isInteger(e[key])?Math.max(0,Math.min(3,e[key])):0;
   if(e.windup!==undefined)e.windup=!!(e.boss&&e.windup);
  });
  const validDecorationTypes=[
   'crack','moss','rubble','bones','cobweb',
   'bookshelf','table','barrel','crate','rug','altar',
   'sarcophagus','skull','candle','book','scroll',
   'ritualCircle','bloodstain','weaponRack',
   'armorStand','brokenShield','sack','chains',
   'roots','mushrooms','fern','statue','vineRuin',
   'iceCrystal','iceFormation','snow',
   'frozenBones','frozenTomb',
   'ash','brazier','anvil','furnace','charredBones',
   'corruptCrystal','cursedBones','tendrils',
   'obelisk','corruptAltar'
  ];
  decorations=Array.isArray(d.decorations)?d.decorations.filter(deco=>
   deco&&typeof deco==='object'&&
   validDecorationTypes.includes(deco.type)&&
   Number.isInteger(deco.x)&&deco.x>0&&deco.x<W-1&&
   Number.isInteger(deco.y)&&deco.y>0&&deco.y<H-1&&
   map[deco.y][deco.x]===1&&
   Number.isInteger(deco.variant)&&deco.variant>=0&&deco.variant<4
  ).filter((deco,index,list)=>list.findIndex(other=>other.x===deco.x&&other.y===deco.y)===index):[];
  hazards=[];indexHazards();
  if(!Array.isArray(d.decorations))generateDecorations();
  restoreHazards(d.hazards);
  restoreFeatures(d.features);
 }else{
  generate();
  say('Older save detected. A new floor has been generated.');
 }
 $('home').classList.add('hidden');$('game').classList.remove('hidden');say('Saved adventure restored.');render();if(s.pendingUpgrades>0)showLevelUp();
 }catch(e){$('saveStatus').textContent='Could not load save: '+e.message}
}
function generateFromSaveMap(){
 // The current floor layout is regenerated from a stored floor seed in later versions.
 // For this starter release, preserve player progression and create a fresh layout on resume.
 generate();say('The current floor has been reconstructed for this starter release.');
}
function newRun(){
 let d=classes[selected];s={combatVersion:COMBAT_VERSION,cls:selected,hp:d.hp,max:d.hp,atk:d.atk,def:d.def,level:1,xp:0,gold:15,potions:2,floor:1,kills:0,turn:0,ready:true,abilityCooldown:0,ascensionDryStreak:0,upgradeRanks:{},pendingUpgrades:0,pendingUpgradeChoices:null,pendingEnemyTurn:false,vampirism:0,critDamage:0,critChance:0,dodgeChance:0,arcanePower:0,fortune:0,statuses:[],equipment:{weapon:null,armor:null,ring:null,amulet:null},inventory:[],bestiary:{},x:0,y:0};
 logs=[];ended=false;generate();$('home').classList.add('hidden');$('dead').classList.add('hidden');$('game').classList.remove('hidden');say('You enter the Forgotten Depths.');say('Find the golden stairs to descend.');render();scheduleSave();
}
function collect(){
 let it=itemAt(s.x,s.y);if(!it)return;items=items.filter(v=>v!==it);
 if(it.type==='potion'){s.potions++;say('You found a healing potion.');return}
 if(it.type==='gear'){s.inventory.push(it.item);say('Found '+it.item.name+'.');return}
 if(it.type==='boss'){let g={...pickGear(true)};s.inventory.push(g);say('Boss treasure: '+g.name);return}
 let roll=rand(100);if(roll<30){let g={...pickGear()};s.inventory.push(g);say('Chest: '+g.name+' ('+g.rarity+').')}else if(roll<(s.floor<=5?80:90)){let n=Math.floor((15+rand(30)+s.floor*5)*(1+Math.min(50,Math.max(0,s.fortune||0)/2)/100));s.gold+=n;say('Chest: '+n+' gold.')}else{s.potions++;say('Chest: healing potion.')}
}
function kill(e){if(selectedTarget===e)selectedTarget=null;addDeathParticles(e);discoverMonster(e);s.bestiary[e.name].defeated++;enemies=enemies.filter(x=>x!==e);if(e.summonedBy){s.kills++;say('Defeated summoned '+e.name+' (no loot or XP).');return;}s.xp+=e.xp;let reward=e.boss?100:3+rand(12);reward=Math.floor(reward*(1+(s.fortune||0)/100));s.gold+=reward;s.kills++;say('Defeated '+e.name+'.');
 if(e.boss)placeNearbyItem({type:'boss'},e.x,e.y);
 else if(rand(100)<10&&!placeItem({type:'gear',item:{...pickGear()}},e.x,e.y))placeNearbyItem({type:'gear',item:{...pickGear()}},e.x,e.y);
 while(s.xp>=s.level*40){
  s.xp-=s.level*40;
  s.level++;
  s.pendingUpgrades=(s.pendingUpgrades||0)+1;
  say('LEVEL UP! Level '+s.level+' — choose an upgrade.');
 }
 if(s.pendingUpgrades>0&&!processingEnemyTurn)showLevelUp();
}
const ascensionUpgrades=[
 {id:'vitality',name:'Vitality',icon:'♥',description:'Increase maximum health.',amount:5,unit:'Maximum HP'},
 {id:'might',name:'Might',icon:'⚔',description:'Deal more damage with every attack.',amount:1,unit:'Attack'},
 {id:'fortitude',name:'Fortitude',icon:'🛡',description:'Reduce incoming damage.',amount:1,unit:'Defense'},
 {id:'vampirism',name:'Vampirism',icon:'🩸',description:'Restore health when dealing damage.',amount:1,unit:'% Life Steal'},
 {id:'brutality',name:'Brutality',icon:'☠',description:'Make critical strikes more devastating.',amount:10,unit:'% Critical Damage'},
 {id:'swiftness',name:'Swiftness',icon:'➶',description:'Improve your chance to evade attacks.',amount:2,unit:'% Dodge Chance'},
 {id:'arcanePower',name:'Arcane Power',icon:'✦',description:'Strengthen your class abilities.',amount:1,unit:'Ability Damage'},
 {id:'fortune',name:'Fortune',icon:'◆',description:'Find more gold in the dungeon.',amount:5,unit:'% Gold Found'},
 {id:'battleFocus',name:'Battle Focus',icon:'◎',description:'Improve your chance to land critical hits.',amount:1,unit:'% Critical Chance'}
];
const MAX_UPGRADE_RANK=10;
const ascensionRarities=[
 {key:'common',name:'Common',weight:60,index:0},
 {key:'uncommon',name:'Uncommon',weight:25,index:1},
 {key:'rare',name:'Rare',weight:10,index:2},
 {key:'epic',name:'Epic',weight:4,index:3},
 {key:'legendary',name:'Legendary',weight:1,index:4}
];
const upgradeValues={
 vitality:[5,8,12,18,25],
 might:[1,2,3,4,6],
 fortitude:[1,2,3,4,6],
 vampirism:[1,2,3,4,6],
 brutality:[10,15,25,40,60],
 swiftness:[2,3,5,7,10],
 arcanePower:[1,2,3,4,6],
 fortune:[5,8,12,17,25],
 battleFocus:[1,2,3,4,6]
};
function rollUpgradeChoices(){
 let ranks=upgradeRanks();
 let pool=ascensionUpgrades.filter(def=>ranks[def.id]<MAX_UPGRADE_RANK&&(def.id!=='swiftness'||stats().dodgeChance<60));
 let choices=[];
 while(pool.length&&choices.length<3){
  let def=pool.splice(rand(pool.length),1)[0];
  let total=ascensionRarities.reduce((n,r)=>n+r.weight,0);
  let roll=rand(total),rarity=ascensionRarities[0];
  for(const r of ascensionRarities){
   roll-=r.weight;
   if(roll<0){rarity=r;break}
  }
  choices.push({
   id:def.id,
   rarity:rarity.key,
   rarityName:rarity.name,
   value:upgradeValues[def.id][rarity.index]
  });
 }
 let hasRare=choices.some(c=>ascensionRarities.findIndex(r=>r.key===c.rarity)>=2);
 if(!hasRare&&(s.ascensionDryStreak||0)>=3&&choices.length){
  let target=choices[rand(choices.length)];
  let def=ascensionUpgrades.find(u=>u.id===target.id);
  let pool=ascensionRarities.slice(2);
  let total=pool.reduce((n,r)=>n+r.weight,0),roll=rand(total),rarity=pool[0];
  for(const r of pool){
   roll-=r.weight;
   if(roll<0){rarity=r;break}
  }
  target.rarity=rarity.key;
  target.rarityName=rarity.name;
  target.value=upgradeValues[def.id][rarity.index];
  say('Fate intervenes: a Rare-or-better upgrade has appeared!');
  hasRare=true;
 }
 s.ascensionDryStreak=hasRare?0:(s.ascensionDryStreak||0)+1;
 s.pendingUpgradeChoices=choices;
 return choices;
}
function upgradeRanks(){
 if(!s.upgradeRanks||typeof s.upgradeRanks!=='object'||Array.isArray(s.upgradeRanks))s.upgradeRanks={};
 for(const def of ascensionUpgrades){
  let rank=s.upgradeRanks[def.id];
  s.upgradeRanks[def.id]=Number.isInteger(rank)?Math.max(0,Math.min(MAX_UPGRADE_RANK,rank)):0;
 }
 return s.upgradeRanks;
}
function allUpgradesMaxed(){
 const ranks=upgradeRanks();
 return ascensionUpgrades.every(def=>ranks[def.id]>=MAX_UPGRADE_RANK||(def.id==='swiftness'&&stats().dodgeChance>=60));
}
function grantMasteryBonus(){
 const choices=[
  {id:'vitality',name:'Vitality',amount:2,unit:'Maximum HP'},
  {id:'might',name:'Might',amount:1,unit:'Attack'},
  {id:'fortitude',name:'Fortitude',amount:1,unit:'Defense'}
 ];
 const bonus=pick(choices);
 if(bonus.id==='vitality'){s.max+=bonus.amount;s.hp+=bonus.amount}
 else if(bonus.id==='might')s.atk+=bonus.amount;
 else s.def+=bonus.amount;
 say('ASCENSION MASTERY! Permanent +'+bonus.amount+' '+bonus.unit+'.');
}
function finishUpgradeChoice(){
 s.pendingUpgrades--;
 s.pendingUpgradeChoices=null;
 $('levelUp').classList.add('hidden');
 render();
 scheduleSave();
 if(s.pendingUpgrades>0)showLevelUp();
 else if(s.pendingEnemyTurn){
  s.pendingEnemyTurn=false;
  enemyTurn();
  render();
  scheduleSave();
 }
}
function showLevelUp(){
 if(!s||ended||s.hp<=0||!s.pendingUpgrades)return;
 if(allUpgradesMaxed()){
  grantMasteryBonus();
  finishUpgradeChoice();
  return;
 }
 let ranks=upgradeRanks();
 let validChoices=Array.isArray(s.pendingUpgradeChoices)&&
  s.pendingUpgradeChoices.length>0&&
  s.pendingUpgradeChoices.length<=3&&
  s.pendingUpgradeChoices.every(c=>
   c&&ascensionUpgrades.some(u=>u.id===c.id&&ranks[u.id]<MAX_UPGRADE_RANK)&&
   ascensionRarities.some(r=>r.key===c.rarity)&&
   Number.isFinite(c.value)
  )&&
  new Set(s.pendingUpgradeChoices.map(c=>c.id)).size===s.pendingUpgradeChoices.length;
 if(!validChoices)rollUpgradeChoices();

 let st=stats();
 $('levelStats').innerHTML=
  '<div class="level-stat-row"><span>Class</span><strong>'+esc(s.cls)+'</strong></div>'+
  '<div class="level-stat-row"><span>Level</span><strong>'+s.level+'</strong></div>'+
  '<div class="level-stat-row"><span>Health</span><strong>'+s.hp+' / '+st.max+'</strong></div>'+
  '<div class="level-stat-row"><span>Attack</span><strong>'+st.atk+'</strong></div>'+
  '<div class="level-stat-row"><span>Defense</span><strong>'+st.def+'</strong></div>'+
  '<div class="level-stat-row"><span>Critical chance</span><strong>'+Math.min(75,classes[s.cls].critBonus+st.critChance)+'%</strong></div>'+
  '<div class="level-stat-row"><span>Dodge chance</span><strong>'+st.dodgeChance+'%</strong></div>'+
  '<div class="level-stat-row"><span>Life steal</span><strong>'+st.vampirism+'%</strong></div>'+
  '<div class="level-stat-row"><span>Gold bonus</span><strong>'+(s.fortune||0)+'%</strong></div>'+
  '<div class="level-stat-row"><span>Experience</span><strong>'+s.xp+' / '+s.level*40+'</strong></div>'+
  '<p class="level-stat-note">Choose one of three random upgrades. Each upgrade has a maximum of 10 ranks.</p>';

 $('upgradeOptions').innerHTML=s.pendingUpgradeChoices.map(c=>{
  let def=ascensionUpgrades.find(u=>u.id===c.id);
  return '<button type="button" class="upgrade-option rarity-'+c.rarity+'" data-upgrade="'+c.id+'">'+
   '<span class="upgrade-icon">'+def.icon+'</span>'+
   '<span class="upgrade-copy"><span class="upgrade-rarity">'+esc(c.rarityName)+'</span>'+
   '<strong>'+esc(def.name)+' <small>RANK '+ranks[c.id]+'/'+MAX_UPGRADE_RANK+'</small></strong>'+
   '<span class="upgrade-effect">+'+c.value+' '+esc(def.unit)+'</span>'+
   '<small>'+esc(def.description)+'</small></span></button>';
 }).join('');
 $('levelUp').classList.remove('hidden');
}
function chooseUpgrade(choice){
 if(!s||ended||s.hp<=0||!s.pendingUpgrades)return;
 let rolled=(s.pendingUpgradeChoices||[]).find(c=>c.id===choice);
 let def=ascensionUpgrades.find(u=>u.id===choice);
 let ranks=upgradeRanks();
 if(!rolled||!def||ranks[choice]>=MAX_UPGRADE_RANK)return;
 let value=rolled.value;
 ranks[choice]++;
 if(choice==='vitality'){s.max+=value;s.hp+=value}
 else if(choice==='might')s.atk+=value;
 else if(choice==='fortitude')s.def+=value;
 else if(choice==='vampirism')s.vampirism=(s.vampirism||0)+value;
 else if(choice==='brutality')s.critDamage=(s.critDamage||0)+value;
 else if(choice==='swiftness')s.dodgeChance=Math.min(60,(s.dodgeChance||0)+value);
 else if(choice==='arcanePower')s.arcanePower=(s.arcanePower||0)+value;
 else if(choice==='fortune')s.fortune=(s.fortune||0)+value;
 else if(choice==='battleFocus')s.critChance=(s.critChance||0)+value;
 say(rolled.rarityName+' '+def.name+': +'+value+' '+def.unit+'. Rank '+ranks[choice]+'/'+MAX_UPGRADE_RANK+'.');
 finishUpgradeChoice();
}

function triggerPhoenixHeart(){
 if(s.hp>0)return false;
 const phoenix=Object.values(s.equipment).find(it=>it&&it.effect==='phoenix'&&!it.phoenixUsed);
 if(!phoenix)return false;
 phoenix.phoenixUsed=true;
 s.hp=1;
 say('PHOENIX HEART AWAKENS! You survive a fatal blow with 1 HP!');
 return true;
}

const BASE_MISS_CHANCE=5;

const combatDirs=[[1,0],[-1,0],[0,1],[0,-1]];
function pursuitField(){
 const field=new Int16Array(W*H);field.fill(-1);const q=[s.y*W+s.x];field[q[0]]=0;
 for(let i=0;i<q.length;i++){const p=q[i],x=p%W,y=Math.floor(p/W);if(field[p]>=10)continue;
  for(const [dx,dy] of combatDirs){const nx=x+dx,ny=y+dy,k=ny*W+nx;if(floorTile(nx,ny)&&field[k]===-1){field[k]=field[p]+1;q.push(k);}}
 }
 return field;
}
function tickEnemyControl(e){if(e.pinned>0)e.pinned--;if(e.weakened>0)e.weakened--;}
function summonBossMinions(e,monster){
 let summoned=0;const cap=Math.max(0,Math.min(2,4-enemies.filter(other=>other.summonedBy===e.name&&other.hp>0).length));
 for(const [dx,dy] of [...combatDirs,[1,1],[-1,-1],[1,-1],[-1,1]]){
  const x=e.x+dx,y=e.y+dy;if(summoned>=cap)break;
  if(!floorTile(x,y)||enemyAt(x,y)||hazardAt(x,y)||featureAt(x,y)||(x===s.x&&y===s.y))continue;
  const minion=makeEnemy(monster?.minion||'Goblin',x,y,false,true);minion.summonedBy=e.name;
  minion.title=monster?.biome==='forgotten'?'Overlord Minion':minion.name+' Minion';enemies.push(minion);summoned++;
 }
 say(summoned?e.name+' summons '+summoned+' minions!':e.name+' calls for minions, but none can arrive!');
}
function enemyTurn(){
 processingEnemyTurn=true;
 if(s.statuses?.length){processStatuses({name:'You',get hp(){return s.hp},set hp(v){s.hp=v},get max(){return stats().max},statuses:s.statuses});if(s.hp<=0&&!triggerPhoenixHeart()){processingEnemyTurn=false;die();return;}}
 let field=null;
 for(const e of [...enemies]){
  if(ended||e.hp<=0)continue;
  processStatuses(e);if(e.hp<=0){kill(e);continue;}
  if(e.stunned>0){e.stunned--;e.windup=false;if(isVisible(e.x,e.y)){addFloatingText(e.x,e.y,'STUNNED','stun');say(e.name+' is stunned and cannot act!');}tickEnemyControl(e);continue;}
  const monster=monsterRegistry[e.name],distance=dist(e,s);
  const clearSight=distance<=3&&hasLineOfSight(e.x,e.y,s.x,s.y);
  if(monster?.kind==='regen'&&s.turn%3===0&&clearSight)healMonster(e,Math.min(4,Math.ceil(e.max*.02)),'regenerates');
  const ranged=distance>1&&distance<=monsterAttackRange(e)&&clearSight&&projectileClear(e,s);
  let special=null;
  if(e.windup){e.windup=false;if(distance!==1){if(isVisible(e.x,e.y))say(e.name+' strikes empty ground!');tickEnemyControl(e);continue;}special='crushing';}
  if(distance===1||ranged){
   if(e.boss&&!special){e.bossTurns=(e.bossTurns||0)+1;
    if(e.bossTurns%5===0){summonBossMinions(e,monster);tickEnemyControl(e);continue;}
    if(e.bossTurns%4===0)special='pulse';
    else if(e.bossTurns%3===0){e.windup=true;say('WARNING: '+e.name+' prepares '+(monster?.abilityName||'Crushing Strike')+'! Move away or interrupt.');addFloatingText(e.x,e.y,'!','critical');tickEnemyControl(e);continue;}
   }
   if(rand(100)<BASE_MISS_CHANCE){addFloatingText(s.x,s.y,'MISS','miss');say(e.name+' misses you!');tickEnemyControl(e);continue;}
   if(rand(100)<stats().dodgeChance){addFloatingText(s.x,s.y,'DODGE','dodge');say('You evade '+e.name+"'s attack!");tickEnemyControl(e);continue;}
   let n=incomingAttack(e,ranged,rand(2));
   if(monster?.kind==='heavy'&&rand(100)<monster.chance){n=Math.ceil(n*1.25);say(e.name+' uses '+monster.abilityName+'!');}
   if(special==='crushing'){n=Math.ceil(n*1.75);say(e.name+' unleashes '+(monster?.abilityName||'Crushing Strike').toUpperCase()+'!');}
   else if(special==='pulse')say(e.name+' releases '+(monster?.pulse||'Dark Pulse').toUpperCase()+'!');
   n=reduceAttack(n);const incomingDamage=Math.max(0,Math.min(s.hp,n));s.hp-=n;
   addFloatingText(s.x,s.y,'-'+incomingDamage,'incoming');playerHitUntil=performance.now()+220;
   say(ranged?e.name+' casts '+monster.abilityName+' for '+n+' damage.':e.name+' hits for '+n+'.');
   if(special==='pulse')applyMonsterStatus(monster?.pulseStatus||'curse');
   if(!e.boss&&monster){const kind=monster.kind.startsWith('ranged')?monster.kind.slice(6).toLowerCase():monster.kind;
    if(kind==='drain')healMonster(e,incomingDamage*.25,'drains');
    if(['poison','burn','bleed','curse','chill'].includes(kind)&&rand(100)<monster.chance){if(kind==='chill')chillPlayer(e.name);else applyMonsterStatus(kind);}
   }
   if(e.elite&&e.modifiers?.includes('vampiric'))healMonster(e,incomingDamage*.25,'drains');
   if(e.elite&&e.modifiers?.includes('cursed')&&rand(100)<20)applyStatus({name:'You',statuses:s.statuses},pick(['poison','burn','bleed']));
   if(s.hp<=0&&!triggerPhoenixHeart()){processingEnemyTurn=false;die();return;}
  }else if(distance<8&&!(e.pinned>0)){
   field=field||pursuitField();const steps=monster?.kind==='swift'||e.modifiers?.includes('swift')||(e.boss&&distance>=3)?2:1;
   for(let step=0;step<steps;step++){
    if(e.hp<=0||dist(e,s)<=1)break;
    const current=field[e.y*W+e.x];if(current<0)break;
    const options=combatDirs.map(([dx,dy])=>({x:e.x+dx,y:e.y+dy})).filter(p=>floorTile(p.x,p.y)&&!enemyAt(p.x,p.y)&&!(p.x===s.x&&p.y===s.y)&&field[p.y*W+p.x]>=0&&field[p.y*W+p.x]<current).sort((a,b)=>field[a.y*W+a.x]-field[b.y*W+b.x]);
    if(!options.length)break;const p=options[0];e.x=p.x;e.y=p.y;triggerHazard(e);
   }
  }
  tickEnemyControl(e);
 }
 processingEnemyTurn=false;
 if(s.hp<=0&&!triggerPhoenixHeart()){die();return;}
 if(s.pendingUpgrades>0)showLevelUp();
}

function turn(entered=false){
 if(!s||ended||activeFeature)return;
 s.turn++;
 if(s.abilityCooldown>0){
  s.abilityCooldown--;
  if(s.abilityCooldown===0)say('Your class ability is ready again!');
 }
 if(entered===true){triggerHazard(s);if(ended)return;}
 if(s.pendingUpgrades>0){s.pendingEnemyTurn=true;render();scheduleSave();return}
 enemyTurn();render();scheduleSave()
}
let lastMoveAt=0;
function move(dx,dy){if(!s||ended||activeFeature||s.pendingUpgrades>0||!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1)return;let now=Date.now();if(now-lastMoveAt<130)return;lastMoveAt=now;let x=s.x+dx,y=s.y+dy;if(!floorTile(x,y))return;let e=enemyAt(x,y);if(e){fight(e,false);return}s.x=x;s.y=y;reveal();collect();turn(true)}
function fight(e,skill){
 if(!s||ended||activeFeature||s.pendingUpgrades>0||!canTarget(e,skill))return false;
 selectedTarget=e;

 if(rand(100)<BASE_MISS_CHANCE){
  addAttackEffect(e,skill,false);
  addFloatingText(e.x,e.y,'MISS','miss');
  say('You miss '+e.name+'!');
  turn();
  return;
 }

 let st=stats(),classData=classes[s.cls],ability=classData.ability;
 let n=combatDamage(e,skill,rand(4));
 let critChance=Math.min(75,classData.critBonus+st.critChance);
 let critical=rand(100)<critChance;
 if(critical){
  n=Math.floor(n*(2+st.critDamage/100));
  say('Critical strike!');
  const doombringer=Object.values(s.equipment).some(it=>it&&it.effect==='doombringer');
  if(doombringer&&!e.boss&&e.hp/e.max<=0.2){
   n=e.hp;
   say('DOOMBRINGER EXECUTES '+e.name.toUpperCase()+'!');
  }
 }
 addAttackEffect(e,skill,critical);
 let actualDamage=Math.min(e.hp,n);e.hp-=n;
 if(actualDamage>0)flashEnemy(e);

 addFloatingText(
  e.x,e.y,
  critical?actualDamage+'!':actualDamage,
  critical?'critical':'damage'
 );

 say('You hit '+e.name+' for '+n+'.');
 let healing=Math.min(Math.max(0,st.max-s.hp),Math.floor(actualDamage*st.vampirism/100));
 if(healing>0){
  s.hp+=healing;
  addFloatingText(s.x,s.y,'+'+healing,'healing');
  say('Vampirism restores '+healing+' health.');
 }

 if(e.hp<=0){if(s.cls==='Fighter'&&!e.summonedBy){const healed=recoverHealth(Math.min(6,Math.ceil(st.max*.04)));if(healed){say('Iron Resolve restores '+healed+' HP.');addFloatingText(s.x,s.y,'+'+healed,'healing');}}kill(e);turn();return}
 if(st.poisonChance>0&&rand(100)<Math.min(75,st.poisonChance)){
  const poisonDamage=2+st.poisonDamage;
  applyStatus(e,'poison',poisonDamage);
  say('Venom deals '+poisonDamage+' poison damage per turn!');
 }
 if(skill){
  if(s.cls==='Fighter'){e.weakened=3;if(!e.boss||e.windup){e.windup=false;applyStatus(e,'stun');}say(e.name+' is weakened for 3 turns.');}
  if(s.cls==='Ranger'){e.pinned=e.boss?1:2;say(e.name+' is pinned for '+e.pinned+' turn'+(e.pinned===1?'':'s')+'.');}
  if(s.cls==='Mage')applyStatus(e,'burn',Math.min(12,3+Math.floor((st.atk+(s.arcanePower||0))*.12)));
 }
 turn();
}
function attack(target=null){
 if(!s||ended||activeFeature||s.pendingUpgrades>0)return false;
 const e=target&&enemies.includes(target)?target:selectCombatTarget();
 if(!canTarget(e)){say('No clear target in attack range ('+combatRange()+' tiles).');return false;}
 fight(e,false);return true;
}
function ability(target=null){
 if(!s||ended||activeFeature||s.pendingUpgrades>0)return false;
 if(s.abilityCooldown>0){say('Ability recharging: '+s.abilityCooldown+' turns remaining.');return false;}
 const e=target&&enemies.includes(target)?target:selectCombatTarget(true);
 if(!canTarget(e,true)){say('No clear ability target in range.');return false;}
 const ability=classes[s.cls].ability;
 if(s.cls==='Fighter'){
  if(dist(e,s)===2){const landing=bashLanding(e);if(!landing)return false;s.x=landing.x;s.y=landing.y;reveal();collect();say('You lunge forward behind your shield.');}
  s.guardUntil=s.turn+1;
 }
 say('You use '+ability.name+'!');s.abilityCooldown=ability.cooldown+1;fight(e,true);return true;
}
function cycleTarget(){if(!s||ended||activeFeature||s.pendingUpgrades>0)return;const targets=combatTargets(true);if(!targets.length)return;selectedTarget=targets[(targets.indexOf(selectedTarget)+1)%targets.length];render();}
function waitAction(){if(s&&!ended&&!activeFeature&&!s.pendingUpgrades)turn();}
function clickDungeon(event){
 if(!s||ended||activeFeature||s.pendingUpgrades>0||!$('levelUp').classList.contains('hidden'))return;
 const c=$('world'),r=c.getBoundingClientRect(),scale=Math.min(c.clientWidth/c.width,c.clientHeight/c.height);
 if(!(scale>0))return;
 const px=(event.clientX-r.left-c.clientLeft-(c.clientWidth-c.width*scale)/2)/scale;
 const py=(event.clientY-r.top-c.clientTop-(c.clientHeight-c.height*scale)/2)/scale;
 if(px<0||py<0||px>=c.width||py>=c.height)return;
 const ox=Math.max(0,Math.min(W-VW,s.x-Math.floor(VW/2))),oy=Math.max(0,Math.min(H-VH,s.y-Math.floor(VH/2)));
 const e=enemyAt(ox+Math.floor(px/T),oy+Math.floor(py/T));
 if(e&&isVisible(e.x,e.y)){selectedTarget=e;if(canTarget(e)&&!event.shiftKey)attack(e);else{say('Selected '+e.name+' — '+(canTarget(e)?'basic attack in range':canTarget(e,true)?'ability in range':'out of range or blocked')+'.');render();}}
}

function potion(){if(!s||ended||activeFeature||s.pendingUpgrades>0)return;if(!s.potions){say('No potions remaining.');return}if(s.hp>=stats().max){say('Health is full.');return}let n=Math.min(potionHealing(),stats().max-s.hp);s.hp+=n;
 addFloatingText(s.x,s.y,'+'+n,'healing');
 s.potions--;say('Potion restores '+n+' HP.');turn()}
function interact(){if(!s||ended||activeFeature||s.pendingUpgrades>0)return;let it=itemAt(s.x,s.y);if(it){collect();turn();return}if(map[s.y][s.x]===3){if(enemies.some(e=>e.boss)){say('The boss still guards the stairs!');return}s.floor++;s.hp=Math.min(stats().max,s.hp+Math.ceil(stats().max*.2));say('You descend to floor '+s.floor+'.');generate();render();scheduleSave();return}const f=featureNearby();if(f){openFeature(f);return;}say('Nothing to interact with here. Look for marked objects or golden stairs.')}
function die(){
 closeFeature();
 ended=true;
 s.pendingUpgrades=0;
 s.pendingUpgradeChoices=null;
 s.pendingEnemyTurn=false;
 $('levelUp').classList.add('hidden');
 $('game').classList.add('hidden');
 $('dead').classList.remove('hidden');
 $('deathSummary').textContent='Floor '+s.floor+' · Level '+s.level+' · '+s.kills+' kills · '+s.gold+' gold';
 saveQueue=saveQueue.catch(()=>{}).then(()=>storage.deleteSave()).catch(()=>{});
}
function equip(i){if(!s||ended||activeFeature||s.pendingUpgrades>0)return;let it=s.inventory[i];if(!it)return;let old=s.equipment[it.slot];if(old)s.inventory.push(old);s.inventory.splice(i,1);s.equipment[it.slot]=it;s.hp=Math.min(s.hp,stats().max);say('Equipped '+it.name+'.');render();scheduleSave()}
// WALL TORCH PLACEMENT
function hasWallTorch(x,y){
 // Mount torches on walls facing a walkable tile.
 if(map[y]?.[x]!==0)return false;
 const below=map[y+1]?.[x];
 if(below!==1&&below!==3)return false;

 // Stable procedural placement.
 const seed=Math.imul(x+1,374761393)^
            Math.imul(y+1,668265263)^
            Math.imul(s.floor,1274126177);

 const hash=(seed^(seed>>>13))>>>0;

 // Keep torches relatively sparse.
 return hash%100<8;
}

// HANDCRAFTED PLAYER PIXEL ART
const playerSprites={
 Fighter:{
  palette:{
   k:'#19171d',
   d:'#35343e',
   s:'#696c76',
   l:'#a8adb2',
   h:'#dce0dc',
   g:'#b99a5c',
   r:'#79283e',
   R:'#d94b58',
   b:'#66432e'
  },
  pixels:[
   '.........rr.........',
   '........rRRr........',
   '.......kkkkkk.......',
   '......kllssddk...h..',
   '......klssdddk..hl..',
   '......kggggggk..hl..',
   '......kdk kddk..hl..',
   '......kdR Rddk..hl..',
   '...kkkkddddddkk.hl..',
   '..kgllkllssskgk.hl..',
   '..kgssklsdsskdk.hl..',
   '..kgssklsrdskdk.hl..',
   '..kgRskdsRdskdk.gg..',
   '..kgsskdsrdskkkkgg..',
   '..kgsskdgggdk..bb...',
   '...kgkklssddk..bb...',
   '....k.kldkldk.......',
   '......ksdk sdk......',
   '......kddk kdk......',
   '.....kkkk.kkkk......'
  ]
 },
 Ranger:{
  palette:{
   k:'#19221e',
   d:'#254336',
   g:'#41684a',
   l:'#70905a',
   h:'#9fb477',
   b:'#67442e',
   B:'#a77b4b',
   s:'#c89c72',
   e:'#e5cf9c',
   w:'#d9c7a0'
  },
  pixels:[
   '........kkk.........',
   '.......kgggk........',
   '......kgllggk..w....',
   '.....kgllggddk.w.B..',
   '.....kggddd dkbwB...',
   '.....kdssssdk.bw.B..',
   '.....kdsesedk.bw.B..',
   '.....kdssssdk.bw..B.',
   '....kkgggggkk.bw..B.',
   '...kglggBggddkbw..B.',
   '...kgggBgggddkbw..B.',
   '...kggBggggddk.w..B.',
   '..kdgBggggddkk.w..B.',
   '..kdgggggdddk..w.B..',
   '..kdBBBBBBddk..w.B..',
   '..kdgbbbbgddk..wB...',
   '...kgbkkbgdk...B....',
   '....kbk.kbk.........',
   '....kbk.kbk.........',
   '...kkkk.kkkk........'
  ]
 },
 Mage:{
  palette:{
   k:'#1c1726',
   d:'#30233e',
   p:'#503568',
   l:'#79559b',
   h:'#b18ad4',
   g:'#c1a264',
   s:'#b995a2',
   b:'#79523d',
   m:'#a45ce0',
   M:'#e9baff',
   W:'#fff0ff'
  },
  pixels:[
   '.........k......m...',
   '........kpk....mMm..',
   '.......kplpk..mMWMm.',
   '......kplppdk..mMm..',
   '.....kplppdddk..g...',
   '.....kpdssdddk..b...',
   '.....kdskskddk..b...',
   '.....kdsssssdk..b...',
   '....kkddddddkk..b...',
   '...kplppgppdddk.b...',
   '...klpppgppdddk.b...',
   '...klpppgppdddk.b...',
   '..kplpppgppdddk.b...',
   '..kplppgggppddkkb...',
   '..klppppgpppddk.b...',
   '.kplppppgpppddk.b...',
   '.klpppppgpppdddkb...',
   '.kppppppgpppdddkb...',
   '.kgggggggggggggkb...',
   '..kkkkkkkkkkkkk.k...'
  ]
 }
};

// HANDCRAFTED MONSTER PIXEL ART
const monsterPalette={
 k:'#19171d',
 d:'#35323b',
 s:'#777981',
 h:'#c5c7c5',
 g:'#365b35',
 G:'#65934b',
 L:'#9cbd65',
 b:'#59402e',
 B:'#94704b',
 r:'#792b39',
 R:'#dc4655',
 y:'#e6c46b',
 w:'#d6cbb0',
 W:'#f0e5cc',
 p:'#48315f',
 P:'#805ca6',
 v:'#52657e',
 V:'#91b1c9',
 c:'#b7e4e6'
};

const monsterPatterns={
 Goblin:[
  '....................',
  '.......kkkkkk.......',
  '......kGGGGGGk......',
  '..kk.kGLLGGGGk.kk...',
  '..kGkkGGGGGGGkkGk...',
  '...kGGkGGGGkGGGk....',
  '....kGkRkkRkGGk.....',
  '.....kGGGGGGGk......',
  '......kGwwGk........',
  '.....kkBBBBkk.......',
  '....kGkBbbBkGk..h...',
  '...kGGkBbbBkGGk.hs..',
  '...kGkkBBBBkkGk.hs..',
  '....k.kbybbk.kk.hs..',
  '......kbbbbk...yy...',
  '......kGkkGk...bb...',
  '.....kGGkkGGk.......',
  '.....kGk..kGk.......',
  '....kkkk..kkkk......',
  '....................'
 ],
 Skeleton:[
  '....................',
  '.......kkkkkk.......',
  '......kWWWWWWk......',
  '.....kWWWWWWWWk.....',
  '.....kWkkWWkkWk.....',
  '.....kWkkWWkkWk.....',
  '......kWWkWWWk......',
  '.......kwkwk........',
  '........kkkk........',
  '.....kkwwwwwwkk..h..',
  '....kwkwwkwwkwk.hs..',
  '...kwk.wwkww.kw.hs..',
  '...kwk.wwkww.kw.hs..',
  '....kwk..w..kwk.hs..',
  '.....k.wwwww.k..yy..',
  '......kwkkwk....bb..',
  '......wk..kw........',
  '.....kwk..kwk.......',
  '.....wwk..kww.......',
  '....................'
 ],
 'Cave Spider':[
  '....................',
  '.......kkkkkk.......',
  '......kppPPppk......',
  '..kk.kpPPPPpppk.kk..',
  '..kpkpPPppPPppkpk...',
  '...kppPppppPpppk....',
  '....kkppppppkk......',
  '.kk...kppppk...kk...',
  '.kppkkkppppkkkppk...',
  '...kppkddddkppk.....',
  '....kkdRddRdk.......',
  '..kkppkRRRRkppkk....',
  '.kpkk.kddddk.kkpk...',
  '.pk....kwwk....kp...',
  '....kkpkkkkpkk......',
  '...kpkk....kkpk.....',
  '..kpk........kpk....',
  '..pk..........kp....',
  '....................',
  '....................'
 ],
 Orc:[
  '........kkkk........',
  '......kkGGGGkk......',
  '.....kGGLLGGGGk.....',
  '.....kGGGGGGGGk.....',
  '.....kGkRkkRkGk.....',
  '.....kGGGGGGGGk.....',
  '.....kwGGGGGGwk.....',
  '......kwGGGGwk......',
  '...kkkkkGGkkkkk.....',
  '..kssddssssddssk....',
  '.kGksdssssssdkGk.hh.',
  '.kGksdssysssdkGkhhh.',
  '.kGksdssysssdkGkhhs.',
  '..kkddssssddkkk..b..',
  '....kBBBBBBk.....b..',
  '....kbybbbyk.....b..',
  '....kddkkddk.....b..',
  '....kddkkddk........',
  '...kdddkkdddk.......',
  '...kkkk..kkkk.......'
 ],
 'Dark Acolyte':[
  '.........kk.........',
  '........krrk........',
  '.......krRRrk.......',
  '......krRRrrrk..R...',
  '.....krRrrrrrrkRyR..',
  '.....krkkkkkrrk.R...',
  '.....krkRkRkrrk.b...',
  '.....krkkkkkrrk.b...',
  '....kkrrrrrrrkk.b...',
  '...krRrryrrrdrrkb...',
  '...kRrrryrrrdrrkb...',
  '...kRrrryrrrdrrkb...',
  '..krRrrryrrrddrkb...',
  '..kRrrrryrrrddrkb...',
  '..kRrrryyyrrddrkb...',
  '.krRrrrryrrrddrkb...',
  '.kRrrrrryrrrrddkb...',
  '.krrrrrryrrrrddkb...',
  '.kyyyyyyyyyyyyykb...',
  '..kkkkkkkkkkkkk.k...'
 ],
 Wraith:[
  '.........kk.........',
  '.......kkvvkk.......',
  '......kvVVVVvk......',
  '.....kvVccVVVvk.....',
  '.....kvVkkkkVvk.....',
  '.....kvkckckVvk.....',
  '.....kvkkkkkVvk.....',
  '....kvVVVVVVVvvk....',
  '...kvVvVVVVVvvvkk...',
  '..kvVvvVVVVVvvvvvk..',
  '..kVvvvVccVVvvvvvk..',
  '.kvVvvvVVVVVvvvvvk..',
  '.kvvvvVVVVVVvvvvk...',
  '..kvvvVVVVVvvvvk....',
  '...kvvVVVVvvvvk.....',
  '....kvVVVvvvkk......',
  '...kvVVvvvkk........',
  '..kvVvvvkk..........',
  '...kvvkk............',
  '....kk..............'
 ],
 'DUNGEON OVERLORD':[
  '...y..........y.....',
  '...yy..kkkk..yy.....',
  '....yykddddkyy......',
  '.....kdssssdk.......',
  '.....kdsyysdk....h..',
  '.....kdkRRkdk...hh..',
  '.....kdkRRkdk...hs..',
  '......kddddk....hs..',
  '..yykkkddddkkkyyhs..',
  '.kydddkssssskddygs..',
  '.kddrskssrssksddgs..',
  '.kddrskssRssksddhs..',
  '.kddrskssRssksddhs..',
  '..kdrskssrssksdk.yy.',
  '...kkkgyyyy gkk..bb.',
  '....kddrrrrddk...bb.',
  '....kddrkk rddk.....',
  '....kddrkk rddk.....',
  '...kdddkkkdddk......',
  '...kkkk..kkkkk......'
 ]
};

const monsterSprites=Object.fromEntries(
 Object.entries(monsterPatterns).map(([name,pixels])=>[
  name,{
   palette:monsterPalette,
   pixels:pixels.map(row=>row.padEnd(20,'.').slice(0,20))
  }
 ])
);

// Golden outline following the actual monster silhouette.
function drawEliteOutline(ctx,px,py,sprite){
 const solid=(x,y)=>!!sprite.palette[sprite.pixels[y]?.[x]];

 ctx.save();
 ctx.fillStyle='#c99a3e';
 ctx.shadowColor='#ffd65a';
 ctx.shadowBlur=3;

 for(let y=0;y<20;y++){
  for(let x=0;x<20;x++){
   if(solid(x,y))continue;
   if(solid(x-1,y)||solid(x+1,y)||
      solid(x,y-1)||solid(x,y+1)){
    ctx.fillRect(px+x,py+y,1,1);
   }
  }
 }

 ctx.restore();
}

function drawPixelSprite(ctx,px,py,sprite){
 for(let y=0;y<sprite.pixels.length;y++){
  const row=sprite.pixels[y];
  for(let x=0;x<row.length;x++){
   const color=sprite.palette[row[x]];
   if(!color)continue;
   ctx.fillStyle=color;
   ctx.fillRect(px+x,py+y,1,1);
  }
 }
}

// FLOATING COMBAT TEXT
let floatingText=[];
let attackEffects=[];
let playerHitUntil=0;

function addFloatingText(x,y,value,type='damage'){
 floatingText.push({
  x,y,
  text:String(value),
  type,
  created:performance.now(),
  duration:850
 });

 if(floatingText.length>40){
  floatingText=floatingText.slice(-40);
 }
}

function drawFloatingText(ctx,ox,oy){
 const now=performance.now();

 floatingText=floatingText.filter(
  fx=>now-fx.created<fx.duration
 );

 ctx.save();
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.lineJoin='round';

 for(const fx of floatingText){
  const progress=(now-fx.created)/fx.duration;
  const px=(fx.x-ox)*T+T/2;
  const py=(fx.y-oy)*T+5-progress*18;

  if(px<0||px>ctx.canvas.width||
     py<0||py>ctx.canvas.height)continue;

  ctx.globalAlpha=Math.min(1,(1-progress)*3);

  ctx.font=fx.type==='critical'
   ?'bold 13px monospace'
   :'bold 10px monospace';

  ctx.fillStyle={
   damage:'#ffdddd',
   critical:'#ffd65a',
   healing:'#80ed91',
   incoming:'#ff6262',
   poison:'#86bf55',
   burn:'#ff9a42',
   bleed:'#dc465f',
   dodge:'#a8d9ef',
   miss:'#b9b9b9',
   stun:'#ffd65a'
  }[fx.type]||'#ffffff';

  ctx.strokeStyle='#171219';
  ctx.lineWidth=3;
  ctx.strokeText(fx.text,px,py);
  ctx.fillText(fx.text,px,py);
 }

 ctx.restore();
}

// CLASS-SPECIFIC COMBAT ANIMATIONS
function addAttackEffect(target,skill,critical){
 const types={
  Fighter:skill?'shield':'sword',
  Ranger:'arrow',
  Mage:'magic'
 };

 const type=types[s.cls]||'sword';

 attackEffects.push({
  x:s.x,y:s.y,
  tx:target.x,ty:target.y,
  type,critical,
  created:performance.now(),
  duration:type==='arrow'||type==='magic'?350:260
 });

 attackEffects=attackEffects.slice(-20);
}

function drawAttackEffects(ctx,ox,oy){
 const now=performance.now();

 attackEffects=attackEffects.filter(
  fx=>now-fx.created<fx.duration
 );

 ctx.save();

 for(const fx of attackEffects){
  const p=(now-fx.created)/fx.duration;

  if(!isVisible(fx.tx,fx.ty))continue;

  const x=(fx.x-ox)*T+T/2;
  const y=(fx.y-oy)*T+T/2;
  const tx=(fx.tx-ox)*T+T/2;
  const ty=(fx.ty-oy)*T+T/2;

  const angle=Math.atan2(ty-y,tx-x);
  const ux=Math.cos(angle);
  const uy=Math.sin(angle);

  ctx.globalAlpha=Math.min(1,(1-p)*2.5);

  if(fx.type==='sword'||fx.type==='dagger'||
     fx.type==='arcane'){

   const radius=fx.type==='dagger'?9:13;
   const sweep=angle-1.1+p*2.2;

   const color=fx.type==='arcane'
    ?'#bc8aff'
    :fx.critical?'#ffd65a':'#d9e0e7';

   for(let i=0;i<10;i++){
    const a=sweep-i*0.13;
    const px=Math.round(tx+Math.cos(a)*radius*0.7);
    const py=Math.round(ty+Math.sin(a)*radius*0.7);

    ctx.fillStyle=color;
    ctx.fillRect(px-1,py-1,3,3);

    ctx.fillStyle='#fff5df';
    ctx.fillRect(px,py,1,1);
   }

  }else if(fx.type==='shield'){

   const reach=5+p*7;

   for(let i=-3;i<=3;i++){
    const a=angle+i*0.24;

    const px=Math.round(tx+Math.cos(a)*reach);
    const py=Math.round(ty+Math.sin(a)*reach);

    ctx.fillStyle='#b18a45';
    ctx.fillRect(px-2,py-2,5,5);

    ctx.fillStyle='#ffe49a';
    ctx.fillRect(px-1,py-1,3,3);
   }

  }else if(fx.type==='arrow'){

   const travel=Math.min(1,p/0.8);
   const ax=x+(tx-x)*travel;
   const ay=y+(ty-y)*travel;

   for(let i=0;i<9;i++){
    const px=Math.round(ax-ux*i);
    const py=Math.round(ay-uy*i);

    ctx.fillStyle=i<3?'#e4e5df':
     i>6?'#b99a5c':'#94704b';

    ctx.fillRect(px,py,2,2);
   }

   ctx.fillStyle='#fff5df';
   ctx.fillRect(Math.round(ax)-1,Math.round(ay)-1,3,3);

  }else if(fx.type==='magic'){

   const travel=Math.min(1,p/0.8);
   const mx=x+(tx-x)*travel;
   const my=y+(ty-y)*travel;

   for(let i=5;i>=0;i--){
    const px=Math.round(mx-ux*i*2);
    const py=Math.round(my-uy*i*2);
    const size=Math.max(1,6-i);

    ctx.fillStyle=i>2?'#503568':'#a45ce0';
    ctx.fillRect(px-size/2,py-size/2,size,size);
   }

   ctx.fillStyle='#e9baff';
   ctx.fillRect(Math.round(mx)-2,Math.round(my)-2,4,4);

   ctx.fillStyle='#fff0ff';
   ctx.fillRect(Math.round(mx)-1,Math.round(my)-1,2,2);
  }

  // Final impact sparks.
  if(p>0.65){
   const spread=3+(p-0.65)*24;

   for(let i=0;i<6;i++){
    const a=i*Math.PI/3;

    ctx.fillStyle=fx.critical?'#ffd65a':'#fff0cf';

    ctx.fillRect(
     Math.round(tx+Math.cos(a)*spread),
     Math.round(ty+Math.sin(a)*spread),
     2,2
    );
   }
  }
 }

 ctx.restore();
}

const lightingCache=new Map();

const terrainCanvas=document.createElement('canvas');
let terrainTiles=[];
let terrainCacheKey='';
let terrainMap=null;
let terrainState=null;

let enemyHitEffects=new WeakMap();
let enemyHitUntil=0;
let deathParticles=[];

function flashEnemy(e){
 if(!isVisible(e.x,e.y))return;
 enemyHitEffects.set(e,-1);
 enemyHitUntil=Math.max(
  enemyHitUntil,performance.now()+300
 );
}

function addDeathParticles(e){
 if(!isVisible(e.x,e.y))return;

 const created=performance.now();
 const colors=e.boss||e.elite
  ?['#e0b74e','#b18a45','#8d2947']
  :['#a83d42','#722631','#c56b60'];

 for(let i=0;i<8;i++){
  const angle=Math.random()*Math.PI*2;
  const speed=8+Math.random()*14;

  deathParticles.push({
   x:e.x,y:e.y,
   vx:Math.cos(angle)*speed,
   vy:Math.sin(angle)*speed,
   color:colors[i%colors.length],
   size:i%3===0?2:1,
   created,
   duration:350+Math.random()*150
  });
 }

 deathParticles=deathParticles.slice(-64);
}

function drawDeathParticles(ctx,ox,oy){
 if(!deathParticles.length)return;

 const now=performance.now();

 deathParticles=deathParticles.filter(
  p=>now-p.created<p.duration
 );

 ctx.save();

 for(const p of deathParticles){
  if(!isVisible(p.x,p.y))continue;

  const elapsed=(now-p.created)/1000;
  const progress=(now-p.created)/p.duration;

  const px=(p.x-ox)*T+T/2+p.vx*elapsed;
  const py=(p.y-oy)*T+T/2+p.vy*elapsed;

  ctx.globalAlpha=1-progress;
  ctx.fillStyle=p.color;

  ctx.fillRect(
   Math.round(px),
   Math.round(py),
   p.size,p.size
  );
 }

 ctx.restore();
}

function drawEnemyFlash(ctx,px,py,sprite,e){
 let until=enemyHitEffects.get(e);
 if(until===undefined)return;

 const now=performance.now();

 if(until===-1){
  until=now+220;
  enemyHitEffects.set(e,until);
  enemyHitUntil=Math.max(enemyHitUntil,until);
 }

 const remaining=until-now;

 if(remaining<=0){
  enemyHitEffects.delete(e);
  return;
 }

 ctx.save();
 ctx.globalAlpha=0.85*Math.min(1,remaining/220);
 ctx.fillStyle='#ff394f';

 for(let y=0;y<sprite.pixels.length;y++){
  const row=sprite.pixels[y];

  for(let x=0;x<row.length;x++){
   if(sprite.palette[row[x]]){
    ctx.fillRect(px+x,py+y,1,1);
   }
  }
 }

 ctx.restore();
}

function resizeDungeonViewport(){
 const canvas=$('world');
 const width=canvas.clientWidth;
 const height=canvas.clientHeight;

 if(width<1||height<1)return;

 // Maintain approximately 32px screen tiles.
 const scale=Math.max(
  32,width/W,height/H
 );

 VW=Math.max(1,Math.min(W,Math.ceil(width/scale)));
 VH=Math.max(1,Math.min(H,Math.ceil(height/scale)));

 const pixelWidth=VW*T;
 const pixelHeight=VH*T;

 if(canvas.width!==pixelWidth||
    canvas.height!==pixelHeight){
  canvas.width=pixelWidth;
  canvas.height=pixelHeight;
 }
}

// REUSABLE BIOME FLOOR TEXTURES
const biomeFloorTextures={
 forgotten:['natural','flagstone'],
 roots:['natural','cobblestone'],
 frozen:['fractured','flagstone'],
 ashen:['fractured','natural'],
 abyss:['carved','fractured']
};

function getFloorTexture(biome,floor){
 const pool=biomeFloorTextures[biome.id]||['natural'];
 const depth=Math.max(0,floor-biome.start);
 return pool[depth%pool.length];
}

function drawFloorTexture(ctx,px,py,x,y,biome,texture,seed){
 ctx.save();
 ctx.beginPath();
 ctx.rect(px,py,T,T);
 ctx.clip();

 ctx.fillStyle=biome.floor;
 ctx.fillRect(px,py,T,T);

 const wx=x*T;
 const wy=y*T;

 if(texture==='flagstone'||texture==='cobblestone'){
  const large=texture==='flagstone';
  const bw=large?26:9;
  const bh=large?19:7;

  for(let row=Math.floor(wy/bh)-1;
      row<=Math.floor((wy+T)/bh)+1;row++){

   const offset=(row%2)*Math.floor(bw/2);

   for(let col=Math.floor((wx-offset)/bw)-1;
       col<=Math.floor((wx+T-offset)/bw)+1;col++){

    const hash=(
     Math.imul(col+4096,374761393)^
     Math.imul(row+4096,668265263)
    )>>>0;

    const bx=px+col*bw+offset-wx;
    const by=py+row*bh-wy;

    // Recessed mortar.
    ctx.fillStyle='rgba(0,0,0,0.23)';
    ctx.fillRect(bx,by,bw,bh);

    // Stone surface.
    ctx.fillStyle=biome.floor;
    ctx.fillRect(bx+1,by+1,bw-1,bh-1);

    ctx.fillStyle=hash%2
     ?'rgba(255,255,255,0.035)'
     :'rgba(0,0,0,0.055)';

    ctx.fillRect(bx+1,by+1,bw-1,bh-1);

    // Worn edges.
    ctx.fillStyle='rgba(255,255,255,0.08)';
    ctx.fillRect(bx+2,by+1,bw-3,1);

    ctx.fillStyle='rgba(0,0,0,0.12)';
    ctx.fillRect(bx+1,by+bh-1,bw-1,1);
   }
  }

 }else if(texture==='fractured'){

  // Natural broken stone without geometric panels.
  for(let gy=Math.floor(wy/23)-1;
      gy<=Math.floor((wy+T)/23)+1;gy++){

   for(let gx=Math.floor(wx/23)-1;
       gx<=Math.floor((wx+T)/23)+1;gx++){

    const seed=(
     Math.imul(gx+4096,374761393)^
     Math.imul(gy+4096,668265263)
    )>>>0;

    const hash=(seed^(seed>>>13))>>>0;

    const bx=px+gx*23-wx+hash%11;
    const by=py+gy*23-wy+(hash>>>5)%11;

    // Subtle weathered surface patches.
    ctx.fillStyle='rgba(255,255,255,0.035)';
    ctx.fillRect(bx-3,by-2,8,5);
    ctx.fillRect(bx-1,by-4,5,9);

    ctx.fillStyle='rgba(0,0,0,0.045)';
    ctx.fillRect(bx+5,by+3,7,4);

    // Sparse irregular fractures.
    if(hash%3===0)continue;

    const direction=hash%2===0?1:-1;
    let cx=bx;
    let cy=by;

    ctx.fillStyle='rgba(0,0,0,0.28)';

    for(let i=0;i<5;i++){
     const length=2+((hash>>>(i*4))&3);

     ctx.fillRect(
      direction>0?cx:cx-length,
      cy,length+1,1
     );

     cx+=length*direction;

     const drop=1+((hash>>>(i*3))&1);
     ctx.fillRect(cx,cy,1,drop+1);
     cy+=drop;

     // Occasional smaller branching crack.
     if(i===2&&hash%4===0){
      ctx.fillRect(cx,cy-3,1,4);
      ctx.fillRect(cx-2,cy-3,3,1);
     }
    }
   }
  }

 }else if(texture==='carved'){

  // Ancient geometric stonework.
  const size=30;

  for(let gy=Math.floor(wy/size)-1;
      gy<=Math.floor((wy+T)/size)+1;gy++){

   for(let gx=Math.floor(wx/size)-1;
       gx<=Math.floor((wx+T)/size)+1;gx++){

    const bx=px+gx*size-wx;
    const by=py+gy*size-wy;

    ctx.strokeStyle='rgba(0,0,0,0.25)';
    ctx.lineWidth=1;
    ctx.strokeRect(bx,by,size,size);

    ctx.beginPath();
    ctx.moveTo(bx+15,by+2);
    ctx.lineTo(bx+28,by+15);
    ctx.lineTo(bx+15,by+28);
    ctx.lineTo(bx+2,by+15);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle='rgba(255,255,255,0.08)';
    ctx.strokeRect(bx+2,by+2,size-4,size-4);
   }
  }
 }

 // Fine weathering shared by all textures.
 for(let i=0;i<9;i++){
  const n=(seed>>>(i*3))&31;
  const tx=(n+i*7)%T;
  const ty=(n*3+i*11)%T;

  ctx.fillStyle=i%2
   ?'rgba(0,0,0,0.10)'
   :'rgba(255,255,255,0.07)';

  ctx.fillRect(px+tx,py+ty,1+n%2,1);
 }

 ctx.restore();
}

// UNIQUE BIOME ENVIRONMENTAL SURFACES

function biomeSurfaceSeed(x,y){
 const n=(
  Math.imul(x+4096,374761393)^
  Math.imul(y+4096,668265263)
 )>>>0;
 return (n^(n>>>13))>>>0;
}

function drawBiomeMasonry(ctx,px,py,x,y,biome){
 const dimensions={
  roots:[13,8],
  frozen:[24,12],
  ashen:[8,13],
  abyss:[14,25]
 };

 const [bw,bh]=dimensions[biome.id]||[10,7];

 const wx=x*T;
 const wy=y*T;

 ctx.save();
 ctx.beginPath();
 ctx.rect(px,py,T,T);
 ctx.clip();

 ctx.fillStyle=biome.wall;
 ctx.fillRect(px,py,T,T);

 for(let row=Math.floor(wy/bh)-1;
     row<=Math.floor((wy+T)/bh)+1;row++){

  const offset=(row%2)*Math.floor(bw/2);

  for(let col=Math.floor((wx-offset)/bw)-1;
      col<=Math.floor((wx+T-offset)/bw)+1;col++){

   const hash=biomeSurfaceSeed(col,row);

   const bx=px+col*bw+offset-wx;
   const by=py+row*bh-wy;

   ctx.fillStyle=biome.stone[hash%5];
   ctx.fillRect(bx,by,bw-1,bh-1);

   ctx.fillStyle='rgba(255,255,255,0.07)';
   ctx.fillRect(bx+1,by,bw-2,1);

   ctx.fillStyle='rgba(0,0,0,0.22)';
   ctx.fillRect(bx,by+bh-2,bw-1,1);

   if(biome.id==='roots'){
    // Chipped masonry and creeping vegetation.
    ctx.fillStyle=biome.wall;
    ctx.fillRect(bx,by,2,2);

    if(hash%3===0){
     ctx.fillStyle='#425638';
     for(let i=0;i<bh;i++){
      const shift=(hash>>>(i%16))&1;
      ctx.fillRect(bx+3+shift,by+i,2,1);
      if(i%3===0){
       ctx.fillRect(bx+2+shift,by+i,4,1);
      }
     }
    }
   }

   if(biome.id==='frozen'){
    // Frost collecting on stone edges.
    ctx.fillStyle='#718b9e';
    ctx.fillRect(bx+1,by,bw-3,1);

    if(hash%3===0){
     ctx.fillRect(bx+3,by+1,2,4);
     ctx.fillRect(bx+4,by+5,1,2);
    }
   }

   if(biome.id==='ashen'){
    // Rough blackened basalt.
    ctx.fillStyle='rgba(0,0,0,0.24)';
    ctx.fillRect(bx+2,by+3,3,6);

    if(hash%7===0){
     ctx.fillStyle='#754031';
     ctx.fillRect(bx+3,by+4,1,3);
     ctx.fillRect(bx+4,by+7,1,2);
    }
   }

   if(biome.id==='abyss'){
    // Tall recessed obsidian surfaces.
    ctx.fillStyle='rgba(0,0,0,0.20)';
    ctx.fillRect(bx+2,by+2,2,bh-4);

    ctx.fillStyle='rgba(174,130,210,0.12)';
    ctx.fillRect(bx+bw-3,by+2,1,bh-4);

    if(hash%5===0){
     ctx.fillStyle='#694883';
     ctx.fillRect(bx+6,by+4,1,6);
     ctx.fillRect(bx+7,by+9,1,4);
    }
   }
  }
 }

 ctx.restore();
}

function drawBiomeFloorDetails(ctx,px,py,x,y,biome){
 if(biome.id==='forgotten')return;

 const hash=biomeSurfaceSeed(x,y);
 const bx=px+3+hash%10;
 const by=py+3+(hash>>>5)%10;

 ctx.save();
 ctx.beginPath();
 ctx.rect(px,py,T,T);
 ctx.clip();

 if(biome.id==='roots'&&hash%4===0){
  // Organic moss clusters.
  ctx.fillStyle='#35492f';
  ctx.fillRect(bx-2,by,7,3);
  ctx.fillRect(bx,by-2,5,7);
  ctx.fillRect(bx+3,by+3,4,2);

  ctx.fillStyle='#60744a';
  ctx.fillRect(bx,by,3,2);
  ctx.fillRect(bx+3,by+3,2,1);
  ctx.fillRect(bx-1,by+2,1,2);
 }

 if(biome.id==='frozen'&&hash%4===0){
  // Scattered frost and ice deposits.
  ctx.fillStyle='rgba(190,225,245,0.16)';
  ctx.fillRect(bx-2,by,8,2);
  ctx.fillRect(bx,by-2,4,6);
  ctx.fillRect(bx+4,by+2,3,2);

  ctx.fillStyle='rgba(210,240,255,0.32)';
  ctx.fillRect(bx,by-1,3,1);
  ctx.fillRect(bx+3,by+2,2,1);
 }

 if(biome.id==='ashen'&&hash%6===0){
  // Small ember-filled fractures.
  ctx.fillStyle='#2e2223';
  ctx.fillRect(bx-2,by,5,2);
  ctx.fillRect(bx+2,by+1,2,4);
  ctx.fillRect(bx+3,by+4,4,1);

  ctx.fillStyle='#91482d';
  ctx.fillRect(bx-1,by,3,1);
  ctx.fillRect(bx+3,by+2,1,2);

  ctx.fillStyle='#d57b3e';
  ctx.fillRect(bx+2,by+1,1,1);
 }

 if(biome.id==='abyss'&&hash%5===0){
  // Corruption spreading through the stone.
  ctx.fillStyle='#34263f';
  ctx.fillRect(bx-2,by,6,2);
  ctx.fillRect(bx+3,by+1,2,5);
  ctx.fillRect(bx+4,by+5,4,2);

  ctx.fillStyle='#765298';
  ctx.fillRect(bx,by,3,1);
  ctx.fillRect(bx+4,by+2,1,3);

  ctx.fillStyle='#aa76c4';
  ctx.fillRect(bx+4,by+5,1,1);
 }

 ctx.restore();
}

// BIOME DECORATION SPRITES
const biomeDecorations={
 roots:{
  crack:'roots',moss:'mushrooms',rubble:'fern',
  sarcophagus:'statue',bookshelf:'vineRuin',
  armorStand:'statue',chains:'roots',barrel:'vineRuin'
 },
 frozen:{
  crack:'iceCrystal',moss:'snow',rubble:'iceFormation',
  bones:'frozenBones',skull:'frozenBones',
  sarcophagus:'frozenTomb',barrel:'iceFormation',
  chains:'iceCrystal'
 },
 ashen:{
  crack:'ash',moss:'ash',rubble:'ash',
  bones:'charredBones',skull:'charredBones',
  sarcophagus:'furnace',weaponRack:'anvil',
  armorStand:'anvil',barrel:'brazier',altar:'furnace'
 },
 abyss:{
  crack:'tendrils',moss:'corruptCrystal',
  rubble:'corruptCrystal',bones:'cursedBones',
  skull:'cursedBones',sarcophagus:'obelisk',
  bookshelf:'obelisk',chains:'tendrils',
  altar:'corruptAltar'
 }
};

// Complete biome-specific decoration replacements.
Object.assign(biomeDecorations.roots,{
 table:'vineRuin',
 crate:'roots',
 rug:'fern',
 book:'mushrooms',
 scroll:'fern',
 cobweb:'roots',
 ritualCircle:'roots',
 bloodstain:'mushrooms',
 brokenShield:'vineRuin',
 sack:'mushrooms',
 altar:'statue',
 weaponRack:'vineRuin',
 bones:'roots',
 skull:'mushrooms'
});

Object.assign(biomeDecorations.frozen,{
 table:'frozenTomb',
 crate:'iceFormation',
 rug:'snow',
 book:'iceCrystal',
 scroll:'snow',
 cobweb:'snow',
 ritualCircle:'iceFormation',
 bloodstain:'frozenBones',
 brokenShield:'iceFormation',
 sack:'snow',
 altar:'frozenTomb',
 weaponRack:'iceFormation',
 armorStand:'iceFormation',
 bookshelf:'frozenTomb'
});

Object.assign(biomeDecorations.ashen,{
 table:'anvil',
 crate:'ash',
 rug:'ash',
 book:'ash',
 scroll:'ash',
 cobweb:'ash',
 ritualCircle:'brazier',
 bloodstain:'ash',
 brokenShield:'anvil',
 sack:'ash',
 chains:'anvil',
 bookshelf:'furnace'
});

Object.assign(biomeDecorations.abyss,{
 table:'corruptAltar',
 crate:'corruptCrystal',
 rug:'tendrils',
 book:'cursedBones',
 scroll:'tendrils',
 cobweb:'tendrils',
 ritualCircle:'corruptAltar',
 bloodstain:'tendrils',
 brokenShield:'corruptCrystal',
 sack:'tendrils',
 weaponRack:'obelisk',
 armorStand:'obelisk',
 barrel:'corruptCrystal'
});

function drawBiomeDecoration(ctx,px,py,deco,biome){
 const mapping=biomeDecorations[biome.id];
 const type=mapping?.[deco.type]||
  (mapping&&Object.values(mapping).includes(deco.type)
   ?deco.type:null);
 if(!type)return false;

 ctx.save();

 const rect=(color,x,y,w,h)=>{
  ctx.fillStyle=color;
  ctx.fillRect(px+x,py+y,w,h);
 };

 const polygon=(color,points)=>{
  ctx.fillStyle=color;
  ctx.beginPath();
  points.forEach(([x,y],i)=>{
   if(i===0)ctx.moveTo(px+x,py+y);
   else ctx.lineTo(px+x,py+y);
  });
  ctx.closePath();
  ctx.fill();
 };

 rect('rgba(0,0,0,0.22)',3,15,14,3);

 switch(type){

 case 'roots':
  for(let i=0;i<13;i++){
   const x=3+Math.floor(i/2)+(i%3);
   rect('#30271d',x,3+i,4,2);
   rect('#68513a',x,3+i,2,1);
   if(i%4===0){
    rect('#493b29',x+3,3+i,5,2);
   }
  }
  break;

 case 'mushrooms':
  for(const [x,y,h] of [[5,10,5],[11,6,8],[14,12,4]]){
   rect('#b5a384',x,y,2,h);
   rect('#55412d',x-3,y-2,8,3);
   rect('#b18a59',x-2,y-3,6,3);
   rect('#d2b68a',x-1,y-3,2,1);
  }
  break;

 case 'fern':
  rect('#71834d',9,4,2,13);
  for(let i=0;i<5;i++){
   const y=5+i*2;
   rect('#405b34',4,y,5,2);
   rect('#526d3c',11,y,5,2);
   rect('#849451',6,y,3,1);
  }
  break;

 case 'statue':
  rect('#343b32',3,15,14,3);
  rect('#73796a',5,13,10,3);
  rect('#565f51',7,5,6,9);
  rect('#899080',7,2,6,5);
  rect('#46543a',5,8,3,7);
  rect('#667c42',6,10,2,3);
  rect('#46543a',12,3,3,4);
  break;

 case 'vineRuin':
  rect('#343a31',3,4,14,13);
  rect('#656d5d',4,3,11,5);
  rect('#535b4c',5,9,12,7);
  rect('#303a2a',9,3,2,14);
  rect('#617c42',8,5,5,2);
  rect('#71894b',6,10,5,2);
  break;

 case 'iceCrystal':
 case 'iceFormation':
 case 'corruptCrystal': {
  const purple=type==='corruptCrystal';
  const dark=purple?'#503361':'#42677e';
  const mid=purple?'#9761ba':'#80b6ce';
  const light=purple?'#d4a2ef':'#d0f2ff';

  for(const [x,y,w,h] of [
   [3,7,5,9],[8,2,6,15],[14,9,4,7]
  ]){
   polygon(dark,[
    [x,y+3],[x+Math.floor(w/2),y],[x+w,y+3],
    [x+w,y+h],[x,y+h]
   ]);
   polygon(mid,[
    [x,y+3],[x+Math.floor(w/2),y],
    [x+Math.floor(w/2),y+h],[x,y+h]
   ]);
   rect(light,x+1,y+3,1,h-4);
  }
  break;
 }

 case 'snow':
  rect('#718e9f',3,10,14,6);
  rect('#a8c4d2',5,8,10,7);
  rect('#d0e2e8',6,8,7,3);
  rect('#b9d1db',2,12,5,3);
  break;

 case 'frozenBones':
 case 'charredBones':
 case 'cursedBones': {
  const colors={
   frozenBones:['#7d9eae','#c2e0e9'],
   charredBones:['#383033','#77655b'],
   cursedBones:['#554065','#a486b9']
  };
  const [dark,light]=colors[type];

  rect(dark,3,7,14,4);
  rect(light,5,7,10,2);
  rect(light,3,6,3,4);
  rect(light,14,8,3,4);
  rect(dark,6,12,9,3);
  rect(light,7,12,7,1);
  break;
 }

 case 'frozenTomb':
  rect('#344c60',3,2,14,16);
  rect('#708fa3',4,2,12,14);
  rect('#a3c5d7',5,3,10,2);
  rect('#526f85',6,6,8,9);
  rect('#c1e1ed',9,5,2,8);
  rect('#c1e1ed',7,7,6,2);
  rect('#9abccc',4,12,2,5);
  break;

 case 'ash':
  rect('#30282a',3,11,14,5);
  rect('#534748',5,9,10,5);
  rect('#70615d',7,9,6,2);
  rect('#9b4c30',6,13,1,1);
  rect('#b66a39',13,11,1,1);
  break;

 case 'brazier':
  rect('#30272a',5,16,10,2);
  rect('#63504a',8,10,4,7);
  rect('#382b2a',3,7,14,5);
  rect('#9a6950',4,7,12,2);
  rect('#a63d25',6,4,8,4);
  rect('#e27b32',8,2,5,6);
  rect('#ffd17b',9,4,2,4);
  break;

 case 'anvil':
  rect('#392d2c',5,15,10,3);
  rect('#665b58',8,9,5,7);
  polygon('#79716c',[
   [1,5],[18,5],[18,8],
   [12,11],[6,11],[6,8]
  ]);
  rect('#a2988e',5,5,12,1);
  rect('#3d3435',8,9,6,2);
  break;

 case 'furnace':
  rect('#35292a',3,2,14,16);
  rect('#62504a',4,3,12,14);
  rect('#827067',5,3,10,2);
  rect('#231c20',6,8,8,8);
  rect('#853b29',7,12,6,3);
  rect('#d26732',8,13,4,2);
  rect('#f2aa55',9,13,2,1);
  break;

 case 'tendrils':
  for(let i=0;i<12;i++){
   const x=4+Math.floor(i/2)+(i%3);
   rect('#34243e',x,3+i,4,2);
   rect('#78518e',x,3+i,1,2);
   if(i%4===0){
    rect('#50345e',x+3,3+i,4,2);
   }
  }
  rect('#bb81d6',11,12,1,1);
  break;

 case 'obelisk':
  rect('#261e32',4,15,12,3);
  polygon('#493650',[
   [5,15],[6,5],[10,1],
   [14,5],[15,15]
  ]);
  polygon('#71537e',[
   [6,5],[10,1],[10,15],[5,15]
  ]);
  rect('#b780d0',9,5,2,6);
  rect('#8d59ac',7,8,6,1);
  break;

 case 'corruptAltar':
  rect('#2b2037',3,5,14,13);
  rect('#594166',4,4,12,4);
  rect('#765483',5,4,10,1);
  rect('#392946',6,9,8,7);
  rect('#a065c2',9,9,2,6);
  rect('#d09bea',7,11,6,1);
  rect('#c28be2',8,2,4,3);
  break;

 }

 ctx.restore();
 return true;
}

// BIOME LIGHT SOURCES
const biomeLightColors={
 roots:[65,0,75],
 frozen:[65,20,0],
 ashen:[0,65,110],
 abyss:[20,85,0]
};

function drawBiomeLight(ctx,px,py,x,y,biome,wall){
 const frame=(
  Math.floor(performance.now()/125)+x*3+y*7
 )%8;

 const pulse=[0,1,1,2,2,1,1,0][frame];
 const sway=[0,1,0,-1,0,1,0,-1][frame];

 ctx.save();

 const rect=(color,x,y,w,h)=>{
  ctx.fillStyle=color;
  ctx.fillRect(px+x,py+y,w,h);
 };

 const glow=(color,x,y,w,h)=>{
  ctx.globalAlpha=0.12+pulse*0.035;
  rect(color,x,y,w,h);
  ctx.globalAlpha=1;
 };

 switch(biome.id){

 case 'roots':
  // Bioluminescent mushroom cluster.
  glow('#70e887',2,2,16,15);

  rect('#26392b',3,15,14,3);
  rect('#586c45',5,9,2,7);
  rect('#84986a',10,6,2,10);
  rect('#586c45',14,11,2,5);

  rect('#284e37',2,8,8,4);
  rect('#397b4d',7,4,9,5);
  rect('#284e37',12,10,6,3);

  rect('#69c77b',3,7,6,3);
  rect('#8de99c',8,3,7,4);
  rect('#69c77b',13,9,4,3);

  rect('#d5ffd3',10,4,3,1+pulse);
  rect('#a8f4b0',4,8,2,1);
  rect('#a8f4b0',14,10,2,1);
  break;

 case 'frozen':
  // Luminous ice crystal.
  glow('#79dfff',3,1,14,17);

  rect('#344c60',4,15,12,3);
  rect('#416c87',6,6,8,10);
  rect('#416c87',8,3,4,4);
  rect('#75b7d5',7,5,4,10);
  rect('#a5e3f4',8,4,2,11);
  rect('#d8f8ff',9,2,2,5+pulse);

  rect('#426f8d',3,10,4,6);
  rect('#8acde4',4,9,2,5);

  rect('#426f8d',13,9,4,7);
  rect('#8acde4',14,8,2,6);

  if(frame===2||frame===6){
   rect('#efffff',15,3,1,1);
   rect('#b8f1ff',4,5,1,1);
  }
  break;

 case 'ashen': {
  // Burning iron fire basket.
  glow('#ff702b',2,1,16,14);

  rect('#292328',4,16,12,2);
  rect('#5b4942',8,11,4,6);
  rect('#30282b',3,8,14,5);
  rect('#8a6650',4,8,12,2);
  rect('#4b3c39',5,11,10,2);

  const height=5+pulse;

  rect('#9f3021',5,8-height,10,height);
  rect('#e05a24',7+sway,8-height,6,height);
  rect('#ffac42',8+sway,9-height,4,height-1);
  rect('#ffe2a0',9,6,2,2);

  if(frame===2||frame===5){
   rect('#ff9c45',10+sway,0,1,1);
  }
  break;
 }

 case 'abyss': {
  // Floating supernatural soul flame.
  glow('#b66cff',3,1,14,16);

  rect('#292036',5,15,10,3);
  rect('#584068',6,13,8,2);
  rect('#8d61ab',9,13,2,1);

  const lift=wall?1:0;
  const top=3-pulse+lift;

  rect('#54316f',6,top+2,8,7);
  rect('#8b4bc3',7+sway,top,6,8);
  rect('#c181ef',8+sway,top+2,4,6);
  rect('#eed0ff',9,top+4,2,3);

  if(frame===1||frame===5){
   rect('#c48af0',4,6,1,1);
   rect('#e0aaff',15,4,1,1);
  }
  break;
 }

 }

 ctx.restore();
}

// BIOME MONSTER PIXEL ART
Object.assign(monsterSprites,{
 "Sporeling": {
  "palette": {
   "1": "#171b17",
   "2": "#91ad64",
   "3": "#568a53",
   "4": "#b9f99b",
   "5": "#c3b78c",
   "6": "#526841",
   "7": "#30392a"
  },
  "pixels": [
   "....................",
   ".........111........",
   "......11122211......",
   ".....13223332211....",
   "....1323333322221...",
   "...132443333223331..",
   "...123443333333331..",
   "..13333333333334331.",
   "..13333333333333331.",
   "...133333333333311..",
   "....111555555111....",
   "......111551161.....",
   ".......55555561.....",
   ".......55555561.....",
   ".....1116776661.....",
   ".....17111661171....",
   "....177771117771....",
   "....11771...17111...",
   "......111...11......",
   "...................."
  ]
 },
 "Root Stalker": {
  "palette": {
   "1": "#171b17",
   "2": "#526841",
   "3": "#91ad64",
   "4": "#30392a",
   "5": "#b9f99b",
   "6": "#568a53"
  },
  "pixels": [
   "......11............",
   ".....1221....1......",
   "......1221..1211....",
   "......1221.1221.....",
   ".......12212221.....",
   "........322221......",
   "........322221......",
   ".......111111.......",
   ".....4.155155.4.....",
   "....444211112444....",
   "..4444442322444444..",
   "..4444222362214444..",
   "..4441222362221444..",
   ".444..223222221.444.",
   ".4444.23122222.4444.",
   "4444422..12112244444",
   "4444222...1...2.4444",
   "..2222........22.4..",
   "..2...........2222..",
   ".................2.."
  ]
 },
 "Thornback": {
  "palette": {
   "1": "#171b17",
   "2": "#91ad64",
   "3": "#526841",
   "4": "#30392a",
   "5": "#b9f99b"
  },
  "pixels": [
   "....................",
   "..........1.........",
   "..........11........",
   ".....1...121...1....",
   ".....111.2321111....",
   ".....13312321331....",
   ".....13321112331....",
   "....133144444131....",
   "...13314444444131...",
   "..1331444444444131..",
   "..13121444444412131.",
   "..11222141111122211.",
   "..11222113333122211.",
   "..11222155355122211.",
   "..11222133333312211.",
   "...1221113333111211.",
   "...111331111133311..",
   "....144411111444....",
   "....................",
   "...................."
  ]
 },
 "Rotcrawler": {
  "palette": {
   "1": "#171b17",
   "2": "#526841",
   "3": "#30392a",
   "4": "#b9f99b",
   "5": "#91ad64",
   "6": "#568a53"
  },
  "pixels": [
   "....................",
   "....................",
   "....................",
   "....................",
   ".......111111.......",
   ".....112111221..3.3.",
   ".3..1221445122133333",
   "333.1215445513331.33",
   ".3333215555511321.33",
   "33.32215555164121..3",
   "33.122215516646121..",
   "...122111116666122..",
   "...2223331216612222.",
   ".2221443441211221222",
   ".22.133333122221..22",
   ".22..1333322111...22",
   "..22..113311......22",
   "..2233333...........",
   "....33333...........",
   "...................."
  ]
 },
 "Hollow Druid": {
  "palette": {
   "1": "#171b17",
   "2": "#568a53",
   "3": "#91ad64",
   "4": "#b9f99b",
   "5": "#526841",
   "6": "#7c6444",
   "7": "#30392a"
  },
  "pixels": [
   "...............1....",
   ".........1....1211..",
   "........3311..14421.",
   ".......355331124421.",
   "......155555312221..",
   "......151111151111..",
   "......15441445166...",
   "......15111115166...",
   ".....511111111.66...",
   "....5551555551.66...",
   "..555.17111117166...",
   "..55..17133517166...",
   "..55.177133517766...",
   "..55.171533517766...",
   "..55.171533551766...",
   "..551771555551766...",
   "..551771111111766...",
   "...177777777777661..",
   "...111111111111111..",
   "...................."
  ]
 },
 "Ancient Ent": {
  "palette": {
   "1": "#171b17",
   "2": "#526841",
   "3": "#568a53",
   "4": "#91ad64",
   "5": "#30392a",
   "6": "#b9f99b"
  },
  "pixels": [
   "........1...........",
   "........11...11.....",
   ".......121.1121.....",
   ".......1221221......",
   "......12222221...11.",
   ".111.122222221.1331.",
   ".133112442222212331.",
   ".1335121111115522221",
   "15555126611665522221",
   "15555121111115522221",
   "1555511111111512221.",
   ".1551.1442225512221.",
   ".151..144555551111..",
   "..1...444555251..1..",
   "......442222255.....",
   ".....44422122251....",
   ".....14221122255....",
   "....122221.122221...",
   "...111111..111111...",
   "...................."
  ]
 },
 "Frost Revenant": {
  "palette": {
   "1": "#172431",
   "2": "#a5d8e4",
   "3": "#72bde8",
   "4": "#e0ffff",
   "5": "#527d99",
   "6": "#2d455c"
  },
  "pixels": [
   "....................",
   "........11111.......",
   ".......1222221......",
   "......12222221..33..",
   "......122222221.33..",
   "......144114421.33..",
   "......11111111..33..",
   ".....112222221..33..",
   ".....151266221..33..",
   "....15251122151533..",
   "....12225511555533..",
   "...222555555555533..",
   "...2215555555552222.",
   "...22.155555511..5..",
   "...22.111111161..55.",
   "...22.166616661..55.",
   "...2216661.161......",
   ".....11661.161......",
   ".......11...1.......",
   "...................."
  ]
 },
 "Ice Crawler": {
  "palette": {
   "1": "#172431",
   "2": "#527d99",
   "3": "#a5d8e4",
   "4": "#72bde8",
   "5": "#e0ffff"
  },
  "pixels": [
   "....................",
   ".........1..........",
   ".........11.........",
   "..2.....131.........",
   ".222...1134111..222.",
   "..222.1213412212222.",
   ".2222222134412222.22",
   ".2..212143444222...2",
   "22...121434444221..2",
   ".3333222134444411...",
   ".3333222213344123333",
   ".33.1222214431213333",
   ".33..12551155221...3",
   ".33..22111111222..33",
   ".33.2221222222222.33",
   ".33222..112211.22.33",
   "..222.....11...222..",
   ".222............222.",
   "..2...............22",
   "...................2"
  ]
 },
 "Frozen Knight": {
  "palette": {
   "1": "#a5d8e4",
   "2": "#172431",
   "3": "#e0ffff",
   "4": "#72bde8",
   "5": "#2d455c",
   "6": "#527d99"
  },
  "pixels": [
   "....................",
   ".................11.",
   "......2222222....11.",
   "......21131112...11.",
   ".....211131112...11.",
   ".....2244224412..11.",
   ".....2222222212..1..",
   ".....2111111122.11..",
   "...222211111122.11..",
   ".22522222222226211..",
   ".222422611116115555.",
   ".224442266616115555.",
   "..224422661661112...",
   "..224226661661112...",
   "..25252666166662....",
   "...222666266662.....",
   ".....266226662......",
   "....26662.26662.....",
   "....2222..22222.....",
   "...................."
  ]
 },
 "Crystal Golem": {
  "palette": {
   "1": "#172431",
   "2": "#a5d8e4",
   "3": "#527d99",
   "4": "#e0ffff",
   "5": "#72bde8"
  },
  "pixels": [
   "..........1.........",
   "........1111........",
   ".......111211.......",
   "......11222211......",
   "......122222131.....",
   "......144114411.....",
   ".....11111111331....",
   "...11131111213311...",
   "..11331155511333311.",
   ".112115555455111111.",
   "1122115554555511221.",
   "11222115545555112211",
   "11222115455551312211",
   ".1121331544551331211",
   ".1111331555411131211",
   ".11.133311133311111.",
   "....13333133331.1...",
   "...1333311333331....",
   "...133331.133331....",
   "...11111..111111...."
  ]
 },
 "Frost Witch": {
  "palette": {
   "1": "#172431",
   "2": "#a5d8e4",
   "3": "#e0ffff",
   "4": "#72bde8",
   "5": "#2d455c",
   "6": "#527d99"
  },
  "pixels": [
   "..........111.......",
   "...1....11221.......",
   "...11..1233221......",
   "..141..3322331......",
   "..1341122222221.....",
   ".14341222222221.....",
   "..14112111111221....",
   "..141113311331111...",
   "...12..1111111......",
   "...22.11111111......",
   "...22.1551115222....",
   "...22.1516161222....",
   "...2215514461222....",
   "...221551446611.....",
   "...2215164466151....",
   "...2255166666151....",
   "...22516666666151...",
   "...22511111111151...",
   "...111111111111111..",
   "...................."
  ]
 },
 "Glacial Wraith": {
  "palette": {
   "1": "#172431",
   "2": "#527d99",
   "3": "#a5d8e4",
   "4": "#72bde8",
   "5": "#e0ffff"
  },
  "pixels": [
   "....................",
   ".........11.........",
   ".......1122111......",
   "......121111121.....",
   ".....12133333121....",
   ".....121333333121...",
   "....1211111113121...",
   "....4135511553311...",
   "...444311111111224..",
   "...4413111111112444.",
   "..44221331113122244.",
   ".4441213331331222144",
   ".44.1221344312221.44",
   ".444122214412221.444",
   "...4132224422221..4.",
   "...123212222221.....",
   "...1211122222221....",
   "...11...12221111....",
   "........1211...11...",
   ".........1.........."
  ]
 },
 "Cinder Imp": {
  "palette": {
   "1": "#24191d",
   "2": "#805044",
   "3": "#ffe099",
   "4": "#f27636",
   "5": "#b98a6c"
  },
  "pixels": [
   "....................",
   "......1.......1.....",
   ".....121......11....",
   "....1221.....1221...",
   "....12221....1221...",
   "....1222111112221...",
   ".....12222222221....",
   ".....11111111111....",
   ".....11331133111....",
   ".....1111111111.....",
   "......144444411.....",
   "...2..11444441..22..",
   "..22222111411222222.",
   "..22..21221222...44.",
   ".222..125555221..442",
   "..2...125555221..44.",
   ".......1222241...44.",
   ".......12222444.444.",
   "........11111.4444..",
   "................4..."
  ]
 },
 "Ash Revenant": {
  "palette": {
   "1": "#24191d",
   "2": "#b98a6c",
   "3": "#f27636",
   "4": "#805044",
   "5": "#493031"
  },
  "pixels": [
   "....................",
   "........11111...1...",
   ".......1222221..11..",
   "......12222221..131.",
   "......122222221.131.",
   "......133113321.131.",
   "......11111111..131.",
   "......12222221.1341.",
   "......11211221.131..",
   "......2511222..131..",
   ".....2222222214131..",
   "...2221222222422222.",
   "...22.12222222.441..",
   "...22.122222251.4...",
   "...2.1555525551.....",
   "..22.155551551......",
   "..22.15551.151......",
   ".....15551.11.......",
   ".....1111...1.......",
   "...................."
  ]
 },
 "Hellhound": {
  "palette": {
   "1": "#24191d",
   "2": "#f27636",
   "3": "#493031",
   "4": "#805044",
   "5": "#ffe099",
   "6": "#b98a6c"
  },
  "pixels": [
   "....................",
   "....................",
   ".............1......",
   ".............11..1..",
   "...........1.11.11..",
   "2........113144111..",
   "22....111333144141..",
   "222.11311111144441..",
   ".22.11244444144551..",
   ".22214422444414441..",
   "..21144244444144441.",
   "..133142222111444111",
   "..13311111133316411.",
   "...1333331133333131.",
   "...133111.13331111..",
   "...1331...13331.....",
   "..1331....1331......",
   "..1111....1111......",
   "....................",
   "...................."
  ]
 },
 "Magma Golem": {
  "palette": {
   "1": "#24191d",
   "2": "#805044",
   "3": "#ffe099",
   "4": "#493031",
   "5": "#f27636",
   "6": "#b98a6c"
  },
  "pixels": [
   "....................",
   ".........11.........",
   "........111111......",
   ".......1122111......",
   "......122222211.....",
   "......133113311.....",
   ".....11111111141....",
   "..11114111122141111.",
   "..11441125511144441.",
   ".116112223522111111.",
   ".1661122352222112211",
   "11666112352222112211",
   "11666112533551415511",
   "14161441222551441211",
   ".116144122551114121.",
   ".11114441155441111..",
   ".1..55444144441.1...",
   "...1444411444441....",
   "...144441.144441....",
   "...11111..111111...."
  ]
 },
 "Ember Cultist": {
  "palette": {
   "1": "#24191d",
   "2": "#b98a6c",
   "3": "#805044",
   "4": "#f27636",
   "5": "#ffe099",
   "6": "#493031",
   "7": "#783d37"
  },
  "pixels": [
   "....................",
   "..........1.....1...",
   "........11211...11..",
   ".......1223231.141..",
   "......12333321.1551.",
   "......13111113145541",
   "......1355155314441.",
   "......1311111314441.",
   "......11111111.111..",
   "......31333331222...",
   ".....33311111612....",
   "...333161444161.....",
   "....31661747161.....",
   ".....16177471661....",
   ".....16174771661....",
   "....1661777771661...",
   "....1661777771661...",
   "...16661111111661...",
   "...11111111111111...",
   "...................."
  ]
 },
 "Infernal Knight": {
  "palette": {
   "1": "#24191d",
   "2": "#f27636",
   "3": "#805044",
   "4": "#ffe099",
   "5": "#b98a6c",
   "6": "#493031"
  },
  "pixels": [
   "....1..........1222.",
   "....111.......13242.",
   "....1331.....133242.",
   ".....1331....131242.",
   ".....13311111331242.",
   ".....11441144131422.",
   ".....1111111113242..",
   ".....1333333331242..",
   ".11111111111331242..",
   ".13331155525111222..",
   ".13333155525551222..",
   ".133331552555155555.",
   ".133316152555155555.",
   "..113161552216666...",
   "....1166111116666...",
   ".....1666166661.....",
   ".....166116661......",
   "....16661.16661.....",
   "....1111..11111.....",
   "...................."
  ]
 },
 "Voidling": {
  "palette": {
   "1": "#191423",
   "2": "#65416e",
   "3": "#f2c0ff",
   "4": "#392743",
   "5": "#a44ed1"
  },
  "pixels": [
   "....................",
   "....................",
   "....................",
   "........111.........",
   "......1122211.......",
   ".....1222232211.....",
   ".....12211112221....",
   ".4..122155551221....",
   ".4441213355331221.44",
   ".4444413355331244444",
   "44.12415555551241..4",
   "44.1222151151221...4",
   "444.1222111122212..4",
   ".44.12222222222222..",
   ".44222122222221.222.",
   "..222..1112221...222",
   "..22......221....22.",
   ".222.......22...222.",
   "..2........2222..2..",
   "...........2222....."
  ]
 },
 "Flesh Horror": {
  "palette": {
   "1": "#191423",
   "2": "#93566c",
   "3": "#f2c0ff",
   "4": "#75445c",
   "5": "#e9c0aa",
   "6": "#392743"
  },
  "pixels": [
   "....................",
   "....................",
   "..........111.......",
   ".......1112221......",
   "......332222221.....",
   "......1222222331....",
   "..4..1211111122214..",
   "44441215515511224444",
   "44444415515511144444",
   "44444111115555114444",
   "44.41211111155112444",
   "44.12215511111122144",
   "44412215515511122444",
   "44442221115511121444",
   "444.1222211112224444",
   ".4..122222122221.444",
   ".....66622222221..4.",
   ".....6661222666.....",
   ".........111666.....",
   "...................."
  ]
 },
 "Abyssal Watcher": {
  "palette": {
   "1": "#191423",
   "2": "#65416e",
   "3": "#a481b6",
   "4": "#f2c0ff",
   "5": "#a44ed1",
   "6": "#392743"
  },
  "pixels": [
   "....................",
   "....................",
   "....................",
   ".......111111.......",
   ".....1122222211.....",
   "....1221111112211...",
   "...122131111312221..",
   "...1213144151312221.",
   "..14433144151334421.",
   ".1221331511513312221",
   "..12133151151331221.",
   "..1221315115131221..",
   "...126131111312221..",
   "....6661111112221...",
   "....661222222261....",
   "...666.112211666....",
   "....6....2....66.6..",
   "...666..22....6666..",
   "....666.22.....6....",
   ".....6.............."
  ]
 },
 "Corrupted Knight": {
  "palette": {
   "1": "#191423",
   "2": "#a44ed1",
   "3": "#65416e",
   "4": "#f2c0ff",
   "5": "#a481b6",
   "6": "#392743"
  },
  "pixels": [
   "..................11",
   "........11111...1121",
   "......11333331..1221",
   ".....1333333331.141.",
   ".....13111111131141.",
   ".....13441144131141.",
   ".....13311111311421.",
   "...1111311111311421.",
   ".115511111111111421.",
   ".15551333111111141..",
   ".15555133322331111..",
   ".155551333233355555.",
   ".1555133322333311...",
   ".1555133322233311...",
   "..15511133222111....",
   "..1511661132161.....",
   "...1.166111661......",
   "....16661.16661.....",
   "....1111..11111.....",
   "...................."
  ]
 },
 "Soul Eater": {
  "palette": {
   "1": "#191423",
   "2": "#392743",
   "3": "#65416e",
   "4": "#f2c0ff",
   "5": "#a44ed1",
   "6": "#a481b6"
  },
  "pixels": [
   "....................",
   ".........11.........",
   ".......112211.......",
   "......121111111.....",
   "......1213333121....",
   ".....12133333121....",
   ".....121111111121...",
   "....1214411441121...",
   "....121311111121....",
   "....125111111121....",
   ".....55511111215....",
   "...55522111112555...",
   "...5512255552221555.",
   "...5122254452221.55.",
   "..551222222222221.55",
   "...12226222262221...",
   "...121116266111121..",
   "..111...1621....111.",
   ".........121........",
   "..........1........."
  ]
 },
 "Eldritch Abomination": {
  "palette": {
   "1": "#191423",
   "2": "#65416e",
   "3": "#392743",
   "4": "#a481b6",
   "5": "#a44ed1",
   "6": "#f2c0ff"
  },
  "pixels": [
   ".............1......",
   ".......1....121.....",
   "......1211.1221..3..",
   "..3...12221222213333",
   "3333.144222224413333",
   "33333222111122233333",
   "33333321555512333333",
   "33333215665661233333",
   "33.31215665661223333",
   "3331221555555122233.",
   ".331221551155122333.",
   ".33322215115122221..",
   "...222221111222221..",
   "..2222222222222222..",
   ".222.12336633321222.",
   "..2...1336633321.222",
   ".2222..33323332..22.",
   "..2222333.133322222.",
   "..222.333..333.2.2..",
   "...2..333..333......"
  ]
 },
 "Rootbound Colossus": {
  "palette": {
   "1": "#171b17",
   "2": "#568a53",
   "3": "#526841",
   "4": "#30392a",
   "5": "#91ad64",
   "6": "#b9f99b"
  },
  "pixels": [
   ".......1.....1......",
   "......221...22......",
   "......22311122...1..",
   "...1..131141331.11..",
   "...111114444111131..",
   "...13554444444155...",
   "...13514444444135...",
   "...155111111111355..",
   "..1353166116613315..",
   ".135531111111133355.",
   "1335533113331133355.",
   "1355311332323311355.",
   ".155331322222313355.",
   ".13333133662313331..",
   "..1311313662311131..",
   "..11.1331121131.11..",
   "....133333133331....",
   "....133331133331....",
   "...1333331.133331...",
   "...111111..111111..."
  ]
 },
 "Frostbound Monarch": {
  "palette": {
   "1": "#172431",
   "2": "#a5d8e4",
   "3": "#527d99",
   "4": "#72bde8",
   "5": "#e0ffff"
  },
  "pixels": [
   "....1.....1.....1.22",
   "....11...111..111.22",
   "....1311.141.1331.22",
   ".....13114441131..22",
   ".....11444444411..22",
   ".....14444444441..22",
   ".....11444444411.22.",
   "...1131551155113122.",
   "..11131111111133322.",
   ".114413112121133322.",
   ".144411221412211322.",
   ".1444412145412244444",
   ".1444412215122144444",
   ".14441122141221331..",
   ".1441331221221331...",
   "..141331111111331...",
   "...1133333133331....",
   "...1333331133331....",
   "...1333331.133331...",
   "...111111..111111..."
  ]
 },
 "Infernal Tyrant": {
  "palette": {
   "1": "#24191d",
   "2": "#f27636",
   "3": "#493031",
   "4": "#ffe099",
   "5": "#805044",
   "6": "#b98a6c"
  },
  "pixels": [
   ".1...............111",
   ".111............1221",
   "..1311.........11421",
   "..13331.11111.131421",
   "...13311555551131421",
   "...13315555555131421",
   "..133111111111512421",
   "..13311441144111241.",
   ".131331111111111241.",
   ".1151311112111312411",
   "15551116622261111211",
   "15555166222666666666",
   "15551166246666666666",
   ".155131622222613331.",
   ".15111166662611131..",
   ".111.1311122111.11..",
   "....133333133331....",
   "....133331133331....",
   "...1333331.133331...",
   "...111111..111111..."
  ]
 },
 "The Hollow Sovereign": {
  "palette": {
   "1": "#191423",
   "2": "#a44ed1",
   "3": "#392743",
   "4": "#a481b6",
   "5": "#f2c0ff",
   "6": "#65416e"
  },
  "pixels": [
   "..........1.........",
   ".........111........",
   ".....1...1211..1....",
   ".....11.11211.111...",
   "....1221122211221...",
   "....12221222122211..",
   "...131222222222211..",
   ".4.133111111111131..",
   ".44443355115513331.4",
   ".4434331111111334444",
   ".4333331111111334314",
   "44133331166611333314",
   "441331166111661131.4",
   "44413166125216133144",
   ".4441316125216131.44",
   "..444316125211331444",
   "...4333111111133314.",
   "..1333113333113331..",
   "..1111..1131..11131.",
   ".11.......1......11."
  ]
 }
});

function draw(visualOnly=false){
 const biome=biomePreview>=0
  ?biomes[biomePreview]
  :getBiome(s.floor);
 const activeDecorations=getRenderedDecorations();
 resizeDungeonViewport();
 // Recalculate lighting after gameplay updates only.
 if(!visualOnly)lightingCache.clear();

 const c=$('world');
 const display=c.getContext('2d');
 display.imageSmoothingEnabled=false;

 let ctx=display;
 let ox=Math.max(0,Math.min(W-VW,s.x-Math.floor(VW/2)));
 let oy=Math.max(0,Math.min(H-VH,s.y-Math.floor(VH/2)));
 const cacheKey=[
  s.floor,s.x,s.y,s.turn,ox,oy,c.width,c.height
 ].join(',');

 const rebuild=
  !visualOnly||
  terrainCacheKey!==cacheKey||
  terrainMap!==map||
  terrainState!==s;

 if(rebuild){
  lightingCache.clear();
  terrainCacheKey=cacheKey;
  terrainMap=map;
  terrainState=s;
  terrainTiles=[];

  if(terrainCanvas.width!==c.width||
     terrainCanvas.height!==c.height){
   terrainCanvas.width=c.width;
   terrainCanvas.height=c.height;
  }

  ctx=terrainCanvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#080709';
  ctx.fillRect(0,0,c.width,c.height);

 const torchLights=[];
 for(let ty=0;ty<H;ty++)for(let tx=0;tx<W;tx++){
  if(seen[ty][tx]&&hasWallTorch(tx,ty)){
   torchLights.push({
    x:tx,y:ty+1,radius:3.5,power:1
   });
  }
 }
 // Independent candle light sources.
 for(const deco of activeDecorations){
  if(deco.type==='candle'&&seen[deco.y]?.[deco.x]){
   torchLights.push({
    x:deco.x,y:deco.y,radius:2,power:0.65
   });
  }
 }

 for(let sy=0;sy<VH;sy++)for(let sx=0;sx<VW;sx++){
  let x=sx+ox,y=sy+oy,px=sx*T,py=sy*T;const undiscovered=!seen[y][x];

  // Concealed floor silhouettes.
  if(undiscovered&&map[y][x]!==0){
   ctx.fillStyle='#151417';
   ctx.fillRect(px,py,T,T);
   continue;
  }

  let tileSeed=(x*374761393+y*668265263)>>>0;
  tileSeed=(tileSeed^(tileSeed>>>13))*1274126177>>>0;
  let variation=tileSeed%5;

  const open=(dx,dy)=>{
   const tile=map[y+dy]?.[x+dx];
   return tile===1||tile===3;
  };

  if(undiscovered||!map[y][x]){
   // Only render exposed dungeon walls.
   const north=open(0,-1),south=open(0,1);
   const west=open(-1,0),east=open(1,0);

   // Dark stone foundation.
   ctx.fillStyle=biome.wall;
   ctx.fillRect(px,py,T,T);

   if(biome.id==='forgotten'){
   // Staggered masonry courses.
   const stoneColors=biome.stone;

   for(let row=0;row<3;row++){
    const by=row*7;
    const bh=Math.min(6,T-by);
    const offset=((y*3+row)%2)*5;

    for(let bx=-offset;bx<T;bx+=10){
     const left=Math.max(0,bx);
     const right=Math.min(T,bx+9);
     const bw=right-left;

     if(bw<=0)continue;

     ctx.fillStyle=stoneColors[
      (variation+row+Math.floor((bx+10)/10))%5
     ];
     ctx.fillRect(px+left,py+by,bw,bh);

     ctx.fillStyle='#373135';
     ctx.fillRect(px+left,py+by,bw,1);

     ctx.fillStyle='#29262a';
     ctx.fillRect(px+left,py+by+bh-1,bw,1);
    }
   }

   }else{
    drawBiomeMasonry(ctx,px,py,x,y,biome);
   }

   // Connected stone borders.
   const exposed=(dx,dy)=>
    seen[y+dy]?.[x+dx]&&open(dx,dy);

   const n=exposed(0,-1);
   const so=exposed(0,1);
   const w=exposed(-1,0);
   const e=exposed(1,0);

   // Raised vertical wall faces.
   if(so){
    // Recessed stone face.
    ctx.fillStyle='#302a2c';
    ctx.fillRect(px,py+9,T,11);

    // Upper stone ledge.
    ctx.fillStyle='#655950';
    ctx.fillRect(px,py+8,T,1);
    ctx.fillStyle='#49413e';
    ctx.fillRect(px,py+9,T,2);

    // Staggered vertical masonry.
    for(let row=0;row<2;row++){
     const by=11+row*4;
     const offset=row*5;

     for(let bx=-offset;bx<T;bx+=10){
      const left=Math.max(0,bx);
      const right=Math.min(T,bx+9);
      if(right<=left)continue;

      ctx.fillStyle=row===0?'#494043':'#3b3437';
      ctx.fillRect(px+left,py+by,right-left,3);

      ctx.fillStyle='#554a48';
      ctx.fillRect(px+left,py+by,right-left,1);
     }
    }

    // Deep shadow at the wall base.
    ctx.fillStyle='#211d21';
    ctx.fillRect(px,py+18,T,2);
   }

   // Recessed side faces.
   if(w){
    ctx.fillStyle='#302a2e';
    ctx.fillRect(px,py,6,T);
    ctx.fillStyle='#49413e';
    ctx.fillRect(px+5,py,1,T);
   }

   if(e){
    ctx.fillStyle='#302a2e';
    ctx.fillRect(px+14,py,6,T);
    ctx.fillStyle='#49413e';
    ctx.fillRect(px+14,py,1,T);
   }

   const nw=exposed(-1,-1);
   const ne=exposed(1,-1);
   const sw=exposed(-1,1);
   const se=exposed(1,1);

   if(n||so||w||e||nw||ne||sw||se)
   for(let iy=0;iy<T;iy++){
    for(let ix=0;ix<T;ix++){
     let depth=Infinity;

     if(n)depth=Math.min(depth,iy);
     if(so)depth=Math.min(depth,T-1-iy);
     if(w)depth=Math.min(depth,ix);
     if(e)depth=Math.min(depth,T-1-ix);

     // Connect diagonal corner pieces.
     if(nw)
      depth=Math.min(depth,Math.max(ix,iy));
     if(ne)
      depth=Math.min(depth,Math.max(T-1-ix,iy));
     if(sw)
      depth=Math.min(depth,Math.max(ix,T-1-iy));
     if(se)
      depth=Math.min(depth,Math.max(T-1-ix,T-1-iy));

     if(depth>=3)continue;

     ctx.fillStyle=[
      '#302a2b',
      '#62574e',
      '#49413e'
     ][depth];

     ctx.fillRect(px+ix,py+iy,1,1);
    }
   }

   // Uniform lighting throughout solid masonry.
   ctx.fillStyle='rgba(8,9,14,0.45)';
   ctx.fillRect(px,py,T,T);

   // Keep unexplored rooms and corridors concealed.
   if(undiscovered)continue;

  }else{
   const texture=getFloorTexture(
    biome,
    biomePreview>=0
     ?biome.start+(s.floor-1)%10
     :s.floor
   );

   if(texture==='natural'){
   // NATURAL WEATHERED ROCK FLOOR

   // Continuous neutral stone foundation.
   ctx.fillStyle=biome.floor;
   ctx.fillRect(px,py,T,T);

   ctx.save();
   ctx.beginPath();
   ctx.rect(px,py,T,T);
   ctx.clip();

   const worldX=x*T;
   const worldY=y*T;

   // Organic surface variation across tile boundaries.
   for(let gy=Math.floor(worldY/13)-1;
       gy<=Math.floor((worldY+T)/13)+1;gy++){

    for(let gx=Math.floor(worldX/13)-1;
        gx<=Math.floor((worldX+T)/13)+1;gx++){

     const seed=(
      Math.imul(gx+4096,374761393)^
      Math.imul(gy+4096,668265263)
     )>>>0;

     const hash=(seed^(seed>>>13))>>>0;

     const sx=px+gx*13-worldX+hash%7-3;
     const sy=py+gy*13-worldY+(hash>>>5)%7-3;

     const w=7+hash%9;
     const h=5+(hash>>>8)%8;

     const shades=[
      'rgba(30,29,28,0.08)',
      'rgba(30,29,28,0.13)',
      'rgba(145,137,122,0.09)',
      'rgba(145,137,122,0.13)'
     ];

     ctx.fillStyle=shades[hash%4];

     // Irregular, low-contrast rock formations.
     ctx.beginPath();
     ctx.moveTo(sx+2,sy);
     ctx.lineTo(sx+w-3,sy+1);
     ctx.lineTo(sx+w,sy+3);
     ctx.lineTo(sx+w-1,sy+h-2);
     ctx.lineTo(sx+w-4,sy+h);
     ctx.lineTo(sx+1,sy+h-1);
     ctx.lineTo(sx,sy+3);
     ctx.closePath();
     ctx.fill();
    }
   }

   // Fine mineral texture.
   for(let i=0;i<8;i++){
    const n=(tileSeed>>>(i*4))&31;
    const gx=(n+i*7)%T;
    const gy=(n*3+i*11)%T;

    ctx.fillStyle=i%2===0
     ?'rgba(155,148,135,0.12)'
     :'rgba(25,24,23,0.12)';

    ctx.fillRect(px+gx,py+gy,1+n%2,1);
   }

   // Sparse natural hairline fractures.
   if(tileSeed%9===0){
    const cx=px+3+tileSeed%8;
    const cy=py+3+(tileSeed>>>5)%8;

    ctx.fillStyle='#45423e';
    ctx.fillRect(cx,cy,2,1);
    ctx.fillRect(cx+2,cy+1,1,2);
    ctx.fillRect(cx+3,cy+3,3,1);
    ctx.fillRect(cx+6,cy+4,1,2);

    ctx.fillStyle='rgba(150,141,126,0.18)';
    ctx.fillRect(cx+3,cy+4,3,1);
   }

   ctx.restore();

   }else{
    drawFloorTexture(
     ctx,px,py,x,y,biome,texture,tileSeed
    );
   }

   drawBiomeFloorDetails(ctx,px,py,x,y,biome);

   // Soft contact shadows beside walls.
   ctx.fillStyle='rgba(15,12,15,0.22)';
   if(!open(0,-1))ctx.fillRect(px,py,T,4);
   if(!open(-1,0))ctx.fillRect(px,py,3,T);
   if(!open(1,0))ctx.fillRect(px+17,py,3,T);
   if(!open(0,1))ctx.fillRect(px,py+17,T,3);

   ctx.fillStyle='rgba(15,12,15,0.22)';
   if(!open(0,-1))ctx.fillRect(px,py,T,2);
   if(!open(-1,0))ctx.fillRect(px,py,1,T);
   if(!open(1,0))ctx.fillRect(px+19,py,1,T);
   if(!open(0,1))ctx.fillRect(px,py+19,T,1);
  }
  // WALL-MOUNTED TORCH SPRITE
  if(hasWallTorch(x,y)&&biome.id==='forgotten'){
   // Iron mounting plate.
   ctx.fillStyle='#171419';
   ctx.fillRect(px+7,py+8,6,10);
   ctx.fillStyle='#555057';
   ctx.fillRect(px+8,py+9,4,2);

   // Wooden handle and metal holder.
   ctx.fillStyle='#805333';
   ctx.fillRect(px+9,py+7,2,10);
   ctx.fillStyle='#b08b53';
   ctx.fillRect(px+8,py+11,4,2);

   // Pixel-art flame.
   ctx.fillStyle='#a83d20';
   ctx.fillRect(px+6,py+3,8,6);
   ctx.fillStyle='#e87926';
   ctx.fillRect(px+7,py+2,6,7);
   ctx.fillStyle='#ffc45a';
   ctx.fillRect(px+8,py+1,4,7);
   ctx.fillStyle='#fff0b0';
   ctx.fillRect(px+9,py+4,2,4);
  }

  const hazard=hazardAt(x,y);
  const deco=(hazard||featureAt(x,y))?null:activeDecorations.find(d=>d.x===x&&d.y===y);
  if(hazard)drawHazard(ctx,px,py,hazard.type,hazardReady(hazard),hazard.spent);
  if(deco&&!drawBiomeDecoration(ctx,px,py,deco,biome)){
   const v=deco.variant;
   if(deco.type==='sarcophagus'){
    ctx.fillStyle='#252329';
    ctx.fillRect(px+4,py+2,12,17);
    ctx.fillStyle='#77716a';
    ctx.fillRect(px+5,py+2,10,15);
    ctx.fillStyle='#514e50';
    ctx.fillRect(px+6,py+4,8,12);
    ctx.fillStyle='#999083';
    ctx.fillRect(px+7,py+3,6,2);
    ctx.fillRect(px+9,py+6,2,8);
    ctx.fillRect(px+7,py+8,6,2);
    ctx.fillStyle='#38343a';
    ctx.fillRect(px+5,py+17,10,2);

   }else if(deco.type==='skull'){
    ctx.fillStyle='#51483d';
    ctx.fillRect(px+5,py+5,10,10);
    ctx.fillStyle='#c5b99b';
    ctx.fillRect(px+6,py+4,8,9);
    ctx.fillRect(px+8,py+13,4,3);
    ctx.fillStyle='#302b2c';
    ctx.fillRect(px+7,py+7,2,3);
    ctx.fillRect(px+11,py+7,2,3);
    ctx.fillRect(px+9,py+11,2,2);
    ctx.fillRect(px+9,py+14,1,2);

   }else if(deco.type==='candle'&&biome.id==='forgotten'){
    ctx.fillStyle='#30252a';
    ctx.fillRect(px+6,py+15,8,3);
    ctx.fillStyle='#a88a50';
    ctx.fillRect(px+7,py+14,6,2);
    ctx.fillStyle='#d4c49a';
    ctx.fillRect(px+8,py+7,4,8);
    ctx.fillStyle='#eee0b6';
    ctx.fillRect(px+8,py+7,1,7);
    // Candle wick.
    ctx.fillStyle='#30252a';
    ctx.fillRect(px+9,py+5,2,2);

   }else if(deco.type==='book'){
    ctx.fillStyle='#302027';
    ctx.fillRect(px+4,py+6,12,9);
    ctx.fillStyle=['#77313b','#405b75','#536c48','#806044'][v];
    ctx.fillRect(px+5,py+5,10,8);
    ctx.fillStyle='#c9b48a';
    ctx.fillRect(px+6,py+13,9,2);
    ctx.fillStyle='#b59a59';
    ctx.fillRect(px+8,py+7,4,1);
    ctx.fillRect(px+9,py+6,1,4);

   }else if(deco.type==='scroll'){
    ctx.fillStyle='#765333';
    ctx.fillRect(px+3,py+6,14,8);
    ctx.fillStyle='#c8b38a';
    ctx.fillRect(px+5,py+5,10,10);
    ctx.fillStyle='#e0cda4';
    ctx.fillRect(px+6,py+6,8,8);
    ctx.fillStyle='#8d7755';
    ctx.fillRect(px+7,py+8,6,1);
    ctx.fillRect(px+7,py+10,4,1);
    ctx.fillStyle='#8d2947';
    ctx.fillRect(px+11,py+12,3,3);

   }else if(deco.type==='ritualCircle'){
    ctx.strokeStyle='#762d3d';
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.arc(px+10,py+10,8,0,Math.PI*2);
    ctx.stroke();
    ctx.strokeStyle='#a45049';
    ctx.beginPath();
    ctx.moveTo(px+10,py+3);
    ctx.lineTo(px+16,py+14);
    ctx.lineTo(px+4,py+14);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle='#b18a45';
    ctx.fillRect(px+9,py+9,2,2);

   }else if(deco.type==='bloodstain'){
    ctx.fillStyle='#49202a';
    ctx.fillRect(px+4,py+8,11,5);
    ctx.fillRect(px+7,py+5,6,11);
    ctx.fillStyle='#682733';
    ctx.fillRect(px+6,py+9,7,3);
    ctx.fillRect(px+9,py+6,3,7);
    ctx.fillStyle='#49202a';
    ctx.fillRect(px+2,py+5,2,2);
    ctx.fillRect(px+15,py+14,2,2);

   }else if(deco.type==='weaponRack'){
    ctx.fillStyle='#38251b';
    ctx.fillRect(px+2,py+3,3,15);
    ctx.fillRect(px+15,py+3,3,15);
    ctx.fillStyle='#805b38';
    ctx.fillRect(px+3,py+5,14,3);
    ctx.fillRect(px+3,py+13,14,3);
    for(let i=0;i<3;i++){
     const wx=px+6+i*4;
     ctx.fillStyle='#a5a5a5';
     ctx.fillRect(wx,py+2,2,10);
     ctx.fillStyle='#b99a5c';
     ctx.fillRect(wx-1,py+11,4,2);
     ctx.fillStyle='#51392c';
     ctx.fillRect(wx,py+13,2,3);
    }

   }else if(deco.type==='armorStand'){
    ctx.fillStyle='#62472e';
    ctx.fillRect(px+9,py+3,2,15);
    ctx.fillRect(px+5,py+17,10,2);
    ctx.fillStyle='#45434a';
    ctx.fillRect(px+5,py+5,10,10);
    ctx.fillRect(px+2,py+6,4,4);
    ctx.fillRect(px+14,py+6,4,4);
    ctx.fillStyle='#96918b';
    ctx.fillRect(px+6,py+6,8,7);
    ctx.fillStyle='#b18a45';
    ctx.fillRect(px+9,py+7,2,5);
    ctx.fillStyle='#55525a';
    ctx.fillRect(px+7,py+1,6,4);

   }else if(deco.type==='brokenShield'){
    ctx.fillStyle='#493322';
    ctx.fillRect(px+4,py+4,12,9);
    ctx.fillRect(px+7,py+13,6,4);
    ctx.fillStyle='#77716a';
    ctx.fillRect(px+5,py+5,10,7);
    ctx.fillRect(px+8,py+12,4,3);
    ctx.fillStyle='#77313b';
    ctx.fillRect(px+7,py+6,6,6);
    ctx.fillStyle='#29252a';
    ctx.fillRect(px+10,py+4,2,5);
    ctx.fillRect(px+8,py+9,2,5);

   }else if(deco.type==='sack'){
    ctx.fillStyle='#4d392b';
    ctx.fillRect(px+5,py+6,10,11);
    ctx.fillStyle='#94764c';
    ctx.fillRect(px+4,py+8,12,7);
    ctx.fillRect(px+6,py+6,8,10);
    ctx.fillStyle='#b59a68';
    ctx.fillRect(px+6,py+8,3,5);
    ctx.fillStyle='#55402c';
    ctx.fillRect(px+7,py+5,6,2);
    ctx.fillRect(px+9,py+3,2,3);

   }else if(deco.type==='chains'){
    ctx.fillStyle='#38343a';
    ctx.fillRect(px+4,py+2,4,3);
    ctx.fillRect(px+12,py+2,4,3);
    for(let i=0;i<5;i++){
     ctx.strokeStyle=i%2?'#777078':'#555057';
     ctx.lineWidth=1;
     ctx.strokeRect(px+5+i%2,py+4+i*2,3,3);
     ctx.strokeRect(px+12-i%2,py+4+i*2,3,3);
    }
    ctx.strokeStyle='#8a8580';
    ctx.strokeRect(px+3,py+14,6,4);
    ctx.strokeRect(px+11,py+14,6,4);

   }else if(deco.type==='crack'){
    ctx.fillStyle='#343237';
    ctx.fillRect(px+5,py+3,2,5);ctx.fillRect(px+7,py+7,2,2);
    ctx.fillRect(px+9,py+9,2,5);ctx.fillRect(px+11,py+13,3,2);
   }else if(deco.type==='moss'){
    ctx.fillStyle='#344b36';ctx.fillRect(px+2,py+12,7,4);
    ctx.fillStyle='#52734a';ctx.fillRect(px+4,py+10,5,4);
    ctx.fillStyle='#71814b';ctx.fillRect(px+7,py+13,4,2);
   }else if(deco.type==='rubble'){
    ctx.fillStyle='#353337';ctx.fillRect(px+3,py+12,5,4);
    ctx.fillRect(px+10,py+9,6,6);
    ctx.fillStyle='#898071';ctx.fillRect(px+4,py+12,3,2);
    ctx.fillRect(px+11,py+9,3,2);
   }else if(deco.type==='bones'){
    ctx.fillStyle='#d0c3a1';
    ctx.fillRect(px+4,py+7,11,3);ctx.fillRect(px+5,py+5,3,3);
    ctx.fillRect(px+12,py+9,3,3);ctx.fillRect(px+7,py+12,8,2);
   }else if(deco.type==='cobweb'){
    ctx.fillStyle='#aaa49a';
    ctx.fillRect(px+2,py+2,1,13);ctx.fillRect(px+2,py+2,13,1);
    ctx.fillRect(px+5,py+4,1,7);ctx.fillRect(px+4,py+5,7,1);
    ctx.fillRect(px+8,py+8,1,4);ctx.fillRect(px+7,py+9,4,1);
   }else if(deco.type==='bookshelf'){
    ctx.fillStyle='#30201b';ctx.fillRect(px+2,py+3,16,14);
    ctx.fillStyle='#806044';ctx.fillRect(px+3,py+5,14,2);
    ctx.fillRect(px+3,py+11,14,2);
    ctx.fillStyle=['#8e3037','#405b75','#b18a45','#536c48'][v];
    ctx.fillRect(px+4,py+7,3,4);ctx.fillRect(px+8,py+7,3,4);
    ctx.fillRect(px+13,py+7,3,4);
    ctx.fillRect(px+5,py+13,3,3);ctx.fillRect(px+10,py+13,4,3);
   }else if(deco.type==='table'){
    ctx.fillStyle='#38251b';ctx.fillRect(px+3,py+5,14,10);
    ctx.fillStyle='#8b603c';ctx.fillRect(px+4,py+5,12,8);
    ctx.fillStyle='#bd9160';ctx.fillRect(px+5,py+6,10,2);
    ctx.fillStyle='#38251b';ctx.fillRect(px+5,py+14,2,3);
    ctx.fillRect(px+13,py+14,2,3);
   }else if(deco.type==='barrel'){
    ctx.fillStyle='#573922';ctx.fillRect(px+5,py+3,10,14);
    ctx.fillStyle='#a47745';ctx.fillRect(px+6,py+4,8,2);
    ctx.fillRect(px+6,py+14,8,2);
    ctx.fillStyle='#403034';ctx.fillRect(px+5,py+7,10,2);
    ctx.fillRect(px+5,py+12,10,2);
   }else if(deco.type==='crate'){
    ctx.fillStyle='#67472c';ctx.fillRect(px+3,py+4,14,13);
    ctx.fillStyle='#b08751';ctx.fillRect(px+4,py+5,12,2);
    ctx.fillRect(px+4,py+14,12,2);
    ctx.fillRect(px+9,py+6,2,8);
    ctx.fillStyle='#493322';ctx.fillRect(px+5,py+7,2,6);
    ctx.fillRect(px+13,py+7,2,6);
   }else if(deco.type==='rug'){
    ctx.fillStyle='#54212c';ctx.fillRect(px+2,py+4,16,12);
    ctx.fillStyle='#b18a45';ctx.fillRect(px+4,py+6,12,8);
    ctx.fillStyle='#642535';ctx.fillRect(px+6,py+8,8,4);
    ctx.fillStyle='#e0b74e';ctx.fillRect(px+9,py+9,2,2);
   }else if(deco.type==='altar'){
    ctx.fillStyle='#353039';ctx.fillRect(px+3,py+5,14,12);
    ctx.fillStyle='#777078';ctx.fillRect(px+4,py+4,12,3);
    ctx.fillStyle='#8d2048';ctx.fillRect(px+8,py+7,4,7);
    ctx.fillStyle='#e0b74e';ctx.fillRect(px+9,py+8,2,4);
   }
  }
  // DESCENDING STONE STAIRCASE
  if(map[y][x]===3){
   ctx.fillStyle='#29252a';ctx.fillRect(px+1,py+1,18,18);
   ctx.fillStyle='#a18c69';ctx.fillRect(px+2,py+2,16,16);
   ctx.fillStyle='#100e13';ctx.fillRect(px+4,py+3,12,14);
   const steps=['#252127','#40383a','#62594c','#82735d','#a18c69'];
   steps.forEach((color,i)=>{
    ctx.fillStyle=color;
    ctx.fillRect(px+4,py+4+i*2,12,2);
   });
   ctx.fillStyle='#c5aa75';
   ctx.fillRect(px+2,py+3,2,14);
   ctx.fillRect(px+16,py+3,2,14);
  }

  // DETAILED LOOT SPRITES
  let it=isVisible(x,y)?itemAt(x,y):null;
  if(it){
   ctx.fillStyle='rgba(0,0,0,0.35)';
   ctx.fillRect(px+3,py+16,14,2);

   if(it.type==='chest'||it.type==='boss'){
    const boss=it.type==='boss';
    ctx.fillStyle='#241b20';ctx.fillRect(px+2,py+5,16,12);
    ctx.fillStyle=boss?'#694080':'#85502e';
    ctx.fillRect(px+3,py+6,14,10);
    ctx.fillStyle=boss?'#a879dd':'#b17b48';
    ctx.fillRect(px+4,py+6,12,4);
    ctx.fillStyle='#d5b568';
    ctx.fillRect(px+3,py+5,14,1);
    ctx.fillRect(px+3,py+10,14,2);
    ctx.fillRect(px+5,py+6,2,10);
    ctx.fillRect(px+13,py+6,2,10);
    ctx.fillStyle='#fff0a1';ctx.fillRect(px+9,py+10,3,4);
    ctx.fillStyle='#493322';ctx.fillRect(px+10,py+11,1,2);

   }else if(it.type==='potion'){
    ctx.fillStyle='#a77b43';ctx.fillRect(px+8,py+2,4,3);
    ctx.fillStyle='#b0d0d8';ctx.fillRect(px+8,py+5,4,4);
    ctx.fillRect(px+6,py+8,8,2);
    ctx.fillRect(px+5,py+10,10,6);
    ctx.fillRect(px+7,py+16,6,1);
    ctx.fillStyle='#a62540';ctx.fillRect(px+6,py+11,8,4);
    ctx.fillStyle='#e34d68';ctx.fillRect(px+7,py+11,6,2);
    ctx.fillStyle='#fff1cf';ctx.fillRect(px+7,py+9,1,4);

   }else if(it.type==='gear'){
    const rarityColors={
     Common:'#a8a8a8',Uncommon:'#65bd79',
     Rare:'#55a9e0',Epic:'#b477e0',Legendary:'#e8b64f'
    };
    const accent=rarityColors[it.item?.rarity]||'#d5b568';

    ctx.fillStyle=accent;
    ctx.fillRect(px+5,py+17,10,1);
    ctx.fillRect(px+2,py+3,1,1);
    ctx.fillRect(px+17,py+5,1,1);

    if(it.item?.slot==='weapon'){
     ctx.fillStyle='#d0d5d6';
     for(let i=0;i<10;i++)ctx.fillRect(px+15-i,py+3+i,3,3);
     ctx.fillStyle='#ffffff';ctx.fillRect(px+16,py+3,1,3);
     ctx.fillStyle=accent;ctx.fillRect(px+4,py+12,7,2);
     ctx.fillStyle='#80583a';ctx.fillRect(px+5,py+14,2,4);

    }else if(it.item?.slot==='armor'){
     ctx.fillStyle='#303039';ctx.fillRect(px+5,py+4,10,13);
     ctx.fillRect(px+2,py+5,16,5);
     ctx.fillStyle='#93969a';ctx.fillRect(px+6,py+6,8,9);
     ctx.fillRect(px+3,py+6,3,3);
     ctx.fillRect(px+14,py+6,3,3);
     ctx.fillStyle=accent;ctx.fillRect(px+9,py+7,2,6);

    }else{
     ctx.fillStyle='#b18a45';ctx.fillRect(px+6,py+5,8,10);
     ctx.fillStyle='#403238';ctx.fillRect(px+8,py+7,4,6);
     ctx.fillStyle=accent;ctx.fillRect(px+8,py+4,4,4);
     ctx.fillStyle='#fff0c4';ctx.fillRect(px+9,py+4,1,1);
    }
   }
  }
  // OPTIMIZED ENVIRONMENTAL LIGHTING
  const visible=isVisible(x,y);

  ctx.save();

  if(map[y][x]!==0){

   const key=x+','+y;
   let light=lightingCache.get(key);

   if(!light){

    const ambient=0.32;
    const radius=VISION_RADIUS+0.5;
    const distance=Math.hypot(x-s.x,y-s.y);

    let playerStrength=0;

    if(distance<radius&&
       hasLineOfSight(s.x,s.y,x,y)){
     const falloff=Math.max(0,1-distance/radius);
     playerStrength=Math.pow(falloff,0.95);
    }

    let torchStrength=0;

    for(const torch of torchLights){
     const d=Math.hypot(x-torch.x,y-torch.y);

     if(d>=torch.radius)continue;
     if(!hasLineOfSight(torch.x,torch.y,x,y))continue;

     const strength=
      Math.pow(1-d/torch.radius,1.05)*torch.power;

     torchStrength=Math.max(torchStrength,strength);
    }

    const brightness=ambient+(1-ambient)*
     Math.max(playerStrength,torchStrength);

    light={
     brightness,
     darkness:'rgba(8,9,14,'+(1-brightness)+')',
     tint:'rgb('+biome.tint.map(
       (value,i)=>Math.round(
        value-torchStrength*
         (biomeLightColors[biome.id]||biome.warmth)[i]
       )
      ).join(',')+')'
    };

    lightingCache.set(key,light);
   }

   ctx.globalCompositeOperation='multiply';
   ctx.fillStyle=light.tint;
   ctx.fillRect(px,py,T,T);

   ctx.globalCompositeOperation='source-over';
   // Smooth directional illumination.
   const dx=x-s.x;
   const dy=y-s.y;
   const distance=Math.hypot(dx,dy);

   if(visible&&distance>0&&
      distance<VISION_RADIUS+0.5&&
      light.brightness>0.32){

    const ux=dx/distance;
    const uy=dy/distance;
    const extent=T/2*(Math.abs(ux)+Math.abs(uy));

    const gradient=ctx.createLinearGradient(
     px+T/2-ux*extent,
     py+T/2-uy*extent,
     px+T/2+ux*extent,
     py+T/2+uy*extent
    );

    const darkness=1-light.brightness;
    const softness=Math.min(
     0.075,
     darkness,
     light.brightness-0.32
    );

    gradient.addColorStop(
     0,'rgba(8,9,14,'+
     Math.max(0,darkness-softness)+')'
    );
    gradient.addColorStop(
     1,'rgba(8,9,14,'+
     Math.min(0.68,darkness+softness)+')'
    );

    ctx.fillStyle=gradient;
   }else{
    ctx.fillStyle=light.darkness;
   }

   ctx.fillRect(px,py,T,T);
  }

  ctx.restore();

  terrainTiles.push({
   x,y,px,py,visible,
   hazard,
   candle:deco?.type==='candle',
   torch:hasWallTorch(x,y)
  });
 }

 } // End static terrain rebuild.

 // Copy the cached background onto the display.
 ctx=display;
 ctx.globalCompositeOperation='source-over';
 ctx.globalAlpha=1;
 ctx.drawImage(terrainCanvas,0,0);

 // Draw animated objects over the cached terrain.
 for(const tile of terrainTiles){
  const {x,y,px,py,visible}=tile;

  ctx.save();

  if(tile.hazard&&visible)animateHazard(ctx,px,py,tile.hazard);

  // Animated biome-specific light fixtures.
  if(biome.id!=='forgotten'&&(tile.candle||tile.torch)){
   // Ground-based fixtures sit beside walls, not inside them.
   if(tile.torch&&map[y+1]?.[x]===1&&seen[y+1]?.[x]){
    const occupied=
     activeDecorations.some(d=>d.x===x&&d.y===y+1)||
     itemAt(x,y+1)||hazardAt(x,y+1)||featureAt(x,y+1);

    if(!occupied&&y+1<oy+VH){
     drawBiomeLight(ctx,px,py+T,x,y+1,biome,false);
    }
   }

   // Existing floor light sources retain their positions.
   if(tile.candle){
    drawBiomeLight(ctx,px,py,x,y,biome,false);
   }
  }

  // Keep candle flames luminous.
  if(tile.candle&&biome.id==='forgotten'){
   const frame=(Math.floor(performance.now()/125)+x*5+y*3)%8;
   const height=[4,5,4,3,4,5,3,4][frame];
   const sway=[0,0,1,0,-1,0,1,0][frame];

   ctx.fillStyle='#c45c24';
   ctx.fillRect(px+8+sway,py+7-height,4,height);

   ctx.fillStyle='#ffc45a';
   ctx.fillRect(px+9+sway,py+7-height,2,height-1);

   ctx.fillStyle='#fff0b0';
   ctx.fillRect(px+9,py+5,2,1);
  }

  // Keep torch flames luminous.
  if(tile.torch&&biome.id==='forgotten'){
   // Animated pixel-art flame.
   const frame=(Math.floor(performance.now()/125)+x*3+y*7)%8;
   const heights=[6,7,6,5,7,6,5,6];
   const height=heights[frame];
   const sway=[0,1,0,-1,0,1,0,-1][frame];

   ctx.fillStyle='#a83d20';
   ctx.fillRect(px+6,py+4,8,5);

   ctx.fillStyle='#ed7826';
   ctx.fillRect(px+7+sway,py+8-height,6,height);

   ctx.fillStyle='#ffc45a';
   ctx.fillRect(px+8+sway,py+9-height,4,height-1);

   ctx.fillStyle='#fff0b0';
   ctx.fillRect(px+9,py+5,2,3);

   if(frame===2||frame===3){
    ctx.fillStyle=frame===2?'#e87926':'#b66b32';
    ctx.fillRect(px+10+sway,py+(frame===2?1:0),1,1);
   }
  }

  ctx.restore();

  // Readable feature artwork, layered beneath characters and above lighting.
  const feature=visible?featureAt(x,y):null;
  if(feature)drawFeature(ctx,px,py,feature,biome);

  // Characters remain sharp and readable.
  let e=visible?enemyAt(x,y):null;

  if(e){
   if(!visualOnly)discoverMonster(e);

   const sprite=monsterSprites[
    e.name
   ];

   ctx.fillStyle='#17151a';
   ctx.fillRect(px+3,py+18,14,2);

   if(sprite){
    if(e.elite&&!e.boss){
     drawEliteOutline(ctx,px,py,sprite);
    }

    drawPixelSprite(ctx,px,py,sprite);
    drawEnemyFlash(ctx,px,py,sprite,e);
   }else{
    // Fallback for future monster types.
    ctx.fillStyle='#8d2947';
    ctx.fillRect(px+5,py+5,10,12);
   }

   // Targeting indicators are drawn on the live layer, never cached in terrain.
   const inRange=canTarget(e),abilityRange=s.abilityCooldown===0&&canTarget(e,true);
   if(inRange||abilityRange||e===selectedTarget||e.windup){
    ctx.fillStyle=e.windup?'#ff5c43':e===selectedTarget?'#ffe1a0':inRange?'#d3b477':'#b99ae8';
    for(const [dx,dy] of [[0,0],[T-4,0],[0,T-4],[T-4,T-4]]){ctx.fillRect(px+dx,py+dy,4,1);ctx.fillRect(px+dx+(dx?3:0),py+dy,1,4);}
   }
   if(e.hp<e.max||e===selectedTarget||e.windup){ctx.fillStyle='#1a1118';ctx.fillRect(px+2,py+1,T-4,3);ctx.fillStyle=e.windup?'#ffb349':'#cb5a60';ctx.fillRect(px+2,py+1,Math.max(1,Math.ceil((T-4)*e.hp/e.max)),2);}
   if(e.pinned>0||e.weakened>0){ctx.fillStyle=e.pinned>0?'#80c3dd':'#d3a65e';ctx.fillRect(px+2,py+T-3,4,2);}
   // Handcrafted golden elite crown.
   if(e.elite&&!e.boss){
    drawPixelSprite(ctx,px,py,{
     palette:{
      k:'#38271c',
      g:'#b18a45',
      h:'#e0b74e',
      H:'#ffe49a',
      b:'#80602f',
      R:'#dc4655'
     },
     pixels:[
      'k...k...k',
      'gk.kgk.kg',
      'ghkgHgkhg',
      'gHHHHHHHg',
      'gbbRbbbbg',
      'kgggggggk',
      '.kkkkkkk.'
     ]
    });
   }
  }

  if(x===s.x&&y===s.y){
   ctx.fillStyle='#17151a';
   ctx.fillRect(px+3,py+18,14,2);

   const sprite=playerSprites[s.cls];
   if(sprite){
    drawPixelSprite(ctx,px,py,sprite);

    const remaining=playerHitUntil-performance.now();

    if(remaining>0){
     ctx.save();
     ctx.globalAlpha=Math.min(0.7,remaining/220);
     ctx.fillStyle='#ff394f';

     for(let ry=0;ry<sprite.pixels.length;ry++){
      const row=sprite.pixels[ry];
      for(let rx=0;rx<row.length;rx++){
       if(sprite.palette[row[rx]]){
        ctx.fillRect(px+rx,py+ry,1,1);
       }
      }
     }

     ctx.restore();
    }
   }
  }
 }
 drawDeathParticles(ctx,ox,oy);
 drawAttackEffects(ctx,ox,oy);
 drawFloatingText(ctx,ox,oy);
}

const monsterInfo=Object.fromEntries(Object.entries(monsterRegistry).map(([name,m])=>{
 const entryFloor=name==='Orc'||name==='Dark Acolyte'?2:name==='Wraith'?3:(biomes.find(b=>b.id===m.biome)?.start||1)+(m.boss?4:0);
 return [name,{...monsterStatsAt(name,entryFloor),entryFloor,gold:m.boss?'100':'3–14',ability:monsterAbilityText(m),description:m.description}];
}));

function gearDetails(it){
 const labels={atk:'Attack',def:'Defense',hp:'Health',critChance:'Critical Chance',critDamage:'Critical Damage',vampirism:'Life Steal',poisonChance:'Poison Chance',poisonDamage:'Poison Damage'};
 const details=Object.entries(labels)
  .filter(([key])=>Number(it[key])>0)
  .map(([key,label])=>label+' +'+it[key]+(key==='hp'?' HP':['critChance','critDamage','vampirism','poisonChance'].includes(key)?'%':''));
 const effects={
  doombringer:'Executes weakened enemies on critical hits.',
  phoenix:'Survives one fatal hit per run.',
  unbroken:'Resists the first status effect each floor.',
  voidwalker:'Reduces incoming damage by 10%.'
 };
 if(it.effect&&effects[it.effect])details.push(effects[it.effect]);
 if(it.set)details.push('Set: '+it.set);
 return details.map(esc).join(' · ')||'No special bonuses';
}

function render(){
 if(!s||ended)return;renderHazardGuide();renderExplorationGuide();let st=stats();$('floorBadge').textContent='FLOOR '+s.floor;$('depth').textContent=getBiome(s.floor).name+
 ' · LEVEL '+String(s.floor).padStart(2,'0');
 const boss=enemies.find(e=>e.boss);
 $('bossHud').classList.toggle('hidden',!boss);
 if(boss){
  $('bossName').textContent=(boss.title||boss.name)+(boss.windup&&isVisible(boss.x,boss.y)?' · ⚠ WINDUP':'');
  $('bossHealth').textContent=Math.max(0,boss.hp)+' / '+boss.max+' HP';
  $('bossHealthBar').style.width=Math.max(0,Math.min(100,boss.hp/boss.max*100))+'%';
 }
 $('statusClass').textContent=s.cls.toUpperCase();
 $('statusLevel').textContent='LEVEL '+s.level+' · FLOOR '+s.floor;
 $('statusHP').textContent=Math.max(0,s.hp)+' / '+st.max;
 $('statusHealthBar').style.width=Math.max(0,Math.min(100,s.hp/st.max*100))+'%';
 $('statusHealthBar').classList.toggle('critical',s.hp/st.max<=0.25);
 const effects=Array.isArray(s.statuses)?s.statuses.filter(effect=>effect&&statusDefinitions[effect.type]&&Number.isInteger(effect.duration)&&effect.duration>0):[];
 $('statusEffects').innerHTML=effects.length?effects.map(effect=>'<div class="status-effect '+esc(effect.type)+'"><span>'+esc(statusDefinitions[effect.type].name)+'</span><strong>'+effect.duration+' turns</strong></div>').join(''):'<span class="status-none">No active effects</span>';
 $('statusAttack').textContent=st.atk;
 $('statusDefense').textContent=st.def;
 $('statusCritical').textContent=Math.min(75,classes[s.cls].critBonus+st.critChance)+'%';
 $('statusDodge').textContent=stats().dodgeChance+'%';
 $('statusAccuracy').textContent=(100-BASE_MISS_CHANCE)+'%';
 $('statusVampirism').textContent=st.vampirism+'%';
 $('statusGold').textContent=s.gold+' G';
 $('statusXP').textContent=s.xp+' / '+(s.level*40);
 $('statusPotions').textContent=s.potions;
 $('statusAbilityName').textContent='CLASS ABILITY';
 $('statusAbility').textContent=classes[s.cls].ability.name+(s.abilityCooldown>0?' · '+s.abilityCooldown+' turns':' · READY');
 $('attack').textContent='⚔ Attack (Q) · '+combatRange()+'t';
 $('ability').textContent=classes[s.cls].ability.name+' (F)';
 $('ability').disabled=s.abilityCooldown>0;
 const chosen=selectCombatTarget()||selectCombatTarget(true);
 const warning=enemies.find(e=>e.windup&&isVisible(e.x,e.y));
 $('combatTarget').textContent=warning?'⚠ '+warning.name+' preparing a heavy strike — move or bash!':chosen?(chosen.title||chosen.name)+' · '+chosen.hp+'/'+chosen.max+' HP · '+dist(chosen,s)+' tiles':'Gold corners: attack range · violet: ability only';
 $('combatTarget').classList.toggle('warning',!!warning);
 $('classPassive').textContent=s.cls==='Fighter'?'Iron Resolve · mitigation + kill recovery':s.cls==='Ranger'?'Deadeye · stronger shots at distance':'Spellweaving · armor piercing + burn synergy';$('classPassive').title=classes[s.cls].passive;
 $('pots').textContent=s.potions;$('potion').title='Restore up to '+potionHealing()+' HP';
 const near=featureNearby();$('interact').title=near?'Interact with '+featureName(near):'Interact with nearby objects or descend';$('interact').textContent=map[s.y][s.x]===3?'↓ Descend':near?'◇ '+featureName(near):'🔍 Interact / Descend';draw();
 $('inventory').innerHTML=s.inventory.length?s.inventory.map((it,i)=>'<div class="item"><div><b>'+esc(it.name)+'</b><small>'+esc(it.rarity)+'</small><small>'+gearDetails(it)+'</small></div><button data-equip="'+i+'">Equip</button></div>').join(''):'<p class="muted">Empty. Search for treasure.</p>';
 $('equipment').innerHTML=Object.entries(s.equipment).map(([slot,it])=>'<div class="item"><div><b>'+slot.toUpperCase()+'</b><small>'+(it?esc(it.name):'Empty')+'</small>'+(it?'<small>'+gearDetails(it)+'</small>':'')+'</div></div>').join('');
 $('character').innerHTML='<p>Class: <b>'+s.cls+'</b></p><p>Level: '+s.level+' · HP: '+s.hp+'/'+st.max+'</p><p>Attack: '+st.atk+' · Defense: '+st.def+'</p><p>XP: '+s.xp+' · Kills: '+s.kills+' · Turns: '+s.turn+'</p><p>Ability: '+classes[s.cls].ability.name+'</p>';

 // ABILITIES: detailed class ability reference with live damage estimates.
 let ability=classes[s.cls].ability;
 let abilityBonus=classes[s.cls].ability.power+(s.arcanePower||0);
 let abilityDamage=combatDamage({def:0,x:s.x+1,y:s.y,statuses:[]},true,0);
 let abilityCrit=Math.floor(abilityDamage*(2+st.critDamage/100));
 $('abilities').innerHTML=
  '<div class="ability-heading"><span class="ruby">◆</span><div><h2>'+esc(classes[s.cls].ability.name)+'</h2><p>'+esc(s.cls)+' · '+ability.type+'</p></div></div>'+
  '<div class="ability-section"><h3>✦ CLASS PASSIVE</h3><p>'+classes[s.cls].passive+'</p><p>Basic attack range: '+combatRange()+' tiles. Q or click a visible target; F uses your ability. T cycles targets, Shift-click selects without attacking. Walls and intervening enemies block shots.</p></div>'+
  '<div class="ability-section"><h3>✦ ABILITY DESCRIPTION</h3><p>'+ability.description+'</p></div>'+
  '<div class="ability-grid">'+
   '<div class="ability-stat"><small>BASE BONUS</small><strong>+'+abilityBonus+'</strong><span>Ability damage</span></div>'+
   '<div class="ability-stat"><small>RANGE</small><strong>'+ability.range+'</strong><span>Tiles</span></div>'+
   '<div class="ability-stat"><small>COOLDOWN</small><strong>4</strong><span>Turns</span></div>'+
   '<div class="ability-stat"><small>CRITICAL</small><strong>'+Math.min(75,classes[s.cls].critBonus+st.critChance)+'%</strong><span>Critical chance</span></div>'+
  '</div>'+
  '<div class="ability-section"><h3>⚔ DAMAGE BREAKDOWN</h3>'+
   '<div class="ability-detail"><span>Effective attack</span><strong>'+st.atk+'</strong></div>'+
   '<div class="ability-detail"><span>Random attack bonus</span><strong>0–3</strong></div>'+
   '<div class="ability-detail"><span>Enemy defense</span><strong>Varies by target</strong></div>'+
   '<div class="ability-detail"><span>Ability bonus</span><strong>+'+abilityBonus+'</strong></div>'+
   '<div class="ability-detail"><span>Estimated ability hit</span><strong>'+abilityDamage+'–'+(abilityDamage+3)+'</strong></div>'+
   '<div class="ability-detail"><span>Estimated critical hit</span><strong>'+abilityCrit+'–'+Math.floor((abilityDamage+3)*(2+(s.critDamage||0)/100))+'</strong></div>'+
   '<p class="ability-note">Estimates assume an enemy with 0 defense and exclude ongoing burn damage. Actual damage uses class armor penetration and the target’s defense. Critical hits are calculated separately.</p>'+
  '</div>'+
  '<div class="ability-section"><h3>✧ SPECIAL EFFECT</h3><p>'+ability.effect+'</p><p class="ability-highlight">'+ability.special+'</p></div>'+
  '<div class="ability-section"><h3>◈ COMBAT STATUS</h3>'+
   '<div class="ability-detail"><span>Current cooldown</span><strong>'+(s.abilityCooldown>0?s.abilityCooldown+' turns remaining':'Ready')+'</strong></div>'+
   '<div class="ability-detail"><span>Arcane Power bonus</span><strong>+'+(s.arcanePower||0)+'</strong></div>'+
   '<div class="ability-detail"><span>Current class</span><strong>'+esc(s.cls)+'</strong></div>'+
  '</div>';

 // BUILD: live character statistics and upgrade breakdown.
 let base=classes[s.cls];
 let gear=Object.values(s.equipment).filter(Boolean);
 let gearHP=gear.reduce((n,x)=>n+(x.hp||0),0);
 let gearATK=gear.reduce((n,x)=>n+(x.atk||0),0);
 let gearDEF=gear.reduce((n,x)=>n+(x.def||0),0);
 let critChance=Math.min(75,classes[s.cls].critBonus+st.critChance);
 let critDamage=200+st.critDamage;
 let gearCrit=gear.reduce((n,x)=>n+(x.critChance||0),0);
 let gearCritDamage=gear.reduce((n,x)=>n+(x.critDamage||0),0);
 let gearVampirism=gear.reduce((n,x)=>n+(x.vampirism||0),0);
 let dodge=stats().dodgeChance;
 let ascension=[
  ['Vitality','+'+(s.max-base.hp-economy().vitality*5)+' maximum HP'],
  ['Might','+'+(s.atk-base.atk-economy().sacrifice)+' attack'],
  ['Fortitude','+'+(s.def-base.def)+' defense'],
  ['Vampirism','+'+(s.vampirism||0)+'% life steal'],
  ['Brutality','+'+(s.critDamage||0)+'% critical damage'],
  ['Battle Focus','+'+(s.critChance||0)+'% critical chance'],
  ['Swiftness','+'+stats().dodgeChance+'% dodge chance'],
  ['Arcane Power','+'+(s.arcanePower||0)+' ability damage'],
  ['Fortune','+'+((s.fortune||0)-economy().fortune*8)+'% gold found']
 ];
 const buildRow=(label,value,extra='')=>'<div class="build-row"><span>'+label+'</span><strong>'+value+'</strong>'+(extra?'<small>'+extra+'</small>':'')+'</div>';
 const buildSection=(heading,rows)=>'<section class="build-section"><h3>'+heading+'</h3>'+rows+'</section>';
 $('build').innerHTML=
  '<div class="build-heading"><span class="ruby">◆</span><div><h2>'+esc(s.cls)+' Build</h2><p>Level '+s.level+' · Floor '+s.floor+'</p></div></div>'+
  buildSection('✦ CORE ATTRIBUTES',
   buildRow('Health',s.hp+' / '+st.max,'Base '+s.max+' · Equipment +'+gearHP)+
   buildRow('Attack',st.atk,'Base '+s.atk+' · Equipment +'+gearATK+(expeditionBonus('atk')?' · Preparation +'+expeditionBonus('atk'):''))+
   buildRow('Defense',st.def,'Base '+s.def+' · Equipment +'+gearDEF+(expeditionBonus('def')?' · Preparation +'+expeditionBonus('def'):''))+
   buildRow('Experience',s.xp+' / '+s.level*40)+
   buildRow('Gold',s.gold+' G')+
   buildRow('Healing Potions',s.potions))+
  buildSection('⚔ OFFENSIVE STATS',
   buildRow('Accuracy',(100-BASE_MISS_CHANCE)+'%','Base chance for attacks and abilities to hit')+
   buildRow('Critical Chance',critChance+'%',classes[s.cls].critBonus+'% class bonus'+' · Equipment +'+gearCrit+'%')+
   buildRow('Critical Damage',critDamage+'%','Bloodbound +'+(s.critDamage||0)+'% · Equipment +'+gearCritDamage+'%')+
   buildRow('Ability Damage','+'+(s.arcanePower||0),'Additional damage from Arcane Power')+
   buildRow('Life Steal',st.vampirism+'%','Bloodbound +'+(s.vampirism||0)+'% · Equipment +'+gearVampirism+'%'))+
  buildSection('🛡 DEFENSIVE STATS',
   buildRow('Dodge Chance',dodge+'%','Chance to avoid an enemy attack')+
   buildRow('Maximum Health',st.max)+
   buildRow('Armor',st.def,'Flat damage reduction, with a minimum hit at deeper floors')+buildRow('Attack damage reduction',Math.round(100*(1-(1-st.damageReduction/100)*(s.cls==='Fighter'?.85:1)))+'%','After armor')+buildRow('Basic attack range',combatRange()+' tiles'))+
  buildSection('◆ UTILITY',
   buildRow('Gold Bonus','+'+(s.fortune||0)+'%','Kill gold; chests +'+Math.min(50,Math.max(0,s.fortune||0)/2)+'%')+
   buildRow('Enemies Defeated',s.kills)+
   buildRow('Turns Taken',s.turn)+
   buildRow('Class Ability',classes[s.cls].ability.name))+
  buildSection('✥ EQUIPMENT SETS',
   [
    ['Blood King','2 pieces: +5% Life Steal · 4 pieces: +5 Attack and +5% more Life Steal'],
    ['Venomfang','2 pieces: +15% Poison Chance · 4 pieces: +3 Poison Damage'],
    ['Grim Reaper','2 pieces: +5% Critical Chance · 4 pieces: +30% Critical Damage'],
    ['Aegis','2 pieces: +3 Defense · 4 pieces: +15 Health and +10% Damage Reduction']
   ].map(([name,bonus])=>buildRow(name,(st.setCounts[name]||0)+'/4 pieces equipped',bonus)).join(''))+
  buildSection('◆ SHRINE BLESSINGS',buildRow('Vitality','+'+economy().vitality*5+' HP',economy().vitality+'/6 blessings')+buildRow('Fortune','+'+economy().fortune*8+'%',economy().fortune+'/4 blessings')+buildRow('Sacrifice','+'+economy().sacrifice+' Attack',economy().sacrifice+'/5 blessings'))+
  buildSection('✧ BLOODBOUND ASCENSION',
   ascension.map(([name,value])=>buildRow(name,value)).join('')+
   '<p class="build-note">Permanent bonuses gained through level-up choices. Equipment bonuses are listed separately above.</p>');
 renderBestiary();
}

// Biome-organized Bestiary with real in-game pixel portraits.
let bestiaryPreview=false;
const bestiaryPortraitCache=new Map();
function bestiaryPortrait(name){
 if(bestiaryPortraitCache.has(name))return bestiaryPortraitCache.get(name);
 const sprite=monsterSprites[name];
 if(!sprite)return '✧';
 let pixels='';
 for(let y=0;y<sprite.pixels.length;y++){
  const row=sprite.pixels[y];
  for(let x=0;x<row.length;){
   const c=row[x];let end=x+1;
   while(end<row.length&&row[end]===c)end++;
   const color=sprite.palette[c];
   if(color)pixels+='<rect x="'+x+'" y="'+y+'" width="'+(end-x)+'" height="1" fill="'+color+'"/>';
   x=end;
  }
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" shape-rendering="crispEdges">'+pixels+'</svg>';
 const result='<img class="bestiary-portrait" alt="" src="data:image/svg+xml,'+encodeURIComponent(svg)+'">';
 bestiaryPortraitCache.set(name,result);
 return result;
}
function renderBestiary(){
 if(!s)return;
 const root=$('bestiary');if(!root)return;
 const records=s.bestiary||{};
 const previous=new Map(Array.from(root.querySelectorAll('details[data-bestiary-biome]'),el=>[el.dataset.bestiaryBiome,el.open]));
 const active=getBiome(s.floor).id;
 const openedBefore=root.dataset.currentBiome;
 const scroll=root.scrollTop;
 const discovered=Object.keys(monsterRegistry).filter(name=>records[name]?.discovered).length;
 const groups=biomes.map((biome,i)=>{
  const names=[...getMonsterPool(biome.id),getBiomeBoss(biome.id)];
  const found=names.filter(name=>records[name]?.discovered).length;
  const isOpen=previous.has(biome.id)?previous.get(biome.id):biome.id===active;
  const open=isOpen||(active===biome.id&&openedBefore!==active);
  const entries=names.map(name=>{
   const info=monsterInfo[name],record=records[name]||{};
   const known=!!record.discovered;
   const kind=monsterRegistry[name].boss?'BOSS':'REGULAR';
   if(!known&&!bestiaryPreview){
    return '<article class="bestiary-card undiscovered"><div class="bestiary-creature">?</div><div class="bestiary-card-content"><h3>UNKNOWN '+(kind==='BOSS'?'BOSS':'CREATURE')+'</h3><p>Encounter this creature to reveal its identity and details.</p><span class="bestiary-locked">✦ UNDISCOVERED</span></div></article>';
   }
   const history=known?'<div class="bestiary-history"><span>Encountered: '+(record.encountered||0)+'</span><span>Defeated: '+(record.defeated||0)+'</span><span>Elites: '+(record.elites||0)+'</span>'+(kind==='BOSS'?'<span>Boss sightings: '+(record.bosses||0)+'</span>':'')+'</div>':'';
   return '<article class="bestiary-card"><div class="bestiary-creature">'+bestiaryPortrait(name)+'</div><div class="bestiary-card-content">'+
    '<div class="bestiary-entry-meta">'+kind+' · FLOOR '+info.entryFloor+' STATS</div><h3>'+esc(name)+'</h3><p>'+esc(info.description)+'</p>'+
    '<div class="bestiary-stats">'+[['HP',info.hp],['ATK',info.atk],['DEF',info.def],['XP',info.xp],['GOLD',info.gold]].map(([label,value])=>'<div><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div>'+
    '<div class="bestiary-ability"><span>SPECIAL ABILITY</span><strong>'+esc(info.ability)+'</strong></div>'+history+
    (known?'<span class="bestiary-discovered">✦ DISCOVERED</span>':'<span class="bestiary-locked">DEVELOPMENT PREVIEW · NOT DISCOVERED</span>')+'</div></article>';
  }).join('');
  const range=biome.start+'–'+(biomes[i+1]?biomes[i+1].start-1:'∞');
  return '<details class="bestiary-biome" data-bestiary-biome="'+biome.id+'"'+(open?' open':'')+'><summary><span><b>'+esc(biome.name)+'</b><small>FLOORS '+range+'</small></span><strong>'+found+' / '+names.length+'</strong></summary><div class="bestiary-grid">'+entries+'</div></details>';
 }).join('');
 root.dataset.currentBiome=active;
 root.innerHTML='<div class="bestiary-heading"><span class="ruby">◆</span><div><h2>Monster Bestiary</h2><p>Records of the creatures lurking within the dungeon.</p></div></div>'+
 '<div class="bestiary-summary">DISCOVERED: '+discovered+' / '+Object.keys(monsterRegistry).length+'</div>'+
 '<div class="bestiary-progress"><span style="width:'+(100*discovered/Object.keys(monsterRegistry).length)+'%"></span></div>'+
 '<button type="button" class="bestiary-preview-toggle" id="bestiaryPreviewToggle">'+(bestiaryPreview?'Hide roster preview':'Preview complete roster (development)')+'</button>'+groups+
 '<section class="bestiary-modifiers"><h3>✧ ELITE MODIFIERS</h3><p><b>Brutal:</b> Increased attack damage.</p><p><b>Armored:</b> Increased health and defense.</p><p><b>Swift:</b> Moves up to two tiles while pursuing.</p><p><b>Vampiric:</b> Restores health when dealing damage.</p><p><b>Cursed:</b> Can inflict poison, burn, or bleed.</p></section>'+
 '<p class="bestiary-footnote">Stats show a non-elite creature on its first natural floor. Strength increases on deeper floors. Gold is the base reward before Fortune. Preview does not change discovery or saves.</p>';
 $('bestiaryPreviewToggle').addEventListener('click',()=>{bestiaryPreview=!bestiaryPreview;renderBestiary();});
 root.scrollTop=scroll;
}
// ENVIRONMENTAL ANIMATION LOOP
let lastAnimationFrame=0;

function animateDungeon(now){
 requestAnimationFrame(animateDungeon);

 if(!s||ended||document.hidden||
    $('game').classList.contains('hidden'))return;

 const activeEffects=
  attackEffects.length>0||
  floatingText.length>0||
  now<playerHitUntil||
  now<enemyHitUntil||
  deathParticles.length>0;

 const interval=activeEffects?33:125;

 if(now-lastAnimationFrame<interval)return;
 lastAnimationFrame=now;

 draw(true);
}

requestAnimationFrame(animateDungeon);

rootEvents();
function rootEvents(){
 $('explorationClose').onclick=closeFeature;
 $('explorationOptions').addEventListener('click',e=>{const b=e.target.closest('[data-feature-action]');if(b&&!b.disabled)resolveFeature(b.dataset.featureAction);});
 document.addEventListener('keydown',e=>{
  if(!activeFeature)return;
  if(e.key==='Escape'){e.preventDefault();closeFeature();return;}
  if(e.key==='Tab'){const controls=[...$('explorationOverlay').querySelectorAll('button:not([disabled])')];if(controls.length){const first=controls[0],last=controls[controls.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
 });
 const classButtons=$('classSelection');
 classButtons.innerHTML=Object.entries(classes).map(([name,data],i)=>
  '<button data-class="'+esc(name)+'"'+(i===0?' class="selected"':'')+'>'+
  esc(data.icon)+' '+esc(name)+' <small>'+esc(data.description)+'</small></button>'
 ).join('');
 document.querySelectorAll('[data-class]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.class;document.querySelectorAll('[data-class]').forEach(x=>x.classList.toggle('selected',x===b))}));
 document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>move(...b.dataset.move.split(',').map(Number))));
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('selected',x===b));document.querySelectorAll('.tab-content').forEach(x=>x.classList.toggle('hidden',x.id!==b.dataset.tab))}));
 document.querySelectorAll('[data-subtab]').forEach(b=>b.addEventListener('click',()=>{
  const group=b.parentElement.parentElement;
  const target=document.getElementById(b.dataset.subtab);
  if(!group||!target)return;
  group.querySelectorAll('[data-subtab]').forEach(x=>x.classList.toggle('selected',x===b));
  group.querySelectorAll('.tab-pane').forEach(x=>x.classList.toggle('hidden',x!==target));
 }));
 $('upgradeOptions').addEventListener('click',e=>{let b=e.target.closest('[data-upgrade]');if(b)chooseUpgrade(b.dataset.upgrade)});
 $('newRun').onclick=newRun;$('continueRun').onclick=loadState;$('wait').onclick=waitAction;$('potion').onclick=potion;$('attack').onclick=()=>attack();$('ability').onclick=()=>ability();$('world').addEventListener('click',clickDungeon);$('interact').onclick=interact;$('saveNow').onclick=saveState;
 $('returnHome').onclick=()=>{$('dead').classList.add('hidden');$('home').classList.remove('hidden');s=null};
 $('inventory').addEventListener('click',e=>{let b=e.target.closest('[data-equip]');if(b)equip(Number(b.dataset.equip))});
 document.addEventListener('keydown',e=>{if(!s||ended||activeFeature||$('game').classList.contains('hidden')||!$('levelUp').classList.contains('hidden')||e.target.matches('input,textarea,select,[contenteditable="true"]'))return;let k=e.key.toLowerCase(),m={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]};if(m[k]){e.preventDefault();move(...m[k])}else if(k===' '){e.preventDefault();turn()}else if(k==='e')interact();else if(k==='q'){e.preventDefault();attack()}else if(k==='f'){e.preventDefault();ability()}else if(k==='r'){e.preventDefault();potion()}else if(k==='t'){e.preventDefault();cycleTarget()}});
}
if(window.dungeonbound?.onShutdownRequest){
 window.dungeonbound.onShutdownRequest(async()=>{
  if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
  try{
   if(s&&!ended)await saveState();
   else await saveQueue;
   window.dungeonbound.confirmShutdown();
  }catch(e){
   $('saveStatus').textContent='Final save failed. Your game is still open. Try closing again. Error: '+e.message;
   window.dungeonbound.shutdownFailed();
  }
 });
}
window.addEventListener('beforeunload',()=>{
 if(saveTimer){clearTimeout(saveTimer);saveTimer=null}
 if(!window.dungeonbound?.onShutdownRequest&&s&&!ended)saveState();
});
})();
