// ===== HTML TAG USAGE =====
// h1, h2, h3, p, ul, ol, img, b, strong, table
// *can be customized to add more tags in future
// ==========================

import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { PdfOptions, PdfConfig, PdfPageState } from './pdf.models';
import { PdfImageService } from './pdf-image.service';
import { PdfConfigService } from './pdf-config.service';
import { PdfElementProcessorService } from './pdf-element-processor.service';
import { PdfTextRendererService } from './pdf-text-renderer.service';

@Injectable({
  providedIn: 'root',
})
export class SavePdfService {
  constructor(
    private imageService: PdfImageService,
    private configService: PdfConfigService,
    private elementProcessor: PdfElementProcessorService,
    private textRenderer: PdfTextRendererService
  ) {}

  async generatePDF(
    contentElement: HTMLElement,
    options: PdfOptions = {}
  ): Promise<void> {
    const {
      filename = 'report.pdf',
      headerLogoUrl,
      headerLogoBase64,
      headerText = 'Company Name - Report',
      footerLogoUrl,
      footerLogoBase64,
      showHeaderOn = 'all',
      showFooterOn = 'all',
      showCoverPage = false,  // NEW: Default to false
      coverPageElement = null,  // NEW: Default to null
    } = options;

    // Load header and footer logos
    const headerLogoData = await this.imageService.loadLogoData(
      headerLogoBase64,
      headerLogoUrl
    );

    const footerLogoData = await this.imageService.loadLogoData(
      footerLogoBase64,
      footerLogoUrl
    );

    let footerLogoDimensions: { width: number; height: number } | null = null;
    if (footerLogoData) {
      footerLogoDimensions = await this.imageService.getImageDimensions(
        footerLogoData
      );
    }

    const pdf = new jsPDF('p', 'mm', 'a4');
    const config = this.configService.initializePdfConfig(pdf);
    
    // NEW: Render cover page if enabled and element is provided
    if (showCoverPage && coverPageElement) {
      await this.renderCoverPage(pdf, coverPageElement, config);
      pdf.addPage(); // Add a new page after cover for main content
    }

    const state: PdfPageState = {
      currentY: config.contentStartY,
      pageNumber: showCoverPage && coverPageElement ? 2 : 1, // Adjust page number if cover exists
      floatingImage: null,
    };

    // Header and footer functions
    const addHeader = (pageNum: number) => {
      if (!this.configService.shouldShowHeader(pageNum, showHeaderOn)) return;

      if (headerLogoData) {
        this.addHeaderWithLogo(pdf, headerLogoData, headerText, config);
      } else {
        this.addSimpleHeader(pdf, headerText, config);
      }

      pdf.setLineWidth(0.1);
      pdf.line(
        config.margin,
        config.headerHeight,
        config.pageWidth - config.margin,
        config.headerHeight
      );
    };

    const addFooter = (pageNum: number) => {
      if (!this.configService.shouldShowFooter(pageNum, showFooterOn)) return;

      this.addFooterContent(
        pdf,
        pageNum,
        footerLogoData,
        footerLogoDimensions,
        config
      );
    };

    const checkNewPage = (requiredHeight: number): boolean => {
      if (state.currentY + requiredHeight > config.contentMaxY) {
        pdf.addPage();
        state.pageNumber++;
        addHeader(state.pageNumber);
        addFooter(state.pageNumber);
        state.currentY = config.contentStartY;
        return true;
      }
      return false;
    };

    // Add first page header and footer (only if no cover page)
    if (!showCoverPage || !coverPageElement) {
      addHeader(state.pageNumber);
      addFooter(state.pageNumber);
    } else {
      // If cover page exists, add header/footer starting from page 2
      addHeader(state.pageNumber);
      addFooter(state.pageNumber);
    }

    // Process content
    await this.processContent(
      contentElement,
      pdf,
      config,
      state,
      checkNewPage,
      addHeader,
      addFooter
    );

    // Save the PDF
    pdf.save(filename);
  }

  /**
   * NEW: Render cover page (no headers/footers)
   */
  private async renderCoverPage(
    pdf: jsPDF,
    coverElement: HTMLElement,
    config: PdfConfig
  ): Promise<void> {
    // Create a temporary state for cover page
    const coverState: PdfPageState = {
      currentY: config.margin + 20, // Start a bit lower for better spacing
      pageNumber: 1,
      floatingImage: null,
    };

    // Process cover page content (similar to processContent but without headers/footers)
    const processCoverNode = async (node: Node): Promise<void> => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          this.textRenderer.renderSimpleText(
            pdf,
            text,
            coverState,
            config,
            () => false // No page breaks on cover
          );
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement;
        const tagName = element.tagName.toLowerCase();

        switch (tagName) {
          case 'h1':
          case 'h2':
          case 'h3':
          case 'h4':
          case 'h5':
          case 'h6':
            this.elementProcessor.processHeading(
              element,
              tagName,
              pdf,
              coverState,
              config,
              () => false // No page breaks on cover
            );
            break;

          case 'p':
          case 'span':
            this.elementProcessor.processParagraph(
              element,
              pdf,
              coverState,
              config,
              () => false // No page breaks on cover
            );
            break;

          case 'b':
          case 'strong':
            const previousFont = pdf.getFont();
            pdf.setFont(config.fontFamily, 'bold');
            for (const child of Array.from(element.childNodes)) {
              await processCoverNode(child);
            }
            pdf.setFont(previousFont.fontName, previousFont.fontStyle);
            break;

          case 'ul':
          case 'ol':
            this.elementProcessor.processList(
              element,
              tagName,
              pdf,
              coverState,
              config,
              () => false, // No page breaks on cover
              0
            );
            break;

          case 'table':
            this.elementProcessor.processTable(
              element,
              pdf,
              coverState,
              config,
              () => {}, // No header on cover
              () => {}  // No footer on cover
            );
            break;

          case 'img':
            await this.elementProcessor.processImage(
              element,
              pdf,
              coverState,
              config,
              () => false, // No page breaks on cover
              () => {}, // No header on cover
              () => {}  // No footer on cover
            );
            break;

          case 'br':
            coverState.currentY += 6;
            break;

          default:
            // Process children for other elements
            for (const child of Array.from(element.childNodes)) {
              await processCoverNode(child);
            }
            break;
        }
      }
    };

    // Process all child nodes of cover element
    for (const node of Array.from(coverElement.childNodes)) {
      await processCoverNode(node);
    }
  }

  /**
   * Process HTML content recursively
   */
  private async processContent(
    contentElement: HTMLElement,
    pdf: jsPDF,
    config: PdfConfig,
    state: PdfPageState,
    checkNewPage: (requiredHeight: number) => boolean,
    addHeader: (pageNum: number) => void,
    addFooter: (pageNum: number) => void
  ): Promise<void> {
    const processNode = async (node: Node): Promise<void> => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          this.textRenderer.renderSimpleText(
            pdf,
            text,
            state,
            config,
            checkNewPage
          );
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement;
        const tagName = element.tagName.toLowerCase();

        switch (tagName) {
          case 'h1':
          case 'h2':
          case 'h3':
          case 'h4':
          case 'h5':
          case 'h6':
            this.elementProcessor.processHeading(
              element,
              tagName,
              pdf,
              state,
              config,
              checkNewPage
            );
            break;

          case 'p':
          case 'span':
            this.elementProcessor.processParagraph(
              element,
              pdf,
              state,
              config,
              checkNewPage
            );
            break;

          case 'b':
          case 'strong':
            const previousFont = pdf.getFont();
            pdf.setFont(config.fontFamily, 'bold');
            for (const child of Array.from(element.childNodes)) {
              await processNode(child);
            }
            pdf.setFont(previousFont.fontName, previousFont.fontStyle);
            break;

          case 'ul':
          case 'ol':
            this.elementProcessor.processList(
              element,
              tagName,
              pdf,
              state,
              config,
              checkNewPage,
              0 // Start with indent level 0
            );
            break;

          case 'table':
            this.elementProcessor.processTable(
              element,
              pdf,
              state,
              config,
              addHeader,
              addFooter
            );
            break;

          case 'img':
            await this.elementProcessor.processImage(
              element,
              pdf,
              state,
              config,
              checkNewPage,
              addHeader,
              addFooter
            );
            break;

          case 'br':
            checkNewPage(6);
            state.currentY += 6;
            break;

          default:
            // Process children for other elements
            for (const child of Array.from(element.childNodes)) {
              await processNode(child);
            }
            break;
        }
      }
    };

    // Process all child nodes sequentially
    for (const node of Array.from(contentElement.childNodes)) {
      await processNode(node);
    }
  }

  /**
   * Add header with logo
   */
  private addHeaderWithLogo(
    pdf: jsPDF,
    logoData: string,
    headerText: string,
    config: PdfConfig
  ): void {
    const logoWidth = 20;
    const logoHeight = 20;
    const logoX = config.pageWidth - config.margin - logoWidth;
    const logoY = 5;

    try {
      pdf.addImage(logoData, 'PNG', logoX, logoY, logoWidth, logoHeight);
    } catch (e) {
      try {
        pdf.addImage(logoData, 'JPEG', logoX, logoY, logoWidth, logoHeight);
      } catch (err) {
        console.error('Failed to add header logo:', err);
      }
    }

    pdf.setFontSize(16);
    pdf.setFont(config.fontFamily, 'bold');
    pdf.text(headerText, config.margin, 13, { baseline: 'top' });
  }

  /**
   * Add simple header without logo
   */
  private addSimpleHeader(
    pdf: jsPDF,
    headerText: string,
    config: PdfConfig
  ): void {
    pdf.setFontSize(12);
    pdf.setFont(config.fontFamily, 'bold');
    pdf.text(headerText, config.margin, config.headerHeight - 5);
  }

  /**
   * Add footer with logo and page number
   */
  private addFooterContent(
    pdf: jsPDF,
    pageNum: number,
    logoData: string | null,
    logoDimensions: { width: number; height: number } | null,
    config: PdfConfig
  ): void {
    const footerStartY = config.pageHeight - config.footerHeight;
    let footerLogoHeight = 0;

    if (logoData && logoDimensions) {
      const imgWidthMm = logoDimensions.width * 0.264583;
      const imgHeightMm = logoDimensions.height * 0.264583;

      const maxFooterWidth = config.pageWidth - config.margin * 2;
      const maxFooterHeight = config.footerHeight - 6;

      const scaleWidth = maxFooterWidth / imgWidthMm;
      const scaleHeight = maxFooterHeight / imgHeightMm;
      const scale = Math.min(scaleWidth, scaleHeight, 1);

      const footerLogoWidth = imgWidthMm * scale;
      footerLogoHeight = imgHeightMm * scale;
      const footerLogoX = config.margin;
      const footerLogoY = footerStartY + 3;

      try {
        pdf.addImage(
          logoData,
          'PNG',
          footerLogoX,
          footerLogoY,
          footerLogoWidth,
          footerLogoHeight
        );
      } catch (e) {
        try {
          pdf.addImage(
            logoData,
            'JPEG',
            footerLogoX,
            footerLogoY,
            footerLogoWidth,
            footerLogoHeight
          );
        } catch (err) {
          console.error('Failed to add footer logo:', err);
        }
      }
    }

    const footerTextY = logoData
      ? footerStartY + 3 + footerLogoHeight + 3
      : config.pageHeight - 10;

    pdf.setFontSize(10);
    pdf.setFont(config.fontFamily, 'normal');
    pdf.text(`Page ${pageNum}`, config.pageWidth - config.margin, footerTextY, {
      align: 'right',
    });
  }
}
