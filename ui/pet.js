'use strict';

const control = document.querySelector('button');
const canvas = document.querySelector('canvas');
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let mood = 'idle';
let breed = 'orange';
let sleeping = false;
let condition = 'healthy';
let autoNapSeconds = 80;
let active = performance.now();
let effect = '';
let effectUntil = 0;
let effectStart = 0;
let capturedPointer = null;
let lastPaint = 0;
let lastPose = '';

function act(next) {
  active = performance.now();
  if (next === 'thinking') mood = next;
  if (next === 'idle') mood = next;
  if (next === 'sleep' || next === 'wake') {
    sleeping = next === 'sleep';
    effectUntil = 0;
  }
  if (Object.hasOwn(CAT_ACTION_MS,next)) {
    sleeping = false;
    effect = next;
    effectStart = active;
    effectUntil = active + CAT_ACTION_MS[next];
  }
}
window.pip.call('pet:state').then(settings => {
  reduced = !!settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  breed = settings.breed;
  sleeping = settings.sleeping;
  condition = settings.condition;
  autoNapSeconds = settings.autoNapSeconds ?? 80;
  if (settings.thinking) act('thinking');
});
window.pip.listen('mood',act);
window.pip.listen('breed',value => { breed = value; });
window.pip.listen('auto-nap',value => { autoNapSeconds = value; active = performance.now(); });
window.pip.listen('pet:condition',value => { condition = value; });
window.pip.listen('reduced',value => { reduced = !!value || matchMedia('(prefers-reduced-motion: reduce)').matches; });
function frame(now) {
  const idleNap = autoNapSeconds > 0 && now - active > autoNapSeconds * 1000;
  const pose = now < effectUntil ? effect : mood === 'thinking' ? mood : sleeping || idleNap ? 'nap' : 'idle';
  const key = [breed,pose,reduced,condition].join(',');
  if (key !== lastPose || (!reduced && now - lastPaint > 28)) {
    const progress = now < effectUntil ? (now-effectStart)/CAT_ACTION_MS[effect] : 0;
    drawCat(canvas,now/1000,pose,reduced,breed,progress,condition);
    lastPaint = now;
    lastPose = key;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
control.addEventListener('pointerdown', event => {
  if (event.button !== 0 || capturedPointer !== null) return;
  capturedPointer = event.pointerId;
  control.setPointerCapture(event.pointerId);
  void window.pip.call('pet:drag',{phase:'start'});
});
control.addEventListener('pointermove', event => {
  if (capturedPointer === event.pointerId) void window.pip.call('pet:drag',{phase:'move'});
});
async function finish(event, open) {
  if (capturedPointer !== event.pointerId) return;
  capturedPointer = null;
  const moved = await window.pip.call('pet:drag',{phase:'end'});
  if (!moved && open) { act('idle'); await window.pip.call('pet:open'); }
}
control.addEventListener('pointerup',event => void finish(event,true));
control.addEventListener('pointercancel',event => void finish(event,false));
control.addEventListener('lostpointercapture',event => void finish(event,false));
control.addEventListener('click', event => { if (event.detail === 0) void window.pip.call('pet:open'); });
control.addEventListener('contextmenu', event => { event.preventDefault(); void window.pip.call('pet:menu'); });
