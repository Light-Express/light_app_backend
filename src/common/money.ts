/** "₦2,000". Money is always whole naira. */
export const formatNaira = (amount: number) =>
  `₦${amount.toLocaleString('en-NG')}`;
