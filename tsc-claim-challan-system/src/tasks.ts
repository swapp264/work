import { AppUser } from './auth';
import { CAPA, Claim } from './domain';

export type TaskLifecycleStatus = 'Pending' | 'In Progress' | 'Overdue' | 'Completed';

export interface DashboardTaskItem {
  id: string;
  title: string;
  description: string;
  taskDate: string;
  referenceNo: string;
  claimNo?: string;
  linkedClaim?: Claim;
  status: TaskLifecycleStatus;
  badgeType: 'ok' | 'w' | 'bad';
  sourceType: 'CAPA';
}

export function getLocalTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWelcomeHeading(user?: Pick<AppUser, 'name'> | null): string {
  const name = user?.name?.trim();
  return `Welcome Mr. ${name || 'User'}`;
}

export function isTaskAssignedToUser(ownerValue: string | undefined, user?: AppUser | null): boolean {
  if (!ownerValue || !user) return false;
  const owner = ownerValue.trim().toLowerCase();
  if (!owner) return false;

  const userIdentifiers = [
    user.name,
    user.username,
    user.employeeId,
    user.email
  ]
    .map(v => (v || '').trim().toLowerCase())
    .filter(Boolean);

  return userIdentifiers.includes(owner);
}

/**
 * Derives genuine task items assigned to the currently authenticated user up to today.
 * Currently, only CAPA records carry an explicit actionOwner and targetDate/status;
 * claims and audit events are never fabricated into tasks.
 */
export function getMyTasksTillToday(
  capas: CAPA[],
  claims: Claim[],
  currentUser: AppUser | null | undefined,
  todayStr: string = getLocalTodayIsoDate()
): DashboardTaskItem[] {
  if (!currentUser || !Array.isArray(capas) || capas.length === 0) {
    return [];
  }

  const items: DashboardTaskItem[] = [];

  for (const capa of capas) {
    if (capa.status === 'N/A') continue;
    if (!isTaskAssignedToUser(capa.actionOwner, currentUser)) continue;

    const effectiveDate = (capa.targetDate || capa.dateRaised || '').trim();
    if (effectiveDate && effectiveDate > todayStr) continue;

    const isCompleted =
      capa.status === 'Closed' ||
      Boolean(capa.completionDate && capa.completionDate.trim());
    const isOverdue =
      !isCompleted &&
      Boolean(capa.targetDate && capa.targetDate.trim() && capa.targetDate.trim() < todayStr);

    let status: TaskLifecycleStatus = 'Pending';
    let badgeType: 'ok' | 'w' | 'bad' = 'w';

    if (isCompleted) {
      status = 'Completed';
      badgeType = 'ok';
    } else if (isOverdue) {
      status = 'Overdue';
      badgeType = 'bad';
    } else if (capa.status === 'In Progress') {
      status = 'In Progress';
      badgeType = 'w';
    }

    const linkedClaim = capa.sourceClaimNo
      ? claims.find(c => c.claimNo.toLowerCase() === capa.sourceClaimNo.toLowerCase())
      : undefined;

    items.push({
      id: capa.id,
      title: capa.correctiveAction || capa.nonconformityDescription || `Action for ${capa.capaNo}`,
      description: capa.nonconformityDescription || '',
      taskDate: effectiveDate,
      referenceNo: capa.capaNo,
      claimNo: capa.sourceClaimNo || undefined,
      linkedClaim,
      status,
      badgeType,
      sourceType: 'CAPA'
    });
  }

  const statusOrder: Record<TaskLifecycleStatus, number> = {
    Overdue: 0,
    Pending: 1,
    'In Progress': 2,
    Completed: 3
  };

  items.sort((a, b) => {
    const orderDiff = statusOrder[a.status] - statusOrder[b.status];
    if (orderDiff !== 0) return orderDiff;
    if (a.status === 'Completed') {
      return b.taskDate.localeCompare(a.taskDate);
    }
    return a.taskDate.localeCompare(b.taskDate);
  });

  return items;
}

