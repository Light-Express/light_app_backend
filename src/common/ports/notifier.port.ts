import type { NotificationType } from '../../domain';

/**
 * In-app notifications, push and SMS. `orders` uses it; `notifications` provides it. Until
 * notifications exists nothing provides it and nothing is sent.
 */
export const NOTIFIER = Symbol('NOTIFIER');

export interface NotificationMessage {
  type: NotificationType;
  title: string;
  body: string;
  /** Opens the related screen, e.g. `{ orderId }`. */
  data?: { orderId?: string; ticketId?: string; offerId?: string };
}

export interface Notifier {
  /** Saves an in-app notification and sends it as a push. */
  notify(userId: string, message: NotificationMessage): Promise<void>;
  /** Sends a text message, e.g. a recipient's delivery code. */
  sendSms(phone: string, message: string): Promise<void>;
}
