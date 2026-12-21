// Build a layered PSD from rasterized layer PNGs.
// Usage: node tools/psd_writer.mjs <job.json>
// job.json: { width, height, out, compositePng?, layers:[{name, png, opacity?, blend?, hidden?}] }
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { writePsdBuffer, readPsd } from 'ag-psd';

const BLEND = {
  normal: 'normal', multiply: 'multiply', screen: 'screen', overlay: 'overlay',
  softLight: 'soft light', lighten: 'lighten', darken: 'darken', colorDodge: 'color dodge',
  difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation',
  color: 'color', luminosity: 'luminosity',
};

function readImageData(file) {
  const png = PNG.sync.read(fs.readFileSync(file));
  return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length) };
}

const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const children = [];
for (const l of job.layers) {
  const imageData = readImageData(l.png);
  children.push({
    name: l.name || 'Layer',
    imageData,
    left: 0,
    top: 0,
    right: job.width,
    bottom: job.height,
    opacity: l.opacity === undefined ? 1 : l.opacity,
    blendMode: BLEND[l.blend || 'normal'] || 'normal',
    hidden: !!l.hidden,
    // transparency shapes layer is the safest for arbitrary raster layers
    transparencyProtected: false,
  });
}

const psd = { width: job.width, height: job.height, children };
if (job.compositePng) psd.imageData = readImageData(job.compositePng);

const buf = writePsdBuffer(psd, { generateThumbnail: false, noBackground: true });
fs.mkdirSync(path.dirname(job.out), { recursive: true });
fs.writeFileSync(job.out, buf);
const check = readPsd(buf, { skipLayerImageData: true, skipCompositeImageData: true });
console.log(JSON.stringify({ out: job.out, bytes: buf.length, width: check.width, height: check.height, layers: check.children.map(c => c.name) }));
