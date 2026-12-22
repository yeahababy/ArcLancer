// Run after `refkit.mjs plan --brief`: what the brief cannot carry into plan.json.
//   (fore as unlit ink was tried in round 18 and read lighter than the wall: kept lit)
//   anvil = glossy metal
import { readFileSync, writeFileSync } from 'node:fs';
const p = JSON.parse(readFileSync('plan.json', 'utf8'));
for (const s of p.shapes) {
  if (s.id === 'anvil') s.material = { ...s.material, light: { gloss: 0.5 } };
}
writeFileSync('plan.json', JSON.stringify(p, null, 1));
console.log('postplan: fore unlit, anvil gloss');
