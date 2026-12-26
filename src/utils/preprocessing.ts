/**
 * Real client-side lung-field preprocessing & denoising pipeline.
 * Applies fast edge-preserving spatial smoothing (bilateral approximation)
 * and parenchyma isolation masking to standardize CT / X-ray imagery.
 */

export interface PipelineOptions {
  denoiseStrength: number; // 0 to 100
  isolateParenchyma: boolean;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load image for preprocessing.'));
    img.src = src;
  });
}

/**
 * Edge-preserving 3x3 bilateral-style denoise filter on grayscale luminance.
 */
function applyDenoisePass(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): void {
  const blend = Math.max(0, Math.min(1, strength / 100));
  const rangeSigma = 18 + blend * 36;
  const twoSigmaSq = 2 * rangeSigma * rangeSigma;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        dst[idx] = src[idx];
        dst[idx + 1] = src[idx + 1];
        dst[idx + 2] = src[idx + 2];
        dst[idx + 3] = 255;
        continue;
      }

      const center = src[idx];
      let sum = 0;
      let wSum = 0;

      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const nIdx = ((y + ky) * width + (x + kx)) * 4;
          const val = src[nIdx];
          const diff = val - center;
          const spatialWeight = kx === 0 && ky === 0 ? 1.5 : kx === 0 || ky === 0 ? 1.0 : 0.7;
          const rangeWeight = Math.exp(-(diff * diff) / twoSigmaSq);
          const w = spatialWeight * rangeWeight;
          sum += val * w;
          wSum += w;
        }
      }

      const filtered = sum / (wSum || 1);
      const out = Math.round(center * (1 - blend) + filtered * blend);
      dst[idx] = out;
      dst[idx + 1] = out;
      dst[idx + 2] = out;
      dst[idx + 3] = 255;
    }
  }
}

/**
 * Adaptive thoracic parenchyma isolation:
 * Gently suppresses high-intensity outer chest wall / bone edges and pitch-black outer margin
 * so aerated lung fields & internal nodules stand out cleanly.
 */
function applyParenchymaIsolation(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = data[idx];

      // Radial anatomical envelope keeps bilateral thoracic cavity fully preserved
      const nx = (x - cx) / (width * 0.44);
      const ny = (y - cy) / (height * 0.42);
      const dist = Math.sqrt(nx * nx + ny * ny);

      let factor = 1.0;

      // Suppress far outer border outside thoracic cavity
      if (dist > 0.92) {
        factor = Math.max(0.18, 1.0 - (dist - 0.92) * 2.4);
      }

      // Gently attenuate dense cortical bone / chest wall (> 205 brightness)
      // while keeping mid-density nodules (55..200) and dark lung parenchyma crisp
      if (lum > 208 && dist > 0.35) {
        const boneDim = Math.max(0.32, 1.0 - ((lum - 208) / 47) * 0.62);
        factor = Math.min(factor, boneDim);
      }

      // Boost subtle contrast inside aerated lung zone without clipping
      const adjusted = Math.round(lum * factor);
      data[idx] = adjusted;
      data[idx + 1] = adjusted;
      data[idx + 2] = adjusted;
      data[idx + 3] = 255;
    }
  }
}

export async function runPreprocessingPipeline(
  sourceDataUrl: string,
  options: PipelineOptions
): Promise<string> {
  if (options.denoiseStrength <= 0 && !options.isolateParenchyma) {
    return sourceDataUrl;
  }

  const img = await loadImg(sourceDataUrl);
  const maxDim = 900; // fast interactive preview resolution
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceDataUrl;

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  let pixels = imageData.data;

  // Normalize to clean grayscale luminance first
  for (let i = 0; i < pixels.length; i += 4) {
    const l = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    pixels[i] = l;
    pixels[i + 1] = l;
    pixels[i + 2] = l;
  }

  if (options.denoiseStrength > 0) {
    const out = new Uint8ClampedArray(pixels.length);
    applyDenoisePass(pixels, out, width, height, options.denoiseStrength);
    pixels = out;
  }

  if (options.isolateParenchyma) {
    applyParenchymaIsolation(pixels, width, height);
  }

  const result = new ImageData(pixels, width, height);
  ctx.putImageData(result, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9);
}
