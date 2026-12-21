// Verify a .psd: layer names (as stored), sizes, and sample pixel colour of some layers.
// Usage: node tools/psd_verify.mjs out/endfield_operator.psd
import fs from 'node:fs';
import { readPsd } from 'ag-psd';

const psd = readPsd(fs.readFileSync(process.argv[2]), { useImageData: true, skipThumbnail: true });
console.log('canvas', psd.width + 'x' + psd.height, 'layers', psd.children.length, 'composite?', !!psd.imageData);
psd.children.forEach((c, i) => {
  console.log(String(i).padStart(2, '0'), c.name, `${c.left},${c.top},${c.right},${c.bottom}`, 'opacity', c.opacity, 'hidden', !!c.hidden);
});
// composite pixel probe at title centre (should be bright)
const comp = psd.imageData?.data;
if (comp) {
  const x = Math.round(psd.width * 0.5), y = Math.round(psd.height * 0.08);
  const idx = (y * psd.width + x) * 4;
  console.log('composite probe @title', [comp[idx], comp[idx + 1], comp[idx + 2], comp[idx + 3]]);
}
