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

async function fetchLabelary(data: FormData, format: 'png' | 'pdf', labelIndex?: number): Promise<ArrayBuffer> {
    const { zpl, dpi, width, height, orientation, unit } = data;

    const widthIn = unit === 'mm' ? width / 25.4 : width;
    const heightIn = unit === 'mm' ? height / 25.4 : height;
    
    const dpmm = dpiToDpmm(dpi);
    const orientationValue = orientation === '90' ? 1 : 0;
    
    // For PNG previews, append the specific label index.
    // For PDF downloads, do not append the index, so the API respects the ZPL's ^PQ command.
    const url = `http://api.labelary.com/v1/printers/${dpmm}dpmm/labels/${widthIn}x${heightIn}/${orientationValue}${labelIndex !== undefined ? `/${labelIndex}` : ''}`;
    
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Accept': format === 'pdf' ? 'application/pdf' : 'image/png',
            // This combination is crucial. The API expects a form-urlencoded content type, but with the ZPL string directly in the body.
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: zpl
    });
    
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Labelary API Error: ${response.status} - ${errorText}`);
    }

    return response.arrayBuffer();
}

export async function renderZplAction(data: FormData, labelIndex: number): Promise<string> {
    const imageBuffer = await fetchLabelary(data, 'png', labelIndex);
    const base64Image = Buffer.from(imageBuffer).toString('base64');
    return `data:image/png;base64,${base64Image}`;
}

export async function downloadPdfAction(data: FormData): Promise<string> {
    // Omitting labelIndex tells Labelary to respect the ^PQ command in the ZPL
    const pdfBuffer = await fetchLabelary(data, 'pdf'); 
    const base64Pdf = Buffer.from(pdfBuffer).toString('base64');
    return `data:application/pdf;base64,${base64Pdf}`;
}
