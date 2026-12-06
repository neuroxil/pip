const assert = require('node:assert/strict');
const test = require('node:test');
const { hungerDelay,sicknessDelay,normalizePetCare,advancePetCare,applyPetCare,petCondition,petActions } = require('../dist/pet-care.js');

test('upgrades start with a healthy cat and clock changes cannot create future meals', () => {
  const now = new Date('2026-12-04T12:00:00Z').getTime();
  assert.deepEqual(normalizePetCare(undefined,now),{fedAt:now,recoveredAt:0,sick:false});
  assert.equal(normalizePetCare({fedAt:now+1000},now).fedAt,now);
  assert.equal(normalizePetCare({fedAt:'yesterday'},now).fedAt,now);
});

test('a missed meal can cause sickness, feeding keeps sickness visible, and medicine clears it', () => {
  const now = new Date('2026-12-04T12:00:00Z').getTime();
  const start = normalizePetCare(undefined,now);
  assert.equal(petCondition(start,now+hungerDelay),'hungry');
  const due = now+sicknessDelay;
  const sick = advancePetCare(start,due);
  assert.equal(petCondition(sick,due),'sick');
  const fed = applyPetCare(sick,'feed',due);
  assert.equal(petCondition(fed,due),'sick');
  assert.throws(() => applyPetCare(start,'medicine',now),/feels fine/);
  const recovered = applyPetCare(fed,'medicine',due+1000);
  assert.equal(petCondition(advancePetCare(recovered,due+2000),due+2000),'healthy');
  assert.equal(petCondition(advancePetCare(recovered,due+1000+sicknessDelay),due+1000+sicknessDelay),'sick');
  for (const action of ['purr','treat','feed','medicine','stretch','groom','rest']) assert.ok(petActions[action]);
});
