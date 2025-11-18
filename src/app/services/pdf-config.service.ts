import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { PdfConfig, PdfOptions } from './pdf.models';

@Injectable({
  providedIn: 'root',
})
export class PdfConfigService {
  /**
   * Initialize PDF configuration from jsPDF instance
   */
  initializePdfConfig(pdf: jsPDF): PdfConfig {
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 15;
    const headerHeight = 25;
    const footerHeight = 30;
    const maxLineWidth = pageWidth - margin * 2;
    const contentStartY = headerHeight + margin;
    const contentMaxY = pageHeight - footerHeight - margin;
    const fontFamily = 'Helvetica';

    return {
      pageWidth,
      pageHeight,
      margin,
      headerHeight,
      footerHeight,
      maxLineWidth,
      contentStartY,
      contentMaxY,
      fontFamily,
    };
  }

  /**
   * Determine if header should be shown on a page
   */
  shouldShowHeader(
    pageNum: number,
    showHeaderOn?: PdfOptions['showHeaderOn']
  ): boolean {
    if (!showHeaderOn || showHeaderOn === 'all') return true;
    if (showHeaderOn === 'first') return pageNum === 1;
    if (showHeaderOn === 'all-except-first') return pageNum !== 1;
    if (showHeaderOn === 'none') return false;
    if (Array.isArray(showHeaderOn)) return showHeaderOn.includes(pageNum);
    if (typeof showHeaderOn === 'function') return showHeaderOn(pageNum);
    return true;
  }

  /**
   * Determine if footer should be shown on a page
   */
  shouldShowFooter(
    pageNum: number,
    showFooterOn?: PdfOptions['showFooterOn']
  ): boolean {
    if (!showFooterOn || showFooterOn === 'all') return true;
    if (showFooterOn === 'first') return pageNum === 1;
    if (showFooterOn === 'all-except-first') return pageNum !== 1;
    if (showFooterOn === 'none') return false;
    if (Array.isArray(showFooterOn)) return showFooterOn.includes(pageNum);
    if (typeof showFooterOn === 'function') return showFooterOn(pageNum);
    return true;
  }

  /**
   * Extract element colors from computed styles
   */
  extractElementColors(element: HTMLElement): {
    backgroundColor: string;
    textColor: string;
    hasBackground: boolean;
  } {
    const computedStyle = window.getComputedStyle(element);
    const bgColor = computedStyle.backgroundColor;
    const textColor = computedStyle.color;
    const hasBackground =
      bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent';

    return {
      backgroundColor: bgColor,
      textColor: textColor,
      hasBackground: hasBackground as boolean,
    };
  }
}

