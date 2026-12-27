import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import manifest from '../app/manifest';
import { siteMetadata } from './siteMeta';

test('installed app and browser icons use versioned opaque black backgrounds with the original red mark', async () => {
  const meta = siteMetadata('en').icons as { apple: {url:string}[]; icon: {url:string}[] };
  const assets = [...manifest().icons ?? [], {src:meta.apple[0].url,sizes:'180x180'}, {src:meta.icon[0].url,sizes:'48x48'}];
  assert.equal(assets.length,5);
  for(const entry of assets){
    assert.match(entry.src,/^\/brand\/red-loop-black-/);
    const file=path.join(process.cwd(),'public',entry.src.slice(1));
    const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const size=Number(entry.sizes?.split('x')[0]);
    assert.equal(info.width,size);assert.equal(info.height,size);
    let red=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      assert.equal(data[i+3],255,'opaque icon');
      if(x===0||y===0||x===size-1||y===size-1)assert.deepEqual([...data.subarray(i,i+3)],[0,0,0],'black edge');
      if(data[i]>100&&data[i]>data[i+1]*1.3&&data[i]>data[i+2]*1.05)red++;
      if('purpose' in entry&&entry.purpose==='maskable'&&(x-(size-1)/2)**2+(y-(size-1)/2)**2>(size*.4)**2)assert.equal(data[i]+data[i+1]+data[i+2],0,'maskable art stays inside the safe circle');
    }
    assert.ok(red>size*size*.03,'visible red mark');
  }
});

// Turbopack's strict ICO decoder requires the embedded image to be RGBA.
test('legacy favicon embeds an opaque RGBA PNG compatible with the hosting compiler', async () => {
  const {readFile}=await import('node:fs/promises');
  const ico=await readFile(path.join(process.cwd(),'src/app/favicon.ico'));
  assert.equal(ico.readUInt16LE(2),1);
  const offset=ico.readUInt32LE(18),size=ico.readUInt32LE(14);
  const png=ico.subarray(offset,offset+size);
  assert.equal(png.readUInt8(25),6,'PNG IHDR color type must be RGBA');
  const {data,info}=await sharp(png).raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[48,48,4]);
  assert.deepEqual([...data.subarray(0,4)],[0,0,0,255]);
});
