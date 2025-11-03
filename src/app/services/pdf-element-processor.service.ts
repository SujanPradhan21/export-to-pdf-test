import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { PdfConfig, PdfPageState, HeadingConfig } from './pdf.models';
import { PdfImageService } from './pdf-image.service';
import { PdfTextRendererService } from './pdf-text-renderer.service';
import { PdfConfigService } from './pdf-config.service';

@Injectable({
  providedIn: 'root',
})
export class PdfElementProcessorService {
  private readonly headingConfigs: Record<string, HeadingConfig> = {
    h1: {
      fontSize: 20,
      spacing: 12,
      lineHeight: 10,
      extraSpacing: 5,
      bgOffset: -8,
    },
    h2: {
      fontSize: 16,
      spacing: 10,
      lineHeight: 8,
      extraSpacing: 3,
      bgOffset: -6,
    },
    h3: {
      fontSize: 14,
      spacing: 8,
      lineHeight: 7,
      extraSpacing: 2,
      bgOffset: -5,
    },
  };

  constructor(
    private imageService: PdfImageService,
    private textRenderer: PdfTextRendererService,
    private configService: PdfConfigService
  ) {}

  /**
   * Process heading elements (h1, h2, h3)
   */
  processHeading(
    element: HTMLElement,
    tagName: string,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    const headingConfig = this.headingConfigs[tagName];
    if (!headingConfig) return;

    const { fontSize, spacing, lineHeight, extraSpacing, bgOffset } =
      headingConfig;

    checkNewPage(spacing);
    pdf.setFontSize(fontSize);
    pdf.setFont(config.fontFamily, 'bold');

    const text = element.textContent?.trim() || '';
    const lines = pdf.splitTextToSize(text, config.maxLineWidth);
    const colors = this.configService.extractElementColors(element);

    lines.forEach((line: string) => {
      if (colors.hasBackground) {
        pdf.setFillColor(colors.backgroundColor);
        pdf.rect(
          config.margin,
          state.currentY + bgOffset,
          config.pageWidth - config.margin * 2,
          fontSize / 2,
          'F'
        );
      }
      pdf.setTextColor(colors.textColor);
      pdf.text(line, config.margin, state.currentY);
      state.currentY += lineHeight;
    });

    state.currentY += extraSpacing;
    pdf.setTextColor(0, 0, 0);
  }

  /**
   * Process paragraph and span elements
   */
  processParagraph(
    element: HTMLElement,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    checkNewPage(7);
    pdf.setFontSize(11);

    const segments = this.textRenderer.collectTextSegments(element);
    this.textRenderer.renderFormattedText(
      pdf,
      segments,
      state,
      config,
      checkNewPage
    );

    state.currentY += 3;
    pdf.setFont(config.fontFamily, 'normal');
  }

  /**
   * Process list elements (ul, ol)
   */
  processList(
    element: HTMLElement,
    tagName: string,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    pdf.setFontSize(11);
    pdf.setFont(config.fontFamily, 'normal');
    const items = element.querySelectorAll('li');

    items.forEach((li, index) => {
      const bullet = tagName === 'ul' ? '•' : `${index + 1}.`;
      const liText = li.textContent?.trim() || '';
      const liLines = pdf.splitTextToSize(liText, config.maxLineWidth - 10);

      liLines.forEach((line: string, lineIndex: number) => {
        checkNewPage(7);
        if (lineIndex === 0) {
          pdf.text(bullet, config.margin + 2, state.currentY);
          pdf.text(line, config.margin + 10, state.currentY);
        } else {
          pdf.text(line, config.margin + 10, state.currentY);
        }
        state.currentY += 6;
      });
    });

    state.currentY += 3;
  }

  /**
   * Process table elements
   */
  processTable(
    element: HTMLElement,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig
  ): void {
    const tableElement = element as HTMLTableElement;
    const head: any[][] = [];
    const body: any[][] = [];

    let hAlign: 'left' | 'center' | 'right' | 'justify' = 'left';

    // Extract table header
    const thead = tableElement.querySelector('thead');
    if (thead) {
      const headerRows = thead.querySelectorAll('tr');
      headerRows.forEach((row) => {
        const cells = row.querySelectorAll('th,td');
        const rowData: any[] = [];
        cells.forEach((cell) => {
          const computedStyle = window.getComputedStyle(cell);
          const textAlign = computedStyle.textAlign;
          if (textAlign === 'right' || textAlign === 'end') {
            hAlign = 'right';
          } else if (textAlign === 'center') {
            hAlign = 'center';
          } else if (textAlign === 'justify') {
            hAlign = 'justify';
          }
          rowData.push({
            content: cell.textContent?.trim() || '',
            styles: { halign: hAlign },
          });
        });
        head.push(rowData);
      });
    }

    // Extract table body
    const tbody = tableElement.querySelector('tbody');
    const rows = tbody
      ? tbody.querySelectorAll('tr')
      : tableElement.querySelectorAll('tr');
    rows.forEach((row) => {
      const cells = row.querySelectorAll('td');
      const rowData: any[] = [];
      cells.forEach((cell) => {
        const computedStyle = window.getComputedStyle(cell);
        const textAlign = computedStyle.textAlign;
        if (textAlign === 'right' || textAlign === 'end') {
          hAlign = 'right';
        } else if (textAlign === 'center') {
          hAlign = 'center';
        } else if (textAlign === 'justify') {
          hAlign = 'justify';
        }
        rowData.push({
          content: cell.textContent?.trim() || '',
          styles: { halign: hAlign },
        });
      });
      if (rowData.length > 0) {
        body.push(rowData);
      }
    });

    autoTable(pdf, {
      head: head,
      body: body,
      theme: 'grid',
      startY: state.currentY,
      margin: { left: config.margin, right: config.margin },
      styles: {
        font: config.fontFamily,
        fontSize: 11,
        cellPadding: 5,
      },
      headStyles: {
        fillColor: '#080077',
        textColor: '#ffffff',
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: '#e0e0e0',
      },
    });

    state.currentY = (pdf as any).lastAutoTable.finalY + 15;

    if (state.currentY > config.contentMaxY) {
      state.pageNumber = pdf.getNumberOfPages();
    }
  }

  /**
   * Process image elements
   */
  async processImage(
    element: HTMLElement,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean,
    addHeader: (pageNum: number) => void,
    addFooter: (pageNum: number) => void
  ): Promise<void> {
    const imgElement = element as HTMLImageElement;
    const imgSrc = imgElement.src;

    if (!imgSrc) return;

    try {
      const imgData = await this.imageService.loadImageAsBase64(imgSrc);

      // Get rendered dimensions in pixels and convert to mm
      let imgWidth = imgElement.width * 0.264583;
      let imgHeight = imgElement.height * 0.264583;

      // Get float style
      const computedStyle = window.getComputedStyle(imgElement);
      const float = computedStyle.float || 'none';

      // Parse margins
      const marginRight = parseFloat(computedStyle.marginRight) * 0.264583 || 2;
      const marginLeft = parseFloat(computedStyle.marginLeft) * 0.264583 || 2;
      const marginBottom =
        parseFloat(computedStyle.marginBottom) * 0.264583 || 2;

      // Scale down if needed
      const maxImgWidth =
        float === 'none' ? config.maxLineWidth : config.maxLineWidth * 0.5;
      const scaled = this.imageService.calculateImageScaling(
        imgWidth,
        imgHeight,
        maxImgWidth
      );
      imgWidth = scaled.width;
      imgHeight = scaled.height;

      // Check if we need a new page
      const availableSpace = config.contentMaxY - state.currentY;
      const requiredSpace = imgHeight + 10;

      if (requiredSpace > availableSpace) {
        pdf.addPage();
        state.pageNumber++;
        addHeader(state.pageNumber);
        addFooter(state.pageNumber);
        state.currentY = config.contentStartY;
        state.floatingImage = null;
      }

      let imgX = config.margin;
      const imgY = state.currentY;

      if (float === 'left') {
        imgX = config.margin;
        pdf.addImage(imgData, 'PNG', imgX, imgY, imgWidth, imgHeight);
        state.floatingImage = {
          side: 'left',
          x: config.margin,
          width: imgWidth + marginRight,
          endY: state.currentY + imgHeight + marginBottom,
        };
      } else if (float === 'right') {
        imgX = config.pageWidth - config.margin - imgWidth;
        pdf.addImage(imgData, 'PNG', imgX, imgY, imgWidth, imgHeight);
        state.floatingImage = {
          side: 'right',
          x: imgX - marginLeft,
          width: imgWidth + marginLeft,
          endY: state.currentY + imgHeight + marginBottom,
        };
      } else {
        imgX = config.margin + (config.maxLineWidth - imgWidth) / 2;
        pdf.addImage(imgData, 'PNG', imgX, imgY, imgWidth, imgHeight);
        state.currentY += imgHeight + 10;
        state.floatingImage = null;
      }
    } catch (error) {
      console.error('Failed to load image:', error);
    }
  }
}
