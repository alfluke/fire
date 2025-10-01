import { PDFDocument, PngEmbedder } from 'pdf-lib';

interface PdfGenerateOptions {
  imageDataUrl: string;
  widthIn: number;
  heightIn: number;
}

export async function generatePdf({ imageDataUrl, widthIn, heightIn }: PdfGenerateOptions): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([widthIn * 72, heightIn * 72]); // PDF points are 72 per inch

  const pngImageBytes = await fetch(imageDataUrl).then((res) => res.arrayBuffer());
  const pngImage = await pdfDoc.embedPng(pngImageBytes);

  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}
