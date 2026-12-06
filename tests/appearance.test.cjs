const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { breeds,themes,normalizeAppearance } = require('../dist/appearance.js');
const { normalizeAutoNap, initial } = require('../dist/model.js');
const { calculate } = require('../dist/tools.js');
const { accentColors } = require('../ui/theme.js');

test('appearance defaults preserve the original cat and keep accent colors per theme', () => {
  assert.deepEqual(normalizeAppearance(undefined),{theme:'forest',accents:{},breed:'orange',alwaysOnTop:true});
  assert.deepEqual(normalizeAppearance({
    theme:'paper',breed:'persian',alwaysOnTop:false,
    accents:{paper:'#123ABC',lagoon:'#F40A00',forest:'transparent',extra:'#ffffff'}
  }),{theme:'paper',breed:'persian',alwaysOnTop:false,accents:{paper:'#123abc',lagoon:'#f40a00'}});
  assert.deepEqual(normalizeAppearance({theme:'unknown',breed:'__proto__'}),normalizeAppearance(undefined));
});

test('selected accent colors preserve readable text on light and dark themes', () => {
  const luminance = color => color.slice(1).match(/../g).map(part => parseInt(part,16) / 255)
    .map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4)
    .reduce((total,value,index) => total+value*[.2126,.7152,.0722][index],0);
  const ratio = (first,second) => {
    const values = [luminance(first),luminance(second)];
    return (Math.max(...values)+.05)/(Math.min(...values)+.05);
  };
  for (const theme of themes) {
    for (const accent of [theme.accent,'#000000','#ffffff','#777777','#ff00a2']) {
      const result = accentColors(accent,theme.background,theme.dark);
      assert.equal(result.fill,accent);
      assert.ok(ratio(result.fill,result.ink) >= 4.5);
      assert.ok(ratio(theme.background,result.text) >= 5.5);
    }
  }
});

test('all nine breeds draw distinctly in each supported pose', () => {
  const source = readFileSync(path.join(__dirname,'../ui/cat.js'),'utf8');
  const context = vm.createContext({});
  vm.runInContext(source,context);
  const fingerprints = new Set();
  for (const breed of breeds) {
    for (const pose of ['idle','purr','thinking','nap','play','treat','feed','medicine','wave','stretch','groom']) {
      const ops = [];
      const gradient = {addColorStop:(...args) => ops.push(['gradient',...args])};
      const canvasContext = new Proxy({},{
        get:(_,key) => key === 'createLinearGradient' ? () => gradient : (...args) => ops.push([key,...args]),
        set:(_,key,value) => { if (typeof value === 'string') ops.push([key,value]); return true; }
      });
      context.canvas = {width:328,height:300,getContext:() => canvasContext};
      context.styleId = breed.id;
      context.pose = pose;
      vm.runInContext('drawCat(canvas, 0, pose, true, styleId, .55, "sick")',context);
      assert.ok(ops.length > 70);
      if (pose === 'idle') fingerprints.add(JSON.stringify(ops));
    }
  }
  assert.equal(fingerprints.size,breeds.length);
});

test('food care animations draw distinct paw, mouth, and finishing stages', () => {
  const context = vm.createContext({});
  vm.runInContext(readFileSync(path.join(__dirname,'../ui/cat.js'),'utf8'),context);
  const sample = (pose,time) => vm.runInContext('sampleCatAction(' + JSON.stringify(pose) + ',' + time + ')',context);
  const offered = sample('treat',.12);
  const eating = sample('treat',.55);
  assert.ok(offered.item.x > eating.item.x);
  assert.equal(eating.paws.length,2);
  assert.ok(eating.paws.every(paw => paw.y < paw.fromY));
  assert.ok(eating.mouth > .7);
  const chewed = sample('treat',.66);
  assert.equal(chewed.item,null);
  assert.ok(chewed.crumbs > 0);
  assert.ok(sample('feed',.55).headY > 10);
  assert.ok(sample('feed',.62).item.count < sample('feed',.22).item.count);
  assert.equal(sample('medicine',.4).item.kind,'capsule');
  assert.ok(sample('medicine',.88).sparkle > 0);
  assert.ok(sample('stretch',.47).bodyDrop > 3);
  assert.ok(sample('groom',.55).paws[0].y < 110);
});

test('automatic naps keep the old default and accept Never and each visible delay', () => {
  assert.equal(initial().preferences.autoNapSeconds,80);
  assert.equal(normalizeAutoNap(undefined),80);
  for (const delay of [0,30,80,180,300]) assert.equal(normalizeAutoNap(delay),delay);
  for (const invalid of ['30',-5,86,Infinity]) assert.equal(normalizeAutoNap(invalid),80);
});

test('calculator rejects adjacent numbers that previously merged across a space', () => {
  assert.throws(() => calculate('1 2'),/Separate numbers/);
  assert.throws(() => calculate('3 .5'),/Separate numbers/);
  assert.equal(calculate('4 + 2 * ( 3 - 1 )'),8);
});
