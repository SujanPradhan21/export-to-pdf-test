import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import {
  PdfConfig,
  PdfPageState,
  TextSegment,
  TextRenderContext,
} from './pdf.models';

@Injectable({
  providedIn: 'root',
})
export class PdfTextRendererService {
  /**
   * Collect text segments from a node with formatting information
   */
  collectTextSegments(
    node: Node,
    isBold: boolean = false,
    isItalic: boolean = false
  ): TextSegment[] {
    const segments: TextSegment[] = [];

    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (text) {
        segments.push({ text, bold: isBold, italic: isItalic });
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      // Handle line breaks
      if (tag === 'br') {
        segments.push({
          text: '',
          bold: isBold,
          italic: isItalic,
          isLineBreak: true,
        });
        return segments;
      }

      const childIsBold = tag === 'b' || tag === 'strong' || isBold;
      const childIsItalic = tag === 'i' || tag === 'em' || isItalic;

      for (const child of Array.from(el.childNodes)) {
        segments.push(
          ...this.collectTextSegments(child, childIsBold, childIsItalic)
        );
      }
    }

    return segments;
  }

  /**
   * Calculate text rendering context based on floating image
   */
  calculateTextContext(
    state: PdfPageState,
    config: PdfConfig
  ): TextRenderContext {
    let textStartX = config.margin;
    let textWidth = config.maxLineWidth;

    if (state.floatingImage && state.currentY < state.floatingImage.endY) {
      if (state.floatingImage.side === 'left') {
        textStartX = config.margin + state.floatingImage.width;
        textWidth = config.maxLineWidth - state.floatingImage.width;
      } else if (state.floatingImage.side === 'right') {
        textWidth = config.maxLineWidth - state.floatingImage.width;
      }
    }

    return { textStartX, textWidth };
  }

  /**
   * Render formatted text segments with line wrapping
   */
  renderFormattedText(
    pdf: jsPDF,
    segments: TextSegment[],
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    let context = this.calculateTextContext(state, config);
    let currentX = context.textStartX;
    let lineSegments: Array<{
      text: string;
      bold: boolean;
      italic: boolean;
      x: number;
    }> = [];

    for (const segment of segments) {
      // Handle line breaks
      if (segment.isLineBreak) {
        // Render current line if there's content
        if (lineSegments.length > 0) {
          this.renderLineSegments(pdf, lineSegments, state.currentY, config);
          lineSegments = [];
        }

        // Move to next line
        state.currentY += 6;
        checkNewPage(7);

        // Recalculate position for new line
        if (state.floatingImage && state.currentY >= state.floatingImage.endY) {
          state.floatingImage = null;
        }

        context = this.calculateTextContext(state, config);
        currentX = context.textStartX;
        continue;
      }

      const fontStyle = this.getFontStyle(segment.bold, segment.italic);
      pdf.setFont(config.fontFamily, fontStyle);
      const words = segment.text.split(/\s+/);

      for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const wordWidth = pdf.getTextWidth(word + ' ');

        // Check if word fits on current line
        if (currentX + wordWidth > context.textStartX + context.textWidth) {
          // Render current line
          this.renderLineSegments(pdf, lineSegments, state.currentY, config);

          // Move to next line
          state.currentY += 6;
          checkNewPage(7);

          // Recalculate position for new line
          if (
            state.floatingImage &&
            state.currentY >= state.floatingImage.endY
          ) {
            state.floatingImage = null;
          }

          context = this.calculateTextContext(state, config);
          currentX = context.textStartX;
          lineSegments = [];
        }

        // Add word to current line
        lineSegments.push({
          text: word + (i < words.length - 1 ? ' ' : ''),
          bold: segment.bold,
          italic: segment.italic,
          x: currentX,
        });
        currentX += wordWidth;
      }
    }

    // Render remaining line
    if (lineSegments.length > 0) {
      this.renderLineSegments(pdf, lineSegments, state.currentY, config);
      state.currentY += 6;
    }
  }

  /**
   * Get font style string based on bold and italic flags
   */
  private getFontStyle(bold: boolean, italic: boolean): string {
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
   * Render line segments at the current Y position
   */
  private renderLineSegments(
    pdf: jsPDF,
    segments: Array<{
      text: string;
      bold: boolean;
      italic: boolean;
      x: number;
    }>,
    y: number,
    config: PdfConfig
  ): void {
    for (const seg of segments) {
      const fontStyle = this.getFontStyle(seg.bold, seg.italic);
      pdf.setFont(config.fontFamily, fontStyle);
      pdf.text(seg.text, seg.x, y);
    }
  }

  /**
   * Render simple text with line wrapping (no formatting)
   */
  renderSimpleText(
    pdf: jsPDF,
    text: string,
    state: PdfPageState,
    config: PdfConfig,
    checkNewPage: (requiredHeight: number) => boolean
  ): void {
    const context = this.calculateTextContext(state, config);
    const lines = pdf.splitTextToSize(text, context.textWidth);

    lines.forEach((line: string) => {
      // Check if we've cleared the float
      if (state.floatingImage && state.currentY >= state.floatingImage.endY) {
        state.floatingImage = null;
      }

      checkNewPage(7);
      const ctx = this.calculateTextContext(state, config);
      pdf.text(line, ctx.textStartX, state.currentY);
      state.currentY += 6;
    });
  }
}
