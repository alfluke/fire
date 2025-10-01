'use server';

import * as z from 'zod';

const formSchema = z.object({
  zpl: z.string().min(1, "ZPL code cannot be empty."),
  dpi: z.number().int(),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(["in", "mm"]),
  orientation: z.enum(["0", "90"]),
});

type FormData = z.infer<typeof formSchema>;

function dpiToDpmm(dpi: number): number {
    switch (dpi) {
        case 203: return 8;
        case 300: return 12;
        case 600: return 24;
        default: return 8; // Default to 8 dpmm (203 dpi)
    }
}

export async function renderZplAction(data: FormData): Promise<string> {
    const { zpl, dpi, width, height, orientation, unit } = data;

    // Use inches for the Labelary API
    const widthIn = unit === 'mm' ? width / 25.4 : width;
    const heightIn = unit === 'mm' ? height / 25.4 : height;
    
    const dpmm = dpiToDpmm(dpi);
    const url = `https://api.labelary.com/v1/printers/${dpmm}dpmm/labels/${widthIn}x${heightIn}/${orientation === '90' ? 1 : 0}/`;

    const headers = new Headers();
    headers.append('Accept', 'image/png');
    // Labelary API expects ZPL as raw text in the body
    headers.append('Content-Type', 'text/plain');

    const request = new Request(url, {
        method: 'POST',
        headers: headers,
        body: zpl,
        redirect: 'follow'
    });
    
    const response = await fetch(request);

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Labelary API Error: ${response.status} - ${errorText}`);
    }

    const imageBuffer = await response.arrayBuffer();
    const base64Image = Buffer.from(imageBuffer).toString('base64');
    
    return `data:image/png;base64,${base64Image}`;
}
