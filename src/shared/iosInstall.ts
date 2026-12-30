/** iPhones and iPads give no install prompt of their own, so the app explains it. */
export function needsIosInstallHint(userAgent: string, touchPoints: number, standalone: boolean): boolean {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && touchPoints > 1);
  return ios && !standalone;
}
