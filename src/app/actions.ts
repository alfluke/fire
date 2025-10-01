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

export async function renderZplAction(data: FormData): Promise<string> {
    const { zpl, dpi, width, height, orientation } = data;

    // Use inches for the Labelary API
    const widthIn = data.unit === 'mm' ? data.width / 25.4 : data.width;
    const heightIn = data.unit === 'mm' ? data.height / 25.4 : data.height;
    
    const url = `https://api.labelary.com/v1/printers/${dpi}dpmm/labels/${widthIn}x${heightIn}/${orientation === '90' ? 1 : 0}/`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Accept': 'image/png', // We want a PNG back
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: zpl
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Labelary API Error: ${response.status} - ${errorText}`);
    }

    const imageBuffer = await response.arrayBuffer();
    const base64Image = Buffer.from(imageBuffer).toString('base64');
    
    return `data:image/png;base64,${base64Image}`;
}
