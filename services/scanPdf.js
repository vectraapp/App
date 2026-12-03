import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Makes one PDF from the photos taken during a lecture. Each photo is one page,
 * with a scanned look (grey, higher contrast). Returns the PDF's local file address.
 */
export async function buildScanPdf(imageUris) {
  const pages = [];
  for (const uri of imageUris) {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const mime = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    pages.push(`<div class="page"><img src="data:${mime};base64,${base64}" /></div>`);
  }
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      @page { margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .page { width: 100%; height: 100vh; display: flex; align-items: center; justify-content: center; page-break-after: always; }
      img { max-width: 100%; max-height: 100%; filter: grayscale(1) contrast(1.4); }
    </style></head><body>${pages.join('')}</body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  return uri;
}
