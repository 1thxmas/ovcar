/** One audit check result. `id` names the check; every id has a mutant in src/chaos/. */
export interface CheckResult {
  id: string;
  ok: boolean;
  detail: string;
}

export interface LanderAudit {
  landerId: string;
  slug: string;
  checks: CheckResult[];
  passed: boolean;
}
