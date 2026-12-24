/** Texture-array layers. Each is 128x128 px covering 4x4 m unless it is a fitted atlas. */
const names = [
  'plain', 'grass', 'forest', 'dirt', 'asphalt', 'sidewalk', 'concrete', 'siding', 'brick', 'shingle',
  'woodfloor', 'carpet', 'tile', 'lino', 'plaster', 'wallpaper', 'grain', 'planks', 'fabric', 'metal',
  'rust', 'corrug', 'bark', 'leaf', 'pine', 'tufts', 'decalA', 'decalB', 'paint', 'skid', 'art', 'signs',
  'chain', 'stone', 'floral', 'human',
] as const;
export type LayerName = (typeof names)[number];
export const L = Object.fromEntries(names.map((n, i) => [n, i])) as Record<LayerName, number>;
export const LAYER_COUNT = names.length;
/** Layers whose texels can be transparent. */
export const ALPHA_LAYERS = ['leaf', 'pine', 'tufts', 'decalA', 'decalB', 'paint', 'skid', 'signs', 'chain'];
