'use strict';
(() => {
const $=id=>document.getElementById(id),W=32,H=22,T=20;
const classes={
 Warrior:{hp:40,atk:7,def:2,skill:'Shield Bash',power:9},
 Rogue:{hp:28,atk:9,def:0,skill:'Backstab',power:15},
 Mage:{hp:24,atk:11,def:0,skill:'Firebolt',power:18},
 Ranger:{hp:31,atk:7,def:1,skill:'Piercing Shot',power:13},
 Paladin:{hp:37,atk:6,def:3,skill:'Holy Light',power:9},
 Necromancer:{hp:25,atk:9,def:0,skill:'Soul Drain',power:12}
};
const gear=[
 {name:'Iron Sword',slot:'weapon',atk:3,rarity:'Common'},{name:'Goblin Cleaver',slot:'weapon',atk:4,rarity:'Uncommon'},
 {name:'Steel Longsword',slot:'weapon',atk:6,rarity:'Rare'},{name:'Runeblade',slot:'weapon',atk:10,rarity:'Epic'},
 {name:'Shadowfang',slot:'weapon',atk:13,rarity:'Legendary'},{name:'Leather Armor',slot:'armor',def:2,rarity:'Common'},
 {name:'Chainmail',slot:'armor',def:4,rarity:'Uncommon'},{name:'Knight Plate',slot:'armor',def:7,rarity:'Rare'},
 {name:'Dragon Scale',slot:'armor',def:10,rarity:'Epic'},{name:'Copper Ring',slot:'ring',atk:1,rarity:'Common'},
 {name:'Ring of Vigor',slot:'ring',hp:8,rarity:'Rare'},{name:'Amulet of Power',slot:'amulet',atk:3,rarity:'Epic'}
];
let s=null,selected='Warrior',map=[],seen=[],rooms=[],enemies=[],items=[],logs=[],ended=false,saveTimer=null;
const rand=n=>Math.floor(Math.random()*n),pick=a=>a[rand(a.length)],dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
function say(t){logs.unshift(t);logs=logs.slice(0,25);$('log').innerHTML=logs.map(x=>'<div>'+esc(x)+'</div>').join('');}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function stats(){let a=Object.values(s.equipment).filter(Boolean);return{atk:s.atk+a.reduce((n,x)=>n+(x.atk||0),0),def:s.def+a.reduce((n,x)=>n+(x.def||0),0),max:s.max+a.reduce((n,x)=>n+(x.hp||0),0)}}
function floorTile(x,y){return x>0&&x<W-1&&y>0&&y<H-1&&map[y]?.[x]!==0}
function carve(x,y){if(x>0&&x<W-1&&y>0&&y<H-1)map[y][x]=1}
function connect(a,b){let x=a.cx,y=a.cy;while(x!==b.cx){x+=Math.sign(b.cx-x);carve(x,y)}while(y!==b.cy){y+=Math.sign(b.cy-y);carve(x,y)}}
function enemyAt(x,y){return enemies.find(e=>e.hp>0&&e.x===x&&e.y===y)}
function itemAt(x,y){return items.find(i=>i.x===x&&i.y===y)}
function generate(){
 map=Array.from({length:H},()=>Array(W).fill(0));seen=Array.from({length:H},()=>Array(W).fill(false));rooms=[];enemies=[];items=[];
 for(let tries=0;tries<90&&rooms.length<9;tries++){
  let w=4+rand(5),h=3+rand(4),x=1+rand(W-w-2),y=1+rand(H-h-2);
  if(rooms.some(r=>x<r.x+r.w+1&&x+w+1>r.x&&y<r.y+r.h+1&&y+h+1>r.y))continue;
  let r={x,y,w,h,cx:x+Math.floor(w/2),cy:y+Math.floor(h/2)};
  for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)carve(xx,yy);
  if(rooms.length)connect(rooms[rooms.length-1],r);
  rooms.push(r);
 }
 if(rooms.length<2){
  rooms=[{x:2,y:3,w:8,h:7,cx:6,cy:6},{x:19,y:12,w:9,h:7,cx:23,cy:15}];
  for(let r of rooms)for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)carve(x,y);
  connect(rooms[0],rooms[1]);
 }
 s.x=rooms[0].cx;s.y=rooms[0].cy;
 let last=rooms[rooms.length-1];map[last.cy][last.cx]=3;
 let types=['Goblin','Skeleton','Cave Spider','Orc','Dark Acolyte','Wraith'];
 for(let i=1;i<rooms.length;i++){let r=rooms[i],x=r.x+rand(r.w),y=r.y+rand(r.h);if(!(x===last.cx&&y===last.cy)&&!enemyAt(x,y))enemies.push(makeEnemy(pick(types),x,y))}
 if(s.floor%5===0){enemies.push(makeEnemy('DUNGEON OVERLORD',last.cx,last.cy,true));say('A terrible presence guards the stairs!')}
 for(let i=0;i<5;i++){let r=pick(rooms),x=r.x+rand(r.w),y=r.y+rand(r.h);if(map[y][x]===1&&dist({x,y},s)>2&&!enemyAt(x,y))items.push({x,y,type:rand(3)?'chest':'potion'})}
 reveal();
}
function makeEnemy(name,x,y,boss=false){
 let d=({Goblin:[12,4,1,12],Skeleton:[16,5,2,16],'Cave Spider':[10,6,0,14],Orc:[22,7,2,22],'Dark Acolyte':[17,8,1,23],Wraith:[20,8,3,28],'DUNGEON OVERLORD':[75,12,5,120]})[name],k=s.floor-1;
 return{name,x,y,hp:d[0]+k*4,atk:d[1]+Math.floor(k*.8),def:d[2],xp:d[3]+s.floor*3,boss};
}
function reveal(){for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(dist({x,y},s)<=6)seen[y][x]=true}
function saveState(){if(!s||ended)return;let data={state:s,logs};window.dungeonbound.save(data).then(()=>{$('saveStatus').textContent='Game saved locally.'}).catch(e=>say('Save error: '+e.message))}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveState,500)}
async function loadState(){
 try{let result=await window.dungeonbound.load();if(!result.exists){$('saveStatus').textContent='No saved adventure found yet.';return}
 s=result.game.state;logs=result.game.logs||[];ended=false;
 // Basic defensive validation before restoring game state.
 if(!s||!classes[s.cls]||!Number.isFinite(s.hp)||!Number.isFinite(s.floor)||!Array.isArray(s.inventory))throw Error('Save data is not valid.');
 generateFromSaveMap();$('home').classList.add('hidden');$('game').classList.remove('hidden');say('Saved adventure restored.');render();
 }catch(e){$('saveStatus').textContent='Could not load save: '+e.message}
}
function generateFromSaveMap(){
 // The current floor layout is regenerated from a stored floor seed in later versions.
 // For this starter release, preserve player progression and create a fresh layout on resume.
 generate();say('The current floor has been reconstructed for this starter release.');
}
function newRun(){
 let d=classes[selected];s={cls:selected,hp:d.hp,max:d.hp,atk:d.atk,def:d.def,level:1,xp:0,gold:15,potions:2,floor:1,kills:0,turn:0,ready:true,equipment:{weapon:null,armor:null,ring:null,amulet:null},inventory:[],x:0,y:0};
 logs=[];ended=false;generate();$('home').classList.add('hidden');$('dead').classList.add('hidden');$('game').classList.remove('hidden');say('You enter the Forgotten Depths.');say('Find the golden stairs to descend.');render();scheduleSave();
}
function collect(){
 let it=itemAt(s.x,s.y);if(!it)return;items=items.filter(v=>v!==it);
 if(it.type==='potion'){s.potions++;say('You found a healing potion.');return}
 if(it.type==='gear'){s.inventory.push(it.item);say('Found '+it.item.name+'.');return}
 if(it.type==='boss'){let g={...pick(gear.filter(x=>['Epic','Legendary'].includes(x.rarity)))};s.inventory.push(g);say('Boss treasure: '+g.name);return}
 let roll=rand(100);if(roll<48){let g={...pick(gear)};s.inventory.push(g);say('Chest: '+g.name+' ('+g.rarity+').')}else if(roll<80){let n=15+rand(30)+s.floor*5;s.gold+=n;say('Chest: '+n+' gold.')}else{s.potions++;say('Chest: healing potion.')}
}
function kill(e){enemies=enemies.filter(x=>x!==e);s.xp+=e.xp;s.gold+=e.boss?100:3+rand(12);s.kills++;say('Defeated '+e.name+'.');
 if(e.boss)items.push({x:s.x,y:s.y,type:'boss'});else if(rand(100)<32)items.push({x:e.x,y:e.y,type:'gear',item:{...pick(gear)}});
 while(s.xp>=s.level*40){s.xp-=s.level*40;s.level++;s.max+=5;s.atk++;s.hp=Math.min(stats().max,s.hp+10);say('LEVEL UP! Level '+s.level)}
}
function enemyTurn(){
 for(let e of [...enemies]){
  if(ended||e.hp<=0)continue;
  if(dist(e,s)<=1){let n=Math.max(1,e.atk-stats().def-rand(2));s.hp-=n;say(e.name+' hits for '+n+'.')}
  else if(dist(e,s)<8){let dx=Math.sign(s.x-e.x),dy=Math.sign(s.y-e.y),moves=rand(2)?[[dx,0],[0,dy]]:[[0,dy],[dx,0]];
   for(let [ax,ay] of moves){let nx=e.x+ax,ny=e.y+ay;if((ax||ay)&&floorTile(nx,ny)&&!enemyAt(nx,ny)&&!(nx===s.x&&ny===s.y)){e.x=nx;e.y=ny;break}}
  }
 }
 if(s.hp<=0)die();
}
function turn(){if(ended)return;s.turn++;enemyTurn();render();scheduleSave()}
function move(dx,dy){if(!s||ended)return;let x=s.x+dx,y=s.y+dy;if(!floorTile(x,y))return;let e=enemyAt(x,y);if(e){fight(e,false);return}s.x=x;s.y=y;reveal();collect();turn()}
function fight(e,skill){let st=stats(),n=Math.max(1,st.atk+rand(4)-e.def);if(skill)n+=classes[s.cls].power;
 if(s.cls==='Rogue'&&rand(100)<30){n*=2;say('Critical strike!')}
 e.hp-=n;say('You hit '+e.name+' for '+n+'.');
 if(e.hp<=0){kill(e);turn();return}
 if(skill&&s.cls==='Warrior')e.atk=Math.max(1,e.atk-2);
 if(skill&&s.cls==='Paladin')s.hp=Math.min(st.max,s.hp+7);
 if(skill&&s.cls==='Necromancer')s.hp=Math.min(st.max,s.hp+Math.floor(n/2));
 turn();
}
function attack(){let e=enemies.filter(x=>dist(x,s)===1).sort((a,b)=>a.hp-b.hp)[0];if(e)fight(e,false);else say('No enemy adjacent.')}
function ability(){if(ended||!s.ready){say('Ability recharging.');return}let range=['Mage','Ranger'].includes(s.cls)?5:1,e=enemies.filter(x=>dist(x,s)<=range).sort((a,b)=>a.hp-b.hp)[0];if(!e){say('No target in range.');return}say('You use '+classes[s.cls].skill+'!');s.ready=false;fight(e,true)}
function potion(){if(!s||ended||!s.potions){say('No potions remaining.');return}if(s.hp>=stats().max){say('Health is full.');return}let n=Math.min(20,stats().max-s.hp);s.hp+=n;s.potions--;say('Potion restores '+n+' HP.');turn()}
function interact(){if(!s||ended)return;let it=itemAt(s.x,s.y);if(it){collect();turn();return}if(map[s.y][s.x]===3){if(enemies.some(e=>e.boss)){say('The boss still guards the stairs!');return}s.floor++;s.hp=Math.min(stats().max,s.hp+Math.ceil(s.max*.2));say('You descend to floor '+s.floor+'.');generate();render();scheduleSave();return}say('Nothing here. Find the golden stairs.')}
function die(){ended=true;$('game').classList.add('hidden');$('dead').classList.remove('hidden');$('deathSummary').textContent='Floor '+s.floor+' · Level '+s.level+' · '+s.kills+' kills · '+s.gold+' gold';window.dungeonbound.deleteSave().catch(()=>{});}
function equip(i){let it=s.inventory[i];if(!it)return;let old=s.equipment[it.slot];if(old)s.inventory.push(old);s.inventory.splice(i,1);s.equipment[it.slot]=it;s.hp=Math.min(s.hp,stats().max);say('Equipped '+it.name+'.');render();scheduleSave()}
function draw(){
 let c=$('world'),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.fillStyle='#101713';ctx.fillRect(0,0,c.width,c.height);
 let ox=Math.max(0,Math.min(W-32,s.x-16)),oy=Math.max(0,Math.min(H-22,s.y-11));
 for(let sy=0;sy<H;sy++)for(let sx=0;sx<W;sx++){
  let x=sx+ox,y=sy+oy,px=sx*T,py=sy*T;if(!seen[y][x])continue;
  if(!map[y][x]){ctx.fillStyle='#30372f';ctx.fillRect(px,py,T,T);ctx.fillStyle='#41483b';ctx.fillRect(px+1,py+1,18,3)}
  else{ctx.fillStyle='#626b59';ctx.fillRect(px,py,T,T);ctx.fillStyle='#78816b';ctx.fillRect(px+2,py+2,6,3);ctx.fillStyle='#4c5549';ctx.fillRect(px+12,py+12,5,3)}
  if(map[y][x]===3){ctx.fillStyle='#e0b74e';ctx.fillRect(px+5,py+5,10,10);ctx.fillStyle='#fff0a1';ctx.fillRect(px+8,py+7,4,6)}
  let it=itemAt(x,y);if(it){ctx.fillStyle=it.type==='potion'?'#55b7df':it.type==='boss'?'#a879dd':'#d5a64a';ctx.fillRect(px+5,py+6,10,9)}
  let e=enemyAt(x,y);if(e){ctx.fillStyle=e.boss?'#b02f65':e.name==='Wraith'?'#9782c5':'#b74f47';ctx.fillRect(px+4,py+5,12,12);ctx.fillStyle='#ffe6b5';ctx.fillRect(px+6,py+8,3,3);ctx.fillRect(px+12,py+8,3,3)}
  if(x===s.x&&y===s.y){ctx.fillStyle='#42c58b';ctx.fillRect(px+5,py+6,10,12);ctx.fillStyle='#e3f0b7';ctx.fillRect(px+7,py+3,6,6)}
 }
}
function render(){
 if(!s||ended)return;let st=stats();$('floorBadge').textContent='FLOOR '+s.floor;$('depth').textContent='LEVEL '+String(s.floor).padStart(2,'0');
 $('hp').textContent=s.hp+' / '+st.max;$('hpbar').style.width=Math.max(0,s.hp/st.max*100)+'%';$('xp').textContent=s.xp+' XP';$('level').textContent='Level '+s.level+' · Next '+s.level*40+' XP';$('gold').textContent=s.gold+' G';$('className').textContent=s.cls;$('combatStats').textContent='ATK '+st.atk+' · DEF '+st.def;$('pots').textContent=s.potions;draw();
 $('inventory').innerHTML=s.inventory.length?s.inventory.map((it,i)=>'<div class="item"><div><b>'+esc(it.name)+'</b><small>'+esc(it.rarity)+'</small></div><button data-equip="'+i+'">Equip</button></div>').join(''):'<p class="muted">Empty. Search for treasure.</p>';
 $('equipment').innerHTML=Object.entries(s.equipment).map(([slot,it])=>'<div class="item"><div><b>'+slot.toUpperCase()+'</b><small>'+(it?esc(it.name):'Empty')+'</small></div><span class="muted">'+(it?['atk','def','hp'].filter(k=>it[k]).map(k=>k.toUpperCase()+' +'+it[k]).join(' · '):'—')+'</span></div>').join('');
 $('character').innerHTML='<p>Class: <b>'+s.cls+'</b></p><p>Level: '+s.level+' · HP: '+s.hp+'/'+st.max+'</p><p>Attack: '+st.atk+' · Defense: '+st.def+'</p><p>XP: '+s.xp+' · Kills: '+s.kills+' · Turns: '+s.turn+'</p><p>Ability: '+classes[s.cls].skill+'</p>';
}
rootEvents();
function rootEvents(){
 document.querySelectorAll('[data-class]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.class;document.querySelectorAll('[data-class]').forEach(x=>x.classList.toggle('selected',x===b))}));
 document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>move(...b.dataset.move.split(',').map(Number))));
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('selected',x===b));document.querySelectorAll('.tab-content').forEach(x=>x.classList.toggle('hidden',x.id!==b.dataset.tab))}));
 $('newRun').onclick=newRun;$('continueRun').onclick=loadState;$('wait').onclick=turn;$('potion').onclick=potion;$('attack').onclick=attack;$('ability').onclick=ability;$('interact').onclick=interact;$('saveNow').onclick=saveState;
 $('returnHome').onclick=()=>{$('dead').classList.add('hidden');$('home').classList.remove('hidden');s=null};
 $('inventory').addEventListener('click',e=>{let b=e.target.closest('[data-equip]');if(b)equip(Number(b.dataset.equip))});
 document.addEventListener('keydown',e=>{if(!s||ended||$('game').classList.contains('hidden'))return;let k=e.key.toLowerCase(),m={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]};if(m[k]){e.preventDefault();move(...m[k])}else if(k===' '){e.preventDefault();turn()}else if(k==='e')interact();else if(k==='f')ability()});
}
window.addEventListener('beforeunload',()=>{if(s&&!ended)saveState()});
})();
