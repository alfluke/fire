import getStream from 'get-stream';
import { render } from 'labelary';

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

export async function zplRender(options: ZplRenderOptions): Promise<ZplRenderOutput> {
  const { zpl, dpi, media, orientation } = options;

  const widthPx = Math.round(media.widthIn * dpi);
  const heightPx = Math.round(media.heightIn * dpi);

  try {
    const pngStream = render({
      zpl,
      dpmm: dpi / 25.4,
      width: media.widthIn,
      height: media.heightIn,
      rotate: orientation === '90' ? 90 : undefined
    });

    const pngBuffer = await getStream.buffer(pngStream);
    const imageDataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

    const finalWidth = orientation === '90' ? heightPx : widthPx;
    const finalHeight = orientation === '90' ? widthPx : heightPx;

    // A simple heuristic to check if the image is likely blank (mostly white)
    // This is not perfect but can catch common failure cases.
    const isLikelyBlank = pngBuffer.length < 500; // Small file size is a hint.
    
    const logs = ['Rendered with Labelary API.'];
    if (isLikelyBlank) {
        logs.push('Warning: Rendered image appears to be blank or very small. Check ZPL code for errors.');
    }


    return {
      imageDataUrl,
      widthPx: finalWidth,
      heightPx: finalHeight,
      logs,
      orientation,
      dpi,
    };
  } catch (error: any) {
    console.error('Labelary API Error:', error);
    let errorMessage = 'An unknown error occurred with the Labelary API.';
    if (error && error.message) {
      // The labelary package sometimes returns a helpful error message
      errorMessage = error.message;
    }
    throw new Error(errorMessage);
  }
}
