import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CancelWfhRequestComponent } from './cancel-wfh-request.component';

describe('CancelWfhRequestComponent', () => {
  let component: CancelWfhRequestComponent;
  let fixture: ComponentFixture<CancelWfhRequestComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CancelWfhRequestComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CancelWfhRequestComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
