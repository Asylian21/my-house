// Svetlo v záhrade. Original ambient score for Dom, rendered once at authoring
// time. All notes and reverb wrap on a common sample clock. No runtime synth.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const bar = 8;
const harmony = [
  [38,50,57,61,64], [35,47,54,57,62], [31,43,54,59,62], [33,45,52,59,62],
  [38,45,54,61,66], [30,42,52,57,62], [31,43,50,57,59], [33,45,52,57,61],
  [35,47,54,62,69], [30,42,49,57,64], [31,43,50,59,66], [38,45,52,57,62],
  [28,40,50,54,59], [31,43,50,57,62], [33,45,52,59,64], [33,45,52,57,61],
  [38,50,57,62,66], [35,47,54,57,64], [31,43,50,59,62], [33,45,52,59,62],
];
const phrases = [
  [0.8,66], [2.4,69], [5.1,76], [10,74], [14,69], [18,71], [20.7,66], [24.9,64],
  [33,57],[34.8,62],[38.1,69],[44.5,64],[49.6,59],[51.8,62],[54.8,69],[57.7,71],[61,69],
  [66.1,74],[68.2,73],[71,69],[76.2,64],[82,62],[85.1,66],[89.6,57],[91.3,64],[94.2,66],
  [101,71],[103,74],[106,71],[111,62],[116.1,64],[118.5,69],[122.2,73],
  [128.8,66],[130.4,69],[133,76],[138.1,71],[143.4,66],[146,62],[149.5,57],[154.2,64],
];

export function render(rate = 32000) {
  const count = rate*bar*harmony.length;
  const left = new Float32Array(count), right = new Float32Array(count);
  const tau = Math.PI*2;
  let seed = 601226;
  function noise() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function note(start, key, gain, pan, felt) {
    const pitch = 440 * 2**((key-69)/12);
    const step = tau*pitch/rate;
    const spread = .0013 + .0007*noise();
    const phase = tau*noise();
    const offset = Math.round(start*rate);
    const duration = Math.round(rate*(felt ? 9 : 13.8));
    const a = gain*Math.sqrt(.5-.5*pan), b = gain*Math.sqrt(.5+.5*pan);
    let feltNoise = 0;
    for (let i=0; i<duration; i++) {
      const t = i/rate, angle = i*step;
      const end = Math.min(1,(duration-i)/rate);
      const n = (i+offset+count)%count;
      if (felt) {
        // Soft hammer, short upper partials, slowly beating steel strings.
        const env = (1-Math.exp(-94*t))*Math.exp(-.58*t)*end;
        const x = Math.sin(angle)+.52*Math.sin(angle*(1+spread))
          +Math.exp(-1.32*t)*(.32*Math.sin(angle*2.001)+.095*Math.sin(angle*3.004))
          +Math.exp(-3.2*t)*.063*Math.sin(angle*4.011);
        feltNoise += .17*(noise()-feltNoise);
        const sample = env*(x+.10*feltNoise*Math.exp(-52*t));
        left[n] += a*sample;
        right[n] += b*sample;
      } else {
        const bloom = Math.sin(Math.PI*i/duration);
        const amp = bloom*bloom*(.92+.08*Math.sin(1.71*t+phase));
        const wave = angle+phase+.14*Math.sin(1.68*t+phase);
        const base = Math.sin(wave)+.21*Math.sin(2*wave+.2)+.055*Math.sin(3*wave+phase);
        const overtone = .30*Math.sin(angle*(1+spread)+phase*.7);
        const shimmer = .28*Math.sin(angle*(1-spread)+phase*1.1);
        left[n] += a*amp*(base+overtone);
        right[n] += b*amp*(base+shimmer);
      }
    }
  }
  harmony.forEach((keys,i) => keys.forEach((key,j) => {
    note(i*bar-2.85+noise()*.58,key,[.28,.15,.16,.148,.103][j]*(1+.075*noise()),[0,-.31,.38,-.54,.59][j],false);
  }));
  for (const [time,key] of phrases)
    note(time,key,(.19+noise()*.042)*Math.min(1,580/(440*2**((key-69)/12))),.27*noise(),true);

  // Diffuse stereo tail with a unitary Householder feedback matrix.
  // Pre-roll the previous tail so sample zero has the same room as the end.
  const lines = [1301,1559,1801,2029,2269,2663,3019,3433].map(n=>new Float32Array(Math.round(n*rate/32000)));
  const filtered = new Float64Array(8);
  let squares = 0, peak = 0;
  for (let i=-16*rate; i<count; i++) {
    const k = (i+count)%count;
    let sum = 0;
    for (let j=0;j<8;j++) {
      const line = lines[j];
      filtered[j] += .35*(line[(i+16*rate)%line.length]-filtered[j]);
      sum += filtered[j];
    }
    for (let j=0;j<8;j++) {
      const line = lines[j];
      line[(i+16*rate)%line.length] = (j%2 ? right[k] : left[k])*(j&2 ? -.10 : .10)
        +.862*(filtered[j]-.25*sum);
    }
    if (i<0) continue;
    const l=left[k]+.44*(filtered[0]-filtered[4]+filtered[3]+filtered[6]);
    const r=right[k]+.44*(filtered[1]-filtered[5]+filtered[2]+filtered[7]);
    left[k]=l;right[k]=r;
    squares+=l*l+r*r;
    peak=Math.max(peak,Math.abs(l),Math.abs(r));
  }
  const rms=Math.sqrt(squares/(count*2));
  const scale=Math.min(.76/peak,.115/rms);
  const wav=Buffer.alloc(44+count*4);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28);wav.writeUInt16LE(4,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*4,40);
  for (let i=0;i<count;i++) {
    wav.writeInt16LE(Math.round(32767*scale*left[i]),44+4*i);
    wav.writeInt16LE(Math.round(32767*scale*right[i]),46+4*i);
  }
  const seam = Math.max(...[left,right].map(v=>Math.abs(v[0]-v[count-1])*scale));
  const stats = {rate,seconds:count/rate,peak:peak*scale,rms:rms*scale,seam};
  assert(stats.peak<=.761 && stats.rms>.07 && stats.seam<.025);
  return {wav,stats};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert(process.env.DOM_VISUAL_OUTPUT,'Specify the working Unreal release');
  const {wav,stats}=render();
  await writeFile(resolve(process.env.DOM_VISUAL_OUTPUT,'S_DomGarden.wav'), wav);
  console.log(stats);
}
