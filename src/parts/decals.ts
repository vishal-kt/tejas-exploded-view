import * as THREE from 'three';

/**
 * Generates Indian Air Force roundel CanvasTexture (Saffron - White - Green).
 */
export function createIAFRoundelTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Low-vis matte toned / crisp ceremonial IAF roundel
  ctx.beginPath();
  ctx.arc(c, c, size * 0.47, 0, Math.PI * 2);
  ctx.fillStyle = '#FF9933'; // India Saffron
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, size * 0.315, 0, Math.PI * 2);
  ctx.fillStyle = '#F7F8FA'; // White
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, size * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#138808'; // India Green
  ctx.fill();

  // Subtle thin dark border for crisp legibility on light grey airframe
  ctx.beginPath();
  ctx.arc(c, c, size * 0.47, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(30,35,45,0.22)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates Indian Air Force vertical tail fin flash (Saffron | White | Green).
 */
export function createIAFFinFlashTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FF9933';
  ctx.fillRect(0, 0, w / 3, h);

  ctx.fillStyle = '#F7F8FA';
  ctx.fillRect(w / 3, 0, w / 3, h);

  ctx.fillStyle = '#138808';
  ctx.fillRect((w / 3) * 2, 0, w / 3 + 1, h);

  ctx.strokeStyle = 'rgba(20, 25, 32, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates crisp stencil text decal ("TEJAS", "LA-5018", etc.) on transparent background.
 */
export function createTextDecalTexture(
  text: string,
  opts: { fontSize?: number; italic?: boolean; color?: string; tracking?: number } = {}
): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const fontSize = opts.fontSize ?? 64;
  const style = opts.italic ? 'italic ' : '';
  ctx.font = `${style}700 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = opts.color ?? '#272c35';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (opts.tracking && opts.tracking > 0) {
    const chars = text.split('');
    const totalW = chars.reduce((acc, ch) => acc + ctx.measureText(ch).width + opts.tracking!, -opts.tracking!);
    let x = (w - totalW) / 2;
    for (const ch of chars) {
      const cw = ctx.measureText(ch).width;
      ctx.fillText(ch, x + cw / 2, h / 2);
      x += cw + opts.tracking;
    }
  } else {
    ctx.fillText(text, w / 2, h / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
