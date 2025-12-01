import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IndicativeTermSheetComponent } from './indicative-term-sheet.component';

describe('IndicativeTermSheetComponent', () => {
  let component: IndicativeTermSheetComponent;
  let fixture: ComponentFixture<IndicativeTermSheetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ IndicativeTermSheetComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(IndicativeTermSheetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
