import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiserviceService } from '../../../service/apiservice.service';
import { CommonServiceService } from '../../../service/common-service.service';
import { environment } from '../../../../environments/environment';
import { GenericTableFilterComponent } from '../../../shared/generic-table-filter/generic-table-filter.component';
import { DropDownPaginationService } from '../../../service/drop-down-pagination.service';
import { debounceTime, distinctUntilChanged, filter, Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TicketDetailComponent } from '../ticket-detail/ticket-detail.component';
import { GenericTimesheetConfirmationComponent } from '../../../generic-components/generic-timesheet-confirmation/generic-timesheet-confirmation.component';
import { SubModuleService } from '../../../service/sub-module.service';
import { FilterQueryService } from '../../../service/filter-query.service';
export interface IdNamePair {
  id: any;
  name: string;
}
export interface FilterState {
  selectAllValue: boolean | null;
  selectedOptions: IdNamePair[];
  excludedIds: IdNamePair[];
  selectedCount: number;
}

@Component({
  selector: 'app-ticket-list',
  templateUrl: './ticket-list.component.html',
  styleUrls: ['./ticket-list.component.scss'],
  standalone:false
})
export class TicketListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  @ViewChild('itStatusFilter') itStatusFilter!: GenericTableFilterComponent;
  @ViewChild('employeeFilter') employeeFilter!: GenericTableFilterComponent;
  BreadCrumbsTitle: any = 'IT Tickets';
  allTickets = []
  selectedItemData: any;
  private searchSubject = new Subject<string>();
  sortValue: string = '';
  directionValue: string = '';
  arrowState: { [key: string]: boolean } = {
    ticket_number: false,
    employee__user__full_name: false,
    ticket_raised_date: false,
    issue: false,
    status: false,
    status_date: false,
    tat_hrs:false
  };
  page = 1;
  count = 0;
  tableSize = 50;
  tableSizes = [50, 75, 100];
  currentIndex: any;
  term: any = '';
  client_id: any;
  filters: any = {
    employees: { selectAllValue: null, selectedOptions: [], excludedIds: [], selectedCount: 0 },
    it_ticketstatus: { selectAllValue: null, selectedOptions: [], excludedIds: [], selectedCount: 0 }
  };
  allEmployeeNames: IdNamePair[] = [];
  allStatusNames: IdNamePair[] = [];
  dateFilterValue: any = null;
  statusDateFilterValue: any = null;
  raisedDateFilterValue: any = null;
  raisedDateRange: any = { start: '', end: '' };
  statusDateRange: any = { start: '', end: '' };
  filteredList: any = [];
  datepicker: any;
  filterQuery: string;
  jobList: any = [];
  jobAllocationDate: string | null;
  departmentName: any = '';
  statusDate: any;
  raisedDate: any;
  user_id: any;
  it_status = [
    { id: 'open', name: 'Open' },
    { id: 'close_request_sent', name: 'Close Request Sent' },
    { id: 're_open', name: 'Re-Open' },
    { id: 'closed', name: 'Closed' }
  ];
  userRole: any;
  accessPermissions = []
  dateRange = {
    start: '',
    end: ''
  };
  constructor(private datePipe: DatePipe, private common_service: CommonServiceService, private activateRoute: ActivatedRoute, private router: Router,
    private api: ApiserviceService, private dropdownService: DropDownPaginationService, private dialog: MatDialog, private modalService: NgbModal,
    private accessControlService: SubModuleService, private filterQueryService: FilterQueryService
  ) {
    this.user_id = sessionStorage.getItem('user_id');
    this.userRole = sessionStorage.getItem('user_role_name').toLowerCase();
    this.common_service.setTitle(this.BreadCrumbsTitle);
  }

  ngOnInit() {
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      filter((term: string) => term === '' || term.length >= 2),
      takeUntil(this.destroy$)
    ).subscribe((search: string) => {
      this.term = search
      this.filterData();
    });
    if (this.userRole !== 'admin') {
      this.getUrserData(this.user_id);
    }
    this.getModelAccess();
    // this.getEmployees();
    // this.getAllJobStatus();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getUrserData(id: any) {
    this.api.getData(`${environment.live_url}/${environment.user}/${id}/`).subscribe((res: any) => {
      if (res) {
        this.departmentName = res.department__department_name || '';
      }
    });
  }

  getModelAccess(){
     this.accessControlService.getAccessForActiveUrl(this.user_id).subscribe((access) => {
      if (access) {
        this.accessPermissions = access[0].operations;
        // console.log(access)
         this.filterData();
      }
    },(error: any) => {
      this.api.showError(error?.error?.detail);
    });
  }
  public getAllJobStatus() {
    this.allStatusNames = [];
    this.api.getData(`${environment.live_url}/${environment.settings_job_status}/`).subscribe((respData: any) => {
      if (respData && respData.length >= 1) {
        this.allStatusNames = respData.map((status: any) => ({ id: status.id, name: status.status_name }));
      }
    }, (error: any) => {
      this.api.showError(error.detail);

    });
  }
  selectedItem(item: any) {
    this.selectedItemData = item;
  }
  raiseNewTicket(): void {
    this.router.navigate(['/it-support/tickets/new']);
  }
  openTicket(ticket: any, view: boolean): void {
    const dialogRef = this.dialog.open(TicketDetailComponent, {
      data: { item: ticket, view_details: view },
      panelClass: 'view-leave-details-dialog',
      disableClose: false,
    });
    dialogRef.afterClosed().subscribe((resp: any) => {
      // console.log('resp', resp);
      if (resp?.data === 'refresh') {
        this.filterData();
        dialogRef.close();
      }
    });
  }
  closeTicket(data: any) {
    const modelRef = this.modalService.open(GenericTimesheetConfirmationComponent, {
      size: <any>'sm',
      backdrop: true,
      centered: true,
    });
    modelRef.componentInstance.title = 'Are you sure you want to close this ticket?';
    modelRef.componentInstance.message = `Confirmation`;
    modelRef.componentInstance.buttonName = `Yes`;
    modelRef.componentInstance.status.subscribe(resp => {
      if (resp == "ok") {
        let dataToSend = {
          "status": 'closed', //4
          'employee_id': this.user_id,
          'issue_input': data?.issue,
        }
        this.api.updateData(`${environment.live_url}/${environment.it_ticket}/${data?.id}/`, dataToSend).subscribe((resp: any) => {
          this.api.showSuccess(resp.message);
          this.filterData();
        }, (error: any) => {
          this.api.showError(error?.error?.detail);
        });
        modelRef.close();
      }
      else {
        modelRef.close();
      }
    })
  }

  closeRequest(data: any) {
     const modelRef = this.modalService.open(GenericTimesheetConfirmationComponent, {
      size: <any>'sm',
      backdrop: true,
      centered: true,
    });
    modelRef.componentInstance.title = 'Are you sure you want to send a close request?';
    modelRef.componentInstance.message = `Confirmation`;
    modelRef.componentInstance.buttonName = `Yes`;
    modelRef.componentInstance.status.subscribe(resp => {
      if (resp == "ok") {
        let dataToSend = {
          "status": 'close_request_sent', //2
          'employee_id': this.user_id,
          'issue_input': data?.issue,
        }
        this.api.updateData(`${environment.live_url}/${environment.it_ticket}/${data?.id}/`, dataToSend).subscribe((resp: any) => {
          this.api.showSuccess(resp.message);
          this.filterData();
        }, (error: any) => {
          this.api.showError(error?.error?.detail);
        });
        modelRef.close();
      }
      else {
        modelRef.close();
      }
    })
  }
  approveTicket(data: any) {
    const modelRef = this.modalService.open(GenericTimesheetConfirmationComponent, {
      size: <any>'sm',
      backdrop: true,
      centered: true,
    });
    modelRef.componentInstance.title = 'Are you sure you want to approve this ticket?';
    modelRef.componentInstance.message = `Confirmation`;
    modelRef.componentInstance.buttonName = `Yes`;
    modelRef.componentInstance.status.subscribe(resp => {
      if (resp == "ok") {
        let dataToSend = {
          "status": 'closed', //4
          'employee_id': this.user_id,
          'issue_input': data?.issue,
        }
        this.api.updateData(`${environment.live_url}/${environment.it_ticket}/${data?.id}/`, dataToSend).subscribe((resp: any) => {
          this.api.showSuccess(resp.message);
          this.filterData();
        }, (error: any) => {
          this.api.showError(error?.error?.detail);
        });
        modelRef.close();
      }
      else {
        modelRef.close();
      }
    })
  }

  rejectTicket(data: any) {

  }

  getActions(item: any): string[] {
    if(this.userRole !='admin' && !this.accessPermissions[0]?.update){
      return [];
    }
    const actions: string[] = [];

    const isAdmin = this.userRole === 'admin';
    const isIT = this.userRole === 'technical team';
    const normalizedStatus = String(item?.status || '').toLowerCase();

    if (item.status === 'closed') {
      return actions;
    }

    if (normalizedStatus === 'open' || normalizedStatus === 're-open' || normalizedStatus === 're_open') {
      if (isIT) {
        actions.push('closeRequest');
      }
    }

    if (normalizedStatus === 'close_request_sent') {
      if (!isAdmin && !isIT && item.logged_data) {
        actions.push('approve', 'reject');
      }
    }

    return actions;
  }
  public getEmployees() {
    let queryparams = `?is_active=True&employee=True`;
    this.allEmployeeNames = [];
    this.api.getData(`${environment.live_url}/${environment.employee}/${queryparams}`).subscribe((respData: any) => {
      if (respData && respData.length >= 1) {
        this.allEmployeeNames = respData.map((emp: any) => ({ id: emp.user_id, name: emp.user__full_name }));
      }
    }, (error => {
      this.api.showError(error?.error?.detail)
    }));
  }

  getContinuousIndex(index: number): number {
    return (this.page - 1) * this.tableSize + index + 1;
  }
  arrow: boolean = false
  sort(direction: string, column: string) {
    Object.keys(this.arrowState).forEach(key => {
      this.arrowState[key] = false;
    });
    this.arrowState[column] = direction === 'ascending' ? true : false;
    this.directionValue = direction;
    this.sortValue = column;
    this.filterData();
  }

  filterSearch(event: any) {
    const value = event?.target?.value || '';
    if (value && value.length >= 2) {
      this.page = 1
    }
    this.searchSubject.next(value);
    // this.term = event.target.value?.trim();
    // if (this.term && this.term.length >= 2) {
    //   this.page = 1;
    //   this.filterData();
    // }
    // else if (!this.term) {
    //   this.filterData();
    // }
  }
  getFilterBaseUrl(): string {
    const base = `?page=${this.page}&page_size=${this.tableSize}`;
    const searchParam = this.term?.trim().length >= 2 ? `&search=${encodeURIComponent(this.term.trim())}` : '';
    const employeeParam = this.canViewAllTicketRows()
      ? ''
      : `&employee_id=${this.user_id}&employee-id=${this.user_id}`;
    return `${base}${searchParam}${employeeParam}`;
  }

  onTableSizeChange(event: any): void {
    if (event) {
      this.page = 1;
      this.tableSize = Number(event.value);
      this.filterData();
    }
  }

  onTableDataChange(event: any) {
    this.page = event;
    this.filterData();
  }

  onFilterChange(event: any, filterType: string) {
    this.filters[filterType] = event;
    this.page = 1;
    this.filterData();
  }

  private getFilterParamName(filterType: string): string {
    const mapping: { [key: string]: string } = {
      'employees': 'ticket-employee', // old key employee-ids
    };
    return mapping[filterType] || filterType;
  }

  private buildFilterQuery(filterType: string): string {
    return this.filterQueryService.buildFilterSegment(this.filters[filterType], this.getFilterParamName(filterType));
  }

  private formatTicketStatusForApi(status: IdNamePair): string {
    const key = String(status?.id || status?.name || '').toLowerCase().trim();
    if (key === 'open') return 'open';
    if (key === 'close_request_sent' || key === 'close request sent') return 'close_request_sent';
    if (key === 're-open' || key === 'reopen' || key === 're_open' || key === 're open') return 're_open';
    if (key === 'closed') return 'closed';
    return String(status?.id || status?.name || '').toLowerCase();
  }

  private canViewAllTicketRows(): boolean {
    return (
      this.userRole === 'admin' ||
      this.userRole === 'technical team' ||
      this.userRole === 'manager'
    );
  }

  filterData() {
    this.filterQuery = this.getFilterBaseUrl()
    this.filterQuery += this.userRole === 'manager' ? '&show_team=true' : '';
    this.filterQuery += this.buildFilterQuery('employees');
    if (this.filters.it_ticketstatus?.selectAllValue === true) {
      // Select-all means no status restriction (show all statuses)
    } else if (this.filters.it_ticketstatus?.selectAllValue === false) {
      const excludedIds = this.filters.it_ticketstatus?.excludedIds?.map((e: any) => e.id) || [];
      const remaining = this.it_status
        .filter((s: IdNamePair) => !excludedIds.includes(s.id))
        .map((s: IdNamePair) => this.formatTicketStatusForApi(s));
      this.filterQuery += `&status=[${remaining.join(',')}]`;
    } else if (this.filters.it_ticketstatus?.selectedOptions?.length) {
      this.filterQuery += `&status=[${this.filters.it_ticketstatus.selectedOptions
        .map((s: IdNamePair) => this.formatTicketStatusForApi(s))
        .join(',')}]`;
    }
    if (this.raisedDateRange.start && this.raisedDateRange.end) {
      this.filterQuery += `&ticket_raised_start-date=${this.raisedDateRange.start}&ticket_raised_end-date=${this.raisedDateRange.end}`;
    }
    if (this.directionValue && this.sortValue) {
      this.filterQuery += `&sort-by=${this.sortValue}&sort-type=${this.directionValue}`
    }
    if (this.statusDateRange.start && this.statusDateRange.end) {
      this.filterQuery += `&status_start-date=${this.statusDateRange.start}&status_end-date=${this.statusDateRange.end}`;
    }
    this.api.getData(`${environment.live_url}/${environment.it_ticket}/${this.filterQuery}`).subscribe(
      (res: any) => {
        const apiResults = Array.isArray(res?.results) ? res.results : [];
        const shouldRestrictToOwnTickets = !this.canViewAllTicketRows();
        const hasForeignRows = shouldRestrictToOwnTickets
          ? apiResults.some((ticket: any) => Number(ticket?.employee_id) !== Number(this.user_id))
          : false;
        const visibleResults = hasForeignRows
          ? apiResults.filter((ticket: any) => Number(ticket?.employee_id) === Number(this.user_id))
          : apiResults;

        this.count = hasForeignRows ? visibleResults.length : res?.['total_no_of_record'];
        this.page = hasForeignRows ? 1 : res?.['current_page'];
        this.allTickets = visibleResults.map((ticket: any) => {
          return Number(ticket?.employee_id) === Number(this.user_id)
            ? { ...ticket, logged_data: true }
            : ticket
        });
        this.filteredList = this.allTickets;
      }, (error: any) => {
        this.api.showError(error?.error?.detail);
      });
  }


  onRaisedDateStartChange(event: any): void {
    const selectedDate = event.value;
    if (selectedDate) {
      this.raisedDateRange.start = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
  }

  onRaisedDateEndChange(event: any): void {
    const selectedDate = event.value;
    if (selectedDate) {
      this.raisedDateRange.end = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
    this.filterData();
  }

  onStatusDateStartChange(event: any): void {
    const selectedDate = event.value;
    if (selectedDate) {
      this.statusDateRange.start = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
  }

  onStatusDateEndChange(event: any): void {
    const selectedDate = event.value;
    if (selectedDate) {
      this.statusDateRange.end = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
    this.filterData();
  }

  clearDateFilter(type: string) {
    if (type === 'status') {
      this.statusDateRange = { start: '', end: '' };
      this.statusDate = null;
    } else if (type === 'raised_date') {
      this.raisedDateRange = { start: '', end: '' };
      this.raisedDate = null;
    }
    this.filterData();
  }

  allocationStartDate(event: any): void {
    // console.log(event)
    const selectedDate = event.value;
    if (selectedDate) {
      this.dateRange.start = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
    // this.filterData()
  }
  allocationEndDate(event: any): void {
    // console.log(event)
    const selectedDate = event.value;
    if (selectedDate) {
      this.dateRange.end = this.datePipe.transform(selectedDate, 'yyyy-MM-dd');
    }
    this.filterData()
  }

  // clearDateFilter() {
  //   this.dateRange.start = '';
  //   this.dateRange.end = ''
  //   this.filterData()
  // }

  getEmployeeName(employees: any): string {
    const employee = employees.find((emp: any) => emp?.is_primary === true);
    return employee ? employee?.employee_name : '';
  }
  dateClass = (date: Date) => {
    return date.getDay() === 0 ? 'sunday-highlight' : '';
  };

  fetchEmployees = (page: number, search: string) => {
    const extraParams = {
      is_active: 'True',
      employee: 'True',
      // ...(this.userRole !== 'Admin' && { 'employee-id': this.user_id })
    };
    if (this.userRole === 'manager') {
      extraParams['reporting_manager_id'] = this.user_id;
    }
    return this.dropdownService.fetchDropdownData$(
      environment.employee,
      page,
      search,
      (item) => ({ id: item.user_id, name: item.user__full_name }),
      extraParams
    );
  };
  fetchJobStatus = (page: number, search: string) => {
    return this.dropdownService.fetchDropdownData$(
      environment.settings_job_status,
      page,
      search,
      (item) => ({ id: item.id, name: item.status_name }),
    );
  }

  openFilter(filter: any): void {
    if (filter) {
      filter.onMenuOpened();
    }
  }
}

