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

async function fetchLabelary(data: FormData, format: 'png' | 'pdf', labelIndex: number = 1): Promise<ArrayBuffer> {
    const { zpl, dpi, width, height, orientation, unit } = data;

    const widthIn = unit === 'mm' ? width / 25.4 : width;
    const heightIn = unit === 'mm' ? height / 25.4 : height;
    
    const dpmm = dpiToDpmm(dpi);
    
    // Append the label index parameter. Labelary is 1-indexed.
    const url = `http://api.labelary.com/v1/printers/${dpmm}dpmm/labels/${widthIn}x${heightIn}/${orientation === '90' ? 1 : 0}/?n=${labelIndex}`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Accept': format === 'pdf' ? 'application/pdf' : 'image/png',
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
    const { zpl } = data;
    const labelCount = (zpl.match(/\^XA/g) || []).length;
    
    if (labelCount <= 1) {
        const pdfBuffer = await fetchLabelary(data, 'pdf', 1);
        const base64Pdf = Buffer.from(pdfBuffer).toString('base64');
        return `data:application/pdf;base64,${base64Pdf}`;
    }

    const { PDFDocument } = await import('pdf-lib');
    const mergedPdf = await PDFDocument.create();

    for (let i = 1; i <= labelCount; i++) {
        const pdfBuffer = await fetchLabelary(data, 'pdf', i);
        const pdfDoc = await PDFDocument.load(pdfBuffer);
        const [page] = await mergedPdf.copyPages(pdfDoc, [0]);
        mergedPdf.addPage(page);
    }

    const mergedPdfBytes = await mergedPdf.save();
    const base64Pdf = Buffer.from(mergedPdfBytes).toString('base64');
    return `data:application/pdf;base64,${base64Pdf}`;
}
