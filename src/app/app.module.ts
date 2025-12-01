import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { ExportFileComponent } from './components/export-file/export-file.component';
import { IndicativeTermSheetComponent } from './indicative-term-sheet/indicative-term-sheet.component';

@NgModule({
  declarations: [
    AppComponent,
    ExportFileComponent,
    IndicativeTermSheetComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }
