// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const textCalls = vi.hoisted(() => [] as { text: string; x: number; y: number; page: number }[]);

vi.mock('jspdf', async () => {
  const actual = await vi.importActual<typeof import('jspdf')>('jspdf');
  class SpyJsPDF extends actual.jsPDF {
    constructor(options?: any) {
      super(options);
      const origText = (this as any).text.bind(this);
      (this as any).text = (text: any, x: number, y: number, opts?: any, transform?: any) => {
        const pageInfo = this.getCurrentPageInfo();
        const lines = Array.isArray(text) ? text : [String(text)];
        lines.forEach(line => {
          textCalls.push({ text: String(line), x, y, page: pageInfo.pageNumber });
        });
        return origText(text, x, y, opts, transform);
      };
    }
  }
  return { ...actual, jsPDF: SpyJsPDF };
});

import { CATEGORIES, Claim, DEFAULT_CONFIG, validateTeamFieldChanges } from '../src/domain';
import { DEFAULT_ADMIN_USER, generateInitialUsers } from '../src/auth';
import { MockRepository } from '../src/repository';
import { AuthProvider } from '../src/AuthContext';
import { ClaimDetailDrawer } from '../src/components/ClaimDetailDrawer';
import { generateClaimsApplicationSheet, generateMilestonePdf } from '../src/pdfService';

const makeClaim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'clm-pdf-test-1',
  claimAgainst: 'Service Call',
  claimAgainstOtherDetails: '',
  callNo: 'SC/MUM/26-27/001',
  callDate: '2026-10-01',
  claimDate: '2026-10-02',
  claimNo: 'CLM-TSC-MUM-VIBEMAC-2026-27-101',
  branch: 'Mumbai HO',
  financialYear: '2026-27',
  brand: 'Vibemac',
  customerName: 'Super House Limited',
  customerAddress: 'Plot 21, Unnao Industrial Area,\nKanpur Road, UP - 209801',
  model: 'TC-131B',
  serialNo: '2102408043',
  partNo: 'Lockstitch Unit',
  description: '',
  problemDescription: 'Machine main drive motor stalls intermittently under load.\nError code E-07 appears on control box.',
  qty: 1,
  parts: [
    {
      id: 'part-1',
      srNo: 1,
      partNo: 'MTR-01',
      description: 'Servo Motor Assembly',
      qty: 1,
      technicalDetails: 'Stator winding resistance out of spec',
      images: [
        {
          id: 'img-1',
          claimId: 'clm-pdf-test-1',
          partId: 'part-1',
          srNo: 1,
          partNo: 'MTR-01',
          fileName: 'motor_defect.png',
          fileUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
          uploadedBy: 'Service Engineer',
          uploadedAt: '2026-10-02T10:00:00Z',
          remarks: 'Burnt stator coil'
        }
      ]
    }
  ],
  importInvoiceNo: 'IMP-MACH-2026-501',
  importInvoiceDate: '2026-08-10',
  turelTaxInvoiceNo: 'TAX-SHOULD-NOT-REPLACE-IMP',
  turelTaxInvoiceDate: '2026-08-15',
  installationDate: '2026-08-20',
  partImportInvoiceNo: 'IMP-PART-2026-889',
  partImportInvoiceDate: '2026-09-05',
  partTurelTaxInvoiceNo: 'PTAX-2026-99',
  partTurelTaxInvoiceDate: '2026-09-07',
  category: CATEGORIES[0],
  remark: '',
  vendorResponse: 'Pending',
  damagedPartInward: 'N',
  damagedPartGRNNo: '',
  damagedPartGRNDate: '',
  newPartAtHO: 'N',
  hoGRNNo: '',
  hoGRNDate: '',
  claimChallanNo: '',
  challanDate: '',
  newPartAtBranch: 'N',
  branchGRNNo: '',
  branchGRNDate: '',
  turelNewPartOutward: 'N',
  customerReceiptDate: '',
  oemClaimNo: '',
  oemClaimDate: '',
  oemSettlementExpected: '',
  oemClaimOutcome: 'Pending',
  oemReplacementReceived: 'N',
  creditNoteVerified: 'N',
  inventoryAdjusted: 'N',
  financeReceivableCleared: 'N',
  localPurchaseExpenseSettled: 'Y',
  interimOption: '',
  branchTransferRequestNo: '',
  localPO: '',
  localPurchaseGRN: '',
  temporaryLocalPurchaseCost: null,
  oemCreditValue: null,
  rootCauseBrief: '',
  capaNo: '',
  capaStatus: 'N/A',
  isoClauseRef: 'Cl. 8.7',
  serviceInchargeApproval: { status: 'Pending' },
  importExportApproval: { status: 'Pending' },
  approvalHistory: [],
  createdAt: '2026-10-02T10:00:00Z',
  updatedAt: '2026-10-02T10:00:00Z',
  source: 'MANUAL_PILOT'
  ,
  ...overrides
});

describe('Claims Sheet PDF & Section 4 Field Placement Changes', () => {
  beforeEach(() => {
    textCalls.length = 0;
  });

  it('Change 1: displays both Machine and Part Import Invoice Numbers vertically one below the other in Claims Sheet PDF', () => {
    const claim = makeClaim({
      claimAgainst: 'Invoice No.',
      importInvoiceNo: 'IMP-MACH-2026-501',
      partImportInvoiceNo: 'IMP-PART-2026-889'
    });

    const res = generateMilestonePdf('CLAIM_NOTE', claim);
    expect(res.blob.size).toBeGreaterThan(1500);

    const machineLabel = textCalls.find(c => c.text.includes('Import Invoice No. (Machine):'));
    const machineValue = textCalls.find(c => c.text.includes('IMP-MACH-2026-501'));
    const partLabel = textCalls.find(c => c.text.includes('Part Import Invoice No.:'));
    const partValue = textCalls.find(c => c.text.includes('IMP-PART-2026-889'));

    expect(machineLabel).toBeDefined();
    expect(machineValue).toBeDefined();
    expect(partLabel).toBeDefined();
    expect(partValue).toBeDefined();
    expect(machineLabel!.x).toBe(partLabel!.x);
    expect(partLabel!.y).toBeGreaterThan(machineLabel!.y);
    expect(partValue!.y).toBeGreaterThan(machineValue!.y);
    expect(textCalls.some(c => c.text.includes('TAX-SHOULD-NOT-REPLACE-IMP'))).toBe(false);
  });

  it('Change 1: handles unavailable machine or part invoice numbers gracefully without pulling unrelated fields', () => {
    const claim = makeClaim({
      importInvoiceNo: '',
      partImportInvoiceNo: ''
    });

    generateClaimsApplicationSheet(claim);

    const machineCall = textCalls.find(c => c.text.includes('Import Invoice No. (Machine):'));
    const partCall = textCalls.find(c => c.text.includes('Part Import Invoice No.:'));
    expect(machineCall?.text).toContain('—');
    expect(partCall?.text).toContain('—');
    expect(textCalls.some(c => c.text.includes('TAX-SHOULD-NOT-REPLACE-IMP'))).toBe(false);
  });

  it('Change 2 & 3: maps manually entered Customer Address and Problem Description to PDF in correct order without overlap', () => {
    const claim = makeClaim({
      customerAddress: 'Line 1: Gala 14, Apparel Park\nLine 2: Surat SEZ, Gujarat\nLine 3: PIN 394230',
      problemDescription:
        'Needle bar lock-up observed after 2 hours of continuous high-speed stitching.\nDrive belt tension drops repeatedly.'
    });

    generateClaimsApplicationSheet(claim);

    const machineBanner = textCalls.find(c => c.text === 'MACHINE DETAILS')!;
    const problemBanner = textCalls.find(c => c.text === 'PROBLEM DESCRIPTION')!;
    const photosBanner = textCalls.find(c => c.text === 'SUPPORTING PHOTOS')!;

    expect(machineBanner).toBeDefined();
    expect(problemBanner).toBeDefined();
    expect(photosBanner).toBeDefined();

    // Address lines rendered in Customer & Delivery Details (above Machine Details)
    const addr1 = textCalls.find(c => c.text.includes('Line 1: Gala 14, Apparel Park'))!;
    const addr3 = textCalls.find(c => c.text.includes('Line 3: PIN 394230'))!;
    expect(addr1).toBeDefined();
    expect(addr3).toBeDefined();
    expect(addr3.y).toBeGreaterThan(addr1.y);
    expect(machineBanner.y).toBeGreaterThan(addr3.y);

    // Problem Description placed below Machine Details and above Supporting Photos
    const prob1 = textCalls.find(c => c.text.includes('Needle bar lock-up observed'))!;
    const prob2 = textCalls.find(c => c.text.includes('Drive belt tension drops'))!;
    expect(prob1).toBeDefined();
    expect(prob2).toBeDefined();
    expect(prob1.y).toBeGreaterThan(problemBanner.y);
    expect(problemBanner.y).toBeGreaterThan(machineBanner.y);
    if (photosBanner.page === problemBanner.page) {
      expect(photosBanner.y).toBeGreaterThan(prob2.y);
    }

    // Supporting photos caption still rendered
    expect(textCalls.some(c => c.text.includes('Burnt stator coil'))).toBe(true);
  });

  it('Change 4: wraps very long Problem Description and pushes Supporting Photos cleanly without overlapping footer', () => {
    const longDesc = Array.from(
      { length: 28 },
      (_, i) => `Line ${i + 1}: Excessive motor vibration and overheating noticed during continuous production cycle inspection.`
    ).join('\n');

    const claim = makeClaim({
      customerAddress:
        'Plot 101, Phase-IV Export Oriented Garment Manufacturing Zone, Sector 8, Outer Industrial Ring Road, Bengaluru 560099, Karnataka',
      problemDescription: longDesc
    });

    const res = generateClaimsApplicationSheet(claim);
    expect(res.blob.size).toBeGreaterThan(1500);

    const photosBanner = textCalls.find(c => c.text === 'SUPPORTING PHOTOS')!;
    expect(photosBanner).toBeDefined();
    // Very long content pushes Supporting Photos to page 2+ rather than overlapping page 1 footer (y=286)
    expect(photosBanner.page).toBeGreaterThanOrEqual(2);
    expect(photosBanner.y).toBeLessThan(260);
  });

  it('handles legacy claims without customerAddress or problemDescription safely without errors', () => {
    const legacyClaim = makeClaim({
      customerAddress: undefined,
      problemDescription: undefined
    });

    const res = generateClaimsApplicationSheet(legacyClaim);
    expect(res.blob.size).toBeGreaterThan(1500);
    expect(textCalls.some(c => c.text.includes('PROBLEM DESCRIPTION'))).toBe(true);
    expect(textCalls.some(c => c.text.includes('No problem description recorded.'))).toBe(true);
    // Must not use Itemized Defect Audit part description as Problem Description
    expect(textCalls.some(c => c.text.includes('Stator winding resistance out of spec'))).toBe(false);
  });

  it('preserves Service Team edit permissions for customerAddress and problemDescription', () => {
    const users = generateInitialUsers();
    const serviceUser = users.find(u => u.team === 'Service Team')!;
    const inputUser = users.find(u => u.team === 'Input Team')!;
    const orig = makeClaim();

    const serviceEdit = validateTeamFieldChanges(
      { ...orig, customerAddress: 'Updated Manual Address', problemDescription: 'Updated Problem Description' },
      orig,
      serviceUser
    );
    expect(serviceEdit.allowed).toBe(true);
    expect(serviceEdit.sanitized.customerAddress).toBe('Updated Manual Address');
    expect(serviceEdit.sanitized.problemDescription).toBe('Updated Problem Description');

    const inputEdit = validateTeamFieldChanges(
      { ...orig, customerAddress: 'Tampered', problemDescription: 'Tampered' },
      orig,
      inputUser
    );
    expect(inputEdit.allowed).toBe(false);
    expect(inputEdit.sanitized.customerAddress).toBe(orig.customerAddress);
    expect(inputEdit.sanitized.problemDescription).toBe(orig.problemDescription);
  });

  it('maps claim.initiator to Initiator cell in Claims Sheet PDF without hardcoded Varun Patil', () => {
    const claim = makeClaim({ initiator: 'Rohan Kulkarni' });
    generateClaimsApplicationSheet(claim);

    expect(textCalls.some(c => c.text === 'Rohan Kulkarni')).toBe(true);
    expect(textCalls.some(c => c.text.includes('Varun Patil'))).toBe(false);

    // Without initiator or approvedBy, gracefully shows dash instead of hardcoded name
    textCalls.length = 0;
    const legacyNoInitiator = makeClaim({ initiator: undefined, approvedBy: undefined });
    generateClaimsApplicationSheet(legacyNoInitiator);
    expect(textCalls.some(c => c.text.includes('Varun Patil'))).toBe(false);
  });
});

describe('ClaimDetailDrawer UI — Address of Customer & Problem Description Persistence', () => {
  let container: HTMLDivElement;
  let root: Root;
  let repo: MockRepository;

  beforeEach(async () => {
    localStorage.clear();
    repo = new MockRepository();
    await repo.saveUser(DEFAULT_ADMIN_USER);
    await repo.setCurrentUser(DEFAULT_ADMIN_USER);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders Address of Customer below Customer Name and Problem Description before Itemized Defect Audit, and persists manual edits', async () => {
    const claim = makeClaim({
      customerAddress: 'Initial Address Line 1',
      problemDescription: 'Initial Problem Description'
    });
    await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

    await act(async () => {
      root.render(
        React.createElement(AuthProvider, {
          repo,
          children: React.createElement(ClaimDetailDrawer, {
            initial: claim,
            config: DEFAULT_CONFIG,
            allClaims: [claim],
            onClose: () => {},
            onSave: async (cl: Claim) => {
              await repo.saveClaim(cl, DEFAULT_ADMIN_USER);
            },
            repo
          })
        })
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 25));
    });

    // Switch to Section 1: Customer / Product to confirm Section 4 + Itemized Defect Audit ordering
    const customerTab = Array.from(container.querySelectorAll('.drawer-nav-tab')).find(
      b => b.textContent?.trim() === 'Section 1: Customer / Product'
    ) as HTMLButtonElement;
    await act(async () => {
      customerTab.click();
    });

    const html = container.innerHTML;
    const customerNameIdx = html.indexOf('Customer Name');
    const addressIdx = html.indexOf('Address of Customer');
    const problemDescIdx = html.indexOf('Problem Description');
    const auditIdx = html.indexOf('ITEMIZED DEFECT AUDIT');

    expect(customerNameIdx).toBeGreaterThan(-1);
    expect(addressIdx).toBeGreaterThan(customerNameIdx);
    expect(problemDescIdx).toBeGreaterThan(addressIdx);
    expect(auditIdx).toBeGreaterThan(problemDescIdx);

    const addressTextarea = Array.from(container.querySelectorAll('textarea')).find(t =>
      t.placeholder.includes('customer street address')
    ) as HTMLTextAreaElement;
    const problemTextarea = container.querySelector('[data-testid="problem-description-field"] textarea') as HTMLTextAreaElement;

    expect(addressTextarea.value).toBe('Initial Address Line 1');
    expect(problemTextarea.value).toBe('Initial Problem Description');

    const setTextareaVal = (el: HTMLTextAreaElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    await act(async () => {
      setTextareaVal(addressTextarea, 'Building 7, Apparel Park,\nPhase 2, Bengaluru 560058');
      setTextareaVal(problemTextarea, 'Rotary hook timing slips intermittently during bar-tack stitching.');
    });

    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const saveBtn = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Save Changes')
    ) as HTMLButtonElement;

    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });

    const reopened = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(reopened.customerAddress).toBe('Building 7, Apparel Park,\nPhase 2, Bengaluru 560058');
    expect(reopened.problemDescription).toBe('Rotary hook timing slips intermittently during bar-tack stitching.');
    // Itemized Defect Audit remains untouched & independent
    expect(reopened.parts?.[0].description).toBe('Servo Motor Assembly');
    expect(reopened.parts?.[0].technicalDetails).toBe('Stator winding resistance out of spec');

    vi.restoreAllMocks();
  });

  it('auto-fills Initiator with current user on new claim, allows manual editing, and persists after save', async () => {
    const newBlankClaim = makeClaim({
      id: 'clm-new-init',
      claimNo: '',
      initiator: undefined
    });

    await act(async () => {
      root.render(
        React.createElement(AuthProvider, {
          repo,
          children: React.createElement(ClaimDetailDrawer, {
            initial: newBlankClaim,
            config: DEFAULT_CONFIG,
            allClaims: [],
            onClose: () => {},
            onSave: async (cl: Claim) => {
              await repo.saveClaim(cl, DEFAULT_ADMIN_USER);
            },
            repo
          })
        })
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 25));
    });

    const initiatorInput = container.querySelector('[data-testid="initiator-field"] input') as HTMLInputElement;
    expect(initiatorInput.value).toBe(DEFAULT_ADMIN_USER.name);

    const setInputVal = (el: HTMLInputElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    await act(async () => {
      setInputVal(initiatorInput, 'Amir Shaikh');
    });

    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const saveBtn = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Save Changes')
    ) as HTMLButtonElement;

    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });

    const saved = (await repo.claims()).find(c => c.id === 'clm-new-init')!;
    expect(saved.initiator).toBe('Amir Shaikh');

    vi.restoreAllMocks();
  });
});

