import { Component, OnInit } from '@angular/core';
import { CommonServiceService } from '../../../service/common-service.service';
import { MatTabChangeEvent } from '@angular/material/tabs';
import { ApiserviceService } from '../../../service/apiservice.service';
import { environment } from '../../../../environments/environment';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-day-end-reports',
  templateUrl: './day-end-reports.component.html',
  styleUrls: ['./day-end-reports.component.scss'],
  providers: [DatePipe]
})
export class DayEndReportsComponent implements OnInit {
  BreadCrumbsTitle: any = 'Day End Reports';
  selectedIndex: any = 0;
  userRole: string;
  userId: string;
  isSubmitting = false;
  selectedDates: { [key: number]: string } = {};
  submitVisibleByTab: { [key: number]: boolean } = {};
  constructor(
    private common_service: CommonServiceService,
    private api: ApiserviceService,
    private datePipe: DatePipe
  ) {
     this.common_service.setTitle(this.BreadCrumbsTitle);
     this.userRole = sessionStorage.getItem('user_role_name') || '';
     this.userId = sessionStorage.getItem('user_id') || '';
   }

  ngOnInit(): void {
  }

  onTabChange(event: MatTabChangeEvent) {
    this.selectedIndex = event.index;
  }

  onReportDateChange(tabIndex: number, date: string): void {
    if (date) {
      this.selectedDates[tabIndex] = date;
    }
  }

  onTabSubmitVisibilityChange(tabIndex: number, canShow: boolean): void {
    this.submitVisibleByTab[tabIndex] = canShow;
  }

  get showSubmitButton(): boolean {
    return this.userRole !== 'Admin' && !!this.submitVisibleByTab[this.selectedIndex];
  }

  submitBothReports(): void {
    if (this.isSubmitting || !this.userId) {
      return;
    }

    this.isSubmitting = true;
    const formattedToday = this.datePipe.transform(new Date(), 'yyyy-MM-dd') || '';
    const payload = {
      report_type: 'both',
      user_id: Number(this.userId),
      date: this.selectedDates[this.selectedIndex] || formattedToday
    };

    this.api.postData(`${environment.live_url}/${environment.day_reports_mail}/`, payload).subscribe(
      (res: any) => {
        this.isSubmitting = false;
        if (res) {
          this.api.showSuccess(res?.message);
        }
      },
      (error: any) => {
        this.isSubmitting = false;
        this.api.showError(error?.error?.message);
      }
    );
  }
}
