'use strict';

function accentColors(accent, background, dark) {
  const channels = color => color.slice(1).match(/../g).map(part => parseInt(part,16));
  const luminance = parts => {
    const [red,green,blue] = parts.map(value => {
      const step = value / 255;
      return step <= .04045 ? step / 12.92 : ((step + .055) / 1.055) ** 2.4;
    });
    return .2126 * red + .7152 * green + .0722 * blue;
  };
  const ratio = (a,b) => (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
  const source = channels(accent);
  const base = luminance(channels(background));
  const toward = dark ? 255 : 0;
  let content = source;
  for (let amount = 1; amount <= 20 && ratio(luminance(content),base) < 5.5; amount++) {
    const fraction = amount / 20;
    content = source.map(value => Math.round(value * (1-fraction) + toward * fraction));
  }
  const accentLuminance = luminance(source);
  return {
    fill:accent,
    ink:ratio(accentLuminance,0) >= ratio(accentLuminance,1) ? '#000000' : '#ffffff',
    text:'#' + content.map(part => part.toString(16).padStart(2,'0')).join('')
  };
}

if (typeof module !== 'undefined') module.exports = {accentColors};
