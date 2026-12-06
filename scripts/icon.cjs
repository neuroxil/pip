const fs = require('node:fs');
const path = require('node:path');
const { deflateSync, crc32 } = require('node:zlib');

const size = 256;
const pixels = Buffer.alloc((size * 4 + 1) * size);
const colors = {
  dark: [56, 34, 35, 255], coat: [245, 160, 86, 255], ear: [203, 111, 104, 255],
  muzzle: [255, 226, 177, 255], nose: [168, 82, 79, 255]
};
const ellipse = (x,y,cx,cy,rx,ry) => ((x-cx)/rx)**2+((y-cy)/ry)**2 <= 1;
function triangle(x,y,a,b,c) {
  const cross = (p,q) => (x-q[0])*(p[1]-q[1])-(p[0]-q[0])*(y-q[1]);
  const parts = [cross(a,b),cross(b,c),cross(c,a)];
  return parts.every(i=>i>=0) || parts.every(i=>i<=0);
}
const left = [[20,11],[21,56],[57,39]], right = [[80,11],[79,56],[43,39]];
for (let row=0; row<size; row++) {
  for (let col=0; col<size; col++) {
    const x = col / size * 100, y = row / size * 100;
    const e = (cx,cy,rx,ry) => ellipse(x,y,cx,cy,rx,ry);
    const t = points => triangle(x,y,...points);
    let color;
    if (e(50,58,40,33) || t(left) || t(right)) color = colors.dark;
    if (e(50,58,37,29.8) || t([[23,18],[24,54],[52,40]]) || t([[77,18],[76,54],[48,40]])) color = colors.coat;
    if (t([[26,25],[27,42],[39,39]]) || t([[74,25],[73,42],[61,39]])) color = colors.ear;
    if (e(49.6,70,26,15)) color = colors.muzzle;
    if (e(34,56,4.7,6) || e(65,56,4.7,6) || e(50,66.8,5.4,3.7)) color = colors.dark;
    if (e(50,66.2,4,2.4)) color = colors.nose;
    if (e(33,53.5,1.35,1.45) || e(64,53.5,1.35,1.45)) color = colors.muzzle;
    if (color) pixels.set(color,row*(size*4+1)+1+col*4);
  }
}
function chunk(name, data) {
  const type = Buffer.from(name);
  const prefix = Buffer.alloc(4), footer = Buffer.alloc(4);
  prefix.writeUInt32BE(data.length);
  footer.writeUInt32BE(crc32(Buffer.concat([type,data])));
  return Buffer.concat([prefix,type,data,footer]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(size); header.writeUInt32BE(size,4); header[8]=8; header[9]=6;
const png = Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))
]);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(1,2); ico.writeUInt16LE(1,4);
ico.writeUInt16LE(1,10); ico.writeUInt16LE(32,12);
ico.writeUInt32LE(png.length,14); ico.writeUInt32LE(22,18);
fs.writeFileSync(path.join(__dirname,'..','ui','pip.png'),png);
fs.writeFileSync(path.join(__dirname,'..','ui','pip.ico'),Buffer.concat([ico,png]));
