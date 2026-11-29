// Keep AndroidPdfViewer's continuous mode fitted to each page's own dimensions.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const file = require.resolve('react-native-pdf/android/src/main/java/org/wonday/pdf/PdfView.java');
const source = readFileSync(file, 'utf8');
const legacyOverride = `    @Override
    public void onBitmapRendered(com.github.barteksc.pdfviewer.model.PagePart part) {
        // Keep the cache entry so scrolling does not enqueue the thumbnail again.
        // AndroidPdfViewer skips recycled bitmaps when drawing its preview layer.
        if (part.isThumbnail()) part.getRenderedBitmap().recycle();
        super.onBitmapRendered(part);
    }

`;
const anchor = '.pageFitPolicy(this.fitPolicy)';
const configuration = `${anchor}\n                .fitEachPage(true)`;
const restored = source.replace(legacyOverride, '');
if (!restored.includes(anchor)) {
  throw new Error('Revisar a integração de PDF com a versão instalada de react-native-pdf.');
}
const updated = restored.includes(configuration) ? restored : restored.replace(anchor, configuration);
if (updated !== source) writeFileSync(file, updated);
