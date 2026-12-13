import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppUser, DEFAULT_ADMIN_USER, ROLE_DEFAULT_PERMISSIONS } from '../src/auth';
import { AuthProvider } from '../src/AuthContext';
import { CAPA, Claim, DEFAULT_CONFIG } from '../src/domain';
import { MockRepository } from '../src/repository';
import { DashboardPage } from '../src/pages/DashboardPage';
import { formatWelcomeHeading, getLocalTodayIsoDate, getMyTasksTillToday, isTaskAssignedToUser } from '../src/tasks';

// Tell React 19 test environment that act() is supported
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const makeClaim = (overrides: Partial<Claim>): Claim => ({
  id: 'clm-fixture-1',
  claimAgainst: 'Service call',
  callNo: 'SC/MUM/26-27/001',
  callDate: '2026-01-14',
  claimDate: '2026-01-16',
  claimNo: 'CLM-TSC-LDH-TY-25-26-001',
  brand: 'Typical',
  customerName: 'Anandco Sporting Corporation',
  model: 'GC20606-1',
  serialNo: '21070001',
  partNo: 'OIL-TNK-01',
  description: 'Oil Tank Assembly',
  qty: 1,
  importInvoiceNo: 'IMP-2025-0819',
  importInvoiceDate: '2025-11-10',
  turelTaxInvoiceNo: '',
  turelTaxInvoiceDate: '',
  installationDate: '',
  category: 'Damaged in transit',
  remark: '',
  vendorResponse: 'Approved',
  damagedPartInward: 'Y',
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
  oemClaimNo: 'OEM-TY-2425-001',
  oemClaimDate: '2026-01-16',
  oemSettlementExpected: 'Replacement',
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
  createdAt: '2026-09-20T08:00:00Z',
  updatedAt: '2026-09-20T08:00:00Z',
  source: 'MANUAL_PILOT',
  ...overrides
});

const demoClaims: Claim[] = [
  makeClaim({ id: 'claim-fixture-001', claimNo: 'CLM-TSC-LDH-TY-25-26-001' }),
  makeClaim({ id: 'claim-fixture-002', claimNo: 'CLM-TSC-KAN-TY-25-26-001', customerName: 'Super House Limited' })
];

const demoCAPA: CAPA[] = [
  {
    id: 'capa-fixture-001',
    capaNo: 'CAPA-001',
    sourceClaimNo: 'CLM-TSC-LDH-TY-25-26-001',
    dateRaised: '2026-01-20',
    nonconformityDescription: 'Oil Tank damaged in transit',
    rootCause5Why: 'No packing checklist',
    correctiveAction: 'Develop packing checklist',
    actionOwner: 'QMS Manager',
    targetDate: '2026-02-28',
    completionDate: '2026-02-20',
    effectivenessCheckDate: '2026-03-20',
    effectivenessVerified: 'Y',
    status: 'Closed',
    isoClause: 'Cl. 8.7 / 10.2'
  }
];

describe('Dashboard Welcome Heading & My Tasks till Today', () => {
  const userA: AppUser = {
    id: 'usr-test-a',
    employeeId: 'TSC-EMP-101',
    name: 'Rajesh Patel',
    username: 'rajesh.pat101',
    email: 'rajesh.patel@turelgroup.com',
    role: 'Service/Claim User',
    branch: 'Mumbai HO',
    status: 'Active',
    team: 'Service Team',
    permissions: [...ROLE_DEFAULT_PERMISSIONS['Service/Claim User']]
  };

  const userB: AppUser = {
    id: 'usr-test-b',
    employeeId: 'TSC-EMP-102',
    name: 'Sunita Sharma',
    username: 'sunita.sha102',
    email: 'sunita.sharma@turelgroup.com',
    role: 'Branch Manager',
    branch: 'Delhi / NCR',
    status: 'Active',
    team: 'Management/Admin',
    permissions: [...ROLE_DEFAULT_PERMISSIONS['Branch Manager']]
  };

  describe('1. Welcome Heading Formatting', () => {
    it('formats Welcome Mr. [Name] dynamically from user account', () => {
      expect(formatWelcomeHeading(userA)).toBe('Welcome Mr. Rajesh Patel');
      expect(formatWelcomeHeading(userB)).toBe('Welcome Mr. Sunita Sharma');
      expect(formatWelcomeHeading(DEFAULT_ADMIN_USER)).toBe(
        `Welcome Mr. ${DEFAULT_ADMIN_USER.name}`
      );
    });

    it('falls back safely if user is null or unnamed', () => {
      expect(formatWelcomeHeading(null)).toBe('Welcome Mr. User');
      expect(formatWelcomeHeading({ name: '   ' })).toBe('Welcome Mr. User');
    });
  });

  describe('2. Task Derivation & Isolation Rules', () => {
    const today = '2026-12-02';

    const sampleCapas: CAPA[] = [
      {
        id: 'capa-t1',
        capaNo: 'CAPA-101',
        sourceClaimNo: demoClaims[1].claimNo,
        dateRaised: '2026-11-10',
        nonconformityDescription: 'Transit damage inspection pending',
        rootCause5Why: 'Packaging gap',
        correctiveAction: 'Verify transit packaging checklist',
        actionOwner: 'Rajesh Patel',
        targetDate: '2026-11-25', // Overdue relative to 2026-12-02
        completionDate: '',
        effectivenessCheckDate: '',
        effectivenessVerified: 'Pending',
        status: 'Open',
        isoClause: 'Cl. 8.7'
      },
      {
        id: 'capa-t2',
        capaNo: 'CAPA-102',
        sourceClaimNo: demoClaims[0].claimNo,
        dateRaised: '2026-12-01',
        nonconformityDescription: 'Supplier quality check',
        rootCause5Why: 'Calibration',
        correctiveAction: 'Submit calibration evidence',
        actionOwner: 'TSC-EMP-101', // Assigned via Employee ID of userA
        targetDate: '2026-12-02', // Due today -> In Progress
        completionDate: '',
        effectivenessCheckDate: '',
        effectivenessVerified: 'Pending',
        status: 'In Progress',
        isoClause: 'Cl. 10.2'
      },
      {
        id: 'capa-t3',
        capaNo: 'CAPA-103',
        sourceClaimNo: demoClaims[0].claimNo,
        dateRaised: '2026-10-01',
        nonconformityDescription: 'Closed review item',
        rootCause5Why: 'Resolved',
        correctiveAction: 'Close completed CAPA record',
        actionOwner: 'rajesh.pat101', // Assigned via username of userA
        targetDate: '2026-10-15',
        completionDate: '2026-10-14',
        effectivenessCheckDate: '2026-11-14',
        effectivenessVerified: 'Y',
        status: 'Closed',
        isoClause: 'Cl. 10.2'
      },
      {
        id: 'capa-t4',
        capaNo: 'CAPA-104',
        sourceClaimNo: demoClaims[1].claimNo,
        dateRaised: '2026-12-01',
        nonconformityDescription: 'Future scheduled CAPA',
        rootCause5Why: 'Scheduled',
        correctiveAction: 'Future review after today',
        actionOwner: 'Rajesh Patel',
        targetDate: '2026-12-15', // Future -> excluded from "till Today"
        completionDate: '',
        effectivenessCheckDate: '',
        effectivenessVerified: 'Pending',
        status: 'Open',
        isoClause: 'Cl. 10.2'
      },
      {
        id: 'capa-other',
        capaNo: 'CAPA-105',
        sourceClaimNo: demoClaims[1].claimNo,
        dateRaised: '2026-11-20',
        nonconformityDescription: 'Assigned exclusively to Sunita',
        rootCause5Why: 'Branch audit',
        correctiveAction: 'Sunita branch audit verification',
        actionOwner: 'Sunita Sharma',
        targetDate: '2026-12-02',
        completionDate: '',
        effectivenessCheckDate: '',
        effectivenessVerified: 'Pending',
        status: 'Open',
        isoClause: 'Cl. 8.4'
      }
    ];

    it('matches task ownership strictly by user identity fields', () => {
      expect(isTaskAssignedToUser('Rajesh Patel', userA)).toBe(true);
      expect(isTaskAssignedToUser('TSC-EMP-101', userA)).toBe(true);
      expect(isTaskAssignedToUser('rajesh.pat101', userA)).toBe(true);
      expect(isTaskAssignedToUser('Sunita Sharma', userA)).toBe(false);
      expect(isTaskAssignedToUser('QMS Manager', userA)).toBe(false);
    });

    it('returns only logged-in user tasks due till today with accurate statuses and claim links', () => {
      const tasksA = getMyTasksTillToday(sampleCapas, demoClaims, userA, today);
      expect(tasksA).toHaveLength(3);

      // Sorted: Overdue first, then In Progress/Pending, then Completed
      expect(tasksA[0].referenceNo).toBe('CAPA-101');
      expect(tasksA[0].status).toBe('Overdue');
      expect(tasksA[0].badgeType).toBe('bad');
      expect(tasksA[0].linkedClaim?.id).toBe(demoClaims[1].id);

      expect(tasksA[1].referenceNo).toBe('CAPA-102');
      expect(tasksA[1].status).toBe('In Progress');
      expect(tasksA[1].badgeType).toBe('w');

      expect(tasksA[2].referenceNo).toBe('CAPA-103');
      expect(tasksA[2].status).toBe('Completed');
      expect(tasksA[2].badgeType).toBe('ok');
    });

    it('prevents users (including Admin/ERP) from seeing tasks assigned exclusively to other users', () => {
      const tasksB = getMyTasksTillToday(sampleCapas, demoClaims, userB, today);
      expect(tasksB).toHaveLength(1);
      expect(tasksB[0].referenceNo).toBe('CAPA-105');
      expect(tasksB[0].status).toBe('Pending');

      const tasksAdmin = getMyTasksTillToday(sampleCapas, demoClaims, DEFAULT_ADMIN_USER, today);
      expect(tasksAdmin).toHaveLength(0);
    });

    it('does not fabricate tasks from claims or unassigned demo CAPAs', () => {
      const seededTasks = getMyTasksTillToday(demoCAPA, demoClaims, DEFAULT_ADMIN_USER, today);
      expect(seededTasks).toHaveLength(0);
    });
  });

  describe('3. DashboardPage DOM Rendering & Preservation', () => {
    let container: HTMLDivElement;
    let root: Root;
    let repo: MockRepository;

    beforeEach(() => {
      localStorage.clear();
      repo = new MockRepository();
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

    it('renders personalised welcome heading for logged-in user, empty state, and preserves all existing dashboard sections', async () => {
      await repo.saveUser(userA);
      await repo.setCurrentUser(userA);

      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(DashboardPage, {
              claims: demoClaims,
              capas: demoCAPA,
              config: DEFAULT_CONFIG,
              onFilterSelect: () => {},
              onSelectClaim: () => {}
            })
          })
        );
      });

      // Allow AuthProvider useEffect async load to settle
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      const heading = container.querySelector('.dashboard-welcome-heading');
      expect(heading?.textContent).toBe('Welcome Mr. Rajesh Patel');

      const tasksSection = container.querySelector('.my-tasks-card');
      expect(tasksSection?.textContent).toContain('My Tasks till Today');
      expect(tasksSection?.textContent).toContain('No tasks assigned to you till today.');

      // Existing dashboard sections preserved intact
      expect(container.querySelector('.demo-notice-banner')?.textContent).toContain('PILOT DEMO MODE');
      expect(container.querySelectorAll('.kpi-card')).toHaveLength(6);
      expect(container.querySelector('.qms-kpi-card')?.textContent).toContain('ISO 9001 Process KPI Controls');
      expect(container.querySelector('.closure-blockers-card')?.textContent).toContain('Active Claim Closure Blockers');
    });

    it('switches welcome heading and user-specific tasks when a different user logs in', async () => {
      await repo.saveUser(userB);
      await repo.setCurrentUser(userB);

      const assignedCapa: CAPA = {
        id: 'capa-sunita-1',
        capaNo: 'CAPA-901',
        sourceClaimNo: demoClaims[1].claimNo,
        dateRaised: '2026-11-28',
        nonconformityDescription: 'Vendor packing audit',
        rootCause5Why: 'Inadequate cushioning',
        correctiveAction: 'Inspect branch stock dispatch',
        actionOwner: 'Sunita Sharma',
        targetDate: getLocalTodayIsoDate(),
        completionDate: '',
        effectivenessCheckDate: '',
        effectivenessVerified: 'Pending',
        status: 'Open',
        isoClause: 'Cl. 8.7'
      };

      let selectedId: string | null = null;

      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(DashboardPage, {
              claims: demoClaims,
              capas: [assignedCapa],
              config: DEFAULT_CONFIG,
              onFilterSelect: () => {},
              onSelectClaim: (c: Claim) => {
                selectedId = c.id;
              }
            })
          })
        );
      });

      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      expect(container.querySelector('.dashboard-welcome-heading')?.textContent).toBe(
        'Welcome Mr. Sunita Sharma'
      );

      const taskRow = container.querySelector('.my-task-row') as HTMLElement | null;
      expect(taskRow).not.toBeNull();
      expect(taskRow?.textContent).toContain('CAPA-901');
      expect(taskRow?.textContent).toContain(demoClaims[1].claimNo);
      expect(taskRow?.textContent).toContain('Inspect branch stock dispatch');
      expect(taskRow?.textContent).toContain('Pending');

      await act(async () => {
        taskRow?.click();
      });
      expect(selectedId).toBe(demoClaims[1].id);
    });

    it('starts with 0 claims and 0 dependent records after repository reset', async () => {
      await repo.saveClaim(demoClaims[0]);
      expect(await repo.claims()).toHaveLength(1);

      await repo.reset();
      expect(await repo.claims()).toEqual([]);
      expect(await repo.capas()).toEqual([]);
      expect(await repo.getClaimEvents(demoClaims[0].id)).toEqual([]);
      expect(await repo.getClaimDocuments(demoClaims[0].id)).toEqual([]);
      expect(await repo.getClaimPartImages('')).toEqual([]);
    });
  });
});
