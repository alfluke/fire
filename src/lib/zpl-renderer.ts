import pako from 'pako';

interface ZplRenderOptions {
  zpl: string;
  dpi: number;
  media: {
    widthIn: number;
    heightIn: number;
  };
  orientation: '0' | '90';
}

export interface ZplRenderOutput {
  imageDataUrl: string;
  widthPx: number;
  heightPx: number;
  logs: string[];
  orientation: '0' | '90';
  dpi: number;
}

interface ZplImage {
  name: string;
  width: number;
  height: number;
  data: Uint8Array;
}

const MAX_INFLATED_SIZE = 8 * 1024 * 1024; // 8 MB
const MAX_DIMENSION_PX = 10000; // 10k pixels

export async function zplRender(options: ZplRenderOptions): Promise<ZplRenderOutput> {
  const { zpl, dpi, media, orientation: finalOrientation } = options;
  const logs: string[] = [];
  const imageCache = new Map<string, ZplImage>();
  let currentPosition = { x: 0, y: 0 };
  
  if (!zpl.includes('^XA') || !zpl.includes('^XZ')) {
    logs.push("WARN: ZPL should be wrapped in ^XA and ^XZ commands.");
  }
  
  const mediaWidthPx = Math.round(media.widthIn * dpi);
  const mediaHeightPx = Math.round(media.heightIn * dpi);

  if (mediaWidthPx > MAX_DIMENSION_PX || mediaHeightPx > MAX_DIMENSION_PX) {
      throw new Error(`Media dimensions exceed maximum of ${MAX_DIMENSION_PX}px.`);
  }

  const intermediateCanvas = document.createElement('canvas');
  const maxDim = Math.max(mediaWidthPx, mediaHeightPx) * 2; // Make it large enough for rotations and off-label content
  intermediateCanvas.width = Math.min(maxDim, MAX_DIMENSION_PX);
  intermediateCanvas.height = Math.min(maxDim, MAX_DIMENSION_PX);
  const ctx = intermediateCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error("Could not create canvas context.");

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, intermediateCanvas.width, intermediateCanvas.height);
  
  const lines = zpl.split(/[\r\n]+/);

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('~DG')) {
      try {
        const dgRegex = /~DGR?:([^,]+),(\d+),(\d+),:Z64:([A-Za-z0-9+/=:]+)/;
        const match = trimmedLine.match(dgRegex);
        if (match) {
          const [, name, totalBytes, bytesPerLine, payload] = match;
          const graphicData = payload.split(':')[0]; // Ignore CRC
          const bpl = parseInt(bytesPerLine, 10);
          const total = parseInt(totalBytes, 10);
          
          const decoded = atob(graphicData);
          const compressed = new Uint8Array(decoded.length).map((_, i) => decoded.charCodeAt(i));
          
          if (compressed.length > MAX_INFLATED_SIZE) {
            logs.push(`WARN: Compressed data for ${name} is > 8MB, skipping.`);
            continue;
          }

          const inflated = pako.inflate(compressed);
          
          if (inflated.length !== total) {
              logs.push(`WARN: Inflated data size for ${name} (${inflated.length}) does not match total bytes (${total}).`);
          }

          imageCache.set(name, {
            name,
            width: bpl * 8,
            height: Math.floor(total / bpl),
            data: inflated,
          });
          logs.push(`INFO: Loaded image '${name}' (${bpl*8}x${Math.floor(total/bpl)}).`);
        }
      } catch (e) {
        logs.push(`ERROR: Failed to parse ~DG command. ${e instanceof Error ? e.message : e}`);
      }
    } else if (trimmedLine.startsWith('^FO')) {
      const parts = trimmedLine.substring(3).split(',');
      currentPosition = {
        x: parseInt(parts[0] || '0', 10),
        y: parseInt(parts[1] || '0', 10),
      };
    } else if (trimmedLine.startsWith('^XG')) {
        try {
            const xgRegex = /\^XGR?:([^,]+),(\d*),(\d*)/;
            const match = trimmedLine.match(xgRegex);
            if (match) {
                const [, name, scaleXStr, scaleYStr] = match;
                const scaleX = parseInt(scaleXStr || '1', 10);
                const scaleY = parseInt(scaleYStr || '1', 10);
                
                const image = imageCache.get(name);
                if (image) {
                    ctx.fillStyle = 'black';
                    for (let row = 0; row < image.height; row++) {
                        for (let col = 0; col < image.width; col++) {
                            const byteIndex = row * Math.ceil(image.width / 8) + Math.floor(col / 8);
                            const bitIndex = 7 - (col % 8);
                            if (byteIndex < image.data.length) {
                                const byte = image.data[byteIndex];
                                if ((byte >> bitIndex) & 1) {
                                    ctx.fillRect(
                                        currentPosition.x + col * scaleX,
                                        currentPosition.y + row * scaleY,
                                        scaleX,
                                        scaleY
                                    );
                                }
                            }
                        }
                    }
                    logs.push(`INFO: Drew image '${name}' at (${currentPosition.x}, ${currentPosition.y}) with scale ${scaleX}x${scaleY}.`);
                } else {
                    logs.push(`WARN: Image '${name}' not found in cache for ^XG command.`);
                }
            }
        } catch(e) {
             logs.push(`ERROR: Failed to draw ^XG image. ${e instanceof Error ? e.message : e}`);
        }
    } else if (trimmedLine.startsWith('^PO')) {
        logs.push(`WARN: ^PO command is ignored. Please use the 'Orientation' setting in the UI.`);
    }
  }

  // Create final canvas, clip, and orient
  const finalCanvas = document.createElement('canvas');
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) throw new Error("Could not create final canvas context.");

  const outputWidth = finalOrientation === '90' ? mediaHeightPx : mediaWidthPx;
  const outputHeight = finalOrientation === '90' ? mediaWidthPx : mediaHeightPx;

  finalCanvas.width = outputWidth;
  finalCanvas.height = outputHeight;

  finalCtx.fillStyle = 'white';
  finalCtx.fillRect(0, 0, outputWidth, outputHeight);
  
  if (finalOrientation === '90') {
      finalCtx.translate(outputWidth, 0);
      finalCtx.rotate(90 * Math.PI / 180);
  }
  
  finalCtx.drawImage(intermediateCanvas, 0, 0);

  return {
    imageDataUrl: finalCanvas.toDataURL('image/png'),
    widthPx: outputWidth,
    heightPx: outputHeight,
    logs,
    orientation: finalOrientation,
    dpi,
  };
}
