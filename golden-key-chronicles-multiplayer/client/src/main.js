import * as THREE from 'three';
import { Client } from 'colyseus.js';
import './style.css';

const API = import.meta.env.VITE_SERVER_HTTP || 'http://localhost:2567';
const WS = import.meta.env.VITE_SERVER_WS || 'ws://localhost:2567';
const names = ['Tom','Josh','Dave','Joe','Stone'];
const worlds = ['Desert Kingdom','Lost Jungle','Crystal Caverns','Sky Islands','Forgotten Temple City'];
const $ = id => document.getElementById(id);
let client, room, myName = '', mySession = '', spectator = false, activeWorld = 0, clues = 0, gameOver = false;
let renderedKeyWorld = null;
let scene, camera, renderer, avatar, remote = new Map(), portalGroup, clock;
const app = $('app');
app.innerHTML = `
<header><div><small>FIVE WORLDS · FIVE EXPLORERS · ONE LEGEND</small><h1>THE GOLDEN KEY <span>CHRONICLES</span></h1></div><div class="room">ROOM <b id="roomCode">-----</b></div></header>
<main><section class="game"><div id="stage"><div id="three"></div><div class="hud"><span id="worldLabel">🏜️ DESERT KINGDOM</span><span id="phase">WAITING FOR EXPLORERS</span></div><div id="welcome" class="overlay"><div class="modal"><div class="key">🗝️</div><small>AN EPIC MULTIPLAYER EXPEDITION</small><h2>Find the Golden Key</h2><p>Choose your explorer, create a room or join a friend's room. Explore five worlds, recover the three runes, and find the buried key before anyone else.</p><label>Your explorer<select id="playerName">${names.map(n=>`<option>${n}</option>`).join('')}</select></label><div class="actions"><button id="create" class="gold">Create a room</button><button id="join">Join a room</button></div><input id="roomInput" placeholder="Enter room code to join" maxlength="8"><div id="feedback" role="status"></div></div></div><div id="victory" class="overlay hidden"><div class="modal"><div class="key">🏆</div><small>THE LEGEND IS WRITTEN</small><h2 id="winnerText">The key is found!</h2><p>All other explorers have entered spectator mode. Watch the winner and celebrate the discovery.</p><button id="back">Return to lobby</button></div></div></div>
<div class="controls"><div><b id="worldName">Desert Kingdom</b><p id="worldDesc">Explore the ruins and follow the ancient symbols.</p></div><div class="worlds">${worlds.map((w,i)=>`<button data-world="${i}">${i+1}. ${w}</button>`).join('')}</div><div class="move"><button data-key="w">▲</button><div><button data-key="a">◀</button><button data-key="s">▼</button><button data-key="d">▶</button></div></div><button id="interact" class="gold">✦ INTERACT / INVESTIGATE (E)</button></div></section>
<aside><div class="card"><h3>THE FELLOWSHIP</h3><div id="roster">${names.map(n=>`<div class="person"><i></i>${n}<small>Waiting</small></div>`).join('')}</div></div><div class="card"><h3>FIELD JOURNAL</h3><div id="journal">The expedition awaits. The old maps whisper of five connected worlds…</div></div><div class="card"><h3>ANCIENT DISCOVERIES</h3><div class="progress"><i id="progress"></i></div><p id="clueText">0 / 3 runes recovered</p><p class="muted">Find the Sun, Moon and Star runes. The vault will only open when all three are yours.</p></div><div class="card"><h3>WORLD EVENTS</h3><p id="event">The portals awaken. A faint shimmer travels across the horizon.</p></div><div class="card"><h3>INVITE FRIENDS</h3><button id="copy" class="wide">Copy public invitation link</button><p class="muted">Share the room link. Five named player slots; additional arrivals can spectate.</p></div><p class="muted tiny">WASD / arrows to move · E to interact · 1–5 to travel</p></aside></main>`;

function log(message){const el=$('journal');el.innerHTML=`<p>✦ ${message}</p>`+el.innerHTML;}
function feedback(message){$('feedback').textContent=message;}
function makeWorld(index){
 activeWorld=index;$('worldLabel').textContent=['🏜️','🌿','💎','☁️','🏛️'][index]+' '+worlds[index].toUpperCase();$('worldName').textContent=worlds[index];$('worldDesc').textContent=['A golden sea of dunes and buried temples.','Ancient roots hide a vanished civilization.','A luminous underground labyrinth of crystals.','Floating citadels above a sea of clouds.','A monumental city guarded by sleeping statues.'][index];
 $('phase').textContent=room?.state?.phase?.toUpperCase()||'WAITING';document.querySelectorAll('[data-world]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.world)===index));
 if(!scene)return;
 renderedKeyWorld=room?.state?.keyWorld ?? null;
 while(scene.children.length>0){const o=scene.children[0];scene.remove(o);if(o.geometry)o.geometry.dispose();}
 scene.background=new THREE.Color(['#d99c61','#285c43','#15294f','#8bc8e8','#76604f'][index]);scene.fog=new THREE.Fog(scene.background,28,85);
 const hemi=new THREE.HemisphereLight(0xc7e8ff,0x4a392b,2.1);scene.add(hemi);const sun=new THREE.DirectionalLight(0xffdfac,3);sun.position.set(-12,24,8);scene.add(sun);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(110,110),new THREE.MeshStandardMaterial({color:['#bd8a4e','#315b40','#26365c','#8ca8b5','#75634f'][index],roughness:.94}));floor.rotation.x=-Math.PI/2;floor.position.y=-.1;scene.add(floor);
 // Scenic pillars, trees, crystal formations and temple silhouettes.
 for(let i=0;i<34;i++){const x=(Math.sin(i*91.7)*.5+.5)*90-45,z=(Math.cos(i*43.2)*.5+.5)*90-45;if(Math.hypot(x,z)<9)continue;let group=new THREE.Group();group.position.set(x,0,z);
 const height=2+((i*17)%8);let mat=new THREE.MeshStandardMaterial({color:index===1?0x286347:index===2?0x55cde1:index===3?0xaac4d4:index===0?0x96714c:0xb29a76,roughness:.75});
 let trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.55,height,7),mat);trunk.position.y=height/2;group.add(trunk);
 if(index===1||index===3){let crown=new THREE.Mesh(new THREE.IcosahedronGeometry(2.1,1),new THREE.MeshStandardMaterial({color:index===1?0x347b4d:0xc8e9f1,roughness:.8}));crown.position.y=height+.8;group.add(crown);}
 if(index===2){let crystal=new THREE.Mesh(new THREE.OctahedronGeometry(1.5),new THREE.MeshStandardMaterial({color:0x7ceafa,metalness:.25,roughness:.15,emissive:0x164b70,emissiveIntensity:.7}));crystal.position.y=height+.6;group.add(crystal);}
 if(index===0||index===4){let cap=new THREE.Mesh(new THREE.ConeGeometry(2.4,2.5,4),mat);cap.position.y=height+1.1;group.add(cap);}scene.add(group);}
 // Central portal
 portalGroup=new THREE.Group();portalGroup.position.set(0,3,-13);const ring=new THREE.Mesh(new THREE.TorusGeometry(2.4,.17,16,80),new THREE.MeshStandardMaterial({color:0x65e9ff,emissive:0x21a9ff,emissiveIntensity:2,metalness:.5}));portalGroup.add(ring);const portal=new THREE.Mesh(new THREE.CircleGeometry(2.25,48),new THREE.MeshBasicMaterial({color:0x388dce,transparent:true,opacity:.28,side:THREE.DoubleSide}));portalGroup.add(portal);scene.add(portalGroup);
 const runePositions=[[-2,1.25,-2],[7,1.25,5],[12,1.25,-10]];
 const runeNames=['SUN RUNE','MOON RUNE','STAR RUNE'];
 const runeColors=[0xffd45c,0x9daaff,0xfff4a0];
 runePositions.forEach((pos,i)=>{
  const group=new THREE.Group();group.position.set(...pos);
  const glow=new THREE.Mesh(new THREE.TorusGeometry(1.25,.09,12,48),new THREE.MeshBasicMaterial({color:runeColors[i]}));glow.rotation.x=Math.PI/2;glow.position.y=-1.12;group.add(glow);
  const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(1.15),new THREE.MeshStandardMaterial({color:runeColors[i],emissive:runeColors[i],emissiveIntensity:2.1,metalness:.25,roughness:.2}));
  mesh.userData={rune:i};group.add(mesh);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,512,128);ctx.fillStyle='#101827';ctx.globalAlpha=.82;ctx.fillRect(12,12,488,104);ctx.globalAlpha=1;ctx.strokeStyle='#f5d77a';ctx.lineWidth=5;ctx.strokeRect(12,12,488,104);
  ctx.font='bold 48px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff4c2';ctx.fillText(runeNames[i],256,65);
  const texture=new THREE.CanvasTexture(canvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));
  label.position.set(0,2.35,0);label.scale.set(5.2,1.3,1);group.add(label);
  mesh.userData.runeParts=[mesh,glow,label];scene.add(group);
 });
 if(room?.state && room.state.keyWorld===index){
  const vault=new THREE.Group();
  vault.position.set(room.state.keyX-25,0,room.state.keyZ-25);
  vault.userData={dig:true};
  const stone=new THREE.Mesh(new THREE.CylinderGeometry(2.1,2.5,.65,12),new THREE.MeshStandardMaterial({color:0x65594b,roughness:.92}));
  stone.position.y=.32;vault.add(stone);
  const chest=new THREE.Mesh(new THREE.BoxGeometry(2.5,1.55,1.7),new THREE.MeshStandardMaterial({color:0x8b642e,metalness:.45,roughness:.38}));
  chest.position.y=1.35;vault.add(chest);
  const lid=new THREE.Mesh(new THREE.BoxGeometry(2.65,.45,1.85),new THREE.MeshStandardMaterial({color:0xd6a83d,metalness:.65,roughness:.28}));
  lid.position.y=2.35;vault.add(lid);
  const lock=new THREE.Mesh(new THREE.TorusGeometry(.28,.09,12,24),new THREE.MeshStandardMaterial({color:0xffe58a,emissive:0xffc52e,emissiveIntensity:2}));
  lock.position.set(0,1.55,.91);vault.add(lock);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.12,.7,5,16,1,true),new THREE.MeshBasicMaterial({color:0xffd45c,transparent:true,opacity:.22,side:THREE.DoubleSide}));
  beam.position.y=4.7;vault.add(beam);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(3,.12,12,48),new THREE.MeshBasicMaterial({color:0xffd45c}));
  ring.rotation.x=Math.PI/2;ring.position.y=.12;vault.add(ring);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#17130b';ctx.fillRect(8,8,496,112);ctx.strokeStyle='#ffd45c';ctx.lineWidth=6;ctx.strokeRect(8,8,496,112);
  ctx.font='bold 48px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0b5';ctx.fillText('BURIED GOLDEN KEY VAULT',256,64);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false}));
  label.position.y=6.4;label.scale.set(8,2,1);vault.add(label);
  scene.add(vault);
 }
 if(avatar){scene.add(avatar);}remote.forEach(v=>scene.add(v.mesh));
 // Reapply world-based visibility after rebuilding the scene.
 if(room?.state) syncRoster(room.state);
}
function init3D(){scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(58,1,.1,150);camera.position.set(0,13,20);camera.lookAt(0,0,0);renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;$('three').appendChild(renderer.domElement);clock=new THREE.Clock();avatar=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.55,1,5,10),new THREE.MeshStandardMaterial({color:0xe7b94f,roughness:.6}));body.position.y=1;avatar.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.42,16,12),new THREE.MeshStandardMaterial({color:0xf1c7a1}));head.position.y=2;avatar.add(head);scene.add(avatar);makeWorld(0);resize();window.addEventListener('resize',resize);animate();}
function resize(){if(!renderer)return;const el=$('three');renderer.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/el.clientHeight;camera.updateProjectionMatrix();}
function animate(){requestAnimationFrame(animate);if(!renderer)return;const t=clock.getElapsedTime();if(portalGroup)portalGroup.rotation.z=Math.sin(t*.6)*.1;remote.forEach(p=>{p.mesh.position.lerp(new THREE.Vector3(p.x,0,p.z),.18)});if(avatar){camera.position.lerp(new THREE.Vector3(avatar.position.x+8,12,avatar.position.z+13),.045);camera.lookAt(avatar.position.x,0,avatar.position.z);}renderer.render(scene,camera);}
function renderRoster(players){const list=Array.isArray(players)?players:[];$('roster').innerHTML=names.map(n=>{const p=list.find(x=>x.name===n);return `<div class="person"><i class="${p?.connected?'online':''}"></i>${n}<small>${!p?'Waiting':!p.connected?'Offline':p.spectator?'Spectating':p.name===myName?'You':'Exploring'}</small></div>`;}).join('')+list.filter(p=>!names.includes(p.name)).map(p=>`<div class="person"><i></i>${p.name}<small>Spectator</small></div>`).join('');}
function syncRoster(state){const players=state?.players;if(!players||typeof players.forEach!=='function'){console.warn('Room state is not ready; waiting for player collection.');return;}const mine=players.get(mySession);if(avatar)avatar.visible=!!mine&&mine.connected&&!mine.spectator;const currentWorld=mine?mine.world:activeWorld;let list=[];players.forEach((p,id)=>{list.push(p);if(id!==mySession){if(!remote.has(id)){const mesh=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,1,5,9),new THREE.MeshStandardMaterial({color:0x79b8d6}));body.position.y=1;mesh.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.38,14,10),new THREE.MeshStandardMaterial({color:0xe9c4a2}));head.position.y=2;mesh.add(head);remote.set(id,{mesh,x:p.x-25,z:p.z-25,world:p.world});if(scene)scene.add(mesh);}const r=remote.get(id);r.x=p.x-25;r.z=p.z-25;r.world=p.world;r.mesh.visible=p.connected&&!p.spectator&&p.world===currentWorld;} });for(const [id,r] of remote){if(!players.has(id)){scene?.remove(r.mesh);remote.delete(id);}}$('roster').innerHTML=names.map(n=>{const p=list.find(x=>x.name===n);return `<div class="person"><i class="${p?.connected?'online':''}"></i>${n}<small>${!p?'Waiting':p.spectator?'Spectating':(worlds[p.world]||'Unknown world')}</small></div>`;}).join('')+list.filter(p=>!names.includes(p.name)).map(p=>`<div class="person"><i></i>${p.name}<small>Spectator</small></div>`).join('');}
async function connect(create){try{feedback('Connecting to the expedition server…');myName=$('playerName').value;client=new Client(WS);if(create){const r=await fetch(`${API}/api/rooms`,{method:'POST'});if(!r.ok)throw new Error(`Room creation failed (HTTP ${r.status})`);const data=await r.json();if(data.roomCode)$("roomCode").textContent=data.roomCode;room=await client.joinById(data.roomId,{name:myName});}else{const code=$('roomInput').value.trim().toUpperCase();if(!code)throw new Error('Enter a room code.');const r=await fetch(`${API}/api/rooms/${encodeURIComponent(code)}`);if(!r.ok)throw new Error('Room not found. Check the code or ask the host for a new link.');const data=await r.json();room=await client.joinById(data.roomId,{name:myName});}
 mySession=room.sessionId;$('welcome').classList.add('hidden');room.onMessage('assigned',d=>{if(d.name)myName=d.name;spectator=!!d.spectator;if(d.roomCode)$('roomCode').textContent=d.roomCode;});room.onMessage('roster',d=>{if(d.roomCode)$('roomCode').textContent=d.roomCode;if(d.phase)$('phase').textContent=d.phase.toUpperCase();renderRoster(d.players);});room.onMessage('discovery',d=>log(d.message));room.onMessage('notice',d=>log(d.message));room.onMessage('worldEvent',d=>$('event').textContent=d.text);room.onMessage('victory',d=>showWinner(d.winner));room.onStateChange(state=>{if(state.roomCode)$('roomCode').textContent=state.roomCode;if(state.keyWorld!==renderedKeyWorld)makeWorld(activeWorld);syncRoster(state);const mine=state?.players?.get?.(mySession);if(mine){spectator=mine.spectator;if(avatar){avatar.position.set(mine.x-25,0,mine.z-25);}}$('phase').textContent=state.phase.toUpperCase()+(spectator?' · SPECTATING':'');if(state.phase==='finished')showWinner(state.winner);});
 if(room.state){if(room.state.roomCode)$('roomCode').textContent=room.state.roomCode;syncRoster(room.state);spectator=room.state.phase==='finished';$('phase').textContent=(room.state.phase||'waiting').toUpperCase()+(spectator?' · SPECTATING':'');}
 room.send('requestRoster');room.send('start');room.onLeave(()=>{feedback('Disconnected from the room. Refresh to reconnect.');});log(`Connected to room. Welcome, ${myName}!`);
 }catch(e){feedback(e.message||'Unable to connect. Is the game server running?');console.error('Room connection failed:',e);}}
function showWinner(winner){if(gameOver)return;gameOver=true;spectator=myName!==winner;$('winnerText').textContent=`${winner} found the Golden Key!`;$('victory').classList.remove('hidden');$('phase').textContent=spectator?'SPECTATOR MODE':'VICTORY';log(`${winner} claimed the Golden Key. The expedition is complete.`);}
function move(dx,dz){if(!room||spectator||gameOver||!avatar)return;avatar.position.x=THREE.MathUtils.clamp(avatar.position.x+dx, -25,25);avatar.position.z=THREE.MathUtils.clamp(avatar.position.z+dz,-25,25);room.send('move',{x:avatar.position.x,z:avatar.position.z});}
function interact(){if(!room||spectator||gameOver)return;const pos=avatar.position;let target=null;const worldPos=new THREE.Vector3();scene.traverse(o=>{if(o.userData.rune!==undefined){o.getWorldPosition(worldPos);if(worldPos.distanceTo(pos)<4)target=o;}if(o.userData.dig){o.getWorldPosition(worldPos);if(worldPos.distanceTo(pos)<4)target=o;}});if(!target){log('Move closer to a glowing rune or the buried vault.');return;}if(target.userData.rune!==undefined){const bit=1<<target.userData.rune;if(clues&bit){log('You have already recorded this rune.');return;}clues|=bit;(target.userData.runeParts||[target]).forEach(part=>part.visible=false);room.send('interact',{action:'rune',rune:target.userData.rune});$('clueText').textContent=[0,1,2].filter(i=>clues&(1<<i)).length+' / 3 runes recovered';$('progress').style.width=([0,1,2].filter(i=>clues&(1<<i)).length/3*100)+'%';log('Ancient rune discovered!');}else{room.send('interact',{action:'dig'});}}
$('create').onclick=()=>connect(true);$('join').onclick=()=>connect(false);$('interact').onclick=interact;$('back').onclick=()=>location.href=location.pathname;
$('copy').onclick=async()=>{const url=new URL(location.href);url.searchParams.set('room',$('roomCode').textContent);try{await navigator.clipboard.writeText(url.toString());$('copy').textContent='Invitation link copied!';}catch{$('copy').textContent='Room code: '+$('roomCode').textContent;}};
document.querySelectorAll('[data-world]').forEach(b=>b.onclick=()=>{const n=Number(b.dataset.world);if(room&&!spectator){room.send('travel',{world:n});makeWorld(n);avatar.position.set(0,0,0);}});
function keyHandler(e){const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();if(k==='w'||k==='arrowup')move(0,-1);if(k==='s'||k==='arrowdown')move(0,1);if(k==='a'||k==='arrowleft')move(-1,0);if(k==='d'||k==='arrowright')move(1,0);}if(k==='e')interact();if('12345'.includes(k)){const n=Number(k)-1;if(room&&!spectator){room.send('travel',{world:n});makeWorld(n);avatar.position.set(0,0,0);}}}window.addEventListener('keydown',keyHandler);
document.querySelectorAll('[data-key]').forEach(b=>b.addEventListener('pointerdown',()=>{const k=b.dataset.key;if(k==='w')move(0,-1);if(k==='s')move(0,1);if(k==='a')move(-1,0);if(k==='d')move(1,0);}));
const inviteRoom=new URLSearchParams(location.search).get('room');if(inviteRoom){$('roomInput').value=inviteRoom;$('playerName').value=names[0];}
init3D();
