import { Component } from '@angular/core';
import { SavePdfService } from '../services/save-pdf.service';

@Component({
  selector: 'app-indicative-term-sheet',
  templateUrl: './indicative-term-sheet.component.html',
  styleUrls: ['./indicative-term-sheet.component.css'],
})
export class IndicativeTermSheetComponent {
  constructor(private pdfService: SavePdfService) {}
  ngOnInit() {
    // this.saveAsPDF();
  }
  saveAsPDF() {
    const content = document.getElementById('pdf-content');
    // const coverPage = document.getElementById('cover-page-content');
    if (content) {
      try {
        this.pdfService.generatePDF(content as HTMLElement, {
          filename: 'report.pdf',
          headerLogoUrl: 'assets/header_logo.png',
          footerLogoUrl: 'assets/footer.png',
          headerText: 'INDICATIVE TERM SHEET',
          // showCoverPage: false,
          // coverPageElement: false ? (coverPage as HTMLElement) : null,
        });
      } catch (error) {
        console.error('Error generating PDF:', error);
      }
    }
  }
}
