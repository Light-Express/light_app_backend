export const USER_ROLES = ['CUSTOMER', 'RIDER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const THEME_PREFS = ['light', 'dark', 'system'] as const;
export type ThemePref = (typeof THEME_PREFS)[number];

export const SERVICE_KEYS = ['GROCERIES', 'DRUGS'] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export const OTP_PURPOSES = [
  'VERIFY',
  'LOGIN',
  'RESET',
  'CHANGE_EMAIL',
] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];
