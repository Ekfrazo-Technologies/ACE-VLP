import { Component, Input } from '@angular/core';
import { NgxUiLoaderService } from 'ngx-ui-loader';
import { navItems1 } from '../../views/_nav1';
import { ApiserviceService } from '../../service/apiservice.service';
import { GenericDeleteComponent } from '../../generic-components/generic-delete/generic-delete.component';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CommonServiceService } from '../../service/common-service.service';
import { environment } from '../../../environments/environment';
import { WebsocketService } from '../../service/websocket.service';
import { EmployeeStatusWebsocketService } from '../../service/employee-status-websocket.service';
import { UserAccessWebsocketService } from '../../service/user-access-websocket.service';
import { BreakpointObserver } from '@angular/cdk/layout';
import { UserGuideModalComponent } from '../../views/user-guide-modal/user-guide-modal.component';
import { NotificationsComponent } from '../../views/notifications/notifications.component';
import { UserWelcomeMsgComponent } from '../../views/user-welcome-msg/user-welcome-msg.component';
import { NotificationService } from '../../views/pages/notification/notification.service';

interface NavItem {
  name: string;
  url?: string;
  icon?: string;
  children?: NavItem[];
  isExpanded?: boolean;
}
@Component({
  selector: 'app-default-layout',
  templateUrl: './default-layout.component.html',
  styleUrls: ['./default-layout.component.scss'],
})
export class DefaultLayoutComponent {
  notification_count: number = 0;
  isModalOpen = false;
  @Input() pageName: any;
  lastExpandedItem: any = null;
  iconSize = false;
  fgSize: number = 30;
  user_role_Name: any;
  user_name!: string;
  last_name: any;
  public nav1 = navItems1;
  currentUrl: any = '';
  currentUrlName: any = '';
  public perfectScrollbarConfig = {
    suppressScrollX: true,
  };
  admin: any;
  permission: any;
  sidebarNavItems: any;
  config!: string;
  access: any = [];
  user_id: any;
  org_id: any;
  profileImage: any = null;
  headerNav = [
    // {
    //   link: '/profile',
    //   page: 'Profile',
    //   icons: 'bi bi-person'
    // },
    {
      link: '/changePasswords',
      page: 'Change Password',
      icons: 'bi bi-key',
    },
  ];
  mySubscription: boolean = false;
  orgId: any;
  subscriptionData = [];
  isSidebarCollapsed: boolean = true;
  isDesktop = true;
  constructor(
    private ngxService: NgxUiLoaderService,
    private api: ApiserviceService,
    private modalService: NgbModal,
    private common_service: CommonServiceService,
    private router: Router,
    private webSocket: WebsocketService,
    private employeeSocket: EmployeeStatusWebsocketService,
    private useraccessSocket: UserAccessWebsocketService,
    private breakpointObserver: BreakpointObserver,
    private notificationServive: NotificationService,
  ) {
    // this.common_service.profilePhoto$.subscribe(
    //   (data:any)=>{
    //     if(data){
    //       this.profileImage = data.profile_pic;
    //       this.user_name  = data.name;
    //       this.last_name  = data.last_name;
    //     }
    //   }
    // )
  }


  async ngOnInit() {
    this.user_role_Name = sessionStorage.getItem('user_role_name');
    this.orgId = sessionStorage.getItem('organization_id');
    this.user_id = JSON.parse(sessionStorage.getItem('user_id') || '');
    this.user_name = sessionStorage.getItem('user_name') || '';
    this.common_service.title$.subscribe(title => {
      this.pageName = title;
      // this.cdref.detectChanges();
    });
    this.testingFunction();
    // this.ngxService.start();
    // setTimeout(() => {
      //   this.ngxService.stop();
      // }, 500);
      // this.ngxService.startBackground('do-background-things');
    // this.ngxService.stopBackground('do-background-things');
    // this.ngxService.startLoader('loader-01');
    // setTimeout(() => {
    //   this.ngxService.stopLoader('loader-01');
    // }, 500);

    // if (this.user_role_Name && this.user_role_Name !== 'SuperAdmin') {
      //   this.getMySubscription()
    // }

    // Listen to subscription state changes
    // this.common_service.subsctiptionState$.subscribe((res) => {
    //   if (res && this.user_role_Name !== 'SuperAdmin') {
      //     this.getMySubscription();
      //   }
      // });
      
      this.breakpointObserver
      .observe([`(max-width: 1023px)`])
      .subscribe(result => {
        this.isDesktop = !result.matches;
        if (result.matches) {
          // Screen <= 1023px → always expanded
          this.isSidebarCollapsed = false;
        } else {
          // Screen >= 1024px → default collapsed
          this.getNotification();
          this.isSidebarCollapsed = true;
        }
      });
  }

  openNotification() {
    // Replicating logic from DefaultHeaderComponent
    const modelRef = this.modalService.open(NotificationsComponent, {
      size: <any>'md',
      backdrop: true,
      centered: window.innerWidth < 1023 ? true : false,
      modalDialogClass: 'c_class'
    });
    modelRef.componentInstance.status.subscribe((resp: any) => {
      modelRef.close();
    });
  }

  openWelcomeDialog() {
    this.isModalOpen = true;
    let data = {
      title: 'Hello',
      message1: `Welcome to VLP!. We’re thrilled to have you here. Let us guide you through the main features of our website.`,
      message2: `Click 'Next' to begin the tour or 'Skip' to explore on your own.`,
      isModalOpen: this.isModalOpen
    };
    const modelRef = this.modalService.open(UserWelcomeMsgComponent, {
      size: <any>'sm',
      backdrop: 'static',
      centered: true,
      windowClass: 'welcome-msg'
    });
    modelRef.componentInstance.data = data;
    modelRef.componentInstance.status.subscribe((resp: any) => {
      modelRef.close();
      this.isModalOpen = false;
      sessionStorage.setItem('logged_count', '2');
      if (resp == 'ok') {
        this.openUserGuideModalComponent();
      }
    });
  }

  openUserGuideModalComponent() {
    this.isModalOpen = true;
    const initialState: any = {
      initialState: {},
      class: 'modal-dialog-centered custom-modal-lg',
      ignoreBackdropClick: true,
      keyboard: false,
    };
    this.modalService.open(UserGuideModalComponent, initialState);
  }
  suggestionBox() {
     window.open('https://www.custominsight.net/box/?cb43003dpcu', '_blank');
  }

  getNotification() {
     this.notificationServive.notificationCount.subscribe((data) => {
     this.notification_count = data;
    });

    let params = `${environment.live_url}/${environment.vlp_notifications}/?user-id=${this.user_id}&page=1&page_size=10`;
    this.api.getData(params).subscribe((res: any) => {
      if (res) {
        this.notificationServive.setNotificationCount(
          res?.unread_count || 0
        );
      }
    },
      (error: any) => {
        console.log(error);
      }
    );
    // this.notificationServive.notificationCount.subscribe((data) => {
    //   console.log(data, 'notification count in default layout');
    //   // if (data) {
    //     this.notification_count = data;
    //   // } else {
    //     let params = `${environment.live_url}/${environment.vlp_notifications}/?user-id=${this.user_id}&page=1&page_size=10`
    //     this.api.getData(params).subscribe((res: any) => {
    //       if (res) {
    //         this.notification_count = res?.unread_count;
    //       }
    //     }, ((error: any) => {
    //       this.api.showError(error?.error?.detail)
    //     }))
    //   // }
    // })
  }

  shouldDisableItem(item: any): boolean {
    // Don't disable anything for SuperAdmin
    if (this.user_role_Name === 'SuperAdmin') return false;

    // If subscription is required and item is not subscription page
    return this.mySubscription && item.url !== '/accounts/subscription';
  }
  subModulesAccess: any = [];
  toggleSubmenu(item: any) {
    this.subModulesAccess = item.access;
    // this.api.setSubModules(this.subModulesAccess)
    this.sidebarNavItems.forEach((navItem:any) => {
      if (navItem !== item) {
        navItem.isExpanded = false;
        this.isSidebarCollapsed = true;
      }
    });
    item.isExpanded = !item.isExpanded;
    if (item.isExpanded) {
      this.lastExpandedItem = item;
    }
    this.isSidebarCollapsed = false;
  }

  setInitialExpandedState() {
    const currentUrl = this.router.url;
    this.sidebarNavItems.forEach((item: any) => {
      if (item.children?.length) {
        const isActive = item.children.some((child: any) =>
          currentUrl.includes(child.url)
        );
        item.isExpanded = false;
        if (isActive) {
          this.lastExpandedItem = item;
        }
      }
    });
    // this.sidebarNavItems.forEach((item) => {
    //   if (item.children?.length) {
    //     item.isExpanded = item.children.some((child) =>
    //       currentUrl.includes(child.url)
    //     );
    //   }
    // });
  }

  // Helper function to move subscription to top
  private moveSubscriptionToTop(navigationData: any[]): any[] {
    if (!Array.isArray(navigationData)) {
      return navigationData;
    }

    const subscriptionIndex = navigationData.findIndex(
      (item) => item.name === 'Subscription'
    );

    if (subscriptionIndex !== -1) {
      const [subscriptionItem] = navigationData.splice(subscriptionIndex, 1);
      navigationData.unshift(subscriptionItem);
    }
    navigationData.forEach(item => {
      if (item.name === 'Clients') {
        item.children = [];
      }
      if (this.user_role_Name === 'Admin' && item.name === 'Timesheets' && Array.isArray(item.children)) {
        item.children = item.children.filter((child: any) => child.name !== 'Day End Reports');
      }

      if (this.user_role_Name === 'Admin' && item.name === 'Leave' && Array.isArray(item.children)) {
        item.children = item.children.filter((child: any) => child.name !== 'Apply Leave' && child.name !== 'Comp-off Request');
      }
      // if(this.user_role_Name!='Admin' && item.name ==='Reports' && Array.isArray(item.children)){
      //   item.children = item.children.filter((child:any)=> child.name!='Leave Summary Report');
      // }
    });

    return this.placeOrganisationTreeAfterItTicket(navigationData);
  }

  private placeOrganisationTreeAfterItTicket(navigationData: any[]): any[] {
    if (!Array.isArray(navigationData)) {
      return navigationData;
    }

    const normalizeName = (value: any) =>
      (value || '')
        .toString()
        .trim()
        .toLowerCase();

    const itTicketIndex = navigationData.findIndex((item) =>
      normalizeName(item?.name) === 'it ticket' ||
      normalizeName(item?.name) === 'it tickets',
    );
    const orgTreeIndex = navigationData.findIndex((item) =>
      normalizeName(item?.name) === 'organisation tree' ||
      normalizeName(item?.name) === 'organization tree',
    );

    if (itTicketIndex === -1 || orgTreeIndex === -1 || orgTreeIndex === itTicketIndex + 1) {
      return navigationData;
    }

    const [orgTreeItem] = navigationData.splice(orgTreeIndex, 1);
    const insertIndex = itTicketIndex < orgTreeIndex ? itTicketIndex + 1 : itTicketIndex + 1;
    navigationData.splice(insertIndex, 0, orgTreeItem);
    return navigationData;
  }

  naviagteToDashboard(){
    this.router.navigate(['/performance/dashboard']);
  }
  testingFunction() {
    // this.sidebarNavItems = this.sidebarNavItemsStatic;
    this.api
      .getData(
        `${environment.live_url}/${environment.user_access
        }/${sessionStorage.getItem('user_id')}/`
      )
      .subscribe((res: any) => {
        //  console.log('default layout', res.access_list);

        if (res.user_role == 'Employee') {
          this.user_role_Name = res.designation;
        } else {
          this.user_role_Name = res.user_role;
        }

        // Move subscription to top before assigning to sidebarNavItems
        this.sidebarNavItems = this.moveSubscriptionToTop(res.access_list);
        // console.log(this.sidebarNavItems,'this.sidebarNavItems')
        this.setInitialExpandedState();
      });
  }

  // getCountDetails() {
  //   this.user_id = JSON.parse(sessionStorage.getItem('user_id') || '');
  //   let id = {
  //     user_id: this.user_id,
  //   };
  // }

  clearStorage(type:any) {
    if (type['page'] === 'Logout') {
      this.openDialogue();
    }
  }
  openDialogue() {
    const modelRef = this.modalService.open(GenericDeleteComponent, {
      size: <any>'sm',
      backdrop: true,
      centered: true,
    });
    modelRef.componentInstance.title = `Are you sure you want to logout`;
    modelRef.componentInstance.message = `Logout`;
    modelRef.componentInstance.status.subscribe((resp:any) => {
      if (resp == 'ok') {
        this.api.showSuccess('You have been logged out!');
        this.webSocket.closeWebSocket();
        this.employeeSocket.closeWebSocket();
        this.useraccessSocket.closeWebSocket();
        localStorage.clear();
        sessionStorage.clear();
        this.router.navigate(['/login']);
        modelRef.close();
      } else {
        modelRef.close();
      }
    });
  }
  getHeaderNavStyles(type:any): any {
    switch (type['page']) {
      case 'Logout':
        return 'title-logout';
      case 'Change Password':
        return 'py-1';
    }
  }
  navigateTo(headNavdata: any) {
    if (headNavdata.page === 'Logout') {
      this.openDialogue();
    } else {
      console.log('headNavdata', headNavdata);
      this.router.navigate([`${headNavdata.link}`]);
    }
  }

  toggleSidebar() {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    if (this.isSidebarCollapsed) {
      this.sidebarNavItems.forEach((item: any) => {
        item.isExpanded = false;
      });
    }
    else {
      // expanding → reopen last expanded
      if (this.lastExpandedItem) {
        this.lastExpandedItem.isExpanded = true;
      }
    }
  }
  isParentActive(item: any): boolean {
    const currentUrl = this.router.url;
    if (item.children && item.children.length > 0) {
      return item.children.some((child: any) => currentUrl.includes(child.url));
    }
    return currentUrl.includes(item.url);
  }
}
