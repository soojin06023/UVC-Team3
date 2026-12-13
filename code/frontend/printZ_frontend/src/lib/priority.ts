// The database has no priority field, so the frontend works it out from the
// deadline, the status and the open issues. Change the rules here.
import type { Order } from './data';

export type Priority = 'High' | 'Medium' | 'Low';

const HIGH_WITHIN_DAYS = 3;
const MEDIUM_WITHIN_DAYS = 7;

export function daysLeft(deadline: string): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / day);
}

export function getPriority(order: Order): Priority {
  if (order.issues.some((issue) => issue.isActive)) return 'High';
  if (order.status.name === 'Shipped' || order.status.name === 'Delivered') return 'Low';

  const days = daysLeft(order.deadline);
  if (days <= HIGH_WITHIN_DAYS) return 'High';
  if (days <= MEDIUM_WITHIN_DAYS) return 'Medium';
  return 'Low';
}

// Why an order is high priority, in words for the warning banner.
export function warningReason(order: Order): string {
  if (order.issues.some((issue) => issue.isActive)) return 'has an open issue';

  const days = daysLeft(order.deadline);
  if (days < 0) return 'is past its deadline';
  if (days === 0) return 'is due today';
  return `is due in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
