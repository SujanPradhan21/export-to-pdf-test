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
    h4: {
      fontSize: 12,
      spacing: 6,
      lineHeight: 5,
      extraSpacing: 1,
      bgOffset: -4,
    },
    h5: {
      fontSize: 10,
      spacing: 4,
      lineHeight: 5,
      extraSpacing: 0,
      bgOffset: -3,
    },
    h6: {
      fontSize: 8,
      spacing: 2,
      lineHeight: 5,
      extraSpacing: 0,
      bgOffset: -2,
    },
  };

  constructor(
    private imageService: PdfImageService,
    private textRenderer: PdfTextRendererService,
    private configService: PdfConfigService
  ) {}

  /**
   * Get heading configuration for a given tag
   */
  getHeadingConfig(tagName: string): HeadingConfig | undefined {
    return this.headingConfigs[tagName];
  }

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

    // Get text alignment from computed style
    const computedStyle = window.getComputedStyle(element);
    const textAlign = computedStyle.textAlign || 'left';

    // Determine alignment and X position
    let align: 'left' | 'center' | 'right' | 'justify' = 'left';
    let textX = config.margin;

    if (textAlign === 'center') {
      align = 'center';
      textX = config.pageWidth / 2; // Center of page
    } else if (textAlign === 'right' || textAlign === 'end') {
      align = 'right';
      textX = config.pageWidth - config.margin; // Right margin
    } else if (textAlign === 'justify') {
      align = 'justify';
      textX = config.margin;
    }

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
      pdf.text(line, textX, state.currentY, { align });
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
    pdf.setFontSize(10);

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
    checkNewPage: (requiredHeight: number) => boolean,
    indentLevel: number = 0
  ): void {
    pdf.setFontSize(11);
    pdf.setFont(config.fontFamily, 'normal');

    // Only select direct child <li> elements, not nested ones
    const items = Array.from(element.children).filter(
      (child) => child.tagName.toLowerCase() === 'li'
    ) as HTMLElement[];

    items.forEach((li, index) => {
      const bullet = tagName === 'ul' ? '•' : `${index + 1}.`;

      // Calculate indentation based on nesting level
      const indentOffset = indentLevel * 10;
      const bulletX = config.margin + 2 + indentOffset;
      const textStartX = config.margin + 10 + indentOffset;
      const textWidth = config.maxLineWidth - 10 - indentOffset;

      checkNewPage(7);

      // Render bullet point
      pdf.text(bullet, bulletX, state.currentY);

      // Check if this list item contains a nested list
      const nestedList = li.querySelector(':scope > ul, :scope > ol');

      if (nestedList) {
        // If there's a nested list, process content before and after it separately
        const processListItemContent = (liElement: HTMLElement) => {
          const tempState: PdfPageState = {
            ...state,
            currentY: state.currentY,
          };

          const tempConfig: PdfConfig = {
            ...config,
            margin: textStartX,
            maxLineWidth: textWidth,
          };

          // Process child nodes of the list item
          for (const child of Array.from(liElement.childNodes)) {
            if (child.nodeType === Node.TEXT_NODE) {
              const text = child.textContent?.trim();
              if (text) {
                // Collect text segments for this text node
                const segments = this.textRenderer.collectTextSegments(child);
                this.textRenderer.renderFormattedText(
                  pdf,
                  segments,
                  tempState,
                  tempConfig,
                  checkNewPage
                );
              }
            } else if (child.nodeType === Node.ELEMENT_NODE) {
              const childElement = child as HTMLElement;
              const childTag = childElement.tagName.toLowerCase();

              // Check if this is a nested list
              if (childTag === 'ul' || childTag === 'ol') {
                // Process nested list with increased indentation
                this.processList(
                  childElement,
                  childTag,
                  pdf,
                  tempState,
                  config,
                  checkNewPage,
                  indentLevel + 1
                );
              } else {
                // Process other elements (like <strong>, <b>, etc.)
                const segments =
                  this.textRenderer.collectTextSegments(childElement);
                this.textRenderer.renderFormattedText(
                  pdf,
                  segments,
                  tempState,
                  tempConfig,
                  checkNewPage
                );
              }
            }
          }

          // Update main state
          state.currentY = tempState.currentY;
        };

        processListItemContent(li);
      } else {
        // No nested list - collect all text segments from the entire list item at once
        const segments = this.textRenderer.collectTextSegments(li);

        const tempState: PdfPageState = {
          ...state,
          currentY: state.currentY,
        };

        const tempConfig: PdfConfig = {
          ...config,
          margin: textStartX,
          maxLineWidth: textWidth,
        };

        // Render all segments together (this prevents line breaks between segments)
        this.textRenderer.renderFormattedText(
          pdf,
          segments,
          tempState,
          tempConfig,
          checkNewPage
        );

        // Update main state
        state.currentY = tempState.currentY;
      }
    });

    state.currentY += 3;
  }

  /**
   * Convert HTML content to text, replacing <br> tags with newlines
   */
  private convertHtmlToTextWithLineBreaks(element: HTMLElement): string {
    const clone = element.cloneNode(true) as HTMLElement;
    const brTags = clone.querySelectorAll('br');
    brTags.forEach((br) => {
      const textNode = document.createTextNode('\n');
      br.parentNode?.replaceChild(textNode, br);
    });
    return clone.textContent || '';
  }

  /**
   * Process table elements
   */
  processTable(
    element: HTMLElement,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    addHeader: (pageNum: number) => void,
    addFooter: (pageNum: number) => void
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
          const colSpan = cell.getAttribute('colspan');
          switch (textAlign) {
            case 'right':
              hAlign = 'right';
              break;
            case 'left':
              hAlign = 'left';
              break;
            case 'center':
              hAlign = 'center';
              break;
            case 'justify':
              hAlign = 'justify';
              break;
            default:
              hAlign = 'left';
              break;
          }
          rowData.push({
            content: this.convertHtmlToTextWithLineBreaks(cell as HTMLElement),
            styles: { halign: hAlign },
            colSpan: colSpan ? parseInt(colSpan) : 1,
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
    // Store original row elements to check for classes later
    const originalRows: HTMLElement[] = [];
    rows.forEach((row) => {
      const cells = row.querySelectorAll('td');
      const rowData: any[] = [];
      cells.forEach((cell) => {
        const computedStyle = window.getComputedStyle(cell);
        const textAlign = computedStyle.textAlign;
        if (textAlign === 'right' || textAlign === 'end') {
          hAlign = 'right';
        } else if (textAlign === 'left') {
          hAlign = 'left';
        } else if (textAlign === 'center') {
          hAlign = 'center';
        } else if (textAlign === 'justify') {
          hAlign = 'justify';
        }
        rowData.push({
          content: this.convertHtmlToTextWithLineBreaks(cell as HTMLElement),
          styles: { halign: hAlign },
        });
      });
      if (rowData.length > 0) {
        body.push(rowData);
        originalRows.push(row as HTMLElement);
      }
    });

    const startPageNumber = pdf.getNumberOfPages();
    const tableTheme =
      (element as HTMLElement).getAttribute('tableTheme') || 'grid';
    const alternateRowFillColor =
      (element as HTMLElement).getAttribute('alternateRowFillColor') ||
      '#ffffff';
    const headerFillColor =
      (element as HTMLElement).getAttribute('headerFillColor') || '#080078';
    autoTable(pdf, {
      head: head,
      body: body,
      theme: tableTheme as 'striped' | 'grid' | 'plain' | null,
      startY: state.currentY,
      margin: {
        left: config.margin,
        right: config.margin,
        top: config.contentStartY,
        bottom: config.footerHeight + config.margin,
      },
      styles: {
        font: config.fontFamily,
        fontSize: 11,
        cellPadding: 1,
      },
      headStyles: {
        fillColor: headerFillColor,
        textColor: '#ffffff',
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: alternateRowFillColor,
      },
      pageBreak: 'avoid',
      didDrawPage: (data: any) => {
        // This ensures correct numbering when cover page exists
        addHeader(state.pageNumber);
        addFooter(state.pageNumber);
      },
      didParseCell: (data: any) => {
        // Check if this is the last row in the body section
        if (
          data.section === 'body' &&
          data.row.index === data.table.body.length - 1
        ) {
          // Get the original HTML row element
          const rowIndex = data.row.index;
          if (rowIndex < originalRows.length) {
            const originalRow = originalRows[rowIndex];
            // Check if the row has the "result" class
            if (originalRow && originalRow.classList.contains('result')) {
              // Apply custom styling for result row
              // data.cell.styles.fillColor = '#ff7569';
              data.cell.styles.fontStyle = 'bold';
              // data.cell.styles.textColor = '#ffffff';
            }
          }
        }
      },
    });
    const finalPageNumber = pdf.getNumberOfPages();
    state.currentY = (pdf as any).lastAutoTable.finalY + 15;

    if (finalPageNumber > startPageNumber) {
      state.pageNumber = finalPageNumber;
    }

    if (state.currentY > config.contentMaxY) {
      pdf.addPage();
      state.pageNumber++;
      addHeader(state.pageNumber);
      addFooter(state.pageNumber);
      state.currentY = config.contentStartY;
    }
  }

  /**
   * Get font style string based on bold and italic flags
   */
  private getFontStyleString(bold: boolean, italic: boolean): string {
    if (bold && italic) {
      return 'bolditalic';
    } else if (bold) {
      return 'bold';
    } else if (italic) {
      return 'italic';
    } else {
      return 'normal';
    }
  }

  /**
   * Check if an element is a flex-based two-column layout section
   */
  isFlexTwoColumnLayout(element: HTMLElement): boolean {
    if (element.tagName.toLowerCase() !== 'div') {
      return false;
    }

    const computedStyle = window.getComputedStyle(element);
    const display = computedStyle.display;
    const flexDirection = computedStyle.flexDirection;

    // Check if container has flex column layout
    if (display !== 'flex' || flexDirection !== 'column') {
      return false;
    }

    // Check if it has direct children that are flex rows
    const children = Array.from(element.children);
    if (children.length === 0) {
      return false;
    }

    // Check if at least one child has the expected flex row pattern
    let hasFlexRow = false;
    for (const child of children) {
      const childStyle = window.getComputedStyle(child as HTMLElement);
      if (childStyle.display === 'flex') {
        const childChildren = Array.from(child.children);
        if (childChildren.length >= 2) {
          const firstChildStyle = window.getComputedStyle(
            childChildren[0] as HTMLElement
          );
          const flexBasis = firstChildStyle.flexBasis;
          const flexGrow = firstChildStyle.flexGrow;
          const flexShrink = firstChildStyle.flexShrink;
          const fontWeight = firstChildStyle.fontWeight;

          // Check if first child has flex: 0 0 25% (or similar) and is bold
          if (
            (flexBasis === '25%' || flexBasis.includes('25%')) &&
            flexGrow === '0' &&
            flexShrink === '0' &&
            (fontWeight === 'bold' || parseInt(fontWeight) >= 700)
          ) {
            hasFlexRow = true;
            break;
          }
        }
      }
    }

    return hasFlexRow;
  }

  /**
   * Process flex-based two-column layout sections
   */
  processFlexTwoColumnLayout(
    element: HTMLElement,
    pdf: jsPDF,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    pdf.setFontSize(11);
    pdf.setFont(config.fontFamily, 'normal');

    const children = Array.from(element.children);
    const gap = 8 * 0.264583; // Convert 8px gap to mm (approximately)

    children.forEach((row) => {
      const rowElement = row as HTMLElement;
      const rowStyle = window.getComputedStyle(rowElement);

      // Only process if this is a flex row
      if (rowStyle.display !== 'flex') {
        // If not a flex row, process as regular content
        for (const child of Array.from(rowElement.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE) {
            const text = child.textContent?.trim();
            if (text) {
              this.textRenderer.renderSimpleText(
                pdf,
                text,
                state,
                config,
                checkNewPage
              );
            }
          }
        }
        return;
      }

      const rowChildren = Array.from(rowElement.children);
      if (rowChildren.length < 2) {
        return;
      }

      const labelElement = rowChildren[0] as HTMLElement;
      const valueElement = rowChildren[1] as HTMLElement;

      // Calculate column widths (25% for label, remaining for value to align with right margin)
      const gap = 5; // 5mm gap between columns
      const labelWidth = config.maxLineWidth * 0.25;
      const valueWidth = config.maxLineWidth - labelWidth - gap; // Ensure right edge aligns with other content
      const labelX = config.margin;
      const valueX = config.margin + labelWidth + gap;

      // Get label text
      const labelText = labelElement.textContent?.trim() || '';
      const labelStyle = window.getComputedStyle(labelElement);
      const isBold =
        labelStyle.fontWeight === 'bold' ||
        parseInt(labelStyle.fontWeight) >= 700;

      // Get value content (may contain HTML like <br>)
      const valueSegments = this.textRenderer.collectTextSegments(valueElement);

      // Calculate required height for label only (we'll check page breaks incrementally for value)
      pdf.setFont(config.fontFamily, isBold ? 'bold' : 'normal');
      const labelLines = pdf.splitTextToSize(labelText, labelWidth);
      pdf.setFont(config.fontFamily, 'normal');

      // Check if we have space for at least the label and one line of value
      const minRequiredHeight = labelLines.length * 6 + 6; // label height + one line of value
      checkNewPage(minRequiredHeight);

      // Store starting Y position
      const startY = state.currentY;
      let maxY = startY;
      let labelRendered = false;

      // Render label (only once at the start)
      pdf.setFont(config.fontFamily, isBold ? 'bold' : 'normal');
      labelLines.forEach((line: string, index: number) => {
        pdf.text(line, labelX, startY + index * 6);
        maxY = Math.max(maxY, startY + (index + 1) * 6);
      });
      labelRendered = true;

      // Render value with custom rendering to handle line breaks properly
      pdf.setFont(config.fontFamily, 'normal');
      let currentValueY = startY;
      let currentLineText = '';
      let isCurrentLineBold = false;
      let isCurrentLineItalic = false;

      // Helper function to render a line with page break checking
      const renderLine = (text: string, fontStyle: string) => {
        if (!text.trim()) return;

        pdf.setFont(config.fontFamily, fontStyle);
        const lines = pdf.splitTextToSize(text.trim(), valueWidth);

        lines.forEach((line: string) => {
          // Check for page break before rendering each line
          checkNewPage(6);
          // Update currentValueY to state.currentY (which may have been reset to contentStartY if page break occurred)
          currentValueY = state.currentY;

          pdf.text(line, valueX, currentValueY);
          currentValueY += 6;
          maxY = Math.max(maxY, currentValueY);
          state.currentY = currentValueY; // Update state to track current position
        });
      };

      for (const seg of valueSegments) {
        if (seg.isLineBreak) {
          // Render current line if there's content
          if (currentLineText.trim()) {
            const fontStyle = this.getFontStyleString(
              isCurrentLineBold,
              isCurrentLineItalic
            );
            renderLine(currentLineText, fontStyle);
            currentLineText = '';
          }
          // Add line break - check for page break first
          checkNewPage(6);
          currentValueY = state.currentY;
          maxY = Math.max(maxY, currentValueY);
        } else {
          // Check if formatting changed
          if (
            currentLineText &&
            (seg.bold !== isCurrentLineBold ||
              seg.italic !== isCurrentLineItalic)
          ) {
            // Render current line before changing format
            const fontStyle = this.getFontStyleString(
              isCurrentLineBold,
              isCurrentLineItalic
            );
            renderLine(currentLineText, fontStyle);
            currentLineText = seg.text; // Start new line with current segment
            isCurrentLineBold = seg.bold;
            isCurrentLineItalic = seg.italic;
          } else {
            isCurrentLineBold = seg.bold;
            isCurrentLineItalic = seg.italic;
            currentLineText += seg.text;
          }
        }
      }

      // Render remaining text
      if (currentLineText.trim()) {
        const fontStyle = this.getFontStyleString(
          isCurrentLineBold,
          isCurrentLineItalic
        );
        renderLine(currentLineText, fontStyle);
      }

      // Update state to the current Y position (state.currentY is already updated by renderLine)
      // Add gap between rows
      state.currentY += gap;
    });

    // Reset font
    pdf.setFont(config.fontFamily, 'normal');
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
        state.currentY += imgHeight + marginBottom;
        state.floatingImage = null;
      }
    } catch (error) {
      console.error('Failed to load image:', error);
    }
  }
}
