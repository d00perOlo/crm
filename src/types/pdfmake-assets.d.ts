declare module 'pdfmake/build/pdfmake' {
  import type {
    BufferOptions,
    TCreatedPdf,
    TDocumentDefinitions,
    TFontContainer,
    TVirtualFileSystem,
  } from 'pdfmake/interfaces';

  export interface PdfMakeBrowserInstance {
    createPdf: (
      documentDefinitions: TDocumentDefinitions,
      options?: BufferOptions
    ) => TCreatedPdf;
    addFontContainer?: (fontContainer: TFontContainer) => void;
    addVirtualFileSystem?: (vfs: TVirtualFileSystem) => void;
  }

  const pdfMake: PdfMakeBrowserInstance & { default?: PdfMakeBrowserInstance };
  export default pdfMake;
}

declare module 'pdfmake/build/fonts/Roboto' {
  import type { TFontContainer } from 'pdfmake/interfaces';
  const fontContainer: TFontContainer & { default?: TFontContainer };
  export default fontContainer;
}
