import { NgModule } from '@angular/core';
import { Router, RouterModule, Routes } from '@angular/router';

import { DefaultLayoutComponent } from './containers';
import { Page404Component } from './views/pages/page404/page404.component';
import { Page500Component } from './views/pages/page500/page500.component';
import { LoginComponent } from './views/login/login.component';
import { ForgotPasswordComponent } from './views/pages/forgot-password/forgot-password.component';
import { OtpComponent } from './views/pages/otp/otp.component';
import { ForgotChangeComponent } from './views/pages/forgot-change/forgot-change.component';

import { NoInternetComponent } from './views/pages/no-internet/no-internet.component';
import { Page504Component } from './views/pages/page504/page504.component';
import { Page503Component } from './views/pages/page503/page503.component';

import { TemplatesComponent } from './views/templates/templates.component';
import { CompanyPolicyComponent } from './views/company-policy/company-policy.component';
import { ActivateChildGuard } from './auth-guard/activate-child.guard';
import { AuthGuard } from './auth-guard/auth.guard';
import { CanDeactivateGuard } from './auth-guard/can-deactivate.guard';
const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  {
    path: '',
    component: DefaultLayoutComponent,
    data: {
      title: 'Home',
    },
    canActivateChild: [ActivateChildGuard],
    canActivate: [AuthGuard],
    children: [
      // {
      //   path: 'dashboards',
      //   loadChildren: () =>
      //     import('./views/dashboard/dashboard.module').then(
      //       (m) => m.DashboardModule
      //     ),
      // },
      {
        path: 'accounts',
        loadChildren: () =>
          import('./views/accounts/accounts.module').then(
            (m) => m.AccountsModule,
          ),
      },
      {
        path: 'generic',
        loadChildren: () =>
          import('./generic-components/generic-delete/generic-delete.module').then(
            (m) => m.GenericDeleteModule,
          ),
      },
      {
        path: 'generic-remove',
        loadChildren: () =>
          import('./generic-components/generic-remove/generic-remove.module').then(
            (m) => m.GenericRemoveModule,
          ),
      },
      {
        path: 'leave',
        loadChildren: () =>
          import('./views/leave/leave.module').then((m) => m.LeaveModule),
      },
      {
        path: 'tabs/wfh',
        loadChildren: () =>
          import('./views/work-from-home/work-from-home.module').then(
            (m) => m.WorkFromHomeModule,
          ),
      },
      // {
      //   path: 'leave',
      //   loadChildren: () =>
      //     import('./views/leave-holiday-list/leave-holiday-list.module').then(
      //       (m) => m.LeaveHolidayListModule
      //     ),
      // },
      {
        path: 'client',
        loadChildren: () =>
          import('./views/client/client.module').then((m) => m.ClientModule),
      },
      {
        path: 'jobs',
        loadChildren: () =>
          import('./views/jobs/jobs.module').then((m) => m.JobsModule),
      },
      {
        path: 'timesheets',
        loadChildren: () =>
          import('./views/timesheets/timesheets.module').then(
            (m) => m.TimesheetsModule,
          ),
      },
      {
        path: 'invoice',
        loadChildren: () =>
          import('./views/invoice/invoice.module').then((m) => m.InvoiceModule),
      },
      // {
      //   path: 'review',
      //   loadChildren: () =>
      //     import('./views/review/review.module').then((m) => m.ReviewModule),
      // },
      // {
      //   path: 'myTimesheet',
      //   loadChildren: () =>
      //     import('./views/my-timesheet/my-timesheet.module').then(
      //       (m) => m.MyTimesheetModule
      //     ),
      // },
      {
        path: 'profile',
        loadChildren: () =>
          import('./views/profile/profile.module').then((m) => m.ProfileModule),
      },

      {
        path: 'changePasswords',
        loadChildren: () =>
          import('./views/change-passwords/change-passwords.module').then(
            (m) => m.ChangePasswordsModule,
          ),
      },
      {
        path: 'settings',
        loadChildren: () =>
          import('./views/settings/settings.module').then(
            (m) => m.SettingsModule,
          ),
      },
      {
        path: 'templates',
        component: TemplatesComponent,
        canDeactivate: [CanDeactivateGuard],
      },
      {
        path: 'company-policy',
        component: CompanyPolicyComponent,
        canDeactivate: [CanDeactivateGuard],
      },

      {
        path: 'pages',
        loadChildren: () =>
          import('./views/pages/pages.module').then((m) => m.PagesModule),
      },
      {
        path: 'tabs/reports',
        loadChildren: () =>
          import('./views/reports/reports.module').then((m) => m.ReportsModule),
      },
      {
        path: 'it-support/tickets',
        loadChildren: () =>
          import('./views/ticket/ticket.module').then((m) => m.TicketModule),
      },
      {
        path: 'organisation-tree',
        loadChildren: () =>
          import('./views/organisation-tree/organisation-tree.module').then(
            (m) => m.OrganisationTreeModule,
          ),
      },
      {
        path: 'organization-tree',
        loadChildren: () =>
          import('./views/organisation-tree/organisation-tree.module').then(
            (m) => m.OrganisationTreeModule,
          ),
      },
      {
        path: 'org-tree',
        loadChildren: () =>
          import('./views/organisation-tree/organisation-tree.module').then(
            (m) => m.OrganisationTreeModule,
          ),
      },
      {
        path: 'performance',
        loadChildren: () =>
          import('./views/performance-dashboard/performance-dashboard.module').then(
            (m) => m.PerformanceDashboardModule,
          ),
      },
      {
        path: 'approvals',
        loadChildren: () =>
          import('./views/approvals/approvals.module').then(
            (m) => m.ApprovalsModule,
          ),
      },
    ],
  },

  {
    path: '404',
    component: Page404Component,
    data: {
      title: 'Page 404',
    },
  },
  {
    path: 'no-internet',
    component: NoInternetComponent,
  },
  {
    path: '504',
    component: Page504Component,
    data: {
      title: 'Page 504',
    },
  },
  {
    path: '503',
    component: Page503Component,
    data: {
      title: 'Page 503',
    },
  },
  {
    path: '500',
    component: Page500Component,
    data: {
      title: 'Page 500',
    },
  },
  {
    path: 'login',
    component: LoginComponent,
    data: {
      title: 'Login Page',
    },
  },

  {
    path: 'forgotPassword',
    component: ForgotPasswordComponent,
    data: {
      title: 'Forgot Password Page',
    },
  },

  {
    path: 'set-password',
    component: ForgotChangeComponent,
    data: {
      title: 'Set New Password',
    },
  },
  {
    path: 'otp',
    component: OtpComponent,
    data: {
      title: 'Otp Page',
    },
  },

  { path: '**', redirectTo: '404' },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      scrollPositionRestoration: 'top',
      anchorScrolling: 'enabled',
      initialNavigation: 'enabledBlocking',
      relativeLinkResolution: 'legacy',
      useHash: false,
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
