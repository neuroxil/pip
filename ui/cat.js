'use strict';

const CAT_COATS = {
  orange:{body:'#fbb365',shadow:'#d9733b',head:'#ffba6e',tail:'#e58a49',muzzle:'#ffe5b4',mark:'#b75b37',ear:'#d88379',eye:'#3d2526',style:'tabby'},
  persian:{body:'#f5e6d4',shadow:'#bd9989',head:'#fff5e5',tail:'#dfc7b2',muzzle:'#fff2e0',mark:'#b19484',ear:'#dc9f9f',eye:'#535342',style:'flat'},
  scottish:{body:'#afb4c4',shadow:'#686d85',head:'#c9ccd9',tail:'#939ab0',muzzle:'#e9e3e9',mark:'#656b85',ear:'#bb8099',eye:'#4b3a28',style:'fold'},
  dsh:{body:'#666675',shadow:'#30303c',head:'#696471',tail:'#474450',muzzle:'#fff6e7',mark:'#413e4c',ear:'#ae738d',eye:'#a9bc70',style:'tuxedo'},
  british:{body:'#95a8bb',shadow:'#536c87',head:'#aabed0',tail:'#718da7',muzzle:'#c5d6e2',mark:'#56718c',ear:'#a88fba',eye:'#7a521f',style:'round'},
  siamese:{body:'#ead5b8',shadow:'#aa8877',head:'#f3e2c7',tail:'#644c4b',muzzle:'#ab8074',mark:'#755252',ear:'#af7187',eye:'#4a83b9',style:'point'},
  maine:{body:'#bf8e65',shadow:'#775047',head:'#d1a075',tail:'#9d6b53',muzzle:'#f6d4a9',mark:'#6f4c42',ear:'#bd8990',eye:'#466747',style:'tuft'},
  calico:{body:'#fff2d8',shadow:'#d7baa6',head:'#fff9ea',tail:'#cd956d',muzzle:'#fff6e5',mark:'#df955f',ear:'#da8da0',eye:'#64794a',style:'patch'},
  sphynx:{body:'#e4b1a8',shadow:'#ab7984',head:'#f2c0b8',tail:'#c28d96',muzzle:'#f8d7c6',mark:'#a57180',ear:'#db897f',eye:'#4d8678',style:'bald'}
};

const CAT_ACTION_MS = {purr:2300,play:3300,treat:3550,feed:4300,medicine:3500,wave:2300,stretch:3100,groom:3350};
const clamp = value => Math.max(0,Math.min(1,value));
function step(time, from, to) {
  const part = clamp((time-from)/(to-from));
  return part * part * (3 - 2 * part);
}
const mix = (from,to,amount) => from + (to-from)*amount;

function sampleCatAction(mood, progress) {
  const t = clamp(progress);
  const pose = {mouth:0,lick:0,headX:0,headY:0,tilt:0,bodyDrop:0,paws:[],item:null,crumbs:0,sparkle:0};
  const chew = start => Math.pow(Math.sin((t-start)*43),2);
  if (mood === 'treat' || mood === 'medicine') {
    const itemType = mood === 'treat' ? 'biscuit' : 'capsule';
    const offered = step(t,0,.19);
    const reach = step(t,.12,.30);
    const lift = step(t,.30,.53);
    const release = step(t,.57,.81);
    const x = mix(mix(153,119,offered),80,lift);
    const y = mix(mix(97,113,offered),97,lift);
    pose.item = t < .58 ? {kind:itemType,x,y,angle:mix(-.16,.48,lift)} : null;
    pose.paws = [
      {fromX:95,fromY:127,x:mix(mix(95,x+7,reach),95,release),y:mix(mix(127,y+2,reach),127,release),side:1}
    ];
    if (mood === 'treat') pose.paws.push(
      {fromX:67,fromY:127,x:mix(mix(67,x-8,reach),67,release),y:mix(mix(127,y+8,reach),127,release),side:-1}
    );
    pose.headX = 4 * step(t,.22,.41) * (1-step(t,.68,.93));
    pose.mouth = t < .58 ? step(t,.42,.51)*.95 : (1-step(t,.61,.85))*.64*chew(.58);
    pose.crumbs = mood === 'treat' ? step(t,.54,.62) * (1-step(t,.67,.90)) : 0;
    pose.lick = step(t,.75,.81) * (1-step(t,.85,.94));
    pose.sparkle = step(t,.77,.86) * (1-step(t,.94,1));
  } else if (mood === 'feed') {
    const arrival = step(t,0,.20);
    const exit = step(t,.84,1);
    const dip = step(t,.19,.36) * (1-step(t,.69,.89));
    const bites = step(t,.33,.42) * (1-step(t,.65,.80));
    const x = mix(mix(164,106,arrival),154,exit);
    pose.item = exit < .93 ? {kind:'bowl',x,y:129,count:Math.round(7*(1-step(t,.34,.73))),opacity:1-exit} : null;
    pose.headX = dip*17;
    pose.headY = dip*(17 + chew(.34)*3);
    pose.tilt = dip*.14;
    pose.mouth = bites * (.28 + chew(.34)*.64);
    pose.crumbs = bites * (.2 + chew(.34)*.8);
    pose.paws = [
      {fromX:67,fromY:127,x:mix(67,77,dip),y:mix(127,124,dip),side:-1},
      {fromX:95,fromY:127,x:mix(95,129,dip),y:mix(127,126,dip),side:1}
    ];
    pose.lick = step(t,.73,.79) * (1-step(t,.83,.91));
  } else if (mood === 'stretch') {
    const stretch = step(t,.06,.40) * (1-step(t,.60,.96));
    pose.headX = -9*stretch;
    pose.headY = 8*stretch;
    pose.tilt = -.13*stretch;
    pose.bodyDrop = stretch*6;
    pose.mouth = step(t,.29,.43) * (1-step(t,.53,.69)) * 1.18;
    pose.paws = [
      {fromX:67,fromY:127,x:mix(67,42,stretch),y:mix(127,135,stretch),side:-1},
      {fromX:95,fromY:128,x:mix(95,74,stretch),y:mix(128,139,stretch),side:-1}
    ];
  } else if (mood === 'groom') {
    const lift = step(t,.10,.29) * (1-step(t,.72,.95));
    pose.headX = -5*lift;
    pose.headY = 4*lift;
    pose.tilt = -.09*lift;
    pose.lick = lift*chew(.34);
    pose.paws = [{fromX:67,fromY:127,x:mix(67,66,lift),y:mix(127,105,lift) + lift*chew(.34)*3,side:-1}];
  }
  return pose;
}

function drawCat(canvas, seconds, mood, reduced, breed = 'orange', progress = 0, condition = 'healthy') {
  const ctx = canvas.getContext('2d');
  const colors = Object.hasOwn(CAT_COATS,breed) ? CAT_COATS[breed] : CAT_COATS.orange;
  const elapsed = reduced ? 0 : seconds;
  const blink = !reduced && elapsed % 5.4 > 5.22;
  const nap = mood === 'nap';
  const purr = mood === 'purr';
  const playing = mood === 'play';
  const sick = condition === 'sick';
  const eating = mood === 'treat' || mood === 'feed' || mood === 'medicine';
  const action = sampleCatAction(mood,reduced ? .53 : progress);
  const waving = mood === 'wave';
  const pale = colors.style === 'flat' || colors.style === 'tuft';
  const longEars = colors.style === 'point' || colors.style === 'tuft' || colors.style === 'bald';
  const sway = Math.sin(elapsed * (purr ? 14 : 2.3)) * (purr ? 1.8 : sick ? .7 : 1.3);
  const tail = Math.sin(elapsed * (playing ? 9 : 2.9)) * (nap ? 1.5 : 6);
  const line = '#3d2526';
  const cream = colors.muzzle;
  ctx.setTransform(canvas.width / 164,0,0,canvas.height / 150,0,0);
  ctx.clearRect(0,0,164,150);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (playing && !reduced) ctx.translate(Math.sin(elapsed * 12) * 2,-Math.abs(Math.sin(elapsed * 8)) * 5);
  function paint(path, fill, stroke = line, width = 3) {
    ctx.beginPath(); path();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  function oval(x,y,rx,ry,fill,stroke = '',width = 2) {
    paint(() => ctx.ellipse(x,y,rx,ry,0,0,Math.PI * 2),fill,stroke,width);
  }
  oval(84,134,59,8,'#20191542');
  paint(() => { ctx.moveTo(104,124); ctx.bezierCurveTo(135,140,157,118,139,101+tail); ctx.bezierCurveTo(129,92+tail,116,99+tail,125,108+tail); ctx.bezierCurveTo(139,117,120,126,103,115); ctx.closePath(); },colors.tail,line,3.2);
  if (colors.style === 'tabby' || colors.style === 'tuft' || colors.style === 'patch')
    paint(() => { ctx.moveTo(136,99+tail); ctx.quadraticCurveTo(131,103+tail,130,111+tail); },null,colors.mark,3.1);
  ctx.save();
  ctx.translate(0,sway * .6 + action.bodyDrop);
  const coat = ctx.createLinearGradient(55,59,123,128); coat.addColorStop(0,colors.body); coat.addColorStop(1,colors.shadow);
  paint(() => { ctx.moveTo(49,105); ctx.bezierCurveTo(48,78,78,74,98,84); ctx.bezierCurveTo(118,88,137,115,125,130); ctx.bezierCurveTo(114,139,58,136,45,130); ctx.quadraticCurveTo(42,120,49,105); ctx.closePath(); },coat,line,3.2);
  if (colors.style === 'patch') oval(116,112,10,12,'#67565b');
  if (colors.style === 'tabby' || colors.style === 'tuft')
    paint(() => { ctx.moveTo(107,97); ctx.quadraticCurveTo(99,104,98,110); ctx.moveTo(115,104); ctx.quadraticCurveTo(108,111,107,116); },null,colors.mark,3.5);
  oval(76,113,22,19,pale || colors.style === 'tuxedo' ? cream : colors.body);
  oval(67,127,17,9,cream,line,2.8);
  oval(95,128,18,8,colors.style === 'tuxedo' ? cream : colors.body,line,2.8);
  paint(() => { ctx.moveTo(60,127); ctx.lineTo(60,132); ctx.moveTo(69,128); ctx.lineTo(69,133); ctx.moveTo(92,129); ctx.lineTo(92,133); },null,colors.mark,1.65);
  ctx.restore();
  ctx.save();
  ctx.translate(action.headX,sway + action.headY + (nap ? 6 : sick && !eating ? 3 : 0));
  if (nap || action.tilt) { ctx.translate(72,72); ctx.rotate((nap ? -.09 : 0) + action.tilt); ctx.translate(-72,-72); }
  const head = ctx.createLinearGradient(50,43,92,111);
  head.addColorStop(0,colors.head); head.addColorStop(1,colors.style === 'tabby' ? '#e68a4e' : colors.body);
  const earsY = longEars ? 18 : pale || colors.style === 'round' ? 36 : 28;
  const headShape = () => {
    ctx.moveTo(36,62);
    if (colors.style === 'fold') {
      ctx.bezierCurveTo(24,48,39,37,57,45); ctx.lineTo(66,50); ctx.quadraticCurveTo(78,46,88,50);
      ctx.bezierCurveTo(107,32,125,47,115,65);
    } else {
      ctx.quadraticCurveTo(31,45,41,earsY); ctx.quadraticCurveTo(45,earsY-6,50,earsY+2);
      ctx.lineTo(66,48); ctx.quadraticCurveTo(78,45,88,49); ctx.lineTo(103,earsY+1);
      ctx.quadraticCurveTo(110,earsY-5,114,earsY+6); ctx.quadraticCurveTo(122,47,115,65);
    }
    if (pale) {
      ctx.lineTo(126,76); ctx.lineTo(120,76); ctx.lineTo(129,89); ctx.lineTo(122,90);
      ctx.lineTo(125,100); ctx.lineTo(116,100); ctx.quadraticCurveTo(104,116,78,115);
      ctx.quadraticCurveTo(47,117,34,102); ctx.lineTo(26,102); ctx.lineTo(29,91);
      ctx.lineTo(23,90); ctx.lineTo(30,79); ctx.lineTo(26,78);
    } else {
      const cheek = colors.style === 'round' ? 135 : 127;
      ctx.bezierCurveTo(cheek,92,108,111,78,113);
      ctx.bezierCurveTo(47,114,colors.style === 'round' ? 18 : 26,96,30,77);
    }
    ctx.quadraticCurveTo(31,69,36,62); ctx.closePath();
  };
  paint(headShape,head,line,3.5);
  if (colors.style === 'patch' || colors.style === 'tuxedo' || colors.style === 'point') {
    ctx.save();
    ctx.beginPath(); headShape(); ctx.clip();
    if (colors.style === 'patch') {
      oval(44,54,24,25,'#e19a5c'); oval(102,63,20,29,'#66545e');
    } else if (colors.style === 'tuxedo') oval(76,88,12,24,cream);
    else oval(76,82,31,26,'#8b675f');
    ctx.restore();
    paint(headShape,null,line,3.5);
  }
  if (colors.style === 'fold') {
    paint(() => {ctx.moveTo(35,55);ctx.quadraticCurveTo(40,46,54,49);ctx.moveTo(98,49);ctx.quadraticCurveTo(110,44,115,55);},null,colors.mark,2.5);
  } else {
    paint(() => {
      ctx.moveTo(44,earsY+9); ctx.quadraticCurveTo(40,47,45,56); ctx.lineTo(57,50); ctx.closePath();
      ctx.moveTo(107,earsY+9); ctx.lineTo(96,51); ctx.lineTo(108,57); ctx.quadraticCurveTo(113,45,107,earsY+9); ctx.closePath();
    },colors.ear,colors.mark,1.5);
  }
  if (colors.style === 'tabby' || colors.style === 'tuft') {
    paint(() => { ctx.moveTo(67,51); ctx.quadraticCurveTo(67,59,70,61); ctx.moveTo(77,49); ctx.lineTo(77,63); ctx.moveTo(87,52); ctx.quadraticCurveTo(87,58,84,61); },null,colors.mark,3.1);
    paint(() => { ctx.moveTo(34,72); ctx.lineTo(42,75); ctx.moveTo(33,80); ctx.lineTo(40,82); ctx.moveTo(115,72); ctx.lineTo(108,75); ctx.moveTo(117,81); ctx.lineTo(111,82); },null,colors.mark,2.8);
  } else if (colors.style === 'bald') {
    paint(() => { ctx.moveTo(63,58);ctx.quadraticCurveTo(76,54,89,58);ctx.moveTo(66,64);ctx.quadraticCurveTo(76,60,87,64); },null,colors.mark,1.8);
  }
  oval(76,93,colors.style === 'round' ? 32 : 29,colors.style === 'flat' ? 13 : 15,cream);
  oval(47,92,7,3,sick && !eating ? '#a8aa82' : '#d66f65');
  oval(105,92,7,3,sick && !eating ? '#a8aa82' : '#d66f65');
  paint(() => { ctx.moveTo(71,89); ctx.quadraticCurveTo(75,87,80,89); ctx.quadraticCurveTo(78,94,75,94); ctx.quadraticCurveTo(73,94,71,89); ctx.closePath(); },'#ae5d59',line,1.2);
  if (action.mouth > .08) {
    oval(75,96.5,5 + action.mouth*3,2 + action.mouth*5,'#643747',line,1.35);
    oval(75,97.5 + action.mouth*2,3 + action.mouth,1.4 + action.mouth*1.8,'#e58591');
  } else if (sick && !eating) {
    paint(() => { ctx.moveTo(70,100); ctx.quadraticCurveTo(75,95,82,100); },null,line,1.8);
  } else {
    paint(() => { ctx.moveTo(75,94); ctx.quadraticCurveTo(76,100,83,97); ctx.moveTo(75,94); ctx.quadraticCurveTo(74,100,68,97); },null,line,1.8);
  }
  if (action.lick > .12) oval(77,99 + action.lick*2,3,1 + action.lick*2.5,'#e58591',line,1);
  if (nap || purr || blink || mood === 'groom' || (eating && progress > .48)) {
    paint(() => { ctx.moveTo(52,77); ctx.quadraticCurveTo(58,83,65,77); ctx.moveTo(88,77); ctx.quadraticCurveTo(94,83,101,77); },null,line,2.6);
  } else if (sick && !eating) {
    paint(() => {ctx.moveTo(52,79);ctx.quadraticCurveTo(58,76,65,80);ctx.moveTo(88,80);ctx.quadraticCurveTo(94,76,101,79);
      ctx.moveTo(51,73);ctx.lineTo(63,69);ctx.moveTo(90,69);ctx.lineTo(102,73);},null,line,2.1);
  } else {
    oval(58,77,5.8,7.6,colors.eye); oval(94,77,5.8,7.6,colors.eye);
    oval(56,74.5,1.8,2.2,'#fff4d2'); oval(92,74.5,1.8,2.2,'#fff4d2');
  }
  paint(() => { ctx.moveTo(42,89); ctx.lineTo(23,85); ctx.moveTo(43,95); ctx.lineTo(23,97); ctx.moveTo(109,89); ctx.lineTo(127,85); ctx.moveTo(109,95); ctx.lineTo(128,98); },null,'#714b3e',1.3);
  ctx.restore();
  if (action.item?.kind === 'bowl') {
    const {x,y,count,opacity} = action.item;
    ctx.save(); ctx.globalAlpha = opacity;
    paint(() => {ctx.moveTo(x-19,y-6);ctx.lineTo(x-15,y+4);ctx.quadraticCurveTo(x,y+11,x+15,y+4);ctx.lineTo(x+19,y-6);ctx.closePath();},'#8cbab1',line,2.3);
    oval(x,y-6,19,5,'#537c78',line,2);
    for (let i=0;i<count;i++) oval(x-11+i*3.7,y-6+(i%2)*1.5,2.4,1.5,i%2 ? '#e5a261' : '#c78251');
    oval(x,y+1,4,1.7,'#d3e9c9');
    ctx.restore();
  } else if (action.item) {
    const {kind,x,y,angle} = action.item;
    ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
    if (kind === 'capsule') {
      paint(() => {ctx.moveTo(-5,-3.7);ctx.lineTo(5,-3.7);ctx.bezierCurveTo(11,-3.7,11,3.7,5,3.7);ctx.lineTo(-5,3.7);
        ctx.bezierCurveTo(-11,3.7,-11,-3.7,-5,-3.7);ctx.closePath();},'#efe9df',line,1.4);
      paint(() => {ctx.moveTo(0,-3);ctx.lineTo(5,-3);ctx.quadraticCurveTo(10,0,5,3);ctx.lineTo(0,3);ctx.closePath();},'#a4c8a4',null);
    } else {
      paint(() => {ctx.moveTo(-9,0);ctx.quadraticCurveTo(-2,-7,6,0);ctx.lineTo(11,-4);ctx.lineTo(11,4);
        ctx.lineTo(6,1);ctx.quadraticCurveTo(-2,7,-9,0);},'#f2ac62',line,1.4);
      oval(-5,-.6,1.1,1.1,line);
    }
    ctx.restore();
  }
  for (const paw of action.paws) {
    const {fromX,fromY,x,y,side} = paw;
    if (Math.hypot(x-fromX,y-fromY) < .9) continue;
    paint(() => {ctx.moveTo(fromX-6,fromY-2);ctx.quadraticCurveTo(mix(fromX,x,.45)-8,mix(fromY,y,.45)-5,x-6,y-1);
      ctx.lineTo(x+5,y+4);ctx.quadraticCurveTo(mix(fromX,x,.45)+7,mix(fromY,y,.45)+7,fromX+6,fromY+3);ctx.closePath();},colors.body,line,1.8);
    ctx.save(); ctx.translate(x,y); ctx.rotate(side*.24);
    oval(0,0,7,5.6,cream,line,1.65);
    paint(() => {ctx.moveTo(-2,-3);ctx.lineTo(-1,0);ctx.moveTo(2,-3);ctx.lineTo(2,0);},null,colors.mark,1.05);
    ctx.restore();
  }
  if (action.crumbs > .05) {
    for (let i=0;i<4;i++) {
      const dot = action.crumbs;
      oval(76+action.headX+(i%2 ? 1 : -1)*(8+i*4)*dot,96+action.headY-(5+i*2)*dot,1+dot/2,1.5,'#f2b673');
    }
  }
  if (action.sparkle > .07) {
    ctx.save();
    ctx.globalAlpha = action.sparkle;
    paint(() => {ctx.moveTo(126,49);ctx.lineTo(126,65);ctx.moveTo(118,57);ctx.lineTo(134,57);},null,mood === 'medicine' ? '#d8f1a9' : '#ffdda0',2.5);
    oval(139,48,2,2,'#fff3bd');
    ctx.restore();
  }
  if (purr) {
    ctx.save(); ctx.translate(122,46 + Math.sin(elapsed * 3)*3); ctx.rotate(.13);
    paint(() => { ctx.moveTo(0,11); ctx.bezierCurveTo(-16,1,-6,-8,0,-2); ctx.bezierCurveTo(6,-8,16,1,0,11); },'#f3a69d',line,1.6);
    ctx.restore();
  } else if (waving) {
    ctx.save();
    ctx.translate(128,76);
    ctx.rotate(Math.sin(elapsed*9)*.25 - .25);
    paint(() => {
      ctx.moveTo(-5,22); ctx.bezierCurveTo(-10,14,-10,3,-4,0);
      ctx.bezierCurveTo(-1,-7,4,-7,6,-2); ctx.bezierCurveTo(12,-4,14,5,11,10);
      ctx.quadraticCurveTo(10,17,7,22); ctx.closePath();
    },colors.body,line,2.4);
    oval(2,8,4.5,3.8,colors.ear);
    oval(-3,3,1.6,1.8,colors.ear); oval(2,0,1.6,1.8,colors.ear); oval(7,2,1.6,1.8,colors.ear);
    ctx.restore();
    paint(() => {ctx.moveTo(137,57);ctx.quadraticCurveTo(145,59,148,65);ctx.moveTo(141,51);ctx.quadraticCurveTo(150,53,154,61);},null,'#ffd797',2.2);
  } else if (playing) {
    const ball = 129 + Math.sin(elapsed*9)*7;
    oval(ball,54,8,8,'#e8a8bd',line,1.7);
    paint(() => {ctx.moveTo(ball-6,54);ctx.quadraticCurveTo(ball+1,47,ball+6,53);ctx.moveTo(ball-5,58);ctx.quadraticCurveTo(ball+1,51,ball+6,58);},null,'#a66787',1.2);
  } else if (mood === 'thinking') {
    for (let i = 0; i < 3; i++) oval(124 + i*10,39-(i%2)*4,2.6 + (1+Math.sin(elapsed*6-i))*.6,3,'#ffdfa6',line,1.3);
  } else if (nap) {
    ctx.font = 'bold 16px Georgia'; ctx.fillStyle = cream; ctx.strokeStyle = line; ctx.lineWidth = 2.7;
    ctx.strokeText('z',121,55); ctx.fillText('z',121,55); ctx.strokeText('z',133,42); ctx.fillText('z',133,42);
  } else if (sick && mood === 'idle') {
    const drift = Math.sin(elapsed*2)*2;
    paint(() => {ctx.moveTo(125,48+drift);ctx.bezierCurveTo(118,38+drift,140,41+drift,136,50+drift);
      ctx.quadraticCurveTo(130,56+drift,126,51+drift);},null,'#b0c68a',2.2);
    oval(142,37+drift,2.2,2.2,'#d9df9a',line,1);
  } else if (condition === 'hungry' && mood === 'idle') {
    oval(130,50,7,6,'#f9d8a6',line,1.4);
    paint(() => {ctx.moveTo(128,48);ctx.lineTo(132,48);ctx.moveTo(127,51);ctx.lineTo(133,51);},null,'#a56c57',1.2);
  }
}
