export const APP_NAME = "ZPL Viewer";
export const APP_DESCRIPTION = "Render ZPL code to a label preview. Download as PNG or PDF.";

// A valid ZPL example with a Z64 compressed image.
// This image is 96x126px. The `^XG` command scales it by 2x.
export const EXAMPLE_ZPL = `^XA
~DGR:SAMPLE.GRF,1512,12,:Z64:
eJxjYGBgEBRgZ2BgaGBgYGBg+F/AAQYYYIAhhvFE/P8PCwMDw38AAwP/gQEGGBiYGf4fGFg4GBj+f2BgYviPwcDw3w8DA8N/AAZ8AQD/RwsL:0E1C
^FO20,20
^XGR:SAMPLE.GRF,2,2^FS
^XZ
`;

export const DPI_OPTIONS = [203, 300, 600];
export const UNIT_OPTIONS = ["in", "mm"];

export const DEFAULT_DPI = 203;
export const DEFAULT_WIDTH = 4;
export const DEFAULT_HEIGHT = 6;
export const DEFAULT_UNIT = "in";
