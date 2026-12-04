const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function otpTemplate(code: string): string {
  return `<p>Your Light Express code is <strong>${escapeHtml(code)}</strong>. It expires in 10 minutes.</p>`;
}

export function welcomeTemplate(name: string): string {
  return `<p>Welcome to Light Express, ${escapeHtml(name)}.</p>`;
}
