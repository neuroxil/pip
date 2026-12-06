const hour = 60 * 60 * 1000;
export const hungerDelay = 8 * hour;
export const sicknessDelay = 24 * hour;

export const petActions = {
  purr:'Pet the cat', treat:'Give a treat', feed:'Give food', medicine:'Give medicine',
  play:'Play', wave:'Wave', stretch:'Stretch', groom:'Groom', rest:'Nap'
} as const;
export type PetAction = keyof typeof petActions;
export type PetCondition = 'healthy' | 'hungry' | 'sick';
export type PetCare = { fedAt: number; recoveredAt: number; sick: boolean };

export function normalizePetCare(input: unknown, now: number): PetCare {
  const saved = input && typeof input === 'object' ? input as Partial<PetCare> : {};
  const timestamp = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(value,now) : fallback;
  return {fedAt:timestamp(saved.fedAt,now),recoveredAt:timestamp(saved.recoveredAt,0),sick:saved.sick === true};
}

export function advancePetCare(care: PetCare, now: number): PetCare {
  return !care.sick && now - Math.max(care.fedAt,care.recoveredAt) >= sicknessDelay
    ? {...care,sick:true} : care;
}

export function petCondition(care: PetCare, now: number): PetCondition {
  if (care.sick) return 'sick';
  return now - care.fedAt >= hungerDelay ? 'hungry' : 'healthy';
}

export function applyPetCare(care: PetCare, action: 'feed' | 'medicine', now: number): PetCare {
  const current = advancePetCare(care,now);
  if (action === 'feed') return {...current,fedAt:now};
  if (!current.sick) throw Error('Your cat feels fine. Medicine is available when they get sick.');
  return {...current,recoveredAt:now,sick:false};
}
