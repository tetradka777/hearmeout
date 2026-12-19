import sharp from 'sharp';

// No remote fetch or SVG parser. Decode just one bounded raster and strip metadata.
export async function safeImage(value: string, limitKb: number) {
  if (value.length > limitKb * 1024) return;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return;
  const bytes = Buffer.from(match[2], 'base64');
  const type = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'jpeg'
    : bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' ? 'png'
    : bytes.toString('latin1',0,4)==='RIFF' && bytes.toString('latin1',8,12)==='WEBP' ? 'webp' : null;
  if (type !== match[1]) return;
  try {
    const image = sharp(bytes, { limitInputPixels: 8000000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== type || (metadata.pages ?? 1) !== 1) return;
    const out = await image.rotate().resize(1400,1400,{fit:'inside', withoutEnlargement:true}).webp({quality:82}).toBuffer();
    const url = 'data:image/webp;base64,' + out.toString('base64');
    if (url.length <= limitKb * 1024) return url;
  } catch { return; }
}
