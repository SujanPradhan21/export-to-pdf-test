export interface PdfOptions {
  filename?: string;
  headerLogoUrl?: string;
  headerLogoBase64?: string;
  headerText?: string;
  footerLogoUrl?: string;
  footerLogoBase64?: string;
  showHeaderOn?:
    | 'all'
    | 'first'
    | 'all-except-first'
    | 'none'
    | number[]
    | ((pageNum: number) => boolean);
  showFooterOn?:
    | 'all'
    | 'first'
    | 'all-except-first'
    | 'none'
    | number[]
    | ((pageNum: number) => boolean);
  showCoverPage?: boolean;
  coverPageElement?: HTMLElement | null;
}

export interface PdfConfig {
  pageWidth: number;
  pageHeight: number;
  margin: number;
  headerHeight: number;
  footerHeight: number;
  maxLineWidth: number;
  contentStartY: number;
  contentMaxY: number;
  fontFamily: string;
}

export interface PdfPageState {
  currentY: number;
  pageNumber: number;
  floatingImage: FloatingImageInfo | null;
}

export interface FloatingImageInfo {
  side: 'left' | 'right';
  width: number;
  x: number;
  endY: number;
}

export interface ElementColors {
  backgroundColor: string;
  textColor: string;
  hasBackground: boolean;
}

export interface TextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  isLineBreak?: boolean;
}

export interface HeadingConfig {
  fontSize: number;
  spacing: number;
  lineHeight: number;
  extraSpacing: number;
  bgOffset: number;
}

export interface TextRenderContext {
  textStartX: number;
  textWidth: number;
}
