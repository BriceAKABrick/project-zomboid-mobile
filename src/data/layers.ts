/** Texture-array layers. Each is 128x128 px covering 4x4 m unless it is a fitted atlas. */
const names = [
  'plain', 'grass', 'forest', 'dirt', 'asphalt', 'sidewalk', 'concrete', 'siding', 'brick', 'shingle',
  'woodfloor', 'carpet', 'tile', 'lino', 'plaster', 'wallpaper', 'grain', 'planks', 'fabric', 'metal',
  'rust', 'corrug', 'bark', 'leaf', 'pine', 'tufts', 'decalA', 'decalB', 'paint', 'skid', 'art', 'signs',
  'chain', 'stone', 'floral', 'human',
  'items0', 'items1', 'items2', 'z0', 'z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10', 'z11', 'items3', 'items4', 'town', 'gravel',
] as const;
export type LayerName = (typeof names)[number];
export const L = Object.fromEntries(names.map((n, i) => [n, i])) as Record<LayerName, number>;
export const LAYER_COUNT = names.length;
/** Layers whose texels can be transparent. */
export const ALPHA_LAYERS = ['leaf', 'pine', 'tufts', 'decalA', 'decalB', 'paint', 'skid', 'signs', 'chain', 'items0', 'items1', 'items2', 'items3', 'items4'];
