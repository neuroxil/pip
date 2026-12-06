export const themes = [
  { id:'forest', name:'Forest', accent:'#d2e8b8', background:'#19211e', dark:true },
  { id:'midnight', name:'Midnight', accent:'#a9c7ff', background:'#171c2b', dark:true },
  { id:'lagoon', name:'Lagoon', accent:'#8de4df', background:'#102522', dark:true },
  { id:'plum', name:'Plum', accent:'#e4bce9', background:'#2b1b2d', dark:true },
  { id:'paper', name:'Paper', accent:'#446f54', background:'#f8f3e8', dark:false },
  { id:'peach', name:'Peach', accent:'#963e5d', background:'#fff0eb', dark:false }
] as const;

export const breeds = [
  {id:'orange',name:'Orange tabby',description:'Pip’s original orange coat and stripes'},
  {id:'persian',name:'Persian',description:'Fluffy cream coat and short muzzle'},
  {id:'scottish',name:'Scottish Fold',description:'Folded ears and a soft gray coat'},
  {id:'dsh',name:'Domestic Shorthair',description:'Black tuxedo coat and white toes'},
  {id:'british',name:'British Shorthair',description:'Round cheeks and a blue-gray coat'},
  {id:'siamese',name:'Siamese',description:'Dark points, long ears, and blue eyes'},
  {id:'maine',name:'Maine Coon',description:'Warm brown fur, a ruff, and tufted ears'},
  {id:'calico',name:'Calico',description:'A white coat with orange and charcoal patches'},
  {id:'sphynx',name:'Sphynx',description:'Large ears, pink skin, and forehead wrinkles'}
] as const;

export type ThemeId = typeof themes[number]['id'];
export type BreedId = typeof breeds[number]['id'];
export type Appearance = {
  theme: ThemeId;
  accents: Partial<Record<ThemeId,string>>;
  breed: BreedId;
  alwaysOnTop: boolean;
};

export function normalizeAppearance(input: unknown): Appearance {
  const saved = input && typeof input === 'object' && !Array.isArray(input) ? input as Partial<Appearance> : {};
  const theme = themes.find(item => item.id === saved.theme)?.id ?? 'forest';
  const breed = breeds.find(item => item.id === saved.breed)?.id ?? 'orange';
  const accents: Appearance['accents'] = {};
  for (const option of themes) {
    const color = saved.accents?.[option.id];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) accents[option.id] = color.toLowerCase();
  }
  return {theme,accents,breed,alwaysOnTop:saved.alwaysOnTop !== false};
}
