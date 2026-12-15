import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiserviceService } from '../../service/apiservice.service';
import { CommonServiceService } from '../../service/common-service.service';
import { SubModuleService } from '../../service/sub-module.service';

interface DepartmentFilter {
  label: string;
  value: string;
  count: number | null;
  colorCode?: string;
}

interface OrgTreeSummary {
  totalEmployees: number;
  totalDepartments: number;
  totalManagers: number;
}

interface OrgTreeSection {
  value: string;
  colorCode: string;
  roots: OrgTreeNode[];
}

interface OrgTreeNode {
  user_id: number | null;
  employee_record_id: number | null;
  update_employee_id: number | null;
  update_employee_url: string;
  employee_number: string;
  name: string;
  designation: string;
  department: string;
  department_bucket: string;
  color_code: string;
  reports_to_user_id: number | null;
  reports_to_name: string;
  profile_image_url: string;
  children: OrgTreeNode[];
}

@Component({
  selector: 'app-organisation-tree',
  templateUrl: './organisation-tree.component.html',
  styleUrls: ['./organisation-tree.component.scss'],
})
export class OrganisationTreeComponent implements OnInit {
  BreadCrumbsTitle: string = 'Organisation Tree';
  userId: string | null = null;
  userRole: string = '';
  hasViewAccess = true;
  isLoading = false;
  isDownloading = false;
  errorMessage = '';
  selectedDepartment = 'all';
  departmentFilters: DepartmentFilter[] = [];
  treeRoots: OrgTreeNode[] = [];
  treeSections: OrgTreeSection[] = [];
  summary: OrgTreeSummary = {
    totalEmployees: 0,
    totalDepartments: 0,
    totalManagers: 0,
  };
  private overallSummary: OrgTreeSummary | null = null;
  private readonly departmentColorPalette = [
    '#3b5b92',
    '#a4492f',
    '#0f8a7e',
    '#c4702a',
    '#6d4c9f',
    '#2f855a',
    '#be185d',
    '#9a3412',
  ];
  private readonly allowedDepartmentParams = [
    'all',
    'financials',
    'bookkeeping',
    'smsf',
    'support',
  ];
  private readonly canonicalDepartmentOrder = ['financials', 'bookkeeping', 'smsf', 'support'];
  private readonly canonicalDepartmentLabels: { [key: string]: string } = {
    financials: 'Financials',
    bookkeeping: 'Bookkeeping',
    smsf: 'SMSF',
    support: 'Support',
  };
  private readonly departmentRequestParams: { [key: string]: string } = {
    all: 'all',
    financials: 'financials',
    bookkeeping: 'bookkeeping',
    smsf: 'smsf',
    support: 'support',
  };
  private readonly departmentAliases: { [key: string]: string } = {
    all: 'all',
    view_all: 'all',
    financial: 'financials',
    financilas: 'financials',
    financials: 'financials',
    bookkeeping: 'bookkeeping',
    book_keeping: 'bookkeeping',
    smsf: 'smsf',
    support: 'support',
  };
  private departmentColorMap = new Map<string, string>();
  imageLoadFailures = new Set<string>();

  constructor(
    private apiService: ApiserviceService,
    private commonService: CommonServiceService,
    private accessControlService: SubModuleService,
    private http: HttpClient,
    private router: Router,
  ) {
    this.userId = sessionStorage.getItem('user_id');
    this.userRole = (sessionStorage.getItem('user_role_name') || '').toLowerCase();
    this.commonService.setTitle(this.BreadCrumbsTitle);
  }

  ngOnInit(): void {
    this.getModuleAccess();
  }

  getModuleAccess(): void {
    if (!this.userId) {
      this.hasViewAccess = false;
      this.errorMessage = 'Unable to identify current user.';
      return;
    }

    this.accessControlService.getAccessForActiveUrl(Number(this.userId)).subscribe(
      (access: any) => {
        const operations = access?.[0]?.operations?.[0] || {};
        const isAdmin = this.userRole === 'admin';
        this.hasViewAccess = isAdmin || !!operations?.view;

        if (!this.hasViewAccess) {
          this.errorMessage = 'You do not have permission to view Organisation Tree.';
          return;
        }

        this.loadOrganisationTree();
      },
      (error: any) => {
        this.hasViewAccess = false;
        this.errorMessage =
          error?.error?.detail || 'Unable to verify module access for Organisation Tree.';
      },
    );
  }

  loadOrganisationTree(): void {
    this.isLoading = true;
    this.errorMessage = '';
    const department = this.resolveDepartmentParam(this.selectedDepartment);
    if (department === 'all') {
      this.loadViewAllOrganisationTree();
      return;
    }

    const requestDepartment = this.getRequestDepartmentValue(department);
    const url = this.buildOrgTreeUrl(requestDepartment);
    this.apiService
      .getData(url)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe(
        (response: any) => {
          const normalizedRoots = this.normalizeTreeRoots(response?.tree);
          if (!this.departmentFilters.length) {
            const normalizedFilters = this.normalizeDepartmentFilters(
              response?.filters,
              normalizedRoots,
            );
            this.departmentFilters = this.buildDepartmentTabs(normalizedFilters, response?.summary);
          }
          const currentSummary = this.normalizeSummary(
            response?.summary,
            normalizedRoots,
            this.departmentFilters,
          );
          // Keep the summary banner pinned to organisation-wide totals from "View All".
          if (department === 'all' || !this.overallSummary) {
            this.overallSummary = { ...currentSummary };
          }
          this.summary = this.overallSummary ? { ...this.overallSummary } : currentSummary;
          this.treeRoots = normalizedRoots;
          this.rebuildDepartmentColors();
          this.treeSections = [
            {
              value: department,
              colorCode: this.getDepartmentColor(department),
              roots: normalizedRoots,
            },
          ];
          this.ensureSelectedDepartmentExists();
        },
        (error: any) => {
          this.treeRoots = [];
          this.treeSections = [];
          this.departmentFilters = this.buildDepartmentTabs([], null);
          this.summary = {
            totalEmployees: 0,
            totalDepartments: 0,
            totalManagers: 0,
          };
          this.overallSummary = null;
          this.errorMessage =
            error?.error?.detail ||
            'Unable to load Organisation Tree. Please try again.';
        },
      );
  }

  private loadViewAllOrganisationTree(): void {
    const overallRequest = this.apiService.getData(this.buildOrgTreeUrl('all'));
    const departmentRequests: { [key: string]: any } = {};
    this.canonicalDepartmentOrder.forEach((department: string) => {
      const requestDepartment = this.getRequestDepartmentValue(department);
      departmentRequests[department] = this.apiService.getData(this.buildOrgTreeUrl(requestDepartment));
    });

    forkJoin({
      overall: overallRequest,
      ...departmentRequests,
    })
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe(
        (responses: any) => {
          const overallResponse = responses?.overall || {};
          const overallRoots = this.normalizeTreeRoots(overallResponse?.tree);
          const normalizedFilters = this.normalizeDepartmentFilters(
            overallResponse?.filters,
            overallRoots,
          );
          this.departmentFilters = this.buildDepartmentTabs(normalizedFilters, overallResponse?.summary);

          const currentSummary = this.normalizeSummary(
            overallResponse?.summary,
            overallRoots,
            this.departmentFilters,
          );
          this.overallSummary = { ...currentSummary };
          this.summary = { ...currentSummary };

          this.rebuildDepartmentColors();
          this.treeSections = this.canonicalDepartmentOrder
            .map((departmentKey: string) => {
              const departmentRoots = this.normalizeTreeRoots(responses?.[departmentKey]?.tree);
              return {
                value: departmentKey,
                colorCode: this.getDepartmentColor(departmentKey),
                roots: departmentRoots,
              };
            })
            .filter((section: OrgTreeSection) => section.roots.length > 0);

          this.treeRoots = this.treeSections.flatMap((section: OrgTreeSection) => section.roots);
          this.ensureSelectedDepartmentExists();
        },
        (error: any) => {
          this.treeRoots = [];
          this.treeSections = [];
          this.departmentFilters = this.buildDepartmentTabs([], null);
          this.summary = {
            totalEmployees: 0,
            totalDepartments: 0,
            totalManagers: 0,
          };
          this.overallSummary = null;
          this.errorMessage =
            error?.error?.detail ||
            'Unable to load Organisation Tree. Please try again.';
        },
      );
  }

  onDepartmentSelect(filter: DepartmentFilter): void {
    const departmentValue = this.resolveDepartmentParam(filter?.value);
    if (!departmentValue || departmentValue === this.selectedDepartment || this.isLoading) {
      return;
    }
    this.selectedDepartment = departmentValue;
    this.loadOrganisationTree();
  }

  downloadOrgTree(format: 'csv'): void {
    if (this.isDownloading || !this.hasViewAccess) {
      return;
    }

    this.isDownloading = true;
    const department = this.resolveDepartmentParam(this.selectedDepartment);
    const requestDepartment = this.getRequestDepartmentValue(department);
    const query = `?file_format=${format}&department=${encodeURIComponent(requestDepartment)}`;
    const url = `${environment.live_url}/${environment.org_tree_download}/${query}`;
    const headers = this.getAuthHeaders();

    this.http
      .get(url, { responseType: 'blob', headers })
      .pipe(finalize(() => (this.isDownloading = false)))
      .subscribe(
        (blob: Blob) => {
          if (!blob || blob.size === 0) {
            this.apiService.showError('No file content returned from server.');
            return;
          }

          const fileName = this.buildDownloadFileName(format);
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(blobUrl);
          this.apiService.showSuccess(`Downloaded ${format.toUpperCase()} successfully.`);
        },
        (error: any) => {
          this.apiService.showError(
            error?.error?.detail || `Failed to download ${format.toUpperCase()} file.`,
          );
        },
      );
  }

  hasChildren(node: OrgTreeNode): boolean {
    return !!node?.children?.length;
  }

  shouldUseGridLayout(level: number, node: OrgTreeNode): boolean {
    return level === 1 && (node?.children?.length || 0) > 4;
  }

  getChildBatches(children: OrgTreeNode[], batchSize: number = 3): OrgTreeNode[][] {
    if (!Array.isArray(children) || children.length === 0) {
      return [];
    }

    const size = Math.max(1, batchSize);
    const batches: OrgTreeNode[][] = [];
    for (let index = 0; index < children.length; index += size) {
      batches.push(children.slice(index, index + size));
    }
    return batches;
  }

  getDepartmentColor(department: string): string {
    const key = this.normalizeDepartmentValue(department || 'General');
    return this.departmentColorMap.get(key) || this.departmentColorPalette[0];
  }

  getAvatarInitials(name: string): string {
    const safeName = (name || '').trim();
    if (!safeName) {
      return 'NA';
    }
    return safeName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  hasProfileImage(node: OrgTreeNode): boolean {
    const nodeKey = this.getNodeKey(node);
    return !!node?.profile_image_url && !this.imageLoadFailures.has(nodeKey);
  }

  onImageError(node: OrgTreeNode): void {
    this.imageLoadFailures.add(this.getNodeKey(node));
  }

  viewEmployee(node: OrgTreeNode, event: Event): void {
    event.stopPropagation();
    this.navigateToEmployee(node);
  }

  onEmployeeCardClick(node: OrgTreeNode): void {
    this.navigateToEmployee(node);
  }

  private navigateToEmployee(node: OrgTreeNode): void {
    const safeUrl = this.getSafeUpdateEmployeeUrl(node.update_employee_url);
    if (safeUrl) {
      this.router.navigateByUrl(safeUrl);
    } else {
      const employeeId = this.getEmployeeRouteId(node);
      if (!employeeId) {
        this.apiService.showError('Employee details are not available for this record.');
        return;
      }
      this.router.navigate(['/settings/update-employee', employeeId]);
    }
  }

  trackByDepartment = (index: number, filter: DepartmentFilter): string => {
    return `${filter.value}-${index}`;
  };

  trackByNode = (index: number, node: OrgTreeNode): string => {
    return this.getNodeKey(node);
  };

  trackBySection = (index: number, section: OrgTreeSection): string => {
    return `${section.value}-${index}`;
  };

  private ensureSelectedDepartmentExists(): void {
    const availableValues = this.departmentFilters.map((filter) =>
      this.resolveDepartmentParam(filter.value),
    );
    if (!availableValues.includes(this.selectedDepartment)) {
      this.selectedDepartment = 'all';
    }
  }

  private buildDownloadFileName(format: 'csv'): string {
    const departmentLabel = this.getSelectedDepartmentLabel();
    const safeDepartment = this.normalizeDepartmentValue(departmentLabel);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const baseName = `employee-details-${safeDepartment}-${dateStamp}`;
    return `${baseName}.${format}`;
  }

  private getSelectedDepartmentLabel(): string {
    const selected = this.departmentFilters.find(
      (filter) => filter.value === this.selectedDepartment,
    );
    return selected?.label || 'all';
  }

  private buildDepartmentTabs(
    filters: DepartmentFilter[],
    summary: any,
  ): DepartmentFilter[] {
    const uniqueFilters = this.uniqueFilters(filters);
    const orderedFilters = uniqueFilters.filter((filter: DepartmentFilter) => filter.value !== 'all');

    const apiTotalEmployees = this.extractNumber(summary, [
      'total_employees',
      'employee_count',
      'employees_count',
      'total_employee_count',
      'total',
    ]);
    const filterCountSum = orderedFilters.reduce(
      (acc: number, item: DepartmentFilter) => acc + (item.count || 0),
      0,
    );
    const allCount = apiTotalEmployees || (filterCountSum > 0 ? filterCountSum : null);
    const existingAllFilter = uniqueFilters.find((filter: DepartmentFilter) => filter.value === 'all');

    return [
      {
        label: existingAllFilter?.label || 'View All',
        value: 'all',
        count: allCount,
        colorCode: existingAllFilter?.colorCode,
      },
      ...orderedFilters,
    ];
  }

  private normalizeDepartmentFilters(filters: any, roots: OrgTreeNode[]): DepartmentFilter[] {
    if (!Array.isArray(filters) || filters.length === 0) {
      return this.buildFiltersFromTree(roots);
    }

    const normalized = filters
      .map((item: any) => {
        if (typeof item === 'string') {
          const value = this.resolveDepartmentParam(item);
          if (!value) {
            return null;
          }
          return {
            label: this.getCanonicalDepartmentLabel(value),
            value,
            count: null,
            colorCode: '',
          };
        }

        const label =
          item?.department ||
          item?.department_name ||
          item?.name ||
          item?.label ||
          '';
        const count = this.extractNumber(item, [
          'count',
          'employee_count',
          'employees',
          'total',
        ]);
        if (!label) {
          return null;
        }
        const value = this.resolveDepartmentParam(
          item?.value || item?.key || item?.department_slug || label,
        );
        if (!value) {
          return null;
        }

        return {
          label: String(label).trim() || this.getCanonicalDepartmentLabel(value),
          value,
          count: count || null,
          colorCode: this.safeText(item?.color_code || ''),
        };
      })
      .filter((item: DepartmentFilter | null) => !!item) as DepartmentFilter[];

    return normalized.length ? normalized : this.buildFiltersFromTree(roots);
  }

  private uniqueFilters(filters: DepartmentFilter[]): DepartmentFilter[] {
    const filterMap = new Map<string, DepartmentFilter>();
    filters.forEach((filter: DepartmentFilter) => {
      const key = this.resolveDepartmentParam(filter.value || filter.label);
      if (!key || key === 'all') {
        return;
      }

      if (!filterMap.has(key)) {
        filterMap.set(key, {
          label: filter.label,
          value: key,
          count: filter.count,
          colorCode: filter.colorCode,
        });
        return;
      }

      const existing = filterMap.get(key);
      if (existing && (existing.count === null || existing.count === undefined) && filter.count !== null) {
        existing.count = filter.count;
      }
      if (existing && !existing.colorCode && filter.colorCode) {
        existing.colorCode = filter.colorCode;
      }
    });

    return Array.from(filterMap.values());
  }

  private buildFiltersFromTree(roots: OrgTreeNode[]): DepartmentFilter[] {
    const departmentCount = new Map<string, { label: string; count: number }>();
    const nodes = this.flattenTree(roots);

    nodes.forEach((node: OrgTreeNode) => {
      const label = (node.department || 'General').trim();
      const value = this.resolveDepartmentParam(label);
      if (!value || value === 'all') {
        return;
      }
      const current = departmentCount.get(value);
      if (current) {
        current.count += 1;
      } else {
        departmentCount.set(value, {
          label: this.getCanonicalDepartmentLabel(value),
          count: 1,
        });
      }
    });

    return Array.from(departmentCount.entries()).map(([value, detail]) => ({
      value,
      label: detail.label,
      count: detail.count,
    }));
  }

  private normalizeSummary(
    summary: any,
    roots: OrgTreeNode[],
    filters: DepartmentFilter[],
  ): OrgTreeSummary {
    const flattened = this.flattenTree(roots);
    const calculatedEmployees = flattened.length;
    const calculatedDepartments = Math.max(
      0,
      new Set(
        filters
          .filter((filter) => filter.value !== 'all')
          .map((filter) => this.normalizeDepartmentValue(filter.label)),
      ).size,
    );
    const calculatedManagers = flattened.filter(
      (node: OrgTreeNode) => (node?.children?.length || 0) > 0,
    ).length;

    return {
      totalEmployees:
        this.extractNumber(summary, [
          'total_employees',
          'employee_count',
          'employees_count',
          'total_employee_count',
          'total',
        ]) || calculatedEmployees,
      totalDepartments:
        this.extractNumber(summary, [
          'total_departments',
          'department_count',
          'departments_count',
        ]) || calculatedDepartments,
      totalManagers:
        this.extractNumber(summary, [
          'total_managers',
          'manager_count',
          'managers_count',
        ]) || calculatedManagers,
    };
  }

  private normalizeTreeRoots(tree: any): OrgTreeNode[] {
    if (!tree) {
      return [];
    }

    if (Array.isArray(tree)) {
      return tree
        .map((node: any) => this.normalizeNode(node))
        .filter((node: OrgTreeNode | null) => !!node) as OrgTreeNode[];
    }

    const normalizedNode = this.normalizeNode(tree);
    return normalizedNode ? [normalizedNode] : [];
  }

  private normalizeNode(node: any): OrgTreeNode | null {
    if (!node || typeof node !== 'object') {
      return null;
    }

    const childrenRaw = Array.isArray(node.children) ? node.children : [];
    const children = childrenRaw
      .map((child: any) => this.normalizeNode(child))
      .filter((child: OrgTreeNode | null) => !!child) as OrgTreeNode[];

    return {
      user_id: this.parseNumber(node.user_id),
      employee_record_id: this.parseNumber(
        node.employee_record_id ?? node.employee_id ?? node.id,
      ),
      update_employee_id: this.parseNumber(node.update_employee_id),
      update_employee_url: this.safeText(node.update_employee_url || ''),
      employee_number: this.safeText(node.employee_number || node.employee_code || '-'),
      name: this.safeText(node.name || node.employee_name || 'Unknown Employee'),
      designation: this.safeText(
        node.sub_designation__sub_designation_name ||
        node.sub_designation_name ||
        node.designation ||
        node.role ||
        '-',
      ),
      department: this.safeText(node.department || node.department_name || 'General'),
      department_bucket: this.safeText(node.department_bucket || ''),
      color_code: this.safeText(node.color_code || ''),
      reports_to_user_id: this.parseNumber(node.reports_to_user_id),
      reports_to_name: this.safeText(node.reports_to_name || ''),
      profile_image_url: this.safeText(node.profile_image_url || ''),
      children,
    };
  }

  private flattenTree(roots: OrgTreeNode[]): OrgTreeNode[] {
    const stack = [...roots];
    const flattened: OrgTreeNode[] = [];

    while (stack.length) {
      const current = stack.shift();
      if (!current) {
        continue;
      }
      flattened.push(current);
      if (current.children?.length) {
        stack.push(...current.children);
      }
    }

    return flattened;
  }

  private rebuildDepartmentColors(): void {
    this.departmentColorMap.clear();
    const departmentFilters = this.departmentFilters.filter((filter) => filter.value !== 'all');

    if (!departmentFilters.length) {
      this.departmentColorMap.set('general', this.departmentColorPalette[0]);
      return;
    }

    departmentFilters.forEach((filter: DepartmentFilter, index: number) => {
      const paletteIndex = index % this.departmentColorPalette.length;
      const colorCode = this.safeText(filter.colorCode) || this.departmentColorPalette[paletteIndex];
      this.departmentColorMap.set(this.normalizeDepartmentValue(filter.label), colorCode);
      this.departmentColorMap.set(filter.value, colorCode);
    });
  }

  private getEmployeeRouteId(node: OrgTreeNode): number | null {
    const preferredId = this.parseNumber(node.update_employee_id);
    if (preferredId) {
      return preferredId;
    }
    const userId = this.parseNumber(node.user_id);
    if (userId) {
      return userId;
    }
    return this.parseNumber(node.employee_record_id);
  }

  private getSafeUpdateEmployeeUrl(updateEmployeeUrl: string): string {
    const rawUrl = this.safeText(updateEmployeeUrl);
    if (!rawUrl) {
      return '';
    }

    if (/^https?:\/\//i.test(rawUrl)) {
      try {
        const parsedUrl = new URL(rawUrl);
        const normalizedPath = `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
        return normalizedPath || '';
      } catch {
        return '';
      }
    }

    return rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  }

  private getNodeKey(node: OrgTreeNode): string {
    const routeId = this.getEmployeeRouteId(node);
    return String(routeId || `${node?.name}-${node?.employee_number}`);
  }

  private parseNumber(value: any): number | null {
    const parsed = Number(value);
    return Number.isNaN(parsed) || parsed <= 0 ? null : parsed;
  }

  private safeText(value: any): string {
    return (value || '').toString().trim();
  }

  private normalizeDepartmentValue(value: any): string {
    return (value || '')
      .toString()
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '_')
      .replace(/[^a-z0-9_]/g, '');
  }


  private resolveDepartmentParam(value: any): string {
    const normalized = this.normalizeDepartmentValue(value);
    const mapped = this.departmentAliases[normalized];
    if (mapped && this.allowedDepartmentParams.includes(mapped)) {
      return mapped;
    }

    if (this.allowedDepartmentParams.includes(normalized)) {
      return normalized;
    }

    return normalized ? 'support' : 'all';
  }

  private getCanonicalDepartmentLabel(value: string): string {
    const key = this.resolveDepartmentParam(value);
    return this.canonicalDepartmentLabels[key] || this.safeText(value) || 'Support';
  }

  private getRequestDepartmentValue(value: any): string {
    const canonical = this.resolveDepartmentParam(value);
    return this.departmentRequestParams[canonical] || 'all';
  }

  private buildOrgTreeUrl(department: string): string {
    const query =
      department === 'all' ? '' : `?department=${encodeURIComponent(department)}`;
    return `${environment.live_url}/${environment.org_tree}/${query}`;
  }

  private getAuthHeaders(): HttpHeaders | undefined {
    const token = sessionStorage.getItem('token') || localStorage.getItem('token');
    return token ? new HttpHeaders({ Authorization: `VLP ${token}` }) : undefined;
  }

  private extractNumber(source: any, keys: string[]): number {
    if (!source || typeof source !== 'object') {
      return 0;
    }

    for (const key of keys) {
      const parsed = Number(source[key]);
      if (!Number.isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }

    return 0;
  }
}

