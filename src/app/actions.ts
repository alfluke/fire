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

async function fetchLabelary(data: FormData, format: 'png' | 'pdf', labelIndex: number = 0): Promise<ArrayBuffer> {
    const { zpl, dpi, width, height, orientation, unit } = data;

    const widthIn = unit === 'mm' ? width / 25.4 : width;
    const heightIn = unit === 'mm' ? height / 25.4 : height;
    
    const dpmm = dpiToDpmm(dpi);
    
    // Labelary is 1-indexed for single labels, 0 for all labels (in PDF)
    const url = `http://api.labelary.com/v1/printers/${dpmm}dpmm/labels/${widthIn}x${heightIn}/${orientation === '90' ? 1 : 0}/${labelIndex}`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Accept': format === 'pdf' ? 'application/pdf' : 'image/png',
            // This header is crucial to avoid the 415 Unsupported Media Type error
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
    // A value of 0 for labelIndex tells Labelary to return all labels in one PDF
    const pdfBuffer = await fetchLabelary(data, 'pdf', 0); 
    const base64Pdf = Buffer.from(pdfBuffer).toString('base64');
    return `data:application/pdf;base64,${base64Pdf}`;
}