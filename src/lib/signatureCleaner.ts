"use client";

/**
 * Automatically converts a photographed/scanned signature (even on grey or unevenly lit paper)
 * into a crisp, tight-cropped transparent PNG so ONLY the signature ink shows clearly.
 * If the image is already a transparent PNG (>20% transparent pixels), it is returned as-is.
 */
export async function cleanSignatureToPng(src: string): Promise<string> {
  if (!src || typeof window === "undefined") return src;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const maxW = 900;
        const maxH = 450;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(src);
          return;
        }
        if (w > maxW || h > maxH) {
          const scale = Math.min(maxW / w, maxH / h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
        }

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const totalPixels = w * h;

        // 1. If already transparent PNG (>20% transparent pixels), keep original untouched
        let transparentCount = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 200) transparentCount++;
        }
        if (transparentCount / totalPixels > 0.2) {
          resolve(src);
          return;
        }

        // 2. Estimate local paper background luminance on an 8x8 grid (handles shadows/uneven lighting)
        const gridX = 8;
        const gridY = 8;
        const cellW = Math.max(1, Math.ceil(w / gridX));
        const cellH = Math.max(1, Math.ceil(h / gridY));
        const gridBg = new Float32Array(gridX * gridY);

        for (let gy = 0; gy < gridY; gy++) {
          const y0 = gy * cellH;
          const y1 = Math.min(h, y0 + cellH);
          for (let gx = 0; gx < gridX; gx++) {
            const x0 = gx * cellW;
            const x1 = Math.min(w, x0 + cellW);
            const hist = new Uint32Array(256);
            let count = 0;
            for (let y = y0; y < y1; y += 2) {
              let idx = (y * w + x0) * 4;
              for (let x = x0; x < x1; x += 2) {
                const lum = Math.round(
                  0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
                );
                hist[lum]++;
                count++;
                idx += 8;
              }
            }
            // 65th percentile luminance in this cell = paper brightness
            const target = Math.floor(count * 0.65);
            let acc = 0;
            let pLum = 200;
            for (let l = 0; l < 256; l++) {
              acc += hist[l];
              if (acc >= target) {
                pLum = l;
                break;
              }
            }
            gridBg[gy * gridX + gx] = pLum;
          }
        }

        // Helper for smooth bilinear interpolation of local paper luminance
        const sampleLocalBg = (x: number, y: number): number => {
          const fx = Math.max(0, Math.min(gridX - 1, (x / w) * gridX - 0.5));
          const fy = Math.max(0, Math.min(gridY - 1, (y / h) * gridY - 0.5));
          const x0 = Math.floor(fx);
          const y0 = Math.floor(fy);
          const x1 = Math.min(gridX - 1, x0 + 1);
          const y1 = Math.min(gridY - 1, y0 + 1);
          const tx = fx - x0;
          const ty = fy - y0;
          const b00 = gridBg[y0 * gridX + x0];
          const b10 = gridBg[y0 * gridX + x1];
          const b01 = gridBg[y1 * gridX + x0];
          const b11 = gridBg[y1 * gridX + x1];
          return (
            b00 * (1 - tx) * (1 - ty) +
            b10 * tx * (1 - ty) +
            b01 * (1 - tx) * ty +
            b11 * tx * ty
          );
        };

        // 3. Remove paper background, preserve & sharpen ink strokes, track tight bounding box
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        let inkPixels = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const localBg = sampleLocalBg(x, y);
            const darkness = localBg - lum;
            const sat = Math.max(r, g, b) - Math.min(r, g, b);
            const inkStrength = Math.max(darkness, sat * 0.7);

            if (inkStrength < 18) {
              data[idx + 3] = 0;
            } else {
              const alpha = Math.min(255, Math.round(((inkStrength - 18) / 34) * 255));
              // Darken ink slightly so light ballpoint pen strokes look crisp on white form
              const darken = 0.72;
              data[idx] = Math.round(r * darken);
              data[idx + 1] = Math.round(g * darken);
              data[idx + 2] = Math.round(b * darken);
              data[idx + 3] = alpha;

              if (alpha > 40) {
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
                inkPixels++;
              }
            }
          }
        }

        // Fallback if almost no ink detected (e.g. blank image)
        if (inkPixels < 25 || maxX <= minX || maxY <= minY) {
          resolve(src);
          return;
        }

        ctx.putImageData(imgData, 0, 0);

        // 4. Tight-crop around the signature ink with subtle padding
        const pad = 10;
        const cx = Math.max(0, minX - pad);
        const cy = Math.max(0, minY - pad);
        const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
        const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

        const outCanvas = document.createElement("canvas");
        outCanvas.width = cw;
        outCanvas.height = ch;
        const outCtx = outCanvas.getContext("2d");
        if (!outCtx) {
          resolve(canvas.toDataURL("image/png"));
          return;
        }
        outCtx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
        resolve(outCanvas.toDataURL("image/png"));
      } catch {
        resolve(src);
      }
    };

    img.onerror = () => resolve(src);
    img.src = src;
  });
}
