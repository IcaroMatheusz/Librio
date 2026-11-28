// react-native-pdf exposes no prop for the AndroidPdfViewer thumbnail layer.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const file = require.resolve('react-native-pdf/android/src/main/java/org/wonday/pdf/PdfView.java');
const source = readFileSync(file, 'utf8');
const anchor = '    public PdfView(Context context, AttributeSet set){';
const implementation = `    @Override
    public void onBitmapRendered(com.github.barteksc.pdfviewer.model.PagePart part) {
        // Keep the cache entry so scrolling does not enqueue the thumbnail again.
        // AndroidPdfViewer skips recycled bitmaps when drawing its preview layer.
        if (part.isThumbnail()) part.getRenderedBitmap().recycle();
        super.onBitmapRendered(part);
    }

`;
if (!source.includes(implementation)) {
  if (!source.includes(anchor) || source.includes('void onBitmapRendered(')) {
    throw new Error('Revisar a integração dos blocos de PDF com a versão instalada de react-native-pdf.');
  }
  writeFileSync(file, source.replace(anchor, implementation + anchor));
}
