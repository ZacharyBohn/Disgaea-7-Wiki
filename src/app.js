(()=>{'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>{
  if(n>=1e12)return (n/1e12).toFixed(2)+'T';
  if(n>=1e9)return (n/1e9).toFixed(2)+'B';
  if(n>=1e6)return (n/1e6).toFixed(2)+'M';
  return Math.round(n).toLocaleString('en-US');
};
const fmtFull=n=>Math.round(n).toLocaleString('en-US');
const STATS=['HP','SP','ATK','DEF','INT','RES','HIT','SPD'];
const EV_TYPES=['Generic','Unique','G-Unique','Enemy'];
const PR_TIERS=['Common','Rare','Legendary','Unique'];
const PER_PAGE=40;

// 16 HD Disgaea 7 Evility Category Icons (4x4 WebP sprite sheet: icons.webp)
const EV_CATS=[
  [0,'All'],[1,'Attack'],[2,'Defense'],[3,'Stats'],
  [4,'Evasion'],[5,'Critical'],[6,'HP'],[7,'SP'],
  [8,'Accuracy'],[9,'Recovery'],[10,'Support'],[11,'Movement'],
  [12,'Ailment'],[13,'Items'],[14,'Loot/EXP'],[15,'Special']
];
function evIconSvg(catId,cls=''){
  const id=(catId>=0&&catId<=15)?catId:15;
  const x=((id%4)*33.3333).toFixed(4);
  const y=(Math.floor(id/4)*33.3333).toFixed(4);
  return `<i class="d7i ${cls}" style="background-position:${x}% ${y}%" aria-hidden="true"></i>`;
}

// 16 HD Disgaea 7 Item Category Icons (4x4 WebP sprite sheet: item_icons.webp)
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
  return 16; // Food / Consumables / Bribes / Hands / Special
}
function itemIcon(idOrCat,cls=''){
  const id=typeof idOrCat==='number'?idOrCat:itemCatId(idOrCat);
  if(id===-1)return evIconSvg(0,cls);
  if(id>=16)return evIconSvg(13,cls); // Prinny Items icon for Consumables/Special
  const x=((id%4)*33.3333).toFixed(4);
  const y=(Math.floor(id/4)*33.3333).toFixed(4);
  return `<i class="d7i d7it ${cls}" style="background-position:${x}% ${y}%" aria-hidden="true"></i>`;
}

// Target presets (including Rakshasa Baal!)
const TARGETS=[
  {id:'rak20',name:'Rakshasa Baal (20★)',def:99999999,defPow:100,res:50,wRes:25,dmgTaken:0,debuff:50,note:'D7 Complete Superboss · Applies -50% stat debuff on entry'},
  {id:'rak0', name:'Rakshasa Baal (0★)', def:65000000,defPow:50, res:25,wRes:0, dmgTaken:0,debuff:50,note:'D7 Complete Superboss (0★)'},
  {id:'car20',name:'Carnage Baal (20★)', def:99999999,defPow:50, res:25,wRes:0, dmgTaken:0,debuff:50,note:'Carnage Baal 4 · S.O. Force II (-50% debuff)'},
  {id:'car0', name:'Carnage Baal (0★)',  def:35000000,defPow:0,  res:0, wRes:0, dmgTaken:0,debuff:50,note:'Carnage Baal Stage 1-4 (0★)'},
  {id:'cust', name:'Custom Target',      def:50000000,defPow:0,  res:0, wRes:0, dmgTaken:0,debuff:0, note:'Customize DEF, Res & Debuffs below'}
];

// Exact Disgaea 7 Post-Update Kill Bonus formula (caps at 1,000 at 999,999,999 total kill level)
const KB_MAX=1000,KB_LV_MAX=999999999;
const KB_EXP=Math.log(KB_MAX)/Math.log(KB_LV_MAX);
function calcKillBonus(totalKillLv){
  if(totalKillLv<=0)return 0;
  return Math.min(KB_MAX,Math.floor(Math.pow(Math.min(KB_LV_MAX,totalKillLv),KB_EXP)));
}

// Exact Disgaea 7 piecewise Genius Reincarnation Bonus Points (Delpolo)
function calcGeniusPoints(storedLv){
  if(storedLv<=0)return 11;
  let pts=12; // at 1 stored level
  const segs=[
    [30,30],[60,30],[100,40],[300,50],[1600,100],[3400,200],[6100,300],
    [6500,400],[37000,500],[86000,1000],[186000,2000],[276900,900],
    [356900,800],[496900,700],[736900,600],[936900,500],[1096900,400],
    [1256900,200],[1336900,100],[1576900,75],[1896000,50],[1e9,25]
  ];
  let prev=0;
  for(const [end,step] of segs){
    if(storedLv<prev)break;
    const hi=Math.min(storedLv,end);
    if(hi>prev){
      if(end<=100){
        if(storedLv>=end)pts+=1;
      }else{
        pts+=Math.floor((hi-prev)/step);
      }
    }
    prev=end;
  }
  return pts;
}

const DB={e:null,i:null,cats:[],p:null,u:null};
async function loadData(key){
  if(DB[key])return DB[key];
  const r=await fetch('d/'+key+'.json');
  const d=await r.json();
  if(key==='i'){DB.cats=d.c;DB.i=d.i;}else{DB[key]=d;}
  return DB[key];
}

// App State
const S={
  tab:'codex',
  sub:'e', // e, i, p, u, f
  q:'',
  filterOpen:false,
  flt:'all',
  evCat:0, // 0=All, 1..15=Disgaea 7 icon categories
  itCat:-1, // -1=All, 0..16=Disgaea 7 item categories
  page:1,
  expanded:new Set(),

  // Build Lab state
  b:{
    unit:'Fuji',
    baseLvUp:10000000,
    extracts:10000000,
    seal:30000000,
    apt:300,
    mastery:100,
    epicCount:4,
    skillMod:160,
    targetId:'rak20',
    customDef:50000000,
    customRes:0,
    spellBuff:200,
    fromBehind:true,
    isCrit:true,
    equip:[
      {slot:'Weapon',name:'Neo Baal Sword',atk:3500000,props:['Assassinate','Swing About','Sturdy Sword','Sword Attacker','Together','All-Out Hit','Aim for the Middle']},
      {slot:'Acc 1',name:"Baal's Body",atk:2200000,props:['Twinkle','Swing About','Sword Attacker','Sturdy Sword','All-Out Hit','Aim for the Middle']},
      {slot:'Acc 2',name:"Baal's Body",atk:2200000,props:['Twinkle','Swing About','Sword Attacker','Sturdy Sword','All-Out Hit']},
      {slot:'Acc 3',name:"Baal's Body",atk:2200000,props:['Twinkle','Sword Attacker','Sturdy Sword','Like a Willow']}
    ],
    ev:[
      {name:'Two-Part Plan',cost:1,type:1,on:true,fx:{eh:1}},
      {name:'Unstable Power',cost:1,type:0,on:true,fx:{st:50}},
      {name:'Taste of Victory',cost:1,type:0,on:true,fx:{st:100}},
      {name:'Infinite Reincarnation',cost:3,type:0,on:true,fx:{st:50}},
      {name:'Mana Scarcity',cost:4,type:0,on:true,fx:{ap:50}},
      {name:'Vital Strike',cost:3,type:0,on:true,fx:{cd:50}},
      {name:'Angelic Immunity',cost:2,type:0,on:true,fx:{di:100}}
    ],
    selSlot:-1
  },

  // Char Sim state
  c:{
    unit:'Fuji',
    reinc:0,
    storedLv:0,
    allSub:true,
    overlord:true,
    extraGrowth:0,
    mode:'stage', // stage | juice
    extracts:10000000,
    seal:30000000,
    focus:'ATK'
  },

  // Item Sim state
  it:{
    name:'Neo Baal Sword',
    dim:1,
    rank:40,
    base:[0,0,99999,0,0,0,0,0],
    lv:500,
    rarity:100,
    killsX:1000,
    starsY:20,
    superIW:true,
    totalKillLv:0,
    bossPts:12,
    innocents:8, // 8x 50k
    enhanced:true,
    reincCount:0,
    inherited:[0,0,0,0,0,0,0,0],
    lpMode:'single', // single (50%) | all (17%)
    focusIdx:2, // ATK
    prevStat:null
  }
};

// Persist lightweight state
try{
  const saved=JSON.parse(localStorage.getItem('d7w_v2')||'null');
  if(saved){
    if(saved.b)Object.assign(S.b,saved.b);
    if(saved.c)Object.assign(S.c,saved.c);
    if(saved.it)Object.assign(S.it,saved.it);
  }
}catch{}
function saveState(){
  try{localStorage.setItem('d7w_v2',JSON.stringify({b:S.b,c:S.c,it:S.it}));}catch{}
}

let toastTimer;
function toast(msg){
  const el=$('#toast');
  el.textContent=msg;el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),1800);
}

// --- CHAR SIM MATH ---
function getUnit(name){
  if(!DB.u)return ['Fuji','Wayward Warrior',[36,34,21,17,10,13,17,19],[110,100,120,105,80,85,105,110]];
  return DB.u.find(u=>u[0]===name)||DB.u[0];
}
function calcCharSim(){
  const u=getUnit(S.c.unit);
  const baseArr=u[2];
  const subBonus=S.c.allSub?1000:0;
  const geniusPts=S.c.reinc>0?calcGeniusPoints(S.c.storedLv):10;
  const yellowBonus=S.c.reinc>0?40:0;
  const totalPts=geniusPts;
  // Distribute bonus points: prioritize HP/SP + focus stat, then spread
  const alloc=new Array(8).fill(0);
  let rem=totalPts;
  const focusIdx=Math.max(0,STATS.indexOf(S.c.focus));
  const order=[focusIdx,0,1,2,3,4,5,6,7].filter((v,i,a)=>a.indexOf(v)===i);
  for(const idx of order){
    const room=Math.max(0,1500-(baseArr[idx]+yellowBonus+subBonus));
    const give=Math.min(rem,room);
    alloc[idx]=give;rem-=give;
  }
  const perLv=S.c.mode==='juice'?0.40:0.45;
  const growthMult=1+(S.c.overlord?1.0:0)+(S.c.extraGrowth/100);
  const lvUp=baseArr.map((b,idx)=>{
    const effBase=Math.min(1500,b+yellowBonus+alloc[idx])+subBonus;
    const v=Math.floor(effBase*(1+9998*perLv*growthMult));
    return idx<2?v:Math.min(10000000,v);
  });
  const aptBonus=(S.c.allSub?135:0)+Math.min(30,S.c.reinc*5);
  const maxApt=Math.min(300,(u[3][focusIdx]||100)+aptBonus);
  // Estimate reincarnations left to cap focus stat at 10M
  let left=0;
  if(lvUp[focusIdx]<10000000){
    const needBase=Math.ceil(10000000/(1+9998*perLv*growthMult))-subBonus-baseArr[focusIdx]-yellowBonus;
    if(needBase>0){
      let testLv=S.c.storedLv;
      while(calcGeniusPoints(testLv)<needBase && left<200){
        testLv+=9999;left++;
      }
    }
  }
  return {u,lvUp,geniusPts,subBonus,maxApt,left,focusIdx};
}

// --- ITEM SIM MATH ---
function estEnemyLv(dim,rank,itemLv,stars,superIW){
  if(dim===1){
    const base=Math.min(9999,Math.floor((rank*120+itemLv*8)*(1+stars*0.35)*(superIW?1.6:1)));
    return Math.min(9999,Math.max(100,base));
  }
  const base=Math.floor((rank*15+itemLv*2)*(1+stars*0.25)*(superIW?1.5:1));
  return Math.min(9999,Math.max(1,base));
}
function calcItemStats(it){
  const kb=calcKillBonus(it.totalKillLv);
  const rarityMult=1+(it.rarity/100);
  const lvKbMult=1+((it.lv+kb)/100);
  const innFlat=it.innocents*50000;
  const enhMult=it.enhanced?1.15:1.0;
  const out=it.base.map((b,idx)=>{
    const enhBase=b>0?Math.floor(b*enhMult+(it.enhanced?it.innocents*180:0)):(idx===it.focusIdx&&it.enhanced?it.innocents*180:0);
    const bossAdd=Math.floor((enhBase/630)*it.bossPts)+(idx===it.focusIdx?(it.innocents*(idx<2?2:1)*it.bossPts):0);
    const active=Math.floor((enhBase+bossAdd)*rarityMult*lvKbMult);
    const flat=(idx===it.focusIdx)?innFlat:0;
    return {active,inherited:it.inherited[idx]||0,flat,total:active+(it.inherited[idx]||0)+flat};
  });
  const effRank=it.dim===1?(it.rank+100):it.rank;
  const itemPts=Math.floor((effRank*effRank/2)*(1+it.rarity/10)*(1+it.lv/50)*2);
  return {kb,rarityMult,lvKbMult,totalMult:rarityMult*lvKbMult,out,itemPts};
}

// --- BUILD LAB DAMAGE MATH ---
function calcBuild(){
  const b=S.b;
  const tgt=TARGETS.find(t=>t.id===b.targetId)||TARGETS[0];
  let stPct=0,apPct=0,dmPct=0,crPct=25,cdPct=0,extraHits=0,aptAdd=0,debuffRed=0;
  const activeFx=[];

  // Sum equipped evilities
  let uSlots=0,cSlots=0;
  for(const e of b.ev){
    if(e.type===1||e.type===2)uSlots++;else cSlots+=e.cost;
    if(!e.on)continue;
    const fx=e.fx||{};
    if(fx.st)stPct+=fx.st;
    if(fx.ap)apPct+=fx.ap;
    if(fx.dm)dmPct+=fx.dm;
    if(fx.cr)crPct+=fx.cr;
    if(fx.cd)cdPct+=fx.cd;
    if(fx.eh){extraHits+=fx.eh;activeFx.push(e.name+' (+'+fx.eh+' hit)');}
    if(fx.di)debuffRed=Math.max(debuffRed,fx.di);
  }
  // Sum item properties across 4 slots
  let swingCount=0;
  for(const eq of b.equip){
    for(const pn of eq.props){
      const pl=pn.toLowerCase();
      if(pl==='swing about'){swingCount=Math.min(3,swingCount+1);}
      else if(pl==='watermelon splitter'){dmPct+=20;activeFx.push('Watermelon (-20% Acc)');}
      else if(pl==='assassinate'){dmPct+=20;}
      else if(pl==='diggy dig'&&b.fromBehind){dmPct+=20;}
      else if(pl==='sturdy'){dmPct+=10;}
      else if(pl.startsWith('sturdy ')){dmPct+=15;}
      else if(pl==='attacker'){apPct+=10;}
      else if(pl.endsWith(' attacker')){apPct+=15;}
      else if(pl==='hakkeyoi!'){apPct+=5;}
      else if(pl==='all-out hit'){cdPct+=15;}
      else if(pl==='aim for the middle'){crPct+=5;}
      else if(pl==='drying indoors'){aptAdd+=10;}
      else if(pl==='clock up'){activeFx.push('Warp Move');}
      else if(pl==='together'){activeFx.push('100% Team Atk');}
      else if(pl==='like a willow'){activeFx.push('Evasion +15%');}
    }
  }
  if(swingCount>0){extraHits+=swingCount;activeFx.unshift('Swing About (+'+swingCount+' hits)');}

  const effApt=Math.min(300,b.apt+aptAdd);
  const eqMult=(effApt+(b.mastery*2)+Math.max(0,(b.epicCount-1)*5))/100;
  const rawEqAtk=b.equip.reduce((a,x)=>a+(x.atk||0),0);
  const eqAtk=Math.floor(rawEqAtk*eqMult);
  const finalBase=b.baseLvUp+b.extracts+b.seal+eqAtk;

  const tgtDebuff=b.targetId==='cust'?0:tgt.debuff;
  const netDebuff=Math.max(0,Math.round(tgtDebuff*(1-debuffRed/100)));
  const spellBuff=Math.min(200,b.spellBuff);
  const statMult=Math.max(0.5,1+(stPct+spellBuff-netDebuff)/100);
  const uncappedAtk=Math.floor(finalBase*statMult);
  const dispAtk=Math.min(99999999,uncappedAtk);

  const apCapped=Math.min(2000,apPct);
  const tgtDef=b.targetId==='cust'?b.customDef:tgt.def;
  const tgtRes=b.targetId==='cust'?b.customRes:tgt.res;
  const defTerm=0.5*tgtDef*(1+(tgt.defPow||0)/100);
  const rawDmg=Math.max(0,dispAtk*(b.skillMod/100)*(1+apCapped/100)-defTerm);

  const critMult=b.isCrit?1.5*(1+Math.min(200,cdPct)/100):1.0;
  const resMult=Math.max(0.1,1-(tgtRes+(tgt.wRes||0))/100);
  const dmgBracketRaw=(1+dmPct/100)*resMult*critMult;
  const dmgBracket=Math.min(21.0,dmgBracketRaw);
  const perHit=Math.floor(rawDmg*dmgBracket*(1+(tgt.dmgTaken||0)/100));
  const totalHits=1+extraHits;
  const totalDmg=perHit*totalHits;

  // Diagnostics
  const diags=[];
  if(uncappedAtk>105000000)diags.push(`ATK over-capped by +${fmt(uncappedAtk-99999999)} — swap Stat% for Attack Power% or Damage%.`);
  if(aptAdd>0&&b.apt>=300)diags.push('Drying Indoors (+10% Apt) is wasted: unit is already at 300% Aptitude cap.');
  if(apPct>2000)diags.push(`Attack Power over-capped (+${apPct}% / +2,000%).`);
  if(dmgBracketRaw>21)diags.push('Damage Dealt × Crit × Res bracket hit the +2,000% (21×) cap.');
  if(netDebuff>0)diags.push(`Target debuffing stats by -${netDebuff}% (equip Angelic Immunity to negate).`);

  return {tgt,uSlots,cSlots,eqMult,eqAtk,finalBase,dispAtk,uncappedAtk,stPct,spellBuff,netDebuff,apPct,apCapped,dmPct,crPct:Math.min(100,crPct),cdPct,critMult,dmgBracket,perHit,totalHits,totalDmg,activeFx,diags};
}

// --- RENDERING (preserves all horizontal & vertical scroll positions!) ---
async function render(resetMain=false,resetStrip=false){
  const main=$('#main');
  const ctx=$('#ctx-bar');
  const title=$('#page-title');
  const meta=$('#tb-meta');
  const qEl=$('#q');

  // Capture all scroll positions before DOM update
  const prevMainY=main.scrollTop;
  const savedX={};
  for(const sel of ['.ico-strip','.chip-row','.subtabs','.act-row']){
    const el=ctx.querySelector(sel);
    if(el)savedX[sel]=el.scrollLeft;
  }

  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===S.tab));
  $('#filter-btn').classList.toggle('active',S.filterOpen);

  if(S.tab==='codex'){
    title.textContent='Disgaea 7 Codex';
    qEl.placeholder='Search evilities, items, properties, units...';
    renderCodexDock(ctx);
    await renderCodex(main,meta);
  }else if(S.tab==='build'){
    title.textContent='Build Lab · '+S.b.unit;
    qEl.placeholder='Search to add evility or item to build...';
    renderBuildDock(ctx);
    renderBuild(main,meta);
  }else if(S.tab==='char'){
    title.textContent='Char Sim · '+S.c.unit;
    qEl.placeholder='Search unit to simulate...';
    await loadData('u');
    renderCharDock(ctx);
    renderChar(main,meta);
  }else if(S.tab==='item'){
    title.textContent='Item Sim · '+S.it.name;
    qEl.placeholder='Search item to load into Item Sim...';
    await loadData('i');
    renderItemDock(ctx);
    renderItem(main,meta);
  }

  // Restore all horizontal scroll positions (except ico-strip when switching sub-tabs)
  for(const [sel,x] of Object.entries(savedX)){
    if(resetStrip && sel==='.ico-strip')continue;
    const el=ctx.querySelector(sel);
    if(el)el.scrollLeft=x;
  }
  main.scrollTop=resetMain?0:prevMainY;
}

// --- CODEX ---
function renderPager(total){
  const pages=Math.max(1,Math.ceil(total/PER_PAGE));
  if(S.page>pages)S.page=pages;
  if(pages<=1)return '';
  return `<div class="pager">
    <div class="pg-btns">
      <button class="pg-btn" data-pg="1" ${S.page<=1?'disabled':''} aria-label="First page">«</button>
      <button class="pg-btn" data-pg="${S.page-1}" ${S.page<=1?'disabled':''}>‹ Prev</button>
    </div>
    <span class="pg-info mono">Page ${S.page} / ${pages}</span>
    <div class="pg-btns">
      <button class="pg-btn" data-pg="${S.page+1}" ${S.page>=pages?'disabled':''}>Next ›</button>
      <button class="pg-btn" data-pg="${pages}" ${S.page>=pages?'disabled':''} aria-label="Last page">»</button>
    </div>
  </div>`;
}

function renderCodexDock(ctx){
  const flts={
    e:[['all','All Types'],['u','Unique'],['c3','Cost ≤3'],['ap','ATK Pow'],['dm','DMG %'],['st','Stats %']],
    i:[['all','All'],['car','Carnage'],['nor','Normal'],['r40','R40'],['w','Weapon'],['a','Accessory']],
    p:[['all','All'],['gold','Gold / Rare'],['com','Common'],['uniq','Unique']],
    u:[['all','All'],['hm','Hell Mode'],['jm','Jumbility']],
    f:[]
  }[S.sub]||[];
  let h='';
  if(S.filterOpen && flts.length){
    h+='<div class="chip-row">'+flts.map(([k,l])=>`<button class="chip ${S.flt===k?'active':''}" data-flt="${k}">${l}</button>`).join('')+'</div>';
  }
  if(S.sub==='e'){
    h+='<div class="ico-strip">'+EV_CATS.map(([id,lbl])=>`<button class="ic-btn ${S.evCat===id?'active':''}" data-ecat="${id}" title="${lbl}">${evIconSvg(id)}${S.evCat===id?`<span>${lbl}</span>`:''}</button>`).join('')+'</div>';
  }else if(S.sub==='i'){
    h+='<div class="ico-strip">'+IT_CATS.map(([id,lbl])=>`<button class="ic-btn ${S.itCat===id?'active':''}" data-icat="${id}" title="${lbl}">${itemIcon(id)}${S.itCat===id?`<span>${lbl}</span>`:''}</button>`).join('')+'</div>';
  }
  const subs=[['e','Evilities'],['i','Items'],['p','Properties'],['u','Units'],['f','Formulas']];
  h+='<div class="subtabs">'+subs.map(([k,l])=>`<button class="stab ${S.sub===k?'active':''}" data-sub="${k}">${l}</button>`).join('')+'</div>';
  ctx.innerHTML=h;
}

async function renderCodex(main,meta){
  const q=S.q.trim().toLowerCase();
  if(S.sub==='f'){
    meta.textContent='Mechanics & Formulas';
    main.innerHTML=`
      <div class="card"><div class="card-t">Character Max Stats (10M + 10M + 30M + Gear)</div>
        <div class="desc mono">FinalBase = LevelUp(10M) + Extracts(10M) + Seal(30M) + Equip</div>
        <div class="desc">• Subclass Mastery: +1,000 Base Stats &amp; +135% Aptitudes.<br>• Level-Up: 40–50% of Effective Base in-stage (Juice Bar always 40%).<br>• Max Equip Multiplier: 300% Apt + 200% Mastery + 15% (4× Epic) = <b>515%</b>.<br>• Displayed Stat Cap: <b>99,999,999</b>.</div>
      </div>
      <div class="card"><div class="card-t">Damage Formula &amp; Bracket Caps</div>
        <div class="desc mono">DispStat = min(99.9M, Base × (1 + Stat% + Buff(≤200%) - Debuff(≤50%)))<br>Raw = DispATK × Skill% × (1 + AtkPow(≤2000%)) - 0.5×DEF×(1+DefPow)<br>Final = Raw × min(21, (1+Dmg%) × (1-Res%) × Crit) × (1+DmgTaken)</div>
        <div class="note"><b>Key Tip:</b> ATK (stat), Attack Power (%), and Damage Dealt (%) are three separate multiplicative brackets! Balance all three.</div>
      </div>
      <div class="card"><div class="card-t">Item World &amp; Reincarnation Math (Post-Update)</div>
        <div class="desc mono">KillBonus = floor(TotalKillLv ^ (log(1000)/log(999,999,999)))<br>Mult = (1 + Rarity/100) × (1 + (ItemLv + KillBonus)/100)</div>
        <div class="desc">• Lv.500 + KB <b>1,000</b> (999.9M Total Kill Lv) + Epic 100 = <b>32×</b>.<br>• Supercharged IW enemies with true Lv &gt; 1M grant extra Kill Lv credit.<br>• Boss Double-Kills (12 pts): (Base/630)×Weight + Innocents.<br>• Reincarnation LP cap increased up to <b>90%</b> single-stat (or 50% base / 17% all).<br>• Always farm <b>Kill Bonus → Dupe → Properties → Final Stats</b>.</div>
      </div>
      <div class="card"><div class="card-t">Item Points Formula</div>
        <div class="desc mono">Pts = (Rank² / 2) × (1 + Rarity/10) × (1 + Lv/50) × (2 if Explored)</div>
        <div class="desc">Carnage items use <b>Rank + 100</b> (so Carnage R40 = 140). Dual-stat innocents are worth 10× single-stat innocents.</div>
      </div>`;
    return;
  }

  await loadData(S.sub);
  let rows=[],total=0;
  if(S.sub==='e'){
    rows=DB.e.filter(r=>{
      if(S.evCat>0 && r[7]!==S.evCat)return false;
      if(S.flt==='u' && r[2]!==1 && r[2]!==2)return false;
      if(S.flt==='c3' && (r[1]>3||r[2]===1||r[2]===2))return false;
      if(S.flt==='ap' && !(r[6]&&r[6].ap))return false;
      if(S.flt==='dm' && !(r[6]&&r[6].dm))return false;
      if(S.flt==='st' && !(r[6]&&r[6].st))return false;
      if(q && !(r[0].toLowerCase().includes(q)||r[3].toLowerCase().includes(q)||r[4].toLowerCase().includes(q)||(r[5]&&r[5].toLowerCase().includes(q))))return false;
      return true;
    });
    total=rows.length;
    const catName=EV_CATS[S.evCat]?EV_CATS[S.evCat][1]:'All';
    meta.textContent=`${total} ${S.evCat?catName:'Evilities'}`;
    const pages=Math.max(1,Math.ceil(total/PER_PAGE));
    if(S.page>pages)S.page=pages;
    const start=(S.page-1)*PER_PAGE;
    const slice=rows.slice(start,start+PER_PAGE);
    main.innerHTML='<div class="dlist cols2">'+slice.map((r,idx)=>{
      const id='e_'+(start+idx)+'_'+r[0];
      const exp=S.expanded.has(id);
      const tc=r[2];
      const costLbl=tc===1?'<span class="t-gold">Unique</span>':(tc===2?'<span class="t-cyan">G-Uniq</span>':`<span class="t-mut">C${r[1]}</span>`);
      return `<div class="drow ${exp?'open':''}" data-exp="${esc(id)}">
        <div class="dr-top">
          <div class="dr-l">${evIconSvg(r[7]||15,'ev-ico')}<span class="dr-name">${esc(r[0])}</span>${r[3]?`<span class="dr-meta">· ${esc(r[3])}</span>`:''}</div>
          <div class="dr-r mono">${costLbl}<span class="chev">›</span></div>
        </div>
        <div class="dr-sub"><span class="dr-desc">${esc(r[4])}</span></div>
        ${exp?`<div class="dr-exp">${r[5]?`<div class="note">${esc(r[5])}</div>`:''}<div class="row-acts"><button class="btn pri sm" data-add-ev="${esc(r[0])}">+ Equip to Build</button></div></div>`:''}
      </div>`;
    }).join('')+'</div>'+renderPager(total);
  }else if(S.sub==='i'){
    rows=DB.i.filter(r=>{
      if(S.itCat>=0 && itemCatId(DB.cats[r[2]])!==S.itCat)return false;
      if(S.flt==='car'&&r[0]!==1)return false;
      if(S.flt==='nor'&&r[0]!==0)return false;
      if(S.flt==='r40'&&r[4]!==40)return false;
      if(S.flt==='w'&&r[1]!==0)return false;
      if(S.flt==='a'&&r[1]!==1)return false;
      if(q){
        const cat=DB.cats[r[2]].toLowerCase();
        if(!(r[3].toLowerCase().includes(q)||cat.includes(q)||(r[6]&&r[6].toLowerCase().includes(q))||(r[7]&&r[7].toLowerCase().includes(q))))return false;
      }
      return true;
    });
    total=rows.length;
    const itCatLbl=(IT_CATS.find(x=>x[0]===S.itCat)||[-1,'Items'])[1];
    meta.textContent=`${total} ${S.itCat>=0?itCatLbl:'Items'}`;
    const pages=Math.max(1,Math.ceil(total/PER_PAGE));
    if(S.page>pages)S.page=pages;
    const start=(S.page-1)*PER_PAGE;
    const slice=rows.slice(start,start+PER_PAGE);
    main.innerHTML='<div class="dlist cols2">'+slice.map((r,idx)=>{
      const id='i_'+(start+idx)+'_'+r[3];
      const exp=S.expanded.has(id);
      const st=r[5]||[];
      const topSt=STATS.map((k,i)=>st[i]?`${k} ${fmtFull(st[i])}`:'').filter(Boolean).slice(0,4).join(' · ');
      const rkTag=r[0]?`<span class="t-red">C·R${r[4]}</span>`:`<span class="t-mut">R${r[4]}</span>`;
      return `<div class="drow ${exp?'open':''}" data-exp="${esc(id)}">
        <div class="dr-top">
          <div class="dr-l">${itemIcon(DB.cats[r[2]],'ev-ico')}<span class="dr-name">${esc(r[3])}</span><span class="dr-meta">· ${esc(DB.cats[r[2]])}</span></div>
          <div class="dr-r mono">${rkTag}<span class="chev">›</span></div>
        </div>
        ${(topSt||r[6])?`<div class="dr-sub"><span class="dr-stat mono">${topSt||'—'}</span>${r[6]?`<span class="t-gold" style="font-size:11.5px;font-weight:600">${esc(r[6])}</span>`:''}</div>`:''}
        ${exp?`<div class="dr-exp">${r[7]?`<div class="note">Location: ${esc(r[7])}</div>`:''}<div class="row-acts">
          <button class="btn cyan sm" data-sim-item="${esc(r[3])}" data-sim-dim="${r[0]}">Item Sim</button>
          <button class="btn pri sm" data-eq-item="${esc(r[3])}" data-eq-dim="${r[0]}">+ Equip</button>
        </div></div>`:''}
      </div>`;
    }).join('')+'</div>'+renderPager(total);
  }else if(S.sub==='p'){
    rows=DB.p.filter(r=>{
      if(S.flt==='gold'&&r[1]!==2)return false;
      if(S.flt==='com'&&r[1]!==0)return false;
      if(S.flt==='uniq'&&r[1]!==3&&!r[3])return false;
      if(q && !(r[0].toLowerCase().includes(q)||r[2].toLowerCase().includes(q)||(r[3]&&r[3].toLowerCase().includes(q))||(r[5]&&r[5].toLowerCase().includes(q))))return false;
      return true;
    });
    total=rows.length;
    meta.textContent=`${total} / ${DB.p.length} Properties`;
    const pages=Math.max(1,Math.ceil(total/PER_PAGE));
    if(S.page>pages)S.page=pages;
    const start=(S.page-1)*PER_PAGE;
    const slice=rows.slice(start,start+PER_PAGE);
    main.innerHTML='<div class="dlist cols2">'+slice.map((r,idx)=>{
      const id='p_'+(start+idx)+'_'+r[0];
      const exp=S.expanded.has(id);
      const tCls=r[1]===2?'t-gold':(r[1]===3?'t-cyan':'t-mut');
      const tLbl=r[1]===2?'Gold':(r[1]===3?'Unique':'Common');
      return `<div class="drow ${exp?'open':''}" data-exp="${esc(id)}">
        <div class="dr-top">
          <div class="dr-l"><span class="dr-name">${esc(r[0])}</span>${r[3]?`<span class="dr-meta">· ${esc(r[3])}</span>`:''}</div>
          <div class="dr-r"><span class="${tCls}">${tLbl}</span><span class="chev">›</span></div>
        </div>
        <div class="dr-sub no-ico"><span class="dr-desc">${esc(r[2])}</span></div>
        ${exp?`<div class="dr-exp no-ico">${r[5]?`<div class="note">${esc(r[5])}</div>`:''}${r[4]?`<div class="src-line">Pool: ${esc(r[4])}</div>`:''}<div class="row-acts"><button class="btn pri sm" data-add-prop="${esc(r[0])}">+ Add to Weapon</button></div></div>`:''}
      </div>`;
    }).join('')+'</div>'+renderPager(total);
  }else if(S.sub==='u'){
    rows=DB.u.filter(r=>{
      if(S.flt==='hm'&&!r[5])return false;
      if(S.flt==='jm'&&!r[4])return false;
      if(q && !(r[0].toLowerCase().includes(q)||r[1].toLowerCase().includes(q)||(r[4]&&r[4].toLowerCase().includes(q))||(r[5]&&r[5].toLowerCase().includes(q))))return false;
      return true;
    });
    total=rows.length;
    meta.textContent=`${total} / ${DB.u.length} Units`;
    const pages=Math.max(1,Math.ceil(total/PER_PAGE));
    if(S.page>pages)S.page=pages;
    const start=(S.page-1)*PER_PAGE;
    const slice=rows.slice(start,start+PER_PAGE);
    main.innerHTML='<div class="dlist cols2">'+slice.map((r,idx)=>{
      const id='u_'+(start+idx)+'_'+r[0];
      const exp=S.expanded.has(id);
      return `<div class="drow ${exp?'open':''}" data-exp="${esc(id)}">
        <div class="dr-top">
          <div class="dr-l"><span class="dr-name">${esc(r[0])}</span><span class="dr-meta">· ${esc(r[1])}</span></div>
          <div class="dr-r mono"><span class="t-mut">ATK ${r[2][2]}</span><span class="chev">›</span></div>
        </div>
        <div class="sgrid dense mono">${STATS.map((k,i)=>`<div class="sbox"><span class="k">${k}</span><span class="v">${r[2][i]}</span></div>`).join('')}</div>
        ${exp?`<div class="dr-exp no-ico">${r[4]?`<div class="src-line"><b>Jumbility:</b> ${esc(r[4])}</div>`:''}${r[5]?`<div class="note"><b>Hell Mode:</b> ${esc(r[5])}</div>`:''}<div class="row-acts"><button class="btn cyan sm" data-sim-unit="${esc(r[0])}">Char Sim</button><button class="btn pri sm" data-use-unit="${esc(r[0])}">Build Lab</button></div></div>`:''}
      </div>`;
    }).join('')+'</div>'+renderPager(total);
  }
}

// --- BUILD LAB ---
function renderBuildDock(ctx){
  const t=TARGETS.find(x=>x.id===S.b.targetId)||TARGETS[0];
  ctx.innerHTML=`<div class="act-row">
    <button class="abtn pri" id="b-cyc-tgt">vs ${esc(t.name)}</button>
    <button class="abtn cyan" id="b-sync">Sync Sims</button>
    <button class="abtn" id="b-reset">Reset</button>
  </div>`;
}
function buildOutHtml(r){
  const atkPct=Math.min(100,r.dispAtk/99999999*100);
  const apBar=Math.min(100,r.apCapped/2000*100);
  const dmBar=Math.min(100,(r.dmgBracket-1)/20*100);
  return `<div class="hero-sub">ESTIMATED DAMAGE DEALT (${r.totalHits}× HIT${r.totalHits>1?'S':''}) · vs ${esc(r.tgt.name)}</div>
    <div class="hero-num mono">${fmtFull(r.totalDmg)}</div>
    <div class="muted mono">${fmtFull(r.perHit)} per hit · Equip Mult ${(r.eqMult*100).toFixed(0)}% · Base ATK ${fmt(r.finalBase)}</div>
    <div class="meter">
      <div class="meter-h"><span>Displayed ATK</span><span class="mono ${r.dispAtk>=99999999?'b gold':''}">${fmtFull(r.dispAtk)} / 99.9M</span></div>
      <div class="bar-bg"><div class="bar-fill bar-gold" style="width:${atkPct}%"></div></div>
    </div>
    <div class="meter">
      <div class="meter-h"><span>Attack Power</span><span class="mono">+${r.apPct}% / +2,000%</span></div>
      <div class="bar-bg"><div class="bar-fill bar-red" style="width:${apBar}%"></div></div>
    </div>
    <div class="meter">
      <div class="meter-h"><span>Damage Bracket (Dmg×Crit×Res)</span><span class="mono">${r.dmgBracket.toFixed(2)}× / 21.0×</span></div>
      <div class="bar-bg"><div class="bar-fill bar-cyan" style="width:${dmBar}%"></div></div>
    </div>
    <div class="badges" style="margin-top:8px">
      <span class="b gold">Crit ${r.crPct}% (${r.critMult.toFixed(2)}×)</span>
      <span class="b grn">Buffs +${r.spellBuff}%</span>
      <span class="b red">Debuff -${r.netDebuff}%</span>
      <span class="b cyan">Stats +${r.stPct}%</span>
      ${r.activeFx.slice(0,4).map(x=>`<span class="b">${esc(x)}</span>`).join('')}
    </div>
    ${r.diags.map(d=>`<div class="diag">${esc(d)}</div>`).join('')}`;
}
function renderBuild(main,meta){
  const r=calcBuild();
  meta.textContent=`Slots ${r.uSlots}/3 U · ${r.cSlots}/24 C`;

  let searchAdd='';
  const q=S.q.trim().toLowerCase();
  if(q && DB.e){
    const hits=DB.e.filter(e=>e[0].toLowerCase().includes(q)||e[4].toLowerCase().includes(q)).slice(0,8);
    if(hits.length){
      searchAdd=`<div class="card"><div class="sec-h"><h2>Quick Add Evility</h2><span class="muted">${hits.length} matches</span></div>`+
        hits.map(e=>`<div class="ctrl-row"><div><b>${esc(e[0])}</b> <span class="b mono">${e[2]===1||e[2]===2?'U':'C'+e[1]}</span><div class="muted">${esc(e[4])}</div></div><button class="btn pri sm" data-add-ev="${esc(e[0])}">+ Add</button></div>`).join('')+'</div>';
    }
  }

  main.innerHTML=`${searchAdd}
  <div class="two-col">
    <div>
      <div class="card" id="b-out">${buildOutHtml(r)}</div>

      <div class="card">
        <div class="sec-h"><h2>Target &amp; Combat Conditions</h2></div>
        <div class="ctrl">
          <label for="b-tgt">Target Preset</label>
          <select id="b-tgt">${TARGETS.map(t=>`<option value="${t.id}" ${t.id===S.b.targetId?'selected':''}>${esc(t.name)}</option>`).join('')}</select>
        </div>
        <div class="muted" style="margin-bottom:6px">${esc(r.tgt.note)}</div>
        ${S.b.targetId==='cust'?`<div class="ctrl-row"><label>Target DEF</label><input id="b-cdef" type="number" value="${S.b.customDef}" step="5000000" style="width:130px"></div>
        <div class="ctrl-row"><label>Target Res %</label><input id="b-cres" type="number" value="${S.b.customRes}" min="-99" max="99" style="width:80px"></div>`:''}
        <div class="ctrl-row"><label>Skill Power %</label><input id="b-smod" type="number" value="${S.b.skillMod}" min="50" max="500" step="10" style="width:80px"></div>
        <div class="ctrl-row"><label>Spell Buffs (<span id="b-buff-lbl">+${S.b.spellBuff}%</span> / 200%)</label><input id="b-buff" type="range" min="0" max="200" step="10" value="${S.b.spellBuff}" style="width:140px"></div>
        <div class="toggle-row">
          <button class="tog ${S.b.isCrit?'on':''}" id="b-crit">Critical Hit: ${S.b.isCrit?'ON':'OFF'}</button>
          <button class="tog ${S.b.fromBehind?'on':''}" id="b-back">Attack Behind: ${S.b.fromBehind?'ON':'OFF'}</button>
        </div>
      </div>
    </div>

    <div>
      <div class="card">
        <div class="sec-h"><h2>Equipment (${(r.eqMult*100).toFixed(0)}% Mult)</h2><span class="muted mono">+${fmt(r.eqAtk)} ATK</span></div>
        <div class="eq-grid">${S.b.equip.map((eq,i)=>`<button class="eq-slot ${S.b.selSlot===i?'sel':''}" data-slot="${i}">
          <div class="ev-title-wrap">${itemIcon(eq.cat||(i===0?'Sword':'Armor'),'ev-ico')}<div style="min-width:0"><div class="k">${eq.slot}</div><div class="v">${esc(eq.name)}</div></div></div>
          <div class="muted mono" style="margin-top:3px">${fmt(eq.atk)} ATK · ${eq.props.length} props</div>
        </button>`).join('')}</div>
        ${S.b.selSlot>=0?(()=>{
          const eq=S.b.equip[S.b.selSlot];
          return `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">
            <div class="ctrl-row"><label>${eq.slot} ATK Stat</label><input id="eq-atk" type="number" value="${eq.atk}" step="100000" style="width:120px"></div>
            <div class="badges">${eq.props.map((p,pi)=>`<span class="ev-chip on">${esc(p)}<span class="rm" data-rm-prop="${pi}">×</span></span>`).join('')}</div>
            <div class="toggle-row" style="margin-top:6px">
              ${['Swing About','Sword Attacker','Sturdy Sword','Watermelon Splitter','All-Out Hit','Aim for the Middle','Clock Up'].map(p=>`<button class="btn sm" data-quick-prop="${p}">+ ${p}</button>`).join('')}
            </div>
          </div>`;
        })():'<div class="muted" style="margin-top:6px">Tap any equipment slot to edit ATK or Item Properties.</div>'}
      </div>

      <div class="card">
        <div class="sec-h"><h2>Evilities (${r.uSlots}/3 Unique · ${r.cSlots}/24 Common)</h2><span class="muted">Tap to toggle</span></div>
        <div class="toggle-row">${S.b.ev.map((e,i)=>`<span class="ev-chip ${e.on?'on':'off'}" data-tog-ev="${i}">
          <span>${esc(e.name)}</span><span class="muted mono">${e.type===1||e.type===2?'U':'C'+e.cost}</span>
          <span class="rm" data-rm-ev="${i}">×</span>
        </span>`).join('')}</div>
        <div class="muted" style="margin-top:8px">Use the bottom search bar to add any of the 909 Evilities.</div>
      </div>
    </div>
  </div>`;
}

// --- CHAR SIM ---
function renderCharDock(ctx){
  ctx.innerHTML=`<div class="act-row">
    <button class="abtn pri" id="c-r1">+1 Reinc</button>
    <button class="abtn" id="c-r10">+10 Reinc</button>
    <button class="abtn gold" id="c-rmax">Max 10M</button>
    <button class="abtn cyan" id="c-send">→ Build</button>
    <button class="abtn" id="c-rst">Reset</button>
  </div>`;
}
function charOutHtml(r){
  const maxBar=50000000;
  return `<div class="badges" style="margin-top:0;margin-bottom:8px">
    <span class="b red mono">Reincarnations: ${S.c.reinc}</span>
    <span class="b cyan mono">Stored Lv: ${fmtFull(S.c.storedLv)}</span>
    <span class="b gold mono">Bonus Pts: ${r.geniusPts}</span>
    <span class="b grn mono">${r.left===0?'10M CAPPED!':'~'+r.left+' left to 10M'}</span>
  </div>
  <div class="sec-h"><h2>Stat Breakdown (Lv.9999)</h2><span class="muted">LvUp · Ext · Seal</span></div>
  ${STATS.map((k,i)=>{
    const lu=r.lvUp[i],ex=S.c.extracts,sl=S.c.seal,tot=lu+ex+sl;
    const p1=Math.min(100,lu/maxBar*100),p2=Math.min(100-p1,ex/maxBar*100),p3=Math.min(100-p1-p2,sl/maxBar*100);
    return `<div class="stat-bar-row">
      <span class="mono" style="font-weight:700">${k}</span>
      <div class="bar-bg"><div class="bar-fill bar-red" style="width:${p1}%"></div><div class="bar-fill bar-cyan" style="width:${p2}%"></div><div class="bar-fill bar-gold" style="width:${p3}%"></div></div>
      <span class="mono" style="text-align:right">${fmt(tot)}</span>
    </div>`;
  }).join('')}
  <div class="src-line mono">Focus (${S.c.focus}) Level-Up: <b>${fmtFull(r.lvUp[r.focusIdx])}</b> / 10,000,000 · Equip Mult: <b>${r.maxApt+215}%</b></div>`;
}
function renderChar(main,meta){
  const r=calcCharSim();
  meta.textContent=`Reinc #${S.c.reinc} · ${r.geniusPts} Pts`;
  const q=S.q.trim().toLowerCase();
  let unitPick='';
  if(q && DB.u){
    const hits=DB.u.filter(u=>u[0].toLowerCase().includes(q)||u[1].toLowerCase().includes(q)).slice(0,6);
    if(hits.length){
      unitPick=`<div class="card"><div class="sec-h"><h2>Switch Unit</h2></div><div class="toggle-row">`+
        hits.map(u=>`<button class="btn sm" data-sim-unit="${esc(u[0])}">${esc(u[0])}</button>`).join('')+'</div></div>';
    }
  }
  main.innerHTML=`${unitPick}
  <div class="two-col">
    <div class="card" id="c-out">${charOutHtml(r)}</div>

    <div class="card">
      <div class="sec-h"><h2>Leveling &amp; Growth Settings</h2></div>
      <div class="ctrl-row">
        <label>Leveling Method</label>
        <div class="toggle-row" style="margin:0">
          <button class="tog ${S.c.mode==='stage'?'on':''}" id="c-m-stage">In-Stage (45%)</button>
          <button class="tog ${S.c.mode==='juice'?'warn':''}" id="c-m-juice">Juice Bar (40%)</button>
        </div>
      </div>
      <div class="toggle-row" style="margin-bottom:8px">
        <button class="tog ${S.c.allSub?'on':''}" id="c-sub">All Subclasses 6★ (+1,000 Base)</button>
        <button class="tog ${S.c.overlord?'on':''}" id="c-ovl">Overlord Guard (+100%)</button>
        <button class="tog ${S.c.extracts>0?'on':''}" id="c-ext-tog">Juice Bar Extracts (+10M)</button>
        <button class="tog ${S.c.seal>0?'on':''}" id="c-seal-tog">Seal of Power (+30M)</button>
      </div>
      <div class="ctrl"><label>Extra Growth Evilities (<span id="c-eg-lbl">+${S.c.extraGrowth}%</span>)</label><input id="c-eg" type="range" min="0" max="200" step="10" value="${S.c.extraGrowth}"></div>
    </div>
  </div>`;
}

// --- ITEM SIM ---
function renderItemDock(ctx){
  ctx.innerHTML=`<div class="act-row">
    <button class="abtn cyan" id="i-kill">Sim Kills</button>
    <button class="abtn pri" id="i-r1">Reinc +1</button>
    <button class="abtn gold" id="i-r10">Compound ×10</button>
    <button class="abtn" id="i-send">→ Build</button>
    <button class="abtn" id="i-rst">Reset</button>
  </div>`;
}
function itemOutHtml(it,st){
  const f=st.out[it.focusIdx];
  const avgLv=estEnemyLv(it.dim,it.rank,it.lv,it.starsY,it.superIW);
  const delta=it.prevStat!==null?(f.total-it.prevStat):0;
  const pts=[];
  for(let k=0;k<=10;k++){
    const lv=k*100000000;
    const y=56-(calcKillBonus(lv)/KB_MAX)*50;
    pts.push(`${k*28},${y.toFixed(1)}`);
  }
  const cx=Math.min(280,(it.totalKillLv/KB_LV_MAX)*280);
  const cy=56-(st.kb/KB_MAX)*50;
  return `<div class="card-h">
    <div><div class="ev-title-wrap">${itemIcon(it.cat||'Sword','ev-ico')}<div class="card-t">${esc(it.name)}</div></div>
      <div class="badges"><span class="b ${it.dim?'red':''}">${it.dim?'Carnage':'Normal'} R${it.rank}</span><span class="b gold">Reinc #${it.reincCount}</span><span class="b cyan">Mult ${st.totalMult.toFixed(2)}×</span></div>
    </div>
    <span class="b mono">${fmt(st.itemPts)} IP</span>
  </div>
  <div class="hero-num mono" style="margin-top:8px">${fmtFull(f.total)} <span style="font-size:13px;color:var(--mut)">${STATS[it.focusIdx]}</span></div>
  ${delta!==0?`<div class="mono" style="font-size:12px;color:${delta>0?'var(--grn)':'var(--red)'}">${delta>0?'+':''}${fmtFull(delta)} from last action</div>`:''}
  <div class="sgrid mono" style="margin-top:8px">
    <div class="sbox"><span class="k">Active</span><span class="v">${fmt(f.active)}</span></div>
    <div class="sbox"><span class="k">Inherited</span><span class="v">${fmt(f.inherited)}</span></div>
    <div class="sbox"><span class="k">Innocents</span><span class="v">${fmt(f.flat)}</span></div>
    <div class="sbox"><span class="k">Kill Bonus</span><span class="v">${st.kb} / 1,000</span></div>
  </div>
  <div style="margin-top:10px">
    <div class="meter-h"><span>Kill Bonus Curve (${fmt(it.totalKillLv)} / 999.9M kill lv)</span><span class="mono">Est Enemy Lv.${avgLv}</span></div>
    <svg viewBox="0 0 284 62" width="100%" height="62" style="background:#0B0D14;border:1px solid #1E2436;border-radius:3px">
      <polyline fill="none" stroke="#38BDF8" stroke-width="2" points="${pts.join(' ')}"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="#F4B942"/>
    </svg>
  </div>`;
}
function renderItem(main,meta){
  const it=S.it;
  const st=calcItemStats(it);
  const avgLv=estEnemyLv(it.dim,it.rank,it.lv,it.starsY,it.superIW);
  meta.textContent=`KB ${st.kb}/1000 · ${st.totalMult.toFixed(1)}×`;

  let pick='';
  const q=S.q.trim().toLowerCase();
  if(q && DB.i){
    const hits=DB.i.filter(r=>r[3].toLowerCase().includes(q)).slice(0,6);
    if(hits.length){
      pick=`<div class="card"><div class="sec-h"><h2>Load Item</h2></div><div class="toggle-row">`+
        hits.map(r=>`<button class="btn sm" data-sim-item="${esc(r[3])}" data-sim-dim="${r[0]}">${r[0]?'[C] ':''}${esc(r[3])} R${r[4]}</button>`).join('')+'</div></div>';
    }
  }

  main.innerHTML=`${pick}
  <div class="two-col">
    <div class="card" id="i-out">${itemOutHtml(it,st)}</div>

    <div class="card">
      <div class="sec-h"><h2>Item World Run Parameters</h2></div>
      <div class="ctrl-row">
        <label>Enemies Killed (X)</label>
        <div style="display:flex;gap:4px;align-items:center">
          <input id="i-kx" type="number" value="${it.killsX}" min="1" max="100000" style="width:82px">
          <button class="btn sm" data-kx="100">100</button>
          <button class="btn sm" data-kx="1000">1k</button>
          <button class="btn sm" data-kx="100000">Max</button>
        </div>
      </div>
      <div class="ctrl">
        <div class="meter-h"><label>Cheat Shop Strength (Y): <b id="i-sy-lbl">${it.starsY}★</b></label><span class="muted" id="i-avglv-lbl">Avg Lv.${avgLv}</span></div>
        <input id="i-sy" type="range" min="0" max="20" value="${it.starsY}">
      </div>
      <div class="ctrl">
        <div class="meter-h"><label>Item Level (Z): <b id="i-lv-lbl">${it.lv} / 500</b></label><span id="i-ig-lbl" class="b ${it.lv>=300?'cyan':''}">${it.lv>=300?'IG2 Active (≥300)':'Item God (<300)'}</span></div>
        <input id="i-lv" type="range" min="0" max="500" step="10" value="${it.lv}">
      </div>
      <div class="ctrl">
        <div class="meter-h"><label>Boss Double-Kills: <b id="i-bp-lbl">${it.bossPts} / 12</b></label><label>Innocents: <b id="i-in-lbl">${it.innocents}× 50k</b></label></div>
        <div style="display:flex;gap:8px"><input id="i-bp" type="range" min="0" max="12" value="${it.bossPts}"><input id="i-in" type="range" min="0" max="8" value="${it.innocents}"></div>
      </div>
      <div class="toggle-row">
        <button class="tog ${it.superIW?'on':''}" id="i-sup">Supercharged IW</button>
        <button class="tog ${it.enhanced?'on':''}" id="i-enh">IP Enhancements</button>
        <button class="tog ${it.lpMode==='single'?'on':''}" id="i-lpm">${it.lpMode==='single'?'730 LP: 50% Focus':'730 LP: 17% All'}</button>
      </div>
    </div>
  </div>`;
}

// --- EVENTS ---
document.addEventListener('click',async e=>{
  const t=e.target.closest('button, [data-exp], [data-tog-ev], [data-rm-ev], [data-rm-prop], [data-slot]');
  if(!t)return;

  if(t.classList.contains('tab')){
    S.tab=t.dataset.tab;S.page=1;
    if(S.tab==='build')await loadData('e');
    render(true,true);return;
  }
  if(t.id==='filter-btn'){S.filterOpen=!S.filterOpen;render();return;}
  if(t.id==='q-clear'){S.q='';$('#q').value='';$('#q-clear').hidden=true;S.page=1;render(true);return;}
  if(t.dataset.sub){S.sub=t.dataset.sub;S.flt='all';S.page=1;render(true,true);return;}
  if(t.dataset.flt){S.flt=t.dataset.flt;S.page=1;render(true);return;}
  if(t.dataset.ecat!==undefined){S.evCat=+t.dataset.ecat;S.page=1;render(true);return;}
  if(t.dataset.icat!==undefined){S.itCat=+t.dataset.icat;S.page=1;render(true);return;}
  if(t.dataset.pg!==undefined){S.page=Math.max(1,+t.dataset.pg);render(true);return;}

  // Equip evility from Codex or Build quick-search
  if(t.dataset.addEv){
    await loadData('e');
    const found=DB.e.find(x=>x[0]===t.dataset.addEv);
    if(found){
      if(!S.b.ev.some(x=>x.name===found[0])){
        S.b.ev.push({name:found[0],cost:found[1],type:found[2],on:true,fx:found[6]||{}});
        saveState();toast('Equipped '+found[0]);
      }else toast('Already equipped');
      if(S.tab==='build')render();
    }
    return;
  }
  if(t.dataset.addProp){
    const eq=S.b.equip[Math.max(0,S.b.selSlot)];
    if(!eq.props.includes(t.dataset.addProp)&&eq.props.length<8){
      eq.props.push(t.dataset.addProp);saveState();toast('Added '+t.dataset.addProp+' to '+eq.name);
    }
    return;
  }
  if(t.dataset.simItem){
    await loadData('i');
    const dim=+t.dataset.simDim;
    const found=DB.i.find(x=>x[3]===t.dataset.simItem&&x[0]===dim)||DB.i.find(x=>x[3]===t.dataset.simItem);
    if(found){
      const st=found[5]||[];
      const base=STATS.map((_,i)=>st[i]||0);
      let fIdx=2,best=-1;
      for(let i=2;i<8;i++)if(base[i]>best){best=base[i];fIdx=i;}
      Object.assign(S.it,{name:found[3],cat:DB.cats[found[2]],dim:found[0],rank:found[4],base,focusIdx:fIdx,reincCount:0,inherited:[0,0,0,0,0,0,0,0],prevStat:null});
      S.tab='item';saveState();render(true,true);toast('Loaded '+found[3]);
    }
    return;
  }
  if(t.dataset.eqItem){
    await loadData('i');
    const dim=+t.dataset.eqDim;
    const found=DB.i.find(x=>x[3]===t.dataset.eqItem&&x[0]===dim);
    if(found){
      const slot=found[1]===0?0:1;
      const atk=(found[5]&&found[5][2])||100000;
      S.b.equip[slot].name=found[3];S.b.equip[slot].cat=DB.cats[found[2]];S.b.equip[slot].atk=atk;
      if(found[6]&&!S.b.equip[slot].props.includes(found[6]))S.b.equip[slot].props[0]=found[6];
      S.tab='build';saveState();render(true,true);toast('Equipped '+found[3]);
    }
    return;
  }
  if(t.dataset.simUnit){S.c.unit=t.dataset.simUnit;S.tab='char';saveState();render(true,true);return;}
  if(t.dataset.useUnit){S.b.unit=t.dataset.useUnit;S.tab='build';saveState();render(true,true);return;}

  // Build Lab buttons
  if(t.id==='b-cyc-tgt'){
    const idx=TARGETS.findIndex(x=>x.id===S.b.targetId);
    S.b.targetId=TARGETS[(idx+1)%TARGETS.length].id;saveState();render();return;
  }
  if(t.id==='b-sync'){
    const cs=calcCharSim();const is=calcItemStats(S.it);
    S.b.unit=S.c.unit;S.b.baseLvUp=cs.lvUp[cs.focusIdx];S.b.extracts=S.c.extracts;S.b.seal=S.c.seal;S.b.apt=cs.maxApt;
    S.b.equip[0].name=S.it.name;S.b.equip[0].cat=S.it.cat||'Sword';S.b.equip[0].atk=is.out[S.it.focusIdx].total;
    saveState();render();toast('Synced Char Sim & Item Sim!');return;
  }
  if(t.id==='b-reset'){localStorage.removeItem('d7w_v2');location.reload();return;}
  if(t.id==='b-crit'){S.b.isCrit=!S.b.isCrit;saveState();render();return;}
  if(t.id==='b-back'){S.b.fromBehind=!S.b.fromBehind;saveState();render();return;}
  if(t.dataset.slot!==undefined){S.b.selSlot=S.b.selSlot===+t.dataset.slot?-1:+t.dataset.slot;render();return;}
  if(t.dataset.rmProp!==undefined){S.b.equip[S.b.selSlot].props.splice(+t.dataset.rmProp,1);saveState();render();return;}
  if(t.dataset.quickProp){
    const eq=S.b.equip[S.b.selSlot];
    if(!eq.props.includes(t.dataset.quickProp)&&eq.props.length<8){eq.props.push(t.dataset.quickProp);saveState();render();}
    return;
  }
  if(t.dataset.rmEv!==undefined){S.b.ev.splice(+t.dataset.rmEv,1);saveState();render();return;}
  if(t.dataset.togEv!==undefined){S.b.ev[+t.dataset.togEv].on=!S.b.ev[+t.dataset.togEv].on;saveState();render();return;}

  // Char Sim buttons
  if(t.id==='c-r1'){S.c.reinc+=1;S.c.storedLv+=9999;saveState();render();return;}
  if(t.id==='c-r10'){S.c.reinc+=10;S.c.storedLv+=99990;saveState();render();return;}
  if(t.id==='c-rmax'){
    const r=calcCharSim();
    if(r.left>0){S.c.reinc+=r.left;S.c.storedLv+=r.left*9999;toast(`Simulated +${r.left} reincarnations to 10M cap!`);}
    else toast('Already at 10M Level-Up cap!');
    saveState();render();return;
  }
  if(t.id==='c-send'){
    const cs=calcCharSim();
    S.b.unit=S.c.unit;S.b.baseLvUp=cs.lvUp[cs.focusIdx];S.b.extracts=S.c.extracts;S.b.seal=S.c.seal;S.b.apt=cs.maxApt;
    S.tab='build';saveState();render(true,true);toast('Sent '+S.c.unit+' stats to Build Lab');return;
  }
  if(t.id==='c-rst'){S.c.reinc=0;S.c.storedLv=0;saveState();render();return;}
  if(t.id==='c-m-stage'){S.c.mode='stage';saveState();render();return;}
  if(t.id==='c-m-juice'){S.c.mode='juice';saveState();render();return;}
  if(t.id==='c-sub'){S.c.allSub=!S.c.allSub;saveState();render();return;}
  if(t.id==='c-ovl'){S.c.overlord=!S.c.overlord;saveState();render();return;}
  if(t.id==='c-ext-tog'){S.c.extracts=S.c.extracts>0?0:10000000;saveState();render();return;}
  if(t.id==='c-seal-tog'){S.c.seal=S.c.seal>0?0:30000000;saveState();render();return;}

  // Item Sim buttons
  if(t.dataset.kx){S.it.killsX=+t.dataset.kx;saveState();render();return;}
  if(t.id==='i-kill'){
    const before=calcItemStats(S.it).out[S.it.focusIdx].total;
    const avg=estEnemyLv(S.it.dim,S.it.rank,S.it.lv,S.it.starsY,S.it.superIW);
    S.it.prevStat=before;
    S.it.totalKillLv=Math.min(KB_LV_MAX,S.it.totalKillLv+S.it.killsX*avg);
    saveState();render();toast(`Killed ${S.it.killsX} enemies @ Lv.${avg}`);return;
  }
  if(t.id==='i-r1'||t.id==='i-r10'){
    const loops=t.id==='i-r10'?10:1;
    const rate=S.it.lpMode==='single'?0.50:0.17;
    S.it.prevStat=calcItemStats(S.it).out[S.it.focusIdx].total;
    for(let k=0;k<loops;k++){
      const cur=calcItemStats(S.it);
      S.it.inherited=cur.out.map((o,idx)=>Math.floor((o.active+o.inherited)*(S.it.lpMode==='single'?(idx===S.it.focusIdx?rate:0):rate)));
      S.it.reincCount++;
    }
    saveState();render();toast(`Compounded ×${loops} reincarnation${loops>1?'s':''}!`);return;
  }
  if(t.id==='i-send'){
    const st=calcItemStats(S.it);
    S.b.equip[0].name=S.it.name;S.b.equip[0].cat=S.it.cat||'Sword';S.b.equip[0].atk=st.out[S.it.focusIdx].total;
    S.tab='build';saveState();render(true,true);toast('Sent '+S.it.name+' to Build Lab');return;
  }
  if(t.id==='i-rst'){S.it.totalKillLv=0;S.it.reincCount=0;S.it.inherited=[0,0,0,0,0,0,0,0];S.it.prevStat=null;saveState();render();return;}
  if(t.id==='i-sup'){S.it.superIW=!S.it.superIW;saveState();render();return;}
  if(t.id==='i-enh'){S.it.enhanced=!S.it.enhanced;saveState();render();return;}
  if(t.id==='i-lpm'){S.it.lpMode=S.it.lpMode==='single'?'all':'single';saveState();render();return;}

  // Card expand in Codex
  if(t.dataset.exp){
    if(S.expanded.has(t.dataset.exp))S.expanded.delete(t.dataset.exp);
    else S.expanded.add(t.dataset.exp);
    render();
  }
});

// Live in-place updates for sliders & inputs (NEVER destroys slider DOM while dragging!)
function refreshBuildOut(){
  const o=$('#b-out');
  if(o){const r=calcBuild();o.innerHTML=buildOutHtml(r);}
}
function refreshCharOut(){
  const o=$('#c-out');
  if(o){const r=calcCharSim();o.innerHTML=charOutHtml(r);}
}
function refreshItemOut(){
  const o=$('#i-out');
  if(o){
    const st=calcItemStats(S.it);
    o.innerHTML=itemOutHtml(S.it,st);
    $('#tb-meta').textContent=`KB ${st.kb}/1000 · ${st.totalMult.toFixed(1)}×`;
    const avgLv=estEnemyLv(S.it.dim,S.it.rank,S.it.lv,S.it.starsY,S.it.superIW);
    const av=$('#i-avglv-lbl');if(av)av.textContent=`Avg Lv.${avgLv}`;
  }
}

document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='q'){S.q=el.value;$('#q-clear').hidden=!S.q;S.page=1;render(true);return;}
  if(el.id==='b-tgt'){S.b.targetId=el.value;saveState();render();return;}
  if(el.id==='b-cdef'){S.b.customDef=+el.value||0;saveState();refreshBuildOut();return;}
  if(el.id==='b-cres'){S.b.customRes=+el.value||0;saveState();refreshBuildOut();return;}
  if(el.id==='b-smod'){S.b.skillMod=+el.value||100;saveState();refreshBuildOut();return;}
  if(el.id==='b-buff'){S.b.spellBuff=+el.value;const l=$('#b-buff-lbl');if(l)l.textContent=`+${S.b.spellBuff}%`;saveState();refreshBuildOut();return;}
  if(el.id==='eq-atk'){S.b.equip[S.b.selSlot].atk=+el.value||0;saveState();refreshBuildOut();return;}
  if(el.id==='c-eg'){S.c.extraGrowth=+el.value;const l=$('#c-eg-lbl');if(l)l.textContent=`+${S.c.extraGrowth}%`;saveState();refreshCharOut();return;}
  if(el.id==='i-kx'){S.it.killsX=+el.value||1;saveState();return;}
  if(el.id==='i-sy'){S.it.starsY=+el.value;const l=$('#i-sy-lbl');if(l)l.textContent=`${S.it.starsY}★`;saveState();refreshItemOut();return;}
  if(el.id==='i-lv'){
    S.it.lv=+el.value;
    const l=$('#i-lv-lbl');if(l)l.textContent=`${S.it.lv} / 500`;
    const ig=$('#i-ig-lbl');if(ig){ig.textContent=S.it.lv>=300?'IG2 Active (≥300)':'Item God (<300)';ig.className='b '+(S.it.lv>=300?'cyan':'');}
    saveState();refreshItemOut();return;
  }
  if(el.id==='i-bp'){S.it.bossPts=+el.value;const l=$('#i-bp-lbl');if(l)l.textContent=`${S.it.bossPts} / 12`;saveState();refreshItemOut();return;}
  if(el.id==='i-in'){S.it.innocents=+el.value;const l=$('#i-in-lbl');if(l)l.textContent=`${S.it.innocents}× 50k`;saveState();refreshItemOut();return;}
});

// Register Cache-First Service Worker for maximum client caching
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
render();
})();
