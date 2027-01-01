(()=>{'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>{
  const a=Math.abs(n),sg=n<0?'-':'';
  if(a>=1e12)return sg+(a/1e12).toFixed(2)+'T';
  if(a>=1e9)return sg+(a/1e9).toFixed(2)+'B';
  if(a>=1e6)return sg+(a/1e6).toFixed(2)+'M';
  return Math.round(n).toLocaleString('en-US');
};
const fmtFull=n=>Math.round(n).toLocaleString('en-US');
const uid=()=>Math.random().toString(36).slice(2,9);

const STATS=['HP','SP','ATK','DEF','INT','RES','HIT','SPD'];
const W_RES=['Fist','Sword','Spear','Bow','Gun','Axe','Staff','Monster'];
const E_RES=['Fire','Wind','Ice','Star'];
const MOV_TYPES=['Normal','Flying','Warp'];
const EV_TYPES=['Generic','Unique','Generic Unique','Enemy'];
const PR_TIERS=['Common','Rare','Legendary','Unique'];
const SLOT_NAMES=['Weapon','Acc 1','Acc 2','Acc 3'];
const CHUNK=60;

// Post-Update / Disgaea 7 Complete Caps (verified from Delpolo update_summary.csv)
const CAP_LVUP=50000000;
const CAP_JUICE=50000000;
const CAP_JUICE_HPSP=3000000000;
const CAP_SEAL=90000000;
const CAP_SEAL_HPSP=9000000000;
const CAP_APT=500;
const CAP_STAT=999999999;
const CAP_HPSP=99999999999;
const CAP_ITEM_STAT=9999999;
const CAP_ITEM_HPSP=999999999;

// 16 HD Disgaea 7 Evility Category Icons (icons/ev_0.webp .. ev_15.webp)
const EV_CATS=[
  [0,'All'],[1,'Attack'],[2,'Defense'],[3,'Hit'],
  [4,'Evasion'],[5,'Stats'],[6,'HP'],[7,'SP'],
  [8,'Critical'],[9,'Recovery'],[10,'Support'],[11,'Movement'],
  [12,'Ailment'],[13,'Items'],[14,'Loot/EXP'],[15,'Special']
];
function evIcon(catId,cls=''){
  const id=(catId>=0&&catId<=15)?catId:15;
  return `<img class="d7i ${cls}" src="icons/ev_${id}.webp" alt="" decoding="async" aria-hidden="true">`;
}

// 16 HD Disgaea 7 Item Category Icons (icons/it_0.webp .. it_15.webp)
const IT_CATS=[
  [-1,'All'],[0,'Fist'],[1,'Sword'],[2,'Spear'],[3,'Bow'],
  [4,'Gun'],[5,'Axe'],[6,'Staff'],[7,'ATK MW'],[8,'INT MW'],
  [9,'Armor'],[10,'Belt'],[11,'Shoes'],[12,'Orb'],[13,'Glasses'],
  [14,'Muscle'],[15,'Emblem'],[16,'Consumable']
];
function itemCatId(catName){
  const c=(catName||'').toLowerCase();
  if(c.startsWith('fist'))return 0;
  if(c.startsWith('sword'))return 1;
  if(c.startsWith('spear'))return 2;
  if(c.startsWith('bow'))return 3;
  if(c.startsWith('gun'))return 4;
  if(c.startsWith('axe'))return 5;
  if(c.startsWith('staf')||c.startsWith('stav'))return 6;
  if(c.includes('physical')||c.includes('atk mw'))return 7;
  if(c.includes('magical')||c.includes('int mw'))return 8;
  if(c.startsWith('armor'))return 9;
  if(c.startsWith('belt'))return 10;
  if(c.startsWith('shoe'))return 11;
  if(c.startsWith('orb'))return 12;
  if(c.startsWith('glass'))return 13;
  if(c.startsWith('muscl'))return 14;
  if(c.startsWith('emblem'))return 15;
  return 16;
}
function itemIcon(idOrCat,cls=''){
  const id=typeof idOrCat==='number'?idOrCat:itemCatId(idOrCat);
  if(id===-1)return evIcon(0,cls);
  if(id>=16)return evIcon(13,cls);
  return `<img class="d7i ${cls}" src="icons/it_${id}.webp" alt="" decoding="async" aria-hidden="true">`;
}

const DUAL_INNOCENTS=[
  {id:'all',name:'Even (All 8)',stats:[0,1,2,3,4,5,6,7]},
  {id:'hw',name:'Hard Worker (ATK+INT)',stats:[2,4]},
  {id:'mm',name:'Muscleman (HP+ATK)',stats:[0,2]},
  {id:'sp',name:'Sprinter (ATK+SPD)',stats:[2,7]},
  {id:'gd',name:'Gladiator/Guard (ATK+DEF)',stats:[2,3]},
  {id:'sn',name:'Sniper (HIT+SPD)',stats:[6,7]},
  {id:'pt',name:'Patient (DEF+RES)',stats:[3,5]},
  {id:'nr',name:'Nerd (SP+INT)',stats:[1,4]}
];

// Data store
const DB={e:null,i:null,cats:[],p:null,u:null,s:null};
async function loadData(key){
  if(DB[key])return DB[key];
  const r=await fetch('d/'+key+'.json');
  const d=await r.json();
  if(key==='i'){DB.cats=d.c;DB.i=d.i;syncSavedItemBuilds();}else{DB[key]=d;}
  return DB[key];
}

function syncSavedItemBuilds(){
  if(!DB.i||!S.itemBuilds)return;
  let changed=false;
  for(const ib of S.itemBuilds){
    const rec=DB.i.find(r=>r[1]<2&&r[3]===ib.baseName&&r[0]===ib.dim)||DB.i.find(r=>r[1]<2&&r[3]===ib.baseName);
    if(!rec)continue;
    const st=rec[5]||[];
    const nb=STATS.map((_,i)=>st[i]||0);
    const mv=st[8]||0,jm=st[9]||0,crt=st[10]||0,rng=st[11]||0,ctr=st[12]||0;
    if(ib.mv!==mv||ib.jm!==jm||ib.crt!==crt||ib.rng!==rng||ib.ctr!==ctr||nb.some((v,i)=>v!==(ib.base&&ib.base[i]))){
      ib.base=nb;ib.mv=mv;ib.jm=jm;ib.crt=crt;ib.rng=rng;ib.ctr=ctr;
      changed=true;
    }
    const inn=rec[6]||'';
    if(inn&&!ib.innateProp){
      ib.innateProp=inn;
      ib.props=ib.props||[];
      if(!ib.props.includes(inn))ib.props.unshift(inn);
      changed=true;
    }
  }
  if(changed)saveState();
}

// Default builders
function makeDefaultItemBuild(overrides){
  return Object.assign({
    id:'it_'+uid(),
    name:'Trapezohedron',
    baseName:'Trapezohedron',
    dim:1,
    rank:40,
    cat:'Emblem',
    base:[181432,181432,33572,33572,33572,33572,33572,33572],
    mv:0,jm:0,crt:0,rng:0,ctr:0,
    maxRarity:false,
    maxLv:false,
    maxKb:false,
    maxInn:false,
    maxEnh:false,
    innType:'all',
    reinc:0,
    inherited:[0,0,0,0,0,0,0,0],
    props:[]
  },overrides||{});
}
function makeDefaultCharBuild(overrides){
  return Object.assign({
    id:'ch_'+uid(),
    name:'Male Warrior',
    unit:'Warrior',
    maxLv:false,
    maxClass:false,
    maxApt:false,
    maxBills:false,
    maxSlots:false,
    maxSeal:false,
    maxJuice:false,
    skill:'Normal Attack',
    skillPlus9:true,
    equipIds:[null,null,null,null], // references itemBuilds by id
    ev:[] // [{name,cost,type,on,fx}]
  },overrides||{});
}

// App State
const S={
  tab:'e', // e | i | p | b
  bSub:'c', // c (Character Build) | i (Item Build)
  q:'',
  filterOpen:false,
  expanded:new Set(),

  // Evilities filters/sort
  evFlt:'all', // all | fav | 0 | 1 | 2
  evSort:'id', // id | cost_asc | cost_desc | name
  evAttainable:true, // default ON: only attainable evilities
  evCat:0,
  favs:[], // array of evility names

  // Items filters/sort
  itFlt:'all', // all | carnage | normal | g0 | g1 | g2
  itSort:'rank', // rank | hp | sp | atk | def | int | res | hit | spd | mv | jm | crt | name
  itCat:-1,

  // Properties filters/sort
  prFlt:'all', // all | fav | 2 | 3 | 0
  prSort:'leg', // leg | name
  prFavs:[], // array of property names

  // Build UI toggles
  showCombat:false,
  showApt:false,
  showRes:false,
  showCorr:false,
  showDmg:false,
  reorderEv:false,
  reorderProp:false,
  selSlot:-1, // 0..3 selected equipped slot on Character Build
  equipTarget:null, // {type:'ev'|'prop'|'item', slot?:0..3}

  // Persistent builds
  charBuilds:[makeDefaultCharBuild({id:'ch_default'})],
  selCharId:'ch_default',
  itemBuilds:[makeDefaultItemBuild({id:'it_default'})],
  selItemId:'it_default',

  // Active modal state
  modal:null // null | {type:'unit'|'slot'|'reinc'|'loadChar'|'loadItem', ...}
};

// Load persisted state
try{
  const sv=JSON.parse(localStorage.getItem('d7w_v3')||'null');
  if(sv){
    if(Array.isArray(sv.favs))S.favs=sv.favs;
    if(Array.isArray(sv.prFavs))S.prFavs=sv.prFavs;
    if(Array.isArray(sv.charBuilds)&&sv.charBuilds.length)S.charBuilds=sv.charBuilds;
    if(sv.selCharId&&S.charBuilds.some(c=>c.id===sv.selCharId))S.selCharId=sv.selCharId;
    else S.selCharId=S.charBuilds[0].id;
    if(Array.isArray(sv.itemBuilds)&&sv.itemBuilds.length)S.itemBuilds=sv.itemBuilds;
    if(sv.selItemId&&S.itemBuilds.some(x=>x.id===sv.selItemId))S.selItemId=sv.selItemId;
    else S.selItemId=S.itemBuilds[0].id;
  }
}catch{}
function saveState(){
  try{
    localStorage.setItem('d7w_v3',JSON.stringify({
      favs:S.favs,
      prFavs:S.prFavs,
      charBuilds:S.charBuilds,
      selCharId:S.selCharId,
      itemBuilds:S.itemBuilds,
      selItemId:S.selItemId
    }));
  }catch{}
}

function getCharBuild(){return S.charBuilds.find(c=>c.id===S.selCharId)||S.charBuilds[0];}
function getItemBuild(id){return S.itemBuilds.find(x=>x.id===(id||S.selItemId))||S.itemBuilds[0];}
function getUnit(name){
  if(!DB.u)return ['Warrior','6☆ Battle Master',1,[39,26,25,25,11,14,18,13],[140,80,140,140,80,100,125,90],[4,0,20,1,2,5,6],[-20,20,20,0,-10,20,-40,20],[0,0,-50,0]];
  return DB.u.find(u=>u[0]===name)||DB.u.find(u=>u[0]==='Warrior')||DB.u[0];
}
function getUnitDefaultEvilities(unitName){
  if(!DB.e)return [];
  const norm=(unitName||'').trim().toLowerCase().replace('siciliy','sicily');
  return DB.e.filter(r=>(r[2]===1||r[2]===2)&&(r[3]||'').trim().toLowerCase()===norm)
    .map(r=>({name:r[0],cost:r[1],type:r[2],on:true,fx:r[6]||{},innate:true}));
}
function applyUnitDefaultEvilities(cb,forceReplace){
  if(!DB.e||!cb)return;
  if(!forceReplace&&cb.evInit)return;
  const defs=getUnitDefaultEvilities(cb.unit);
  const kept=forceReplace?cb.ev.filter(e=>!e.innate):cb.ev.slice();
  const existing=new Set(kept.map(e=>e.name));
  const toAdd=defs.filter(d=>!existing.has(d.name));
  cb.ev=[...toAdd,...kept];
  cb.evInit=true;
  saveState();
}
function ensureItemInnateProp(ib){
  if(!ib)return;
  let inn=ib.innateProp;
  if(inn===undefined&&DB.i){
    const rec=DB.i.find(r=>r[3]===ib.baseName&&r[0]===ib.dim)||DB.i.find(r=>r[3]===ib.baseName);
    inn=rec&&rec[6]?rec[6]:'';
    if(!inn&&DB.p){
      const pr=DB.p.find(p=>(p[3]||'').toLowerCase().split(/[,/]/).some(x=>x.trim()===ib.baseName.toLowerCase()));
      if(pr)inn=pr[0];
    }
    ib.innateProp=inn;
  }
  ib.props=ib.props||[];
  if(ib.innateProp&&!ib.props.includes(ib.innateProp)){
    ib.props.unshift(ib.innateProp);
    saveState();
  }
}
function matchesQuery(haystack,q){
  if(!q)return true;
  const h=haystack.toLowerCase();
  if(h.includes(q))return true;
  const toks=q.split(/\s+/).filter(Boolean);
  if(toks.length>1&&toks.every(t=>h.includes(t)))return true;
  return h.replace(/\s+/g,'').includes(q.replace(/\s+/g,''));
}

let toastTimer;
function toast(msg){
  const el=$('#toast');
  el.textContent=msg;el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),1800);
}

// --- ITEM STATS MATH (Post-Update D7 Complete: Lv 0..500, KB 0..1000, Rarity 0..100, 14x Enhancements, 90% Reinc) ---
function calcItemBuildStats(it){
  const rarity=it.maxRarity?100:0;
  const lv=it.maxLv?500:0;
  const kb=it.maxKb?1000:0;
  const rarityMult=1+(rarity/100);
  const lvKbMult=1+((lv+kb)/100);

  // Dual-stat innocents: 8 slots x 50,000 each = 400,000 per stat in the pair (or 100,000 per stat across all 8)
  const innFlat=[0,0,0,0,0,0,0,0];
  if(it.maxInn){
    const pair=DUAL_INNOCENTS.find(d=>d.id===it.innType)||DUAL_INNOCENTS[0];
    const perStat=pair.stats.length===2?400000:Math.floor((8*50000*2)/pair.stats.length);
    for(const idx of pair.stats)innFlat[idx]=perStat;
  }

  // Exact D7 Item Stat Enhancements: 3x Little (3) + 2x Normal (6) + 1x A Lot (5) = 14 Little increases per stat
  // Formula per Little increase: base += floor(base * rank / 2500 + innLevel / 10000) * (HP/SP ? 2 : 1) + 10
  const rk=Math.max(1,it.rank||1);
  const total=new Array(8).fill(0);
  const active=new Array(8).fill(0);
  for(let i=0;i<8;i++){
    let b=it.base[i]||0;
    if(it.maxEnh){
      const multHpSp=i<2?2:1;
      for(let s=0;s<14;s++){
        b+=Math.floor((b*rk/2500)+(innFlat[i]/10000))*multHpSp+10;
      }
    }
    const act=Math.floor(b*rarityMult*lvKbMult);
    active[i]=act;
    const icap=i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT;
    total[i]=Math.min(icap,act+(it.inherited[i]||0)+innFlat[i]);
  }
  // Exact D7 Utility Enhancements (persists through reincarnations): +1 MV, +5 JM, +1 Range, +1 Counter, +3% Crit
  const mv=(it.mv||0)+(it.maxEnh?1:0);
  const jm=(it.jm||0)+(it.maxEnh?5:0);
  const rng=(it.rng||0)+(it.maxEnh?1:0);
  const ctr=(it.ctr||0)+(it.maxEnh?1:0);
  const crt=(it.crt||0)+(it.maxEnh?3:0);
  return {total,active,innFlat,mv,jm,rng,ctr,crt,rarity,lv,kb,mult:rarityMult*lvKbMult};
}

// --- CHARACTER STATS MATH (Post-Update D7 Complete: 50M LvUp, 50M/3B Juice, 90M/9B Seal, 500% Apt, 999.9M/99.9B Cap) ---
function calcCharBuildStats(cb){
  const u=getUnit(cb.unit);
  const base=u[3];
  const baseApts=u[4];
  const cbt=u[5]; // [mv, movType, jm, atkRange, throwRange, counter, critPct]

  // Live lookup helpers so previously saved builds immediately receive upgraded DB.e / DB.p fx
  const evMap=new Map((DB.e||[]).map(r=>[r[0].toLowerCase(),r[6]||{}]));
  const prMap=new Map((DB.p||[]).map(r=>[r[0].toLowerCase(),r[6]||{}]));

  let stPct=0,apPct=0,dpPct=0,dmPct=0,dtPct=0,crAdd=0,cdPct=0,extraHits=0;
  let aptAdd=0,mvAdd=0,jmAdd=0,ctrAdd=0,rngAdd=0,thrAdd=0,movType=cbt[1],balanceRes=false;
  let beltBoost=0,weaponBoost=0,weaponNoArmorBoost=0,glassesBoost=0;
  const perStatPct=[0,0,0,0,0,0,0,0];
  const saptAdd=[0,0,0,0,0,0,0,0];
  const eRes=u[7].slice();
  const wRes=u[6].slice();

  // Exact D7 Dark Assembly Character Bills: +3 Move, +15 Jump, +3 Throw, +3 Counter
  if(cb.maxBills){mvAdd+=3;jmAdd+=15;thrAdd+=3;ctrAdd+=3;}

  let uSlots=0,cSlots=0;
  for(const e of cb.ev){
    if(e.type===1||e.type===2)uSlots++;else cSlots+=e.cost;
    if(!e.on)continue;
    const en=(e.name||'').toLowerCase();
    const fx=evMap.get(en)||e.fx||{};
    if(fx.st)stPct+=fx.st;
    if(fx.ss)for(const [k,v] of Object.entries(fx.ss))perStatPct[+k]+=v;
    if(fx.ap)apPct+=fx.ap;
    if(fx.dp)dpPct+=fx.dp;
    if(fx.dm)dmPct+=fx.dm;
    if(fx.dt)dtPct+=fx.dt;
    if(fx.cr)crAdd+=fx.cr;
    if(fx.cd)cdPct+=fx.cd;
    if(fx.eh)extraHits+=fx.eh;
    if(fx.mv)mvAdd+=fx.mv;
    if(fx.jm)jmAdd+=fx.jm;
    if(fx.mt&&fx.mt>movType)movType=fx.mt;
    if(fx.ctr)ctrAdd+=fx.ctr;
    if(fx.rng)rngAdd+=fx.rng;
    if(fx.thr)thrAdd+=fx.thr;
    if(fx.apt)aptAdd+=fx.apt;
    if(fx.sapt)for(const [k,v] of Object.entries(fx.sapt))saptAdd[+k]+=v;
    if(fx.er)for(const [k,v] of Object.entries(fx.er))eRes[+k]+=v;
    if(fx.wr)for(const [k,v] of Object.entries(fx.wr))wRes[+k]+=v;
    if(fx.eq){
      if(fx.eq.belt)beltBoost+=fx.eq.belt;
      if(fx.eq.weapon)weaponBoost+=fx.eq.weapon;
      if(fx.eq.weaponNoArmor)weaponNoArmorBoost+=fx.eq.weaponNoArmor;
      if(fx.eq.glasses)glassesBoost+=fx.eq.glasses;
    }
  }

  // Equipped items & their properties
  const eqItems=cb.equipIds.map(id=>id?S.itemBuilds.find(x=>x.id===id)||null:null);
  const eqCalc=eqItems.map(it=>it?calcItemBuildStats(it):null);
  let epicCount=0,swingCount=0;
  for(let sIdx=0;sIdx<eqItems.length;sIdx++){
    const it=eqItems[sIdx],ic=eqCalc[sIdx];
    if(!it||!ic)continue;
    if(it.maxRarity)epicCount++;
    mvAdd+=ic.mv;
    jmAdd+=ic.jm;
    if(sIdx>0)rngAdd+=ic.rng;
    ctrAdd+=ic.ctr;
    crAdd+=ic.crt;
    for(const pn of (it.props||[])){
      const pl=pn.toLowerCase();
      const pfx=prMap.get(pl)||{};
      if(pl==='swing about'){swingCount=Math.min(3,swingCount+1);}
      else if(pl==='clock up'){movType=2;}
      else if(pl==='rally'){ctrAdd+=3;}
      else{
        if(pfx.st)stPct+=pfx.st;
        if(pfx.ss)for(const [k,v] of Object.entries(pfx.ss))perStatPct[+k]+=v;
        if(pfx.ap)apPct+=pfx.ap;
        if(pfx.dp)dpPct+=pfx.dp;
        if(pfx.dm)dmPct+=pfx.dm;
        if(pfx.dt)dtPct+=pfx.dt;
        if(pfx.cr)crAdd+=pfx.cr;
        if(pfx.cd)cdPct+=pfx.cd;
        if(pfx.apt)aptAdd+=pfx.apt;
        if(pfx.sapt)for(const [k,v] of Object.entries(pfx.sapt))saptAdd[+k]+=v;
        if(pfx.mv)mvAdd+=pfx.mv;
        if(pfx.jm)jmAdd+=pfx.jm;
        if(pfx.ctr)ctrAdd+=pfx.ctr;
        if(pfx.rng)rngAdd+=pfx.rng;
        if(pfx.thr)thrAdd+=pfx.thr;
        if(pfx.bal)balanceRes=true;
        if(pfx.er)for(const [k,v] of Object.entries(pfx.er))eRes[+k]+=v;
        if(pfx.wr)for(const [k,v] of Object.entries(pfx.wr))wRes[+k]+=v;
      }
    }
  }
  if(balanceRes){eRes.fill(0);wRes.fill(0);}
  for(let i=0;i<eRes.length;i++)eRes[i]=Math.min(100,eRes[i]);
  for(let i=0;i<wRes.length;i++)wRes[i]=Math.min(100,wRes[i]);
  extraHits+=swingCount;

  // Peerless (+200% weapon stats when no armor/accessories equipped in slots 1-3)
  const hasArmor=eqItems.slice(1).some(it=>it&&!(it.cat||'').toLowerCase().includes('weapon'));
  const effWeaponBoost=weaponBoost+(hasArmor?0:weaponNoArmorBoost);

  // Aptitudes (Max toggle -> 500%, else Base + Class Mastery +135% + Evilities/Props, capped at 500%)
  const classApt=cb.maxClass?135:0;
  const apts=baseApts.map((a,i)=>cb.maxApt?CAP_APT:Math.min(CAP_APT,a+classApt+aptAdd+saptAdd[i]));

  // Level-up stats (Lv 1 vs Lv 9999; Max Class Mastery -> reaches 50M cap at Lv 9999)
  const lvStats=base.map((b,i)=>{
    if(!cb.maxLv)return b;
    if(cb.maxClass)return i<2?Math.floor(CAP_LVUP*1.5):CAP_LVUP;
    const v=Math.floor(b*(1+9998*0.45));
    return Math.min(CAP_LVUP,v);
  });

  // Equipment effective stat contributions per slot
  const rarityMatch=Math.max(0,(epicCount-1)*5);
  const masteryBonus=cb.maxLv?200:0;
  const slotContrib=eqItems.map((it,sIdx)=>{
    if(!it||!eqCalc[sIdx])return [0,0,0,0,0,0,0,0];
    const ist=eqCalc[sIdx].total;
    const mAdd=sIdx===0?masteryBonus:0;
    const catL=(it.cat||'').toLowerCase();
    const bnL=(it.baseName||'').toLowerCase();
    let eqEvMult=1;
    if(beltBoost&&(catL.includes('belt')||bnL.includes('belt')))eqEvMult+=beltBoost/100;
    if(glassesBoost&&(catL.includes('glass')||bnL.includes('glass')))eqEvMult+=glassesBoost/100;
    if(effWeaponBoost&&sIdx===0)eqEvMult+=effWeaponBoost/100;
    return ist.map((v,i)=>Math.floor(v*((apts[i]+mAdd+rarityMatch)/100)*eqEvMult));
  });

  const eqTotal=[0,0,0,0,0,0,0,0];
  for(const sc of slotContrib){
    for(let i=0;i<8;i++)eqTotal[i]+=sc[i];
  }

  const finalStats=new Array(8).fill(0);
  const slotDelta=slotContrib.map(sc=>sc.map((v,i)=>Math.floor(v*Math.max(0.1,1+(stPct+perStatPct[i])/100))));

  for(let i=0;i<8;i++){
    const juiceAdd=cb.maxJuice?(i<2?CAP_JUICE_HPSP:CAP_JUICE):0;
    const sealAdd=cb.maxSeal?(i<2?CAP_SEAL_HPSP:CAP_SEAL):0;
    const raw=lvStats[i]+juiceAdd+sealAdd+eqTotal[i];
    const mult=Math.max(0.1,1+(stPct+perStatPct[i])/100);
    const cap=i<2?CAP_HPSP:CAP_STAT;
    finalStats[i]=Math.min(cap,Math.floor(raw*mult));
  }

  const wepRng=(eqCalc[0]&&eqCalc[0].rng>0)?eqCalc[0].rng:cbt[3];
  const combat={
    mv:cbt[0]+mvAdd,
    movType:MOV_TYPES[movType]||'Normal',
    jm:cbt[2]+jmAdd,
    atkRange:wepRng+rngAdd,
    throwRange:cbt[4]+thrAdd,
    counter:cbt[5]+ctrAdd,
    crit:Math.min(100,Math.max(0,cbt[6]+crAdd))
  };

  const corr={
    stPct,
    apPct:Math.min(2000,apPct),
    dpPct,
    dmPct,
    dtPct,
    cdPct,
    critMult:Math.floor(150*Math.min(200,100+cdPct)/100)/100,
    extraHits,
    beltBoost,
    weaponBoost:effWeaponBoost,
    glassesBoost
  };

  return {u,finalStats,apts,combat,wRes,eRes,eqItems,slotDelta,uSlots,cSlots,stPct,corr};
}

// --- DAMAGE PREVIEW MATH (Exact Disgaea 7 Formula, 0% Enemy Resistances) ---
const DMG_ENEMIES=[
  {label:'1 All Stats',stat:1},
  {label:'100M All Stats',stat:100000000},
  {label:'1B All Stats',stat:1000000000}
];
const SKILL_CATS=['Basic','Weapon','Spell','Unique','Humanoid','Monster'];
function getSkillRow(name){
  const list=DB.s||[];
  if(!list.length)return ['Normal Attack','—',100,'','',0,'All Units'];
  return list.find(s=>s[0]===name)||list[0];
}
function calcDamagePreview(st,cb){
  const sk=getSkillRow(cb.skill||'Normal Attack');
  const fs=st.finalStats;
  const isSpecial=sk[5]>0;
  const plus9=isSpecial&&(cb.skillPlus9!==false);
  const modPct=Math.round(sk[2]*(plus9?1.45:1));

  // Resolve Attack Stat from skill statType or equipped weapon category
  let statLbl=sk[3]||'';
  let atkStat=fs[2];
  if(!statLbl){
    const wCat=(st.eqItems[0]&&st.eqItems[0].cat||'').toLowerCase();
    if(wCat.includes('fist')){statLbl='ATK/SPD';atkStat=Math.floor((fs[2]+fs[7])/2);}
    else if(wCat.includes('bow')){statLbl='ATK/HIT';atkStat=Math.floor((fs[2]+fs[6])/2);}
    else if(wCat.includes('gun')){statLbl='HIT/SPD';atkStat=Math.floor((fs[6]+fs[7])/2);}
    else if(isSpecial&&(wCat.includes('staff')||wCat.includes('magical'))){statLbl='INT';atkStat=fs[4];}
    else{statLbl='ATK';atkStat=fs[2];}
  }else if(statLbl==='ATK'){atkStat=fs[2];}
  else if(statLbl==='DEF'){atkStat=fs[3];}
  else if(statLbl==='INT'){atkStat=fs[4];}
  else if(statLbl==='RES'){atkStat=fs[5];}
  else if(statLbl==='HIT'){atkStat=fs[6];}
  else if(statLbl==='ATK/SPD'){atkStat=Math.floor((fs[2]+fs[7])/2);}
  else if(statLbl==='ATK/HIT'){atkStat=Math.floor((fs[2]+fs[6])/2);}
  else if(statLbl==='HIT/SPD'||statLbl==='SPD/HIT'){atkStat=Math.floor((fs[6]+fs[7])/2);}

  const totalAtkPwr=Math.min(21,Math.max(0.1,(100+st.corr.apPct)/100));
  const normCorr=Math.min(21,Math.max(0,(100+st.corr.dmPct)/100));
  const critCorr=Math.min(21,Math.max(0,((100+st.corr.dmPct)/100)*st.corr.critMult));
  const hits=(!isSpecial&&st.corr.extraHits>0)?(1+st.corr.extraHits):1;

  const rows=DMG_ENEMIES.map(en=>{
    const baseDmg=Math.max(0,Math.floor(Math.floor(atkStat*(modPct/100))*totalAtkPwr)-Math.floor(en.stat*0.5));
    const norm=Math.floor(baseDmg*normCorr);
    const crit=Math.floor(baseDmg*critCorr);
    return {label:en.label,stat:en.stat,norm,crit,normTotal:norm*hits,critTotal:crit*hits};
  });
  return {sk,isSpecial,plus9,modPct,statLbl,atkStat,hits,rows};
}

// --- FILTER / SORT POPUP RENDERING ---
function hasActiveFilter(){
  if(S.tab==='e')return S.evFlt!=='all'||S.evSort!=='id'||!S.evAttainable;
  if(S.tab==='i')return S.itFlt!=='all'||S.itSort!=='rank';
  if(S.tab==='p')return S.prFlt!=='all'||S.prSort!=='leg';
  return false;
}

function renderFilterPop(){
  const pop=$('#filter-pop');
  const fBtn=$('#filter-btn');
  const active=hasActiveFilter();
  fBtn.classList.toggle('active',S.filterOpen||active);
  fBtn.innerHTML=`<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 5h14v2H3zm3 4h8v2H6zm3 4h2v2H9z"/></svg>${active?'<span class="dot"></span>':''}`;

  if(!S.filterOpen||S.tab==='b'){
    pop.hidden=true;
    return;
  }
  pop.hidden=false;

  let body='';
  if(S.tab==='e'){
    body=`
      <div class="fp-sec">
        <div class="fp-lbl">Filter Evilities</div>
        <div class="fp-chips">
          ${[['all','All'],['fav','★ Favorites'],['0','Generic'],['1','Unique'],['2','Generic Unique']].map(([k,l])=>
            `<button class="chip ${S.evFlt===k?'active':''}" data-evflt="${k}">${l}</button>`
          ).join('')}
          <button class="chip ${S.evAttainable?'active':''}" id="fp-ev-att">${S.evAttainable?'✓ ':''}Attainable Only</button>
        </div>
      </div>
      <div class="fp-sec">
        <div class="fp-lbl">Sort By</div>
        <div class="fp-chips">
          ${[['id','ID (Default)'],['cost_asc','Cost ↑'],['cost_desc','Cost ↓'],['name','Name A–Z']].map(([k,l])=>
            `<button class="chip ${S.evSort===k?'active':''}" data-evsort="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>`;
  }else if(S.tab==='i'){
    body=`
      <div class="fp-sec">
        <div class="fp-lbl">Filter Items</div>
        <div class="fp-chips">
          ${[['all','All'],['carnage','Carnage'],['normal','Normal'],['g0','Weapons'],['g1','Accessories'],['g2','Consumables']].map(([k,l])=>
            `<button class="chip ${S.itFlt===k?'active':''}" data-itflt="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>
      <div class="fp-sec">
        <div class="fp-lbl">Sort By (Highest First)</div>
        <div class="fp-chips">
          ${[['rank','Rank ↓'],['hp','HP'],['sp','SP'],['atk','ATK'],['def','DEF'],['int','INT'],['res','RES'],['hit','HIT'],['spd','SPD'],['mv','MV'],['jm','JM'],['rng','RNG'],['ctr','CTR'],['crt','CRT']].map(([k,l])=>
            `<button class="chip ${S.itSort===k?'active':''}" data-itsort="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>`;
  }else if(S.tab==='p'){
    body=`
      <div class="fp-sec">
        <div class="fp-lbl">Filter Properties</div>
        <div class="fp-chips">
          ${[['all','All'],['fav','★ Favorites'],['2','Legendary'],['3','Unique'],['0','Common']].map(([k,l])=>
            `<button class="chip ${S.prFlt===k?'active':''}" data-prflt="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>
      <div class="fp-sec">
        <div class="fp-lbl">Sort By</div>
        <div class="fp-chips">
          ${[['leg','Legendary First'],['name','Name A–Z']].map(([k,l])=>
            `<button class="chip ${S.prSort===k?'active':''}" data-prsort="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>`;
  }

  pop.innerHTML=`
    <div class="fp-body">${body}</div>
    <div class="fp-foot">
      <div class="fp-foot-l">
        <span>Instant apply</span>
        ${active?`<button class="btn sm" id="fp-reset">Reset</button>`:''}
      </div>
      <button id="fp-close" class="icon-btn active" type="button" aria-label="Close filter and sort">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 5h14v2H3zm3 4h8v2H6zm3 4h2v2H9z"/></svg>
      </button>
    </div>`;
}

// --- MAIN RENDER CONTROLLER ---
async function render(resetMain=false,resetStrip=false){
  const main=$('#main');
  const ctx=$('#ctx-bar');
  const sRow=$('#search-row');
  const title=$('#page-title');
  const meta=$('#tb-meta');
  const qEl=$('#q');

  const prevMainY=main.scrollTop;
  const savedX={};
  for(const sel of ['.ico-strip','.subtabs']){
    const el=ctx.querySelector(sel);
    if(el)savedX[sel]=el.scrollLeft;
  }

  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===S.tab));
  sRow.hidden=(S.tab==='b');
  renderFilterPop();

  if(S.tab==='e'){
    title.textContent='Evilities';
    qEl.placeholder='Search evilities, sources, effects...';
    ctx.innerHTML=`<div class="ico-strip">${EV_CATS.map(([id,lb])=>`<button class="ic-btn ${S.evCat===id?'active':''}" data-evcat="${id}" title="${lb}">${evIcon(id)}${id===0?'<span>All</span>':''}</button>`).join('')}</div>`;
    await renderEvilities(main,meta,!resetMain);
  }else if(S.tab==='i'){
    title.textContent='Items';
    qEl.placeholder='Search items, properties, locations...';
    ctx.innerHTML=`<div class="ico-strip">${IT_CATS.map(([id,lb])=>`<button class="ic-btn ${S.itCat===id?'active':''}" data-itcat="${id}" title="${lb}">${itemIcon(id)}${id===-1?'<span>All</span>':''}</button>`).join('')}</div>`;
    await renderItems(main,meta,!resetMain);
  }else if(S.tab==='p'){
    title.textContent='Properties';
    qEl.placeholder='Search item properties, innate items...';
    ctx.innerHTML='';
    await renderProperties(main,meta,!resetMain);
  }else if(S.tab==='b'){
    await Promise.all([loadData('u'),loadData('e'),loadData('p'),loadData('i'),loadData('s')]);
    ctx.innerHTML=`<div class="subtabs">
      <button class="stab ${S.bSub==='c'?'active':''}" data-bsub="c">Character Build</button>
      <button class="stab ${S.bSub==='i'?'active':''}" data-bsub="i">Item Build</button>
    </div>`;
    if(S.bSub==='c'){
      const cb=getCharBuild();
      applyUnitDefaultEvilities(cb,false);
      title.textContent='Character Build';
      meta.textContent='';
      renderCharBuild(main);
    }else{
      const ib=getItemBuild();
      ensureItemInnateProp(ib);
      title.textContent='Item Build';
      meta.textContent='';
      renderItemBuild(main);
    }
  }

  if(!resetStrip){
    for(const [sel,x] of Object.entries(savedX)){
      const el=ctx.querySelector(sel);
      if(el)el.scrollLeft=x;
    }
  }
  main.scrollTop=resetMain?0:prevMainY;
}

// --- DYNAMIC INFINITE SCROLL LIST ENGINE (no pagination!) ---
const VL={items:[],shown:0,rowFn:null};
function mountList(main,bannerHtml,items,rowFn,preserveCount){
  VL.items=items;VL.rowFn=rowFn;
  if(!items.length){
    VL.shown=0;
    main.innerHTML=bannerHtml+'<div class="empty">No results match your search or filter.</div>';
    return;
  }
  const count=Math.min(items.length,Math.max(CHUNK,preserveCount?VL.shown:CHUNK));
  VL.shown=count;
  main.innerHTML=bannerHtml+'<div class="dlist" id="vlist">'+items.slice(0,count).map(rowFn).join('')+'</div>';
}
function appendMore(){
  if(!VL.rowFn||VL.shown>=VL.items.length)return;
  const el=$('#vlist');if(!el)return;
  const next=Math.min(VL.items.length,VL.shown+CHUNK);
  el.insertAdjacentHTML('beforeend',VL.items.slice(VL.shown,next).map(VL.rowFn).join(''));
  VL.shown=next;
}

// --- EVILITIES TAB ---
async function renderEvilities(main,meta,preserveCount){
  await loadData('e');
  const q=S.q.trim().toLowerCase();
  const favSet=new Set(S.favs);
  const cb=getCharBuild();
  const eqSet=new Set(cb.ev.map(x=>x.name));
  const innateSet=new Set(cb.ev.filter(x=>x.innate).map(x=>x.name));

  let list=DB.e.map((r,idx)=>({r,id:idx})).filter(({r})=>{
    if(S.evAttainable&&r[8]===0)return false;
    if(S.evCat>0&&r[7]!==S.evCat)return false;
    if(S.evFlt==='fav'&&!favSet.has(r[0]))return false;
    if((S.evFlt==='0'||S.evFlt==='1'||S.evFlt==='2')&&String(r[2])!==S.evFlt)return false;
    if(q&&!matchesQuery(r[0]+' '+r[3]+' '+r[4]+' '+r[5],q))return false;
    return true;
  });

  if(S.evSort==='cost_asc')list.sort((a,b)=>(a.r[1]-b.r[1])||(a.id-b.id));
  else if(S.evSort==='cost_desc')list.sort((a,b)=>(b.r[1]-a.r[1])||(a.id-b.id));
  else if(S.evSort==='name')list.sort((a,b)=>a.r[0].localeCompare(b.r[0]));
  else list.sort((a,b)=>a.id-b.id);

  meta.textContent=`${list.length} / ${DB.e.length}`;
  const banner=(S.equipTarget&&S.equipTarget.type==='ev')?`<div class="equip-banner">
    <span>Equipping to <b>${esc(cb.name)}</b> (${cb.ev.length} equipped)</span>
    <button class="btn sm cyan" id="back-build">Done</button>
  </div>`:'';

  mountList(main,banner,list,({r,id})=>{
    const key='e_'+id;
    const open=S.expanded.has(key);
    const isFav=favSet.has(r[0]);
    const isEq=eqSet.has(r[0]);
    const isInnate=innateSet.has(r[0]);
    const tc=r[2]===1?'t-gold':r[2]===2?'t-cyan':'t-mut';
    return `<div class="drow ${open?'open':''}" data-exp="${key}">
      <div class="dr-top">
        <div class="dr-l">
          ${evIcon(r[7],'ev-ico')}
          <span class="dr-name">${esc(r[0])}${isEq?' <span class="t-grn" style="font-size:11px">●</span>':''}</span>
        </div>
        <div class="dr-r">
          <button class="fav-btn ${isFav?'on':''}" data-fav="${esc(r[0])}" title="Favorite">${isFav?'★':'☆'}</button>
          <span class="t-red mono">C${r[1]}</span>
          <span class="${tc}">${EV_TYPES[r[2]]||'Other'}</span>
          <span class="chev">›</span>
        </div>
      </div>
      <div class="dr-sub">
        <span class="dr-desc">${esc(r[4])}</span>
        ${r[3]?`<span class="dr-stat">${esc(r[3])}</span>`:''}
      </div>
      ${open?`<div class="dr-exp">
        <div class="src-line"><b>ID:</b> #${id+1} · <b>Source:</b> ${esc(r[3]||'Unknown')}</div>
        ${r[5]?`<div class="note">${esc(r[5])}</div>`:''}
        <div class="row-acts">
          ${isInnate?`<button class="btn sm gold" disabled>Default (Locked)</button>`:`<button class="btn sm ${isEq?'':'pri'}" data-eq-ev="${id}">${isEq?'Unequip from '+esc(cb.name):'Equip to '+esc(cb.name)}</button>`}
        </div>
      </div>`:''}
    </div>`;
  },preserveCount);
}

// --- ITEMS TAB ---
const STAT_SORT_IDX={hp:0,sp:1,atk:2,def:3,int:4,res:5,hit:6,spd:7,mv:8,jm:9,crt:10,rng:11,ctr:12};
async function renderItems(main,meta,preserveCount){
  await loadData('i');
  const q=S.q.trim().toLowerCase();
  const cb=getCharBuild();

  let list=DB.i.map((r,idx)=>({r,id:idx})).filter(({r})=>{
    const catName=DB.cats[r[2]]||'';
    if(S.itCat>=0&&itemCatId(catName)!==S.itCat)return false;
    if(S.itFlt==='carnage'&&r[0]!==1)return false;
    if(S.itFlt==='normal'&&r[0]!==0)return false;
    if(S.itFlt==='g0'&&r[1]!==0)return false;
    if(S.itFlt==='g1'&&r[1]!==1)return false;
    if(S.itFlt==='g2'&&r[1]!==2)return false;
    if(q&&!matchesQuery(r[3]+' '+catName+' '+(r[6]||'')+' '+(r[7]||''),q))return false;
    return true;
  });

  if(S.itSort==='rank'){
    list.sort((a,b)=>{
      const ra=(a.r[0]*100)+(a.r[4]||0),rb=(b.r[0]*100)+(b.r[4]||0);
      if(rb!==ra)return rb-ra;
      const sa=(a.r[5]||[]).slice(0,8).reduce((x,y)=>x+y,0);
      const sb=(b.r[5]||[]).slice(0,8).reduce((x,y)=>x+y,0);
      return sb-sa;
    });
  }else if(S.itSort in STAT_SORT_IDX){
    const si=STAT_SORT_IDX[S.itSort];
    list.sort((a,b)=>((b.r[5]?.[si]||0)-(a.r[5]?.[si]||0))||(((b.r[0]*100)+(b.r[4]||0))-((a.r[0]*100)+(a.r[4]||0))));
  }else{
    list.sort((a,b)=>a.r[3].localeCompare(b.r[3]));
  }

  meta.textContent=`${list.length} / ${DB.i.length}`;
  const banner=(S.equipTarget&&S.equipTarget.type==='item')?`<div class="equip-banner">
    <span>Pick item for <b>${esc(cb.name)} · ${SLOT_NAMES[S.equipTarget.slot]||'Slot'}</b></span>
    <button class="btn sm cyan" id="back-build">Cancel</button>
  </div>`:'';

  const sortIdx=S.itSort in STAT_SORT_IDX?STAT_SORT_IDX[S.itSort]:-1;
  const statLabels=['HP','SP','ATK','DEF','INT','RES','HIT','SPD','MV','JM','CRT','RNG','CTR'];
  const targetSlot=(S.equipTarget&&S.equipTarget.type==='item')?S.equipTarget.slot:-1;

  mountList(main,banner,list,({r,id})=>{
    const key='i_'+id;
    const open=S.expanded.has(key);
    const cat=DB.cats[r[2]]||'Item';
    const st=r[5]||[];
    let topStat='';
    if(sortIdx>=0){
      topStat=`${statLabels[sortIdx]} ${fmt(st[sortIdx]||0)}${sortIdx===10?'%':''}`;
    }else{
      let bi=2,bv=0;
      for(let i=0;i<Math.min(8,st.length);i++)if(st[i]>bv){bv=st[i];bi=i;}
      topStat=bv>0?`${STATS[bi]} ${fmt(bv)}`:'';
    }
    const isCons=r[1]===2||itemCatId(cat)===16;
    return `<div class="drow ${open?'open':''}" data-exp="${key}">
      <div class="dr-top">
        <div class="dr-l">
          ${itemIcon(cat,'ev-ico')}
          <span class="dr-name">${esc(r[3])}</span>
        </div>
        <div class="dr-r">
          <span class="${r[0]?'t-red':'t-mut'}">${r[0]?'Carnage':'Normal'}</span>
          ${r[4]?`<span class="t-gold mono">R${r[4]}</span>`:''}
          <span class="chev">›</span>
        </div>
      </div>
      <div class="dr-sub">
        <span class="dr-meta">${esc(cat)}${r[6]?' · <span class="t-cyan">'+esc(r[6])+'</span>':''}</span>
        ${topStat?`<span class="dr-stat mono">${topStat}</span>`:''}
      </div>
      ${open?`<div class="dr-exp">
        ${st.length?`<div class="sgrid">${STATS.map((sn,i)=>`<div class="sbox"><span class="k">${sn}</span><span class="v mono">${fmt(st[i]||0)}</span></div>`).join('')}</div>`:''}
        ${(st[8]||st[9]||st[10]||st[11]||st[12])?`<div class="src-line mono">MV ${st[8]||0} · JM ${st[9]||0} · RNG ${st[11]||0} · CTR ${st[12]||0} · CRT ${st[10]||0}%</div>`:''}
        ${r[7]?`<div class="src-line"><b>Obtain:</b> ${esc(r[7])}</div>`:''}
        ${!isCons?`<div class="row-acts">
          ${targetSlot>=0?`<button class="btn sm pri" data-equip-raw-item="${id}" data-slot="${targetSlot}">Equip to ${SLOT_NAMES[targetSlot]}</button>`:''}
          <button class="btn sm cyan" data-open-item-build="${id}">Open in Item Build</button>
        </div>`:''}
      </div>`:''}
    </div>`;
  },preserveCount);
}

// --- PROPERTIES TAB ---
async function renderProperties(main,meta,preserveCount){
  await Promise.all([loadData('p'),loadData('i')]);
  const q=S.q.trim().toLowerCase();
  const favSet=new Set(S.prFavs);
  const ib=getItemBuild();
  ensureItemInnateProp(ib);
  const eqSet=new Set(ib.props||[]);

  let list=DB.p.map((r,idx)=>({r,id:idx})).filter(({r})=>{
    if(S.prFlt==='fav'&&!favSet.has(r[0]))return false;
    if((S.prFlt==='0'||S.prFlt==='2'||S.prFlt==='3')&&String(r[1])!==S.prFlt)return false;
    if(q&&!matchesQuery(r[0]+' '+r[2]+' '+r[3]+' '+r[4]+' '+(r[5]||''),q))return false;
    return true;
  });

  if(S.prSort==='leg'){
    const order={2:0,3:1,0:2};
    list.sort((a,b)=>((order[a.r[1]]??9)-(order[b.r[1]]??9))||a.r[0].localeCompare(b.r[0]));
  }else{
    list.sort((a,b)=>a.r[0].localeCompare(b.r[0]));
  }

  meta.textContent=`${list.length} / ${DB.p.length}`;
  const banner=(S.equipTarget&&S.equipTarget.type==='prop')?`<div class="equip-banner">
    <span>Equipping to <b>${esc(ib.name)}</b> (${(ib.props||[]).length}/7)</span>
    <button class="btn sm cyan" id="back-build">Done</button>
  </div>`:'';

  mountList(main,banner,list,({r,id})=>{
    const key='p_'+id;
    const open=S.expanded.has(key);
    const isFav=favSet.has(r[0]);
    const isEq=eqSet.has(r[0]);
    const isInnate=ib.innateProp===r[0];
    const tc=r[1]===2?'t-gold':r[1]===3?'t-red':'t-mut';
    return `<div class="drow ${open?'open':''}" data-exp="${key}">
      <div class="dr-top">
        <div class="dr-l"><span class="dr-name">${esc(r[0])}${isEq?' <span class="t-grn" style="font-size:11px">●</span>':''}</span></div>
        <div class="dr-r">
          <button class="fav-btn ${isFav?'on':''}" data-prfav="${esc(r[0])}" title="Favorite">${isFav?'★':'☆'}</button>
          <span class="${tc}">${PR_TIERS[r[1]]||'Common'}</span>
          <span class="chev">›</span>
        </div>
      </div>
      <div class="dr-sub no-ico">
        <span class="dr-desc">${esc(r[2])}</span>
        ${r[3]?`<span class="dr-stat t-cyan">${esc(r[3])}</span>`:''}
      </div>
      ${open?`<div class="dr-exp no-ico">
        ${r[4]?`<div class="src-line"><b>Roll Pool:</b> ${esc(r[4])}</div>`:''}
        ${r[5]?`<div class="note">${esc(r[5])}</div>`:''}
        <div class="row-acts">
          ${isInnate?`<button class="btn sm gold" disabled>Default (Locked)</button>`:`<button class="btn sm ${isEq?'':'pri'}" data-eq-prop="${id}">${isEq?'Remove from '+esc(ib.name):'Equip to '+esc(ib.name)}</button>`}
        </div>
      </div>`:''}
    </div>`;
  },preserveCount);
}

// --- BUILD TAB: CHARACTER BUILD ---
function renderCharBuild(main){
  const cb=getCharBuild();
  const st=calcCharBuildStats(cb);
  const selItem=(S.selSlot>=0&&S.selSlot<4)?st.eqItems[S.selSlot]:null;
  const selDelta=(S.selSlot>=0&&S.selSlot<4&&selItem)?st.slotDelta[S.selSlot]:null;

  main.innerHTML=`
    <div class="build-bar">
      <div class="build-bar-name"><div class="val">${esc(cb.name)}</div></div>
      <button class="btn sm pri" id="cb-edit-builds">Edit</button>
    </div>

    <div class="card">
      <div class="card-h">
        <div>
          <div class="card-t">${esc(st.u[0])} <span class="muted" style="font-weight:500">· ${esc(st.u[1])}</span></div>
          <div class="muted">${st.u[2]?'Generic (Rank 6)':'Unique'} · Lv ${cb.maxLv?'9,999':'1'}${st.stPct?` · Evility Stats +${st.stPct}%`:''}</div>
        </div>
        <button class="btn sm cyan" id="cb-pick-unit">Change Unit</button>
      </div>

      <div class="seg-grid">
        <div class="seg-item">
          <span class="seg-lbl">Lv</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxLv?'active':''}" data-cbset="maxLv" data-val="0">1</button>
            <button class="seg-opt ${cb.maxLv?'active hi':''}" data-cbset="maxLv" data-val="1">9999</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Class</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxClass?'active':''}" data-cbset="maxClass" data-val="0">None</button>
            <button class="seg-opt ${cb.maxClass?'active hi':''}" data-cbset="maxClass" data-val="1">Max</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Apt</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxApt?'active':''}" data-cbset="maxApt" data-val="0">Base</button>
            <button class="seg-opt ${cb.maxApt?'active hi':''}" data-cbset="maxApt" data-val="1">500%</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Bills</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxBills?'active':''}" data-cbset="maxBills" data-val="0">None</button>
            <button class="seg-opt ${cb.maxBills?'active hi':''}" data-cbset="maxBills" data-val="1">Max</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Slots</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxSlots?'active':''}" data-cbset="maxSlots" data-val="0">24/3</button>
            <button class="seg-opt ${cb.maxSlots?'active hi':''}" data-cbset="maxSlots" data-val="1">Baal 30/4</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Seal</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxSeal?'active':''}" data-cbset="maxSeal" data-val="0">0</button>
            <button class="seg-opt ${cb.maxSeal?'active hi':''}" data-cbset="maxSeal" data-val="1">90M</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Juice</span>
          <div class="seg">
            <button class="seg-opt ${!cb.maxJuice?'active':''}" data-cbset="maxJuice" data-val="0">0</button>
            <button class="seg-opt ${cb.maxJuice?'active hi':''}" data-cbset="maxJuice" data-val="1">50M</button>
          </div>
        </div>
      </div>

      <div class="sec-h" style="margin-top:8px">
        <h2>Stat Sheet ${selItem?`· <span class="t-gold">+${esc(selItem.name)}</span>`:''}</h2>
        ${selItem?`<button class="btn sm" id="cb-clear-slot-sel">Clear Highlight</button>`:''}
      </div>
      <div class="stat-table">
        ${STATS.map((sn,i)=>{
          const d=selDelta?selDelta[i]:null;
          return `<div class="st-row">
            <span class="st-k">${sn}</span>
            <span class="st-v mono">${fmtFull(st.finalStats[i])}</span>
            ${d!==null?`<span class="st-d mono ${d>0?'':d<0?'neg':'zero'}">${d>0?'+'+fmt(d):d<0?fmt(d):'+0'}</span>`:''}
          </div>`;
        }).join('')}
      </div>

      <div class="toggle-row">
        <button class="tog ${S.showCorr?'cyan':''}" data-viewtog="showCorr">${S.showCorr?'▾':'▸'} Corrections</button>
        <button class="tog ${S.showCombat?'cyan':''}" data-viewtog="showCombat">${S.showCombat?'▾':'▸'} Combat Info</button>
        <button class="tog ${S.showApt?'cyan':''}" data-viewtog="showApt">${S.showApt?'▾':'▸'} Aptitudes</button>
        <button class="tog ${S.showRes?'cyan':''}" data-viewtog="showRes">${S.showRes?'▾':'▸'} Resistances</button>
      </div>

      ${S.showCorr?`<div class="sgrid c3">
        <div class="sbox"><span class="k">Stat Mult</span><span class="v mono ${st.corr.stPct>0?'t-grn':st.corr.stPct<0?'t-red':''}">${st.corr.stPct>=0?'+':''}${st.corr.stPct}%</span></div>
        <div class="sbox"><span class="k">Attack Power</span><span class="v mono ${st.corr.apPct>0?'t-gold':''}">+${st.corr.apPct}%</span></div>
        <div class="sbox"><span class="k">Defense Power</span><span class="v mono ${st.corr.dpPct>0?'t-grn':st.corr.dpPct<0?'t-red':''}">${st.corr.dpPct>=0?'+':''}${st.corr.dpPct}%</span></div>
        <div class="sbox"><span class="k">Damage Dealt</span><span class="v mono ${st.corr.dmPct>0?'t-red':''}">+${st.corr.dmPct}%</span></div>
        <div class="sbox"><span class="k">Damage Taken</span><span class="v mono ${st.corr.dtPct<0?'t-grn':st.corr.dtPct>0?'t-red':''}">${st.corr.dtPct>0?'+':''}${st.corr.dtPct}%</span></div>
        <div class="sbox"><span class="k">Crit Damage</span><span class="v mono ${st.corr.cdPct>0?'t-gold':''}">+${st.corr.cdPct}% (${st.corr.critMult.toFixed(2)}×)</span></div>
        <div class="sbox"><span class="k">Extra Hits</span><span class="v mono ${st.corr.extraHits>0?'t-cyan':''}">+${st.corr.extraHits}</span></div>
        ${st.corr.beltBoost?`<div class="sbox"><span class="k">Belt Stats</span><span class="v mono t-grn">+${st.corr.beltBoost}%</span></div>`:''}
        ${st.corr.weaponBoost?`<div class="sbox"><span class="k">Weapon Stats</span><span class="v mono t-grn">+${st.corr.weaponBoost}%</span></div>`:''}
        ${st.corr.glassesBoost?`<div class="sbox"><span class="k">Glasses Stats</span><span class="v mono t-grn">+${st.corr.glassesBoost}%</span></div>`:''}
      </div>`:''}

      ${S.showCombat?`<div class="sgrid c3">
        <div class="sbox"><span class="k">Movement</span><span class="v mono">${st.combat.mv} (${st.combat.movType})</span></div>
        <div class="sbox"><span class="k">Jump</span><span class="v mono">${st.combat.jm}</span></div>
        <div class="sbox"><span class="k">Atk Range</span><span class="v mono">${st.combat.atkRange}</span></div>
        <div class="sbox"><span class="k">Throw Range</span><span class="v mono">${st.combat.throwRange}</span></div>
        <div class="sbox"><span class="k">Counters</span><span class="v mono">${st.combat.counter}</span></div>
        <div class="sbox"><span class="k">Crit Chance</span><span class="v mono">${st.combat.crit}%</span></div>
      </div>`:''}

      ${S.showApt?`<div class="sgrid">
        ${STATS.map((sn,i)=>`<div class="sbox"><span class="k">${sn} Apt</span><span class="v mono">${st.apts[i]}%</span></div>`).join('')}
      </div>`:''}

      ${S.showRes?`
        <div class="sec-h"><h2>Elemental Resistances</h2></div>
        <div class="sgrid">
          ${E_RES.map((en,i)=>`<div class="sbox"><span class="k">${en}</span><span class="v mono ${st.eRes[i]>0?'t-grn':st.eRes[i]<0?'t-red':''}">${st.eRes[i]}%</span></div>`).join('')}
        </div>
        <div class="sec-h"><h2>Weapon Resistances</h2></div>
        <div class="sgrid">
          ${W_RES.map((wn,i)=>`<div class="sbox"><span class="k">${wn}</span><span class="v mono ${st.wRes[i]>0?'t-grn':st.wRes[i]<0?'t-red':''}">${st.wRes[i]}%</span></div>`).join('')}
        </div>
      `:''}
    </div>

    <div class="card">
      <div class="card-h">
        <div class="card-t">Equipped Items</div>
        <span class="muted">Tap slot to inspect stats</span>
      </div>
      <div class="eq-grid">
        ${SLOT_NAMES.map((sn,i)=>{
          const it=st.eqItems[i];
          const isSel=S.selSlot===i;
          return `<button class="eq-slot ${isSel?'sel':''}" data-slot="${i}">
            <div class="k"><span>${sn}</span>${it?`<span class="mono">${it.dim?'C':'N'}R${it.rank}</span>`:''}</div>
            <div class="v">${it?itemIcon(it.cat,'sm-ico')+`<span>${esc(it.name)}</span>`:'<span class="muted">Empty Slot</span>'}</div>
          </button>`;
        }).join('')}
      </div>
      ${S.selSlot>=0?`<div class="row-acts">
        <button class="btn sm cyan" data-change-slot="${S.selSlot}">${selItem?'Change':'Equip'} ${SLOT_NAMES[S.selSlot]}</button>
        ${selItem?`<button class="btn sm gold" data-edit-eq="${selItem.id}">Edit in Item Build</button>`:''}
        ${selItem?`<button class="btn sm" data-unequip-slot="${S.selSlot}">Unequip</button>`:''}
      </div>`:''}
    </div>

    <div class="card">
      <div class="card-h" style="margin-bottom:6px">
        <div class="card-t">Evilities <span class="muted mono"><span class="${st.uSlots>(cb.maxSlots?4:3)?'t-red':''}">U:${st.uSlots}/${cb.maxSlots?4:3}</span> · <span class="${st.cSlots>(cb.maxSlots?30:24)?'t-red':''}">C:${st.cSlots}/${cb.maxSlots?30:24}</span></span></div>
        <div style="display:flex;gap:5px;flex:0 0 auto">
          ${cb.ev.length>1?`<button class="btn sm ${S.reorderEv?'grn':''}" id="cb-reorder-ev">${S.reorderEv?'Done':'Reorder'}</button>`:''}
          <button class="btn sm pri" id="cb-equip-ev">Equip Evilities</button>
        </div>
      </div>
      ${cb.ev.length?`<div class="dlist">
        ${cb.ev.map((e,idx)=>{
          const rec=(DB.e||[]).find(r=>r[0]===e.name);
          const desc=rec?rec[4]:(e.desc||'');
          const ic=rec?rec[7]:15;
          const isUniq=(e.type===1||e.type===2||e.innate);
          return `<div class="drow ${isUniq?'ev-uniq':''}" style="cursor:default;${e.on?'':'opacity:.5'}">
            <div class="dr-top">
              <div class="dr-l" ${S.reorderEv?'':`data-ev-tog="${idx}" style="cursor:pointer"`}>
                ${evIcon(ic,'ev-ico')}
                <span class="dr-name" style="${e.on?'':'text-decoration:line-through'}">${esc(e.name)}</span>
              </div>
              <div class="dr-r">
                ${S.reorderEv?`
                  <button class="btn sm" data-ev-mv="${idx}" data-dir="-1" ${idx===0?'disabled':''} title="Move up">↑</button>
                  <button class="btn sm" data-ev-mv="${idx}" data-dir="1" ${idx===cb.ev.length-1?'disabled':''} title="Move down">↓</button>
                `:`
                  ${e.innate?'<span class="t-gold" style="font-size:11px">Default</span>':`<span class="t-red mono">C${e.cost}</span>`}
                  <button class="btn sm" data-ev-tog="${idx}" title="Toggle active">${e.on?'On':'Off'}</button>
                  ${e.innate?'':`<button class="btn sm" data-ev-rm="${idx}" style="color:var(--red)" title="Remove">×</button>`}
                `}
              </div>
            </div>
            ${desc?`<div class="dr-sub"><span class="dr-desc">${esc(desc)}</span></div>`:''}
          </div>`;
        }).join('')}
      </div>`:'<span class="muted">No evilities equipped yet. Tap "Equip Evilities" to add.</span>'}
    </div>

    ${(()=>{
      const dmg=calcDamagePreview(st,cb);
      return `<div class="card">
        <button class="dmg-hdr" data-viewtog="showDmg">
          <span class="card-t">${S.showDmg?'▾':'▸'} Damage Preview</span>
          <span class="muted mono">${esc(dmg.sk[0])}${dmg.plus9?' +9':''}</span>
        </button>
        ${S.showDmg?`
          <div class="dmg-skbar">
            <div style="min-width:0">
              <div style="font-weight:700;font-size:13px">${esc(dmg.sk[0])}${dmg.plus9?' <span class="t-gold">+9</span>':''}</div>
              <div class="muted mono" style="font-size:11px">${dmg.sk[1]!=='—'?`Grade ${dmg.sk[1]} · `:''}${dmg.modPct}% · ${dmg.statLbl}${dmg.sk[4]?' · '+esc(dmg.sk[4]):''}</div>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex:0 0 auto">
              ${dmg.isSpecial?`<div class="seg-item">
                <div class="seg">
                  <button class="seg-opt ${!dmg.plus9?'active':''}" data-cbset="skillPlus9" data-val="0">+0</button>
                  <button class="seg-opt ${dmg.plus9?'active hi':''}" data-cbset="skillPlus9" data-val="1">+9</button>
                </div>
              </div>`:''}
              <button class="btn sm cyan" id="cb-pick-skill">Change</button>
            </div>
          </div>
          <div class="dmg-table">
            <div class="dmg-row hdr">
              <span>Enemy (0% Res)</span>
              <span style="text-align:right">Normal</span>
              <span style="text-align:right;color:var(--gold)">Crit (${st.corr.critMult.toFixed(2)}×)</span>
            </div>
            ${dmg.rows.map(r=>`<div class="dmg-row">
              <span class="st-k">${r.label}</span>
              <span class="v mono ${r.norm===0?'zero':''}">${fmt(r.norm)}${dmg.hits>1&&r.norm>0?`<div class="muted" style="font-size:10px">×${dmg.hits}: ${fmt(r.normTotal)}</div>`:''}</span>
              <span class="v mono ${r.crit===0?'zero':'t-gold'}">${fmt(r.crit)}${dmg.hits>1&&r.crit>0?`<div class="muted" style="font-size:10px">×${dmg.hits}: ${fmt(r.critTotal)}</div>`:''}</span>
            </div>`).join('')}
          </div>
          <div class="src-line mono" style="margin-top:6px">${dmg.statLbl} ${fmt(dmg.atkStat)} · Skill ${dmg.modPct}% · AtkPwr +${st.corr.apPct}% · Dmg +${st.corr.dmPct}% · 0% Enemy Res</div>
        `:''}
      </div>`;
    })()}
  `;
}

// --- BUILD TAB: ITEM BUILD ---
function renderItemBuild(main){
  const ib=getItemBuild();
  const st=calcItemBuildStats(ib);

  main.innerHTML=`
    <div class="build-bar">
      <div class="build-bar-name"><div class="val">${esc(ib.name)}</div></div>
      <button class="btn sm pri" id="ib-edit-builds">Edit</button>
    </div>

    <div class="card">
      <div class="card-h">
        <div style="display:flex;align-items:center;gap:7px;min-width:0">
          ${itemIcon(ib.cat,'ev-ico')}
          <div style="min-width:0">
            <div class="card-t" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(ib.baseName)}</div>
            <div class="muted">${ib.dim?'Carnage':'Normal'} R${ib.rank} · ${esc(ib.cat)} · Reinc #${ib.reinc} · ${st.mult.toFixed(2)}×</div>
          </div>
        </div>
        <div style="display:flex;gap:5px;flex:0 0 auto">
          <button class="btn sm gold" id="ib-reinc">Reincarnate</button>
          <button class="btn sm cyan" id="ib-select-item">Select</button>
        </div>
      </div>

      <div class="seg-grid">
        <div class="seg-item">
          <span class="seg-lbl">Rarity</span>
          <div class="seg">
            <button class="seg-opt ${!ib.maxRarity?'active':''}" data-ibset="maxRarity" data-val="0">0</button>
            <button class="seg-opt ${ib.maxRarity?'active hi':''}" data-ibset="maxRarity" data-val="1">100</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Lv</span>
          <div class="seg">
            <button class="seg-opt ${!ib.maxLv?'active':''}" data-ibset="maxLv" data-val="0">0</button>
            <button class="seg-opt ${ib.maxLv?'active hi':''}" data-ibset="maxLv" data-val="1">500</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">KB</span>
          <div class="seg">
            <button class="seg-opt ${!ib.maxKb?'active':''}" data-ibset="maxKb" data-val="0">0</button>
            <button class="seg-opt ${ib.maxKb?'active hi':''}" data-ibset="maxKb" data-val="1">1,000</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Innocents</span>
          <div class="seg">
            <button class="seg-opt ${!ib.maxInn?'active':''}" data-ibset="maxInn" data-val="0">None</button>
            <button class="seg-opt ${ib.maxInn?'active hi':''}" data-ibset="maxInn" data-val="1">Max</button>
          </div>
        </div>
        <div class="seg-item">
          <span class="seg-lbl">Enh</span>
          <div class="seg">
            <button class="seg-opt ${!ib.maxEnh?'active':''}" data-ibset="maxEnh" data-val="0">None</button>
            <button class="seg-opt ${ib.maxEnh?'active hi':''}" data-ibset="maxEnh" data-val="1">Max</button>
          </div>
        </div>
      </div>
      ${ib.maxInn?`<div style="margin-top:6px">
        <select id="ib-inn-type" style="width:100%">
          ${DUAL_INNOCENTS.map(d=>`<option value="${d.id}" ${ib.innType===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}
        </select>
      </div>`:''}

      <div class="sec-h" style="margin-top:8px">
        <h2>Item Stats</h2>
        <span class="muted mono">MV ${st.mv} · JM ${st.jm} · RNG ${st.rng} · CTR ${st.ctr} · CRT ${st.crt}%</span>
      </div>
      <div class="stat-table">
        ${STATS.map((sn,i)=>{
          const inh=ib.inherited[i]||0;
          return `<div class="st-row">
            <span class="st-k">${sn}</span>
            <span class="st-v mono">${fmtFull(st.total[i])}</span>
            ${inh>0?`<span class="st-d mono">Inh ${fmt(inh)}</span>`:''}
          </div>`;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-h" style="margin-bottom:6px">
        <div class="card-t">Properties <span class="muted mono">${ib.innateProp?'Default + ':''}${(ib.props||[]).filter(p=>p!==ib.innateProp).length}/7</span></div>
        <div style="display:flex;gap:5px;flex:0 0 auto">
          ${(ib.props||[]).length>1?`<button class="btn sm ${S.reorderProp?'grn':''}" id="ib-reorder-prop">${S.reorderProp?'Done':'Reorder'}</button>`:''}
          <button class="btn sm pri" id="ib-equip-prop">Equip Properties</button>
        </div>
      </div>
      ${(ib.props||[]).length?`<div class="dlist">
        ${(ib.props||[]).map((pn,idx)=>{
          const rec=(DB.p||[]).find(r=>r[0]===pn);
          const desc=rec?rec[2]:'';
          const tier=rec?rec[1]:0;
          const isInnate=ib.innateProp===pn;
          const tc=tier===2?'t-gold':tier===3?'t-red':'t-mut';
          return `<div class="drow ${tier===2?'pr-leg':''}" style="cursor:default">
            <div class="dr-top">
              <div class="dr-l"><span class="dr-name">${esc(pn)}</span></div>
              <div class="dr-r">
                ${S.reorderProp?`
                  <button class="btn sm" data-prop-mv="${idx}" data-dir="-1" ${idx===0?'disabled':''} title="Move up">↑</button>
                  <button class="btn sm" data-prop-mv="${idx}" data-dir="1" ${idx===(ib.props||[]).length-1?'disabled':''} title="Move down">↓</button>
                `:`
                  ${isInnate?'<span class="t-gold" style="font-size:11px">Default</span>':`<span class="${tc}" style="font-size:11px">${PR_TIERS[tier]||'Common'}</span>`}
                  ${isInnate?'':`<button class="btn sm" data-ib-rmprop="${idx}" style="color:var(--red)" title="Remove">×</button>`}
                `}
              </div>
            </div>
            ${desc?`<div class="dr-sub no-ico"><span class="dr-desc">${esc(desc)}</span></div>`:''}
          </div>`;
        }).join('')}
      </div>`:'<span class="muted">No properties equipped. Tap "Equip Properties" to add.</span>'}
    </div>
  `;
}

// --- MODALS (Unit Selector, Slot Item Picker, Reincarnation, Load Builds) ---
function renderModal(){
  const root=$('#modal-root');
  if(!S.modal){root.innerHTML='';return;}
  const m=S.modal;

  if(m.type==='unit'){
    const q=(m.q||'').trim().toLowerCase();
    const flt=m.flt||'all';
    const list=(DB.u||[]).filter(u=>{
      if(flt==='u'&&u[2]!==0)return false;
      if(flt==='g'&&u[2]!==1)return false;
      if(q&&!(u[0]+' '+u[1]).toLowerCase().includes(q))return false;
      return true;
    });
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet">
        <div class="modal-h"><h3>Select Unit (${list.length})</h3><button class="btn sm" data-close-modal="1">Close</button></div>
        <div class="modal-body">
          <div class="search-box" style="margin-bottom:6px">
            <input id="m-unit-q" class="m-input" type="search" value="${esc(m.q||'')}" placeholder="Search units...">
          </div>
          <div class="toggle-row" style="margin:0 0 7px">
            ${[['all','All'],['g','Generic (Rank 6)'],['u','Unique']].map(([k,l])=>`<button class="chip ${flt===k?'active':''}" data-mu-flt="${k}">${l}</button>`).join('')}
          </div>
          <div class="dlist">
            ${list.map(u=>`<div class="drow" data-pick-unit="${esc(u[0])}">
              <div class="dr-top">
                <span class="dr-name">${esc(u[0])}</span>
                <span class="${u[2]?'t-mut':'t-gold'}">${u[2]?'Generic 6☆':'Unique'}</span>
              </div>
              <div class="dr-sub no-ico"><span class="dr-meta">${esc(u[1])}</span><span class="dr-stat mono">MV ${u[5][0]} · ATK ${u[3][2]}</span></div>
            </div>`).join('')}
          </div>
        </div>
      </div>
    </div>`;
    const inp=$('#m-unit-q');
    if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}
    return;
  }

  if(m.type==='skill'){
    const cb=getCharBuild();
    const uName=(cb.unit||'').toLowerCase();
    const q=(m.q||'').trim().toLowerCase();
    const flt=m.flt||'all';
    const list=(DB.s||[]).filter(s=>{
      if(flt==='unit'){
        if(s[5]===0)return true;
        if(!(s[6]||'').toLowerCase().includes(uName))return false;
      }else if(flt==='1'&&s[5]!==1)return false;
      else if(flt==='2'&&s[5]!==2)return false;
      else if(flt==='3'&&s[5]!==3)return false;
      else if(flt==='gen'&&s[5]!==4&&s[5]!==5)return false;
      if(q&&!(s[0]+' '+s[3]+' '+s[4]+' '+s[6]).toLowerCase().includes(q))return false;
      return true;
    });
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet">
        <div class="modal-h"><h3>Select Skill</h3><button class="btn sm" data-close-modal="1">Close</button></div>
        <div class="modal-body">
          <div class="search-box" style="margin-bottom:7px"><input type="search" id="m-skill-q" placeholder="Search skill, stat, element, unit..." value="${esc(m.q||'')}"></div>
          <div class="fp-chips" style="margin-bottom:8px">
            ${[['all','All'],['unit',esc(cb.unit)],['1','Weapon'],['2','Spells'],['3','Unique'],['gen','Generic']].map(([k,l])=>`<button class="chip ${flt===k?'active':''}" data-ms-flt="${k}">${l}</button>`).join('')}
          </div>
          <div class="dlist">
            ${list.slice(0,120).map(s=>`<div class="drow ${cb.skill===s[0]?'sel':''}" data-pick-skill="${esc(s[0])}">
              <div class="dr-top">
                <span class="dr-name">${esc(s[0])}</span>
                <span class="t-gold mono">${s[1]!=='—'?s[1]+' · ':''}${s[2]}%</span>
              </div>
              <div class="dr-sub no-ico">
                <span class="dr-meta">${SKILL_CATS[s[5]]||'Skill'}${s[3]?' · '+esc(s[3]):''}${s[4]?' · '+esc(s[4]):''}</span>
                <span class="dr-stat muted">${esc((s[6]||'').slice(0,32))}</span>
              </div>
            </div>`).join('')}
          </div>
        </div>
      </div>
    </div>`;
    const inp=$('#m-skill-q');
    if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}
    return;
  }

  if(m.type==='slot'){
    const slName=SLOT_NAMES[m.slot]||'Slot';
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet">
        <div class="modal-h"><h3>Equip ${slName}</h3><button class="btn sm" data-close-modal="1">Close</button></div>
        <div class="modal-body">
          <div class="row-acts" style="margin:0 0 8px">
            <button class="btn pri" style="flex:1" data-jump-items="${m.slot}">Browse Items Tab</button>
          </div>
          <div class="sec-h"><h2>Saved Item Builds (${S.itemBuilds.length})</h2></div>
          <div class="dlist">
            ${S.itemBuilds.map(ib=>{
              const st=calcItemBuildStats(ib).total;
              const top=Math.max(...st);
              return `<div class="drow" data-pick-slot-item="${ib.id}" data-slot="${m.slot}">
                <div class="dr-top">
                  <div class="dr-l">${itemIcon(ib.cat,'ev-ico')}<span class="dr-name">${esc(ib.name)}</span></div>
                  <span class="t-gold mono">${ib.dim?'C':'N'}R${ib.rank}</span>
                </div>
                <div class="dr-sub">
                  <span class="dr-meta">${esc(ib.baseName)} · Reinc #${ib.reinc}</span>
                  <span class="dr-stat mono">Top ${fmt(top)}</span>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </div>`;
    return;
  }

  if(m.type==='reinc'){
    const ib=getItemBuild();
    const cur=calcItemBuildStats(ib);
    const inhPrev=STATS.map((_,i)=>Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,Math.ceil(Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,cur.active[i]+(ib.inherited[i]||0))*0.9)));
    if(m.step==='pick'){
      const q=(m.q||'').trim().toLowerCase();
      const items=(DB.i||[]).map((r,idx)=>({r,id:idx})).filter(({r})=>{
        if(r[1]===2)return false; // exclude consumables
        if(q&&!r[3].toLowerCase().includes(q))return false;
        return true;
      }).sort((a,b)=>((b.r[0]*100+b.r[4])-(a.r[0]*100+a.r[4]))).slice(0,50);
      root.innerHTML=`<div class="modal-bg" data-close-modal="1">
        <div class="modal-sheet">
          <div class="modal-h"><h3>Choose Target Item</h3><button class="btn sm" data-close-modal="1">Cancel</button></div>
          <div class="modal-body">
            <div class="search-box" style="margin-bottom:6px">
              <input id="m-reinc-q" class="m-input" type="search" value="${esc(m.q||'')}" placeholder="Search target item...">
            </div>
            <div class="dlist">
              ${items.map(({r,id})=>`<div class="drow" data-reinc-target="${id}">
                <div class="dr-top">
                  <div class="dr-l">${itemIcon(DB.cats[r[2]]||'','ev-ico')}<span class="dr-name">${esc(r[3])}</span></div>
                  <span class="${r[0]?'t-red':'t-mut'} mono">${r[0]?'C':'N'}R${r[4]||0}</span>
                </div>
                <div class="dr-sub"><span class="dr-meta">${esc(DB.cats[r[2]]||'')}${r[6]?' · '+esc(r[6]):''}</span></div>
              </div>`).join('')}
            </div>
          </div>
        </div>
      </div>`;
      const inp=$('#m-reinc-q');
      if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}
      return;
    }
    if(m.step==='props'){
      const target=DB.i[m.targetIdx];
      const keep=new Set(m.keepProps||[]);
      const innate=target[6]||'';
      const selectable=(ib.props||[]).filter(pn=>pn!==ib.innateProp);
      root.innerHTML=`<div class="modal-bg" data-close-modal="1">
        <div class="modal-sheet">
          <div class="modal-h"><h3>Select Properties to Keep</h3><button class="btn sm" data-close-modal="1">Cancel</button></div>
          <div class="modal-body">
            <div class="muted" style="margin-bottom:6px">Reincarnating into <b>${esc(target[3])}</b>${innate?` (Default: <span class="t-gold">${esc(innate)}</span>)`:''}. Pick non-default properties to carry over (max 7 + Default):</div>
            <div class="toggle-row" style="margin-bottom:10px">
              ${selectable.length?selectable.map(pn=>`<button class="tog ${keep.has(pn)?'on':''}" data-reinc-keep="${esc(pn)}">${keep.has(pn)?'✓ ':'○ '}${esc(pn)}</button>`).join(''):'<span class="muted">No custom properties to carry over.</span>'}
            </div>
            <button class="btn pri" style="width:100%" id="m-reinc-confirm-diff">Confirm Reincarnation (90% Carry-Over)</button>
          </div>
        </div>
      </div>`;
      return;
    }
    // Step 0: Same vs Different Item
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet">
        <div class="modal-h"><h3>Reincarnate ${esc(ib.name)}</h3><button class="btn sm" data-close-modal="1">Cancel</button></div>
        <div class="modal-body">
          <div class="muted" style="margin-bottom:6px">90% of current stats carry over evenly across all stats:</div>
          <div class="sgrid" style="margin-bottom:10px">
            ${STATS.map((sn,i)=>`<div class="sbox"><span class="k">${sn}</span><span class="v mono">${fmt(inhPrev[i])}</span></div>`).join('')}
          </div>
          <div class="row-acts">
            <button class="btn pri" style="flex:1" id="m-reinc-same">Same Item (Keep All Props)</button>
            <button class="btn cyan" style="flex:1" id="m-reinc-diff">Different Item...</button>
          </div>
        </div>
      </div>
    </div>`;
    return;
  }

  if(m.type==='loadChar'||m.type==='loadItem'){
    const isC=m.type==='loadChar';
    const arr=isC?S.charBuilds:S.itemBuilds;
    const cur=isC?getCharBuild():getItemBuild();
    const curId=cur.id;
    const k=isC?'c':'i';
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet full">
        <div class="modal-h"><h3>${isC?'Character':'Item'} Builds (${arr.length})</h3><button class="btn sm" data-close-modal="1">Done</button></div>
        <div class="modal-body">
          <div class="dlist">
            ${arr.map(x=>`<div class="drow ${x.id===curId?'open':''}" data-load-build="${x.id}" data-load-kind="${k}">
              <div class="dr-top">
                <span class="dr-name" data-bname="${x.id}">${esc(x.name)}${x.id===curId?' <span class="t-grn">(Selected)</span>':''}</span>
                ${arr.length>1?`<button class="btn sm danger" data-del-build="${x.id}" data-load-kind="${k}">Delete</button>`:''}
              </div>
              <div class="dr-sub no-ico"><span class="dr-meta">${isC?`${esc(x.unit)} · Lv ${x.maxLv?'9999':'1'} · ${x.ev.length} Ev`:`${esc(x.baseName)} · Reinc #${x.reinc} · ${(x.props||[]).length} Props`}</span></div>
            </div>`).join('')}
          </div>
        </div>
        <div class="modal-foot">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <span class="muted" style="font-size:11px;font-weight:700;text-transform:uppercase">Selected ${isC?'Character':'Item'} Build</span>
            <span class="muted mono" style="font-size:11px">${isC?esc(cur.unit):esc(cur.baseName)}</span>
          </div>
          <input type="text" id="m-build-rename" class="build-name-in" value="${esc(cur.name)}" placeholder="Build name..." aria-label="Selected build name">
          <div class="row-acts" style="margin-top:0">
            <button class="btn sm" style="flex:1" id="m-build-copy" data-load-kind="${k}">Copy</button>
            <button class="btn sm cyan" style="flex:1" id="m-build-new" data-load-kind="${k}">New</button>
            ${arr.length>1?`<button class="btn sm danger" data-del-build="${curId}" data-load-kind="${k}">Delete</button>`:''}
            <button class="btn sm pri" style="flex:1" data-close-modal="1">Done</button>
          </div>
        </div>
      </div>
    </div>`;
    return;
  }

  if(m.type==='backup'){
    root.innerHTML=`<div class="modal-bg" data-close-modal="1">
      <div class="modal-sheet">
        <div class="modal-h"><h3>Backup &amp; Restore Data</h3><button class="btn sm" data-close-modal="1">Close</button></div>
        <div class="modal-body">
          <div class="muted" style="margin-bottom:8px">Saved locally: <b>${S.charBuilds.length}</b> Character Build(s) · <b>${S.itemBuilds.length}</b> Item Build(s) · <b>${S.favs.length}</b> Fav Evilities · <b>${S.prFavs.length}</b> Fav Properties.</div>
          <div class="row-acts">
            <button class="btn pri" style="flex:1" id="m-export-json">Download JSON</button>
            <button class="btn cyan" style="flex:1" id="m-import-json">Upload JSON</button>
          </div>
        </div>
      </div>
    </div>`;
  }
}

// --- HELPER: Create Item Build from DB item row ---
function createItemBuildFromRow(r){
  const st=r[5]||[];
  const base=STATS.map((_,i)=>st[i]||0);
  const inn=r[6]||'';
  const props=inn?[inn]:[];
  const nb=makeDefaultItemBuild({
    name:r[3],
    baseName:r[3],
    dim:r[0],
    rank:r[4]||0,
    cat:DB.cats[r[2]]||'Item',
    base,
    mv:st[8]||0,
    jm:st[9]||0,
    crt:st[10]||0,
    rng:st[11]||0,
    ctr:st[12]||0,
    innateProp:inn||undefined,
    props
  });
  ensureItemInnateProp(nb);
  return nb;
}

// --- EVENTS ---
$('#tabs').addEventListener('click',e=>{
  const b=e.target.closest('.tab');if(!b)return;
  S.tab=b.dataset.tab;
  S.filterOpen=false;
  if(S.tab==='b')S.equipTarget=null;
  render(true,true);
});

$('#filter-btn').addEventListener('click',()=>{
  S.filterOpen=!S.filterOpen;
  renderFilterPop();
});

$('#filter-pop').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.id==='fp-close'){S.filterOpen=false;renderFilterPop();return;}
  if(t.id==='fp-ev-att'){S.evAttainable=!S.evAttainable;render(true);return;}
  if(t.id==='fp-reset'){
    if(S.tab==='e'){S.evFlt='all';S.evSort='id';S.evAttainable=true;}
    if(S.tab==='i'){S.itFlt='all';S.itSort='rank';}
    if(S.tab==='p'){S.prFlt='all';S.prSort='leg';}
    render(true);return;
  }
  if(t.dataset.evflt){S.evFlt=t.dataset.evflt;render(true);return;}
  if(t.dataset.evsort){S.evSort=t.dataset.evsort;render(true);return;}
  if(t.dataset.itflt){S.itFlt=t.dataset.itflt;render(true);return;}
  if(t.dataset.itsort){S.itSort=t.dataset.itsort;render(true);return;}
  if(t.dataset.prflt){S.prFlt=t.dataset.prflt;render(true);return;}
  if(t.dataset.prsort){S.prSort=t.dataset.prsort;render(true);return;}
});

const qIn=$('#q'),qClr=$('#q-clear');
let qTimer;
qIn.addEventListener('input',()=>{
  S.q=qIn.value;qClr.hidden=!S.q;
  clearTimeout(qTimer);
  qTimer=setTimeout(()=>render(true),90);
});
qClr.addEventListener('click',()=>{S.q='';qIn.value='';qClr.hidden=true;render(true);});

$('#ctx-bar').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.evcat!==undefined){S.evCat=+t.dataset.evcat;render(true);return;}
  if(t.dataset.itcat!==undefined){S.itCat=+t.dataset.itcat;render(true);return;}
  if(t.dataset.bsub){S.bSub=t.dataset.bsub;render(true);return;}
});

$('#main').addEventListener('scroll',()=>{
  const m=$('#main');
  if(m.scrollTop+m.clientHeight>=m.scrollHeight-450)appendMore();
},{passive:true});

$('#main').addEventListener('click',e=>{
  // Favorite star toggle (don't expand row)
  const favBtn=e.target.closest('[data-fav]');
  if(favBtn){
    e.stopPropagation();
    const nm=favBtn.dataset.fav;
    const idx=S.favs.indexOf(nm);
    if(idx>=0)S.favs.splice(idx,1);else S.favs.push(nm);
    saveState();render();return;
  }
  const prFavBtn=e.target.closest('[data-prfav]');
  if(prFavBtn){
    e.stopPropagation();
    const nm=prFavBtn.dataset.prfav;
    const idx=S.prFavs.indexOf(nm);
    if(idx>=0)S.prFavs.splice(idx,1);else S.prFavs.push(nm);
    saveState();render();return;
  }

  const t=e.target.closest('button,[data-ev-rm],[data-ib-rmprop],[data-ev-tog]');
  if(t){
    if(t.id==='back-build'){S.tab='b';S.bSub=(S.equipTarget&&S.equipTarget.type==='prop')?'i':'c';S.equipTarget=null;render(true,true);return;}

    // Equip / Unequip Evility to selected Char Build
    if(t.dataset.eqEv!==undefined){
      const r=DB.e[+t.dataset.eqEv];
      const cb=getCharBuild();
      const idx=cb.ev.findIndex(x=>x.name===r[0]);
      if(idx>=0){cb.ev.splice(idx,1);toast(`Unequipped ${r[0]}`);}
      else{cb.ev.push({name:r[0],cost:r[1],type:r[2],on:true,fx:r[6]||{}});toast(`Equipped ${r[0]} to ${cb.name}`);}
      saveState();render();return;
    }

    // Equip / Remove Property to selected Item Build
    if(t.dataset.eqProp!==undefined){
      const r=DB.p[+t.dataset.eqProp];
      const ib=getItemBuild();
      ib.props=ib.props||[];
      const idx=ib.props.indexOf(r[0]);
      const extraCnt=ib.props.filter(pn=>pn!==ib.innateProp).length;
      if(idx>=0){ib.props.splice(idx,1);toast(`Removed ${r[0]}`);}
      else if(extraCnt>=7){toast('Max 7 properties (+ Default) on item');}
      else{ib.props.push(r[0]);toast(`Equipped ${r[0]} to ${ib.name}`);}
      saveState();render();return;
    }

    // Equip raw item from Items tab directly to a Character Build slot
    if(t.dataset.equipRawItem!==undefined){
      const r=DB.i[+t.dataset.equipRawItem];
      const slot=+t.dataset.slot;
      const nb=createItemBuildFromRow(r);
      S.itemBuilds.unshift(nb);
      const cb=getCharBuild();
      cb.equipIds[slot]=nb.id;
      S.selSlot=slot;
      S.equipTarget=null;
      S.tab='b';S.bSub='c';
      saveState();render(true,true);toast(`Equipped ${nb.name} to ${SLOT_NAMES[slot]}`);return;
    }

    // Open item from Items tab in Item Build
    if(t.dataset.openItemBuild!==undefined){
      const r=DB.i[+t.dataset.openItemBuild];
      const nb=createItemBuildFromRow(r);
      S.itemBuilds.unshift(nb);
      S.selItemId=nb.id;
      S.equipTarget=null;
      S.tab='b';S.bSub='i';
      saveState();render(true,true);toast(`Loaded ${nb.name} in Item Build`);return;
    }

    // Character Build controls
    if(t.id==='cb-pick-unit'){S.modal={type:'unit',q:'',flt:'all'};renderModal();return;}
    if(t.id==='cb-pick-skill'){S.modal={type:'skill',q:'',flt:'all'};renderModal();return;}
    if(t.dataset.cbset){const cb=getCharBuild();cb[t.dataset.cbset]=t.dataset.val==='1';saveState();render();return;}
    if(t.dataset.viewtog){S[t.dataset.viewtog]=!S[t.dataset.viewtog];render();return;}
    if(t.id==='cb-clear-slot-sel'){S.selSlot=-1;render();return;}
    if(t.dataset.slot!==undefined){
      const sl=+t.dataset.slot;
      const cb=getCharBuild();
      if(!cb.equipIds[sl]){S.selSlot=sl;S.modal={type:'slot',slot:sl};renderModal();return;}
      S.selSlot=(S.selSlot===sl)?-1:sl;render();return;
    }
    if(t.dataset.changeSlot!==undefined){S.modal={type:'slot',slot:+t.dataset.changeSlot};renderModal();return;}
    if(t.dataset.editEq){S.selItemId=t.dataset.editEq;S.bSub='i';render(true);return;}
    if(t.dataset.unequipSlot!==undefined){
      const cb=getCharBuild();cb.equipIds[+t.dataset.unequipSlot]=null;S.selSlot=-1;saveState();render();return;
    }
    if(t.id==='cb-reorder-ev'){S.reorderEv=!S.reorderEv;render();return;}
    if(t.dataset.evMv!==undefined){
      const cb=getCharBuild(),i=+t.dataset.evMv,j=i+(+t.dataset.dir);
      if(j>=0&&j<cb.ev.length){[cb.ev[i],cb.ev[j]]=[cb.ev[j],cb.ev[i]];saveState();render();}
      return;
    }
    if(t.id==='cb-equip-ev'){S.reorderEv=false;S.equipTarget={type:'ev'};S.tab='e';render(true,true);return;}
    if(t.dataset.evRm!==undefined){const cb=getCharBuild();cb.ev.splice(+t.dataset.evRm,1);saveState();render();return;}
    if(t.dataset.evTog!==undefined){const cb=getCharBuild();const ev=cb.ev[+t.dataset.evTog];if(ev)ev.on=!ev.on;saveState();render();return;}

    if(t.id==='cb-edit-builds'){S.modal={type:'loadChar'};renderModal();return;}

    // Item Build controls
    if(t.dataset.ibset){const ib=getItemBuild();ib[t.dataset.ibset]=t.dataset.val==='1';saveState();render();return;}
    if(t.id==='ib-select-item'){S.reorderProp=false;S.tab='i';render(true,true);return;}
    if(t.id==='ib-reorder-prop'){S.reorderProp=!S.reorderProp;render();return;}
    if(t.dataset.propMv!==undefined){
      const ib=getItemBuild(),p=ib.props||[],i=+t.dataset.propMv,j=i+(+t.dataset.dir);
      if(j>=0&&j<p.length){[p[i],p[j]]=[p[j],p[i]];saveState();render();}
      return;
    }
    if(t.id==='ib-equip-prop'){S.reorderProp=false;S.equipTarget={type:'prop'};S.tab='p';render(true,true);return;}
    if(t.dataset.ibRmprop!==undefined){const ib=getItemBuild();ib.props.splice(+t.dataset.ibRmprop,1);saveState();render();return;}
    if(t.id==='ib-reinc'){loadData('i').then(()=>{S.modal={type:'reinc',step:'choose'};renderModal();});return;}
    if(t.id==='ib-edit-builds'){S.modal={type:'loadItem'};renderModal();return;}
    return;
  }

  // Row expand/collapse
  const row=e.target.closest('.drow[data-exp]');
  if(row){
    const k=row.dataset.exp;
    if(S.expanded.has(k))S.expanded.delete(k);else S.expanded.add(k);
    render();
  }
});

// Build inline rename (auto-saves) & dual innocent selector
$('#main').addEventListener('input',e=>{
  if(e.target.id==='cb-rename'){
    const cb=getCharBuild();
    cb.name=e.target.value||cb.unit;
    $('#tb-meta').textContent=cb.name;
    saveState();
  }else if(e.target.id==='ib-rename'){
    const ib=getItemBuild();
    ib.name=e.target.value||ib.baseName;
    $('#tb-meta').textContent=ib.name;
    saveState();
  }
});
$('#main').addEventListener('change',e=>{
  if(e.target.id==='ib-inn-type'){
    const ib=getItemBuild();ib.innType=e.target.value;saveState();render();
  }
});

// Modal events
$('#modal-root').addEventListener('input',e=>{
  if(e.target.id==='m-unit-q'&&S.modal){S.modal.q=e.target.value;renderModal();}
  if(e.target.id==='m-skill-q'&&S.modal){S.modal.q=e.target.value;renderModal();}
  if(e.target.id==='m-reinc-q'&&S.modal){S.modal.q=e.target.value;renderModal();}
  if(e.target.id==='m-build-rename'&&S.modal){
    const isC=S.modal.type==='loadChar';
    const cur=isC?getCharBuild():getItemBuild();
    cur.name=e.target.value||(isC?cur.unit:cur.baseName);
    saveState();
    const rowEl=$(`#modal-root [data-bname="${cur.id}"]`);
    if(rowEl)rowEl.innerHTML=`${esc(cur.name)} <span class="t-grn">(Selected)</span>`;
    const mainVal=$('#main .build-bar-name .val');
    if(mainVal)mainVal.textContent=cur.name;
  }
});
$('#modal-root').addEventListener('click',e=>{
  if(e.target.dataset.closeModal==='1'){S.modal=null;renderModal();return;}
  const t=e.target.closest('button,.drow');if(!t)return;

  if(t.dataset.muFlt){S.modal.flt=t.dataset.muFlt;renderModal();return;}
  if(t.dataset.msFlt){S.modal.flt=t.dataset.msFlt;renderModal();return;}
  if(t.dataset.pickSkill){
    const cb=getCharBuild();
    cb.skill=t.dataset.pickSkill;
    S.modal=null;saveState();renderModal();render();return;
  }
  if(t.dataset.pickUnit){
    const cb=getCharBuild();
    cb.unit=t.dataset.pickUnit;
    if(cb.name.startsWith('Male Warrior')||DB.u.some(u=>u[0]===cb.name))cb.name=t.dataset.pickUnit;
    applyUnitDefaultEvilities(cb,true);
    S.modal=null;saveState();renderModal();render();return;
  }
  if(t.dataset.jumpItems!==undefined){
    S.equipTarget={type:'item',slot:+t.dataset.jumpItems};
    S.modal=null;S.tab='i';S.page=1;renderModal();render(true,true);return;
  }
  if(t.dataset.pickSlotItem){
    const cb=getCharBuild();
    const sl=+t.dataset.slot;
    cb.equipIds[sl]=t.dataset.pickSlotItem;
    S.selSlot=sl;S.modal=null;saveState();renderModal();render();return;
  }
  if(t.id==='m-reinc-same'){
    const ib=getItemBuild();
    const cur=calcItemBuildStats(ib);
    ib.inherited=STATS.map((_,i)=>Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,Math.ceil(Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,cur.active[i]+(ib.inherited[i]||0))*0.9)));
    ib.reinc=(ib.reinc||0)+1;
    S.modal=null;saveState();renderModal();render();toast(`Reincarnated #${ib.reinc} (90% carried over)`);return;
  }
  if(t.id==='m-reinc-diff'){S.modal.step='pick';S.modal.q='';renderModal();return;}
  if(t.dataset.reincTarget!==undefined){
    const ib=getItemBuild();
    S.modal.targetIdx=+t.dataset.reincTarget;
    S.modal.step='props';
    S.modal.keepProps=(ib.props||[]).filter(pn=>pn!==ib.innateProp).slice(0,7);
    renderModal();return;
  }
  if(t.dataset.reincKeep){
    const pn=t.dataset.reincKeep;
    const arr=S.modal.keepProps||[];
    const idx=arr.indexOf(pn);
    if(idx>=0)arr.splice(idx,1);else if(arr.length<7)arr.push(pn);
    S.modal.keepProps=arr;renderModal();return;
  }
  if(t.id==='m-reinc-confirm-diff'){
    const ib=getItemBuild();
    const cur=calcItemBuildStats(ib);
    const target=DB.i[S.modal.targetIdx];
    const st=target[5]||[];
    ib.inherited=STATS.map((_,i)=>Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,Math.ceil(Math.min(i<2?CAP_ITEM_HPSP:CAP_ITEM_STAT,cur.active[i]+(ib.inherited[i]||0))*0.9)));
    ib.baseName=target[3];
    ib.dim=target[0];ib.rank=target[4]||0;ib.cat=DB.cats[target[2]]||'Item';
    ib.base=STATS.map((_,i)=>st[i]||0);
    ib.mv=st[8]||0;ib.jm=st[9]||0;ib.crt=st[10]||0;ib.rng=st[11]||0;ib.ctr=st[12]||0;
    ib.innateProp=undefined;
    ib.props=(S.modal.keepProps||[]).slice(0,7);
    ensureItemInnateProp(ib);
    ib.props=ib.props.slice(0,ib.innateProp?8:7);
    ib.reinc=(ib.reinc||0)+1;
    S.modal=null;saveState();renderModal();render();toast(`Reincarnated into ${target[3]} (#${ib.reinc})`);return;
  }
  if(t.dataset.delBuild){
    e.stopPropagation();
    const id=t.dataset.delBuild,isC=t.dataset.loadKind==='c';
    if(isC&&S.charBuilds.length>1){
      S.charBuilds=S.charBuilds.filter(x=>x.id!==id);
      if(S.selCharId===id)S.selCharId=S.charBuilds[0].id;
    }else if(!isC&&S.itemBuilds.length>1){
      S.itemBuilds=S.itemBuilds.filter(x=>x.id!==id);
      if(S.selItemId===id)S.selItemId=S.itemBuilds[0].id;
    }
    saveState();renderModal();render();return;
  }
  if(t.id==='m-export-json'){
    const payload={
      version:3,
      exportedAt:new Date().toISOString(),
      favs:S.favs,
      prFavs:S.prFavs,
      charBuilds:S.charBuilds,
      selCharId:S.selCharId,
      itemBuilds:S.itemBuilds,
      selItemId:S.selItemId
    };
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=`disgaea7-wiki-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Downloaded backup JSON');return;
  }
  if(t.id==='m-import-json'){
    const inp=$('#import-file');
    if(inp){inp.value='';inp.click();}
    return;
  }
  if(t.id==='m-build-copy'){
    const isC=t.dataset.loadKind==='c';
    if(isC){
      const cur=getCharBuild();
      const nb=JSON.parse(JSON.stringify(cur));
      nb.id='ch_'+uid();nb.name=cur.name+' Copy';
      S.charBuilds.unshift(nb);S.selCharId=nb.id;S.reorderEv=false;
      saveState();renderModal();render(true);toast(`Copied "${cur.name}"`);
    }else{
      const cur=getItemBuild();
      const nb=JSON.parse(JSON.stringify(cur));
      nb.id='it_'+uid();nb.name=cur.name+' Copy';
      S.itemBuilds.unshift(nb);S.selItemId=nb.id;
      saveState();renderModal();render(true);toast(`Copied "${cur.name}"`);
    }
    return;
  }
  if(t.id==='m-build-new'){
    const isC=t.dataset.loadKind==='c';
    if(isC){
      const nb=makeDefaultCharBuild({name:'Male Warrior #'+(S.charBuilds.length+1)});
      applyUnitDefaultEvilities(nb,true);
      S.charBuilds.unshift(nb);S.selCharId=nb.id;S.selSlot=-1;S.reorderEv=false;
      saveState();renderModal();render(true);toast('Created new Character Build');
    }else{
      const nb=makeDefaultItemBuild({name:'Trapezohedron #'+(S.itemBuilds.length+1)});
      S.itemBuilds.unshift(nb);S.selItemId=nb.id;
      saveState();renderModal();render(true);toast('Created new Item Build');
    }
    return;
  }
  if(t.dataset.loadBuild){
    const id=t.dataset.loadBuild,isC=t.dataset.loadKind==='c';
    if(isC){S.selCharId=id;S.selSlot=-1;}else{S.selItemId=id;}
    saveState();renderModal();render(true);return;
  }
});

$('#backup-btn').addEventListener('click',()=>{S.modal={type:'backup'};renderModal();});
$('#import-file').addEventListener('change',e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(String(reader.result||''));
      if(!data||typeof data!=='object'||(!Array.isArray(data.charBuilds)&&!Array.isArray(data.itemBuilds)&&!Array.isArray(data.favs)&&!Array.isArray(data.prFavs))){
        toast('Invalid backup JSON file');return;
      }
      if(Array.isArray(data.favs))S.favs=data.favs;
      if(Array.isArray(data.prFavs))S.prFavs=data.prFavs;
      if(Array.isArray(data.charBuilds)&&data.charBuilds.length){
        S.charBuilds=data.charBuilds;
        S.selCharId=(data.selCharId&&S.charBuilds.some(c=>c.id===data.selCharId))?data.selCharId:S.charBuilds[0].id;
      }
      if(Array.isArray(data.itemBuilds)&&data.itemBuilds.length){
        S.itemBuilds=data.itemBuilds;
        syncSavedItemBuilds();
        S.selItemId=(data.selItemId&&S.itemBuilds.some(x=>x.id===data.selItemId))?data.selItemId:S.itemBuilds[0].id;
      }
      S.selSlot=-1;S.modal=null;
      saveState();renderModal();render(true);
      toast(`Imported ${S.charBuilds.length} char, ${S.itemBuilds.length} item builds`);
    }catch{
      toast('Could not parse JSON file');
    }
  };
  reader.readAsText(file);
});

// Service Worker (auto-reload once when a new version activates)
if('serviceWorker' in navigator){
  let swRefreshed=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!swRefreshed){swRefreshed=true;location.reload();}
  });
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}

render(true,true);
})();
