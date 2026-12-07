import { Component, Inject, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { environment } from '../../../../environments/environment';
import { ApiserviceService } from '../../../service/apiservice.service';

@Component({
  selector: 'app-cancel-wfh-request',
  templateUrl: './cancel-wfh-request.component.html',
  styleUrls: ['./cancel-wfh-request.component.scss'],
})
export class CancelWfhRequestComponent implements OnInit {
  cancelWfhForm!: FormGroup;
  dateRangesList: any[] = [];

  constructor(
    private apiService: ApiserviceService,
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<CancelWfhRequestComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
  ) {}

  ngOnInit(): void {
    this.cancelWfhForm = this.fb.group({
      date_ranges: this.fb.array([]),
    });
    this.getCancellableSessions();
  }

  get dateRanges(): FormArray {
    return this.cancelWfhForm.get('date_ranges') as FormArray;
  }

  getCancellableSessions(): void {
    this.apiService
      .getData(
        `${environment.live_url}/${environment.get_cancel_wfh_requests}/?wfh_id=${this.data.id}`,
      )
      .subscribe(
        (response: any) => {
          this.dateRangesList = response?.date_ranges || [];
          this.buildForm();
        },
        (error: any) => {
          this.apiService.showError(
            error?.error?.detail || error?.error?.message || 'Failed to load cancellable sessions',
          );
        },
      );
  }

  buildForm(): void {
    this.dateRanges.clear();

    this.dateRangesList.forEach((range: any) => {
      const availableSessions = Object.keys(range).filter((key) => key !== 'date');
      const selectedSessions = availableSessions.filter((session) => range[session] === true);

      const group = this.fb.group({
        selected: [true],
        date: [range.date],
        availableSessions: [availableSessions],
        sessions: [{ value: selectedSessions, disabled: false }],
        original: [range],
      });

      group.get('selected')?.valueChanges.subscribe((checked) => {
        if (checked) {
          group.get('sessions')?.enable();
        } else {
          group.get('sessions')?.disable();
        }
      });

      this.dateRanges.push(group);
    });
  }

  get hasAnySelected(): boolean {
    return this.dateRanges.controls.some((row) => {
      const original = row.get('original')?.value;
      const sessions: string[] = row.get('availableSessions')?.value || [];
      const selected: string[] = row.get('sessions')?.value || [];

      return sessions.some((session) => {
        const originalValue = original[session];
        const currentValue = selected.includes(session);
        return originalValue !== currentValue;
      });
    });
  }

  submit(): void {
    const payload = {
      wfh_id: this.data.id,
      date_ranges: this.dateRanges.controls.map((row) => {
        const date = row.get('date')?.value;
        const sessions: string[] = row.get('availableSessions')?.value || [];
        const selected: string[] = row.get('sessions')?.value || [];
        const value: any = { date };
        sessions.forEach((session) => {
          value[session] = selected.includes(session);
        });
        return value;
      }),
    };

    this.apiService
      .postData(`${environment.live_url}/${environment.update_wfh_cancellation}/`, payload)
      .subscribe(
        (response: any) => {
          this.apiService.showSuccess(
            response?.message || 'WFH cancellation request sent successfully.',
          );
          this.dialogRef.close({ data: 'refresh' });
        },
        (error: any) => {
          this.apiService.showError(
            error?.error?.detail || error?.error?.message || 'Failed to send cancellation request',
          );
        },
      );
  }
}
