export const TICKET_CATEGORIES = [
  'DAMAGED',
  'MISSING',
  'LATE',
  'RIDER_CONDUCT',
  'PAYMENT',
  'OTHER',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'ORDER',
  'PAYMENT',
  'PROMOTION',
  'SUPPORT',
  'LAUNCH',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const REFERRAL_STATUSES = ['PENDING', 'ACTIVATED'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const CHAT_SENDERS = ['USER', 'AGENT', 'SYSTEM'] as const;
export type ChatSender = (typeof CHAT_SENDERS)[number];
