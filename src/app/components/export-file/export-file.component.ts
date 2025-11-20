import { Component, OnInit } from '@angular/core';
import { SavePdfService } from 'src/app/services/save-pdf.service';

@Component({
  selector: 'app-export-file',
  templateUrl: './export-file.component.html',
  styleUrls: ['./export-file.component.css'],
})
export class ExportFileComponent implements OnInit {
  headerTextCheck: boolean = false;
  includeCoverPage: boolean = true;

  frontEndData: any = {
    firstName: 'John',
    lastName: 'Doe',
    date: new Date(),
    addressLine1: '123 Main St',
    addressLine2: '',
    city: 'Anytown',
    state: 'CA',
    zipCode: '12345',
    projectOverView: {
      client: 'PACE EQUITY LLC',
      cosigner: 'test name',
      dateOfIssuance: 'November 14, 2025',
      propertyAddress: '123 Main St',
      projectDescription: 'Animi dolor volupta',
      localPACEProgram: '123 test',
      proposedAmount: '600,000',
    },
  };

  constructor(private pdfService: SavePdfService) {}

  ngOnInit() {
    // this.saveAsPDF();
  }

  saveAsPDF() {
    const content = document.getElementById('pdf-content');
    const coverPage = document.getElementById('cover-page-content');

    if (content) {
      try {
        this.pdfService.generatePDF(content as HTMLElement, {
          filename: 'report.pdf',
          headerLogoUrl: 'assets/cover_logo.png',
          footerLogoUrl: 'assets/footer.png',
          headerText: 'PACE EQUITY LLC',
          showCoverPage: this.includeCoverPage,
          coverPageElement: this.includeCoverPage
            ? (coverPage as HTMLElement)
            : null,
          showHeaderOn: 'all',
          showFooterOn: 'all',
        });
        console.log('PDF generated successfully');
      } catch (error) {
        console.error('Error generating PDF:', error);
      }
    }
  }
}
