import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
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
export class OrganisationTreeComponent implements OnInit, OnDestroy {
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
  private readonly layoutHeaderCollapseClass = 'org-tree-header-collapse';
  private pdfExportLibsPromise: Promise<{ html2canvas: any; jsPDF: any }> | null = null;

  constructor(
    private apiService: ApiserviceService,
    private commonService: CommonServiceService,
    private accessControlService: SubModuleService,
    private http: HttpClient,
    private router: Router,
  ) {
    this.userId = sessionStorage.getItem('user_id');
    this.userRole = (sessionStorage.getItem('user_role_name') || '').toLowerCase();
    this.commonService.setTitle('');
  }

  ngOnInit(): void {
    document.body.classList.add('org-tree-page-active');
    this.toggleLayoutHeaderCollapse(true);
    this.getModuleAccess();
  }

  ngOnDestroy(): void {
    document.body.classList.remove('org-tree-page-active');
    this.toggleLayoutHeaderCollapse(false);
  }

  private toggleLayoutHeaderCollapse(enable: boolean): void {
    const headerCard = document.querySelector('.default-header-card > mat-card.header-card');
    if (!headerCard) {
      return;
    }

    if (enable) {
      headerCard.classList.add(this.layoutHeaderCollapseClass);
      return;
    }

    headerCard.classList.remove(this.layoutHeaderCollapseClass);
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

        this.schedulePdfExportWarmup();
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
          const normalizedRoots = this.normalizeTreeRoots(response?.tree, department);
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
    this.apiService
      .getData(this.buildOrgTreeUrl('all'))
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe(
        (response: any) => {
          const overallResponse = response || {};
          const overallRoots = this.normalizeTreeRoots(overallResponse?.tree, 'all');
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
          this.treeSections = [
            {
              value: 'all',
              colorCode: this.getDepartmentColor('all'),
              roots: overallRoots,
            },
          ];
          this.treeRoots = overallRoots;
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

  async downloadOrgTreePdf(): Promise<void> {
    if (this.isDownloading || !this.hasViewAccess || !this.treeRoots.length) {
      return;
    }

    this.isDownloading = true;
    let exportClone: HTMLElement | null = null;
    try {
      await this.waitForUiUpdate();
      await this.waitForFonts();
      const { html2canvas, jsPDF } = await this.loadPdfExportLibs();

      const treeCanvas = document.querySelector('.org-tree-page .tree-canvas') as HTMLElement | null;
      const orgTreePage = document.querySelector('.org-tree-page') as HTMLElement | null;
      if (!treeCanvas || !orgTreePage) {
        this.apiService.showError('Unable to prepare organisation tree PDF for download.');
        return;
      }

      exportClone = this.buildExportClone(treeCanvas);
      orgTreePage.appendChild(exportClone);

      await this.prepareCloneImages(exportClone);

      const surface = exportClone.querySelector('.org-export-surface') as HTMLElement | null;
      if (!surface) {
        this.apiService.showError('Unable to prepare organisation tree export surface.');
        return;
      }

      const captureWidth = Math.ceil(surface.scrollWidth);
      const captureHeight = Math.ceil(surface.scrollHeight);
      const captureScale = this.getCaptureScale(captureWidth, captureHeight);
      if (captureScale < 1) {
        this.apiService.showError(
          'This tree is too large to export. Please apply a department filter and try again.',
        );
        return;
      }

      const canvas = await html2canvas(surface, {
        width: captureWidth,
        height: captureHeight,
        scale: captureScale,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#f5f8ff',
        scrollX: 0,
        scrollY: 0,
      });

      const imageData = canvas.toDataURL('image/png');
      const pageLimit = 14400;
      const widthScale = Math.min(1, pageLimit / captureWidth);
      const scaledWidth = captureWidth * widthScale;
      const scaledHeight = captureHeight * widthScale;
      const fileName = this.buildDownloadFileName('pdf');

      if (scaledHeight <= pageLimit) {
        const pdf = new jsPDF({
          orientation: scaledWidth >= scaledHeight ? 'landscape' : 'portrait',
          unit: 'px',
          format: [scaledWidth, scaledHeight],
          compress: true,
        });
        pdf.addImage(imageData, 'PNG', 0, 0, scaledWidth, scaledHeight, undefined, 'NONE');
        pdf.save(fileName);
        this.apiService.showSuccess(
          `Downloaded PDF successfully (${Math.round(scaledWidth)}x${Math.round(scaledHeight)}, scale ${captureScale.toFixed(2)}).`,
        );
        return;
      }

      const maxSliceHeight = Math.floor(pageLimit / widthScale);
      const slices = this.computePdfSlices(surface, captureHeight, maxSliceHeight);
      if (!slices.length) {
        this.apiService.showError('Unable to split organisation tree for PDF export.');
        return;
      }

      const firstSliceHeight = (slices[0].end - slices[0].start) * widthScale;
      const pdf = new jsPDF({
        orientation: scaledWidth >= firstSliceHeight ? 'landscape' : 'portrait',
        unit: 'px',
        format: [scaledWidth, firstSliceHeight],
        compress: true,
      });

      slices.forEach((slice, index) => {
        if (index > 0) {
          const pageHeight = (slice.end - slice.start) * widthScale;
          pdf.addPage([scaledWidth, pageHeight], scaledWidth >= pageHeight ? 'landscape' : 'portrait');
        }

        pdf.addImage(
          imageData,
          'PNG',
          0,
          -slice.start * widthScale,
          scaledWidth,
          scaledHeight,
          undefined,
          'NONE',
        );
      });

      pdf.save(fileName);
      this.apiService.showSuccess(
        `Downloaded PDF in ${slices.length} page(s). Applied pagination to fit PDF size limits.`,
      );
    } catch (error: any) {
      this.apiService.showError(
        error?.message || 'Failed to generate organisation tree PDF. Please try again.',
      );
    } finally {
      if (exportClone?.parentNode) {
        exportClone.parentNode.removeChild(exportClone);
      }
      this.isDownloading = false;
    }
  }

  hasChildren(node: OrgTreeNode): boolean {
    return !!node?.children?.length;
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

  private buildDownloadFileName(format: 'csv' | 'pdf'): string {
    const safeDepartment = this.getSelectedFilterSlug();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const baseName =
      format === 'pdf'
        ? `organisation-tree-${safeDepartment}-${dateStamp}`
        : `employee-details-${safeDepartment}-${dateStamp}`;
    return `${baseName}.${format}`;
  }

  private getSelectedDepartmentLabel(): string {
    const selected = this.departmentFilters.find(
      (filter) => filter.value === this.selectedDepartment,
    );
    return selected?.label || 'all';
  }

  private getSelectedFilterSlug(): string {
    const selected = this.resolveDepartmentParam(this.selectedDepartment);
    if (selected === 'all') {
      return 'view-all';
    }
    return this.normalizeDepartmentValue(selected).replace(/_/g, '-');
  }

  private buildExportClone(treeCanvas: HTMLElement): HTMLElement {
    const selectedLabel = this.getSelectedDepartmentLabel();
    const treeClone = treeCanvas.cloneNode(true) as HTMLElement;
    treeClone.classList.add('org-export-tree-canvas');

    const wrapper = document.createElement('div');
    wrapper.className = 'org-export-clone';
    wrapper.style.cssText =
      'position:fixed;left:-20000px;top:-20000px;opacity:0;pointer-events:none;z-index:-1;';
    wrapper.innerHTML = `
      <div class="org-export-surface">
        <div class="org-export-header">
          <div class="org-export-header-main">
            <h1>Organisation Tree</h1>
            <p>Department: ${selectedLabel}</p>
          </div>
        </div>
        <div class="org-export-tree"></div>
      </div>
    `;

    const surface = wrapper.querySelector('.org-export-surface') as HTMLElement | null;
    if (surface) {
      surface.style.cssText =
        'display:inline-flex;flex-direction:column;gap:16px;width:max-content;background:#f5f8ff;color:#0f172a;padding:40px;border-radius:12px;';
    }

    const header = wrapper.querySelector('.org-export-header') as HTMLElement | null;
    if (header) {
      header.style.cssText =
        'display:flex;align-items:center;background:#ffffff;border:1px solid #dce5f2;border-radius:10px;padding:14px 18px;';
      const heading = header.querySelector('h1') as HTMLElement | null;
      if (heading) {
        heading.style.cssText = 'margin:0;font-size:30px;line-height:1.15;font-weight:700;color:#0f172a;';
      }
      const subtitle = header.querySelector('p') as HTMLElement | null;
      if (subtitle) {
        subtitle.style.cssText = 'margin:6px 0 0;font-size:15px;line-height:1.25;color:#334155;font-weight:600;';
      }
    }

    const treeHolder = wrapper.querySelector('.org-export-tree') as HTMLElement;
    treeHolder.style.cssText =
      'background:#e9f4ff;border:1px solid #d5e5f7;border-radius:10px;padding:14px;width:max-content;';
    treeHolder.appendChild(treeClone);

    treeClone.style.cssText =
      'width:max-content;min-width:max-content;max-width:none;overflow:visible;padding-right:20px;';

    const cards = Array.from(wrapper.querySelectorAll('.employee-card')) as HTMLElement[];
    cards.forEach((card: HTMLElement) => {
      card.setAttribute('tabindex', '-1');
      card.removeAttribute('ng-reflect-ngb-tooltip');
      card.style.cursor = 'default';
    });

    return wrapper;
  }

  private async prepareCloneImages(exportClone: HTMLElement): Promise<void> {
    const avatarImages = Array.from(exportClone.querySelectorAll('.avatar-wrapper img')) as HTMLImageElement[];
    const imageTasks = avatarImages.map((img: HTMLImageElement) => this.ensureImageForExport(img));
    await Promise.all(imageTasks);
  }

  private async ensureImageForExport(img: HTMLImageElement): Promise<void> {
    const source = img.currentSrc || img.src || '';
    if (!source) {
      this.replaceImageWithInitials(img);
      return;
    }

    const canUse = await this.canLoadImageForCanvas(source);
    if (!canUse) {
      this.replaceImageWithInitials(img);
      return;
    }

    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
  }

  private canLoadImageForCanvas(source: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const testImage = new Image();
      const timeoutId = window.setTimeout(() => resolve(false), 5000);
      testImage.onload = () => {
        window.clearTimeout(timeoutId);
        resolve(true);
      };
      testImage.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(false);
      };
      testImage.crossOrigin = 'anonymous';
      testImage.src = source;
    });
  }

  private replaceImageWithInitials(img: HTMLImageElement): void {
    const parent = img.parentElement as HTMLElement | null;
    if (!parent) {
      return;
    }

    const existingInitials = parent.querySelector('span');
    if (existingInitials) {
      img.remove();
      return;
    }

    const initials = document.createElement('span');
    initials.textContent = this.getAvatarInitials(img.alt || '');
    parent.appendChild(initials);
    img.remove();
  }

  private getCaptureScale(width: number, height: number): number {
    if (width <= 0 || height <= 0) {
      return 0;
    }

    const maxSide = 16384;
    const maxArea = 268000000;
    const rawArea = width * height;
    const sideScale = Math.min(maxSide / width, maxSide / height);
    const areaScale = Math.sqrt(maxArea / (width * height));
    const deviceScale =
      typeof window !== 'undefined' && window.devicePixelRatio
        ? Math.max(1, window.devicePixelRatio)
        : 1;
    let qualityCap = 2;
    if (rawArea <= 2_500_000) {
      qualityCap = 3.2;
    } else if (rawArea <= 5_000_000) {
      qualityCap = 2.8;
    } else if (rawArea <= 9_000_000) {
      qualityCap = 2.4;
    }

    const preferredScale = Math.max(1, Math.min(qualityCap, Math.max(2, deviceScale)));
    const scale = Math.min(preferredScale, sideScale, areaScale);
    if (!Number.isFinite(scale) || scale < 1) {
      return 0;
    }

    return Math.max(1, Number(scale.toFixed(2)));
  }

  private async waitForFonts(): Promise<void> {
    const fontSet = (document as any).fonts;
    if (fontSet && fontSet.ready) {
      await fontSet.ready;
    }
  }

  private waitForUiUpdate(): Promise<void> {
    return new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  private loadPdfExportLibs(): Promise<{ html2canvas: any; jsPDF: any }> {
    if (!this.pdfExportLibsPromise) {
      this.pdfExportLibsPromise = Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]).then(([html2canvasModule, jspdfModule]) => ({
        html2canvas: html2canvasModule.default,
        jsPDF: jspdfModule.jsPDF,
      }));
    }

    return this.pdfExportLibsPromise;
  }

  private schedulePdfExportWarmup(): void {
    const warmup = () => {
      this.loadPdfExportLibs().catch(() => {
        this.pdfExportLibsPromise = null;
      });
    };

    const win = window as any;
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => warmup(), { timeout: 2000 });
      return;
    }

    setTimeout(() => warmup(), 1200);
  }

  private computePdfSlices(
    surface: HTMLElement,
    totalHeight: number,
    maxSliceHeight: number,
  ): Array<{ start: number; end: number }> {
    if (totalHeight <= 0 || maxSliceHeight <= 0) {
      return [];
    }

    const boundaries = new Set<number>([0, totalHeight]);
    const surfaceRect = surface.getBoundingClientRect();
    const rowNodes = Array.from(surface.querySelectorAll('.org-export-tree .branch-node')) as HTMLElement[];

    rowNodes.forEach((node: HTMLElement) => {
      const rect = node.getBoundingClientRect();
      const top = Math.max(0, Math.floor(rect.top - surfaceRect.top));
      const bottom = Math.min(totalHeight, Math.ceil(rect.bottom - surfaceRect.top));
      boundaries.add(top);
      boundaries.add(bottom);
    });

    const sortedBoundaries = Array.from(boundaries.values()).sort((a: number, b: number) => a - b);
    const slices: Array<{ start: number; end: number }> = [];
    let start = 0;

    while (start < totalHeight) {
      const target = Math.min(totalHeight, start + maxSliceHeight);
      let cut = target;

      for (let index = sortedBoundaries.length - 1; index >= 0; index--) {
        const boundary = sortedBoundaries[index];
        if (boundary > start + 40 && boundary <= target) {
          cut = boundary;
          break;
        }
      }

      if (cut <= start) {
        cut = target;
      }

      slices.push({ start, end: cut });
      start = cut;
    }

    return slices;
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

  private normalizeTreeRoots(tree: any, departmentFilter: string = 'all'): OrgTreeNode[] {
    if (!tree) {
      return [];
    }

    let roots: OrgTreeNode[] = [];

    if (Array.isArray(tree)) {
      roots = tree
        .map((node: any) => this.normalizeNode(node, new Set<string>()))
        .filter((node: OrgTreeNode | null) => !!node) as OrgTreeNode[];
    } else {
      const normalizedNode = this.normalizeNode(tree, new Set<string>());
      roots = normalizedNode ? [normalizedNode] : [];
    }

    return this.filterTreeByDepartment(roots, departmentFilter);
  }

  private normalizeNode(node: any, ancestors: Set<string>): OrgTreeNode | null {
    if (!node || typeof node !== 'object') {
      return null;
    }

    const identity = this.getRawNodeIdentity(node);
    if (identity && ancestors.has(identity)) {
      return null;
    }

    const nextAncestors = new Set(ancestors);
    if (identity) {
      nextAncestors.add(identity);
    }

    const childrenRaw = Array.isArray(node.children) ? node.children : [];
    const children = childrenRaw
      .map((child: any) => this.normalizeNode(child, nextAncestors))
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

  private filterTreeByDepartment(roots: OrgTreeNode[], departmentFilter: string): OrgTreeNode[] {
    const normalizedDepartment = this.resolveDepartmentParam(departmentFilter);
    if (normalizedDepartment === 'all') {
      return roots;
    }

    return roots.flatMap((root) =>
      this.filterNodeForDepartment(root, normalizedDepartment, new Set<string>()),
    );
  }

  private filterNodeForDepartment(
    node: OrgTreeNode,
    departmentFilter: string,
    ancestors: Set<string>,
  ): OrgTreeNode[] {
    const nodeKey = this.getNodeKey(node);
    if (ancestors.has(nodeKey)) {
      return [];
    }

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(nodeKey);

    const visibleChildren = (node.children || []).flatMap((child: OrgTreeNode) =>
      this.filterNodeForDepartment(child, departmentFilter, nextAncestors),
    );
    const nodeDepartment = this.resolveDepartmentParam(node.department_bucket || node.department);

    if (nodeDepartment === departmentFilter) {
      return [{ ...node, children: visibleChildren }];
    }

    if (this.isManagingDirectorNode(node) && visibleChildren.length > 0) {
      return [{ ...node, children: visibleChildren }];
    }

    return visibleChildren;
  }

  private isManagingDirectorNode(node: OrgTreeNode): boolean {
    const designation = this.safeText(node?.designation).toLowerCase();
    return designation.includes('managing director');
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

  private getRawNodeIdentity(node: any): string {
    const userId = this.parseNumber(node?.user_id);
    if (userId) {
      return `user-${userId}`;
    }

    const updateEmployeeId = this.parseNumber(node?.update_employee_id);
    if (updateEmployeeId) {
      return `update-${updateEmployeeId}`;
    }

    const employeeRecordId = this.parseNumber(node?.employee_record_id ?? node?.employee_id ?? node?.id);
    if (employeeRecordId) {
      return `employee-${employeeRecordId}`;
    }

    const employeeNumber = this.safeText(node?.employee_number || node?.employee_code);
    const name = this.safeText(node?.name || node?.employee_name);
    if (employeeNumber || name) {
      return `fallback-${employeeNumber}-${name}`;
    }

    return '';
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

