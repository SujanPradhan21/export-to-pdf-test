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
      headerText = '',
      footerLogoUrl,
      footerLogoBase64,
      showHeaderOn = 'all',
      showFooterOn = 'all',
      showCoverPage = false,
      coverPageElement = null,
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
      pageNumber: 1, // Always start at 1 for content pages (cover page doesn't count)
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
      // If cover page exists, add header/footer starting from page 1 (first content page)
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
          //case for italic
          case 'i':
            const previousFontToItalic = pdf.getFont();
            pdf.setFont(config.fontFamily, 'italic');
            for (const child of Array.from(element.childNodes)) {
              await processCoverNode(child);
            }
            pdf.setFont(
              previousFontToItalic.fontName,
              previousFontToItalic.fontStyle
            );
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
              () => {} // No footer on cover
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
              () => {} // No footer on cover
            );
            break;

          case 'br':
            coverState.currentY += 6;
            break;

          default:
            // Check if this is a flex-based two-column layout
            if (this.elementProcessor.isFlexTwoColumnLayout(element)) {
              this.elementProcessor.processFlexTwoColumnLayout(
                element,
                pdf,
                coverState,
                config,
                () => false // No page breaks on cover
              );
              break;
            }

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
   * Check if an element is a container that should be kept together
   * Only elements with specific classes (e.g., "paragraph") are kept together
   */
  private shouldKeepContainerTogether(element: HTMLElement): boolean {
    // Check if element has a class that indicates it should be kept together
    const keepTogetherClasses = ['keep-together'];

    if (!element.classList || element.classList.length === 0) {
      return false;
    }

    // Check if element has any of the specified classes
    return keepTogetherClasses.some((className) =>
      element.classList.contains(className)
    );
  }

  /**
   * Check if an element should start on a new page
   */
  private shouldStartOnNewPage(element: HTMLElement): boolean {
    if (!element.classList || element.classList.length === 0) {
      return false;
    }

    // Check for page break classes
    const pageBreakClasses = [ 'new-page'];
    return pageBreakClasses.some((className) =>
      element.classList.contains(className)
    );
  }

  /**
   * Estimate the minimum height needed for a container element
   */
  private estimateContainerHeight(
    element: HTMLElement,
    pdf: jsPDF,
    config: PdfConfig
  ): number {
    let estimatedHeight = 0;
    const blockLevelTags = [
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'ul',
      'ol',
      'table',
      'div',
      'section',
      'article',
      'img',
    ];
    const containerTags = [
      'div',
      'section',
      'article',
      'aside',
      'header',
      'footer',
      'main',
    ];

    // Get direct children only
    const children = Array.from(element.children);

    if (children.length === 0) {
      // If no children, estimate based on text content
      const text = element.textContent?.trim() || '';
      if (text) {
        const lines = pdf.splitTextToSize(text, config.maxLineWidth);
        estimatedHeight = lines.length * 6 + 3;
      }
      return estimatedHeight;
    }

    // Estimate height for first few block-level children
    let blockChildrenCount = 0;
    for (const child of children) {
      const childTag = child.tagName.toLowerCase();

      if (blockLevelTags.includes(childTag)) {
        blockChildrenCount++;

        if (childTag.startsWith('h')) {
          const headingConfig =
            this.elementProcessor.getHeadingConfig(childTag);
          if (headingConfig) {
            const text = child.textContent?.trim() || '';
            const lines = pdf.splitTextToSize(text, config.maxLineWidth);
            estimatedHeight +=
              headingConfig.spacing +
              lines.length * headingConfig.lineHeight +
              headingConfig.extraSpacing;
          }
        } else if (childTag === 'p' || childTag === 'span') {
          const text = child.textContent?.trim() || '';
          const lines = pdf.splitTextToSize(text, config.maxLineWidth);
          estimatedHeight += lines.length * 6 + 3;
        } else if (childTag === 'ul' || childTag === 'ol') {
          const items = child.querySelectorAll('li');
          estimatedHeight += items.length * 7 + 3;
        } else if (childTag === 'table') {
          const rows = child.querySelectorAll('tr');
          estimatedHeight += rows.length * 8 + 10;
        } else if (childTag === 'img') {
          const img = child as HTMLImageElement;
          const imgHeight = img.height * 0.264583 || 50;
          estimatedHeight += imgHeight + 10;
        } else if (containerTags.includes(childTag)) {
          // For nested containers, add a minimum estimate
          estimatedHeight += 20;
        }

        // Only estimate first 3 block-level children to avoid over-estimation
        if (blockChildrenCount >= 3) {
          break;
        }
      }
    }

    // Add some padding for spacing between elements
    if (blockChildrenCount > 1) {
      estimatedHeight += (blockChildrenCount - 1) * 3;
    }

    // If we couldn't estimate, return a minimum safe height
    return estimatedHeight > 0 ? estimatedHeight : 30;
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
          case 'i':
            const previousFontToItalic = pdf.getFont();
            pdf.setFont(config.fontFamily, 'italic');
            for (const child of Array.from(element.childNodes)) {
              await processNode(child);
            }
            pdf.setFont(
              previousFontToItalic.fontName,
              previousFontToItalic.fontStyle
            );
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
            // Check if this element should start on a new page
            if (this.shouldStartOnNewPage(element)) {
              // Only add a new page if we're not already at the start of a page
              if (state.currentY > config.contentStartY) {
                pdf.addPage();
                state.pageNumber++;
                addHeader(state.pageNumber);
                addFooter(state.pageNumber);
                state.currentY = config.contentStartY;
              }
            }

            // Check if this is a flex-based two-column layout
            if (this.elementProcessor.isFlexTwoColumnLayout(element)) {
              this.elementProcessor.processFlexTwoColumnLayout(
                element,
                pdf,
                state,
                config,
                checkNewPage
              );
              break;
            }

            // Check if this is a container that should be kept together
            if (this.shouldKeepContainerTogether(element)) {
              const estimatedHeight = this.estimateContainerHeight(
                element,
                pdf,
                config
              );
              const availableSpace = config.contentMaxY - state.currentY;
              const minSpaceOnPage = config.contentMaxY - config.contentStartY;

              // If container doesn't fit on current page and we're not at the start of a new page, move to new page
              // Only move if the estimated height is significant (more than 20mm) to avoid unnecessary page breaks
              if (
                estimatedHeight > 20 &&
                estimatedHeight > availableSpace &&
                availableSpace < minSpaceOnPage * 0.8
              ) {
                pdf.addPage();
                state.pageNumber++;
                addHeader(state.pageNumber);
                addFooter(state.pageNumber);
                state.currentY = config.contentStartY;
              }
            }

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
    pdf.setFont(config.fontFamily, 'normal');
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
