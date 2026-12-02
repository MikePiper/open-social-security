import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

// Treasury's own servers don't allow browsers on other sites to read their data (no CORS
// headers), so the page can't fetch the TIPS yield from treasury.gov directly. Instead, a
// scheduled GitHub Action (.github/workflows/update-tips-rate.yml) copies the 20-year real
// yield from Treasury's real_yield.xml file into this small JSON file once per business day.
// GitHub serves it with "Access-Control-Allow-Origin: *", so browsers can read it.
export const TIPS_RATE_URL =
  'https://raw.githubusercontent.com/MikePiper/open-social-security/data/tips-rate.json';

// If the newest rate is older than this, treat it as unavailable (e.g. the daily job stopped).
// Weekends plus a federal holiday leave at most ~4 days between Treasury updates.
export const MAX_RATE_AGE_DAYS = 10;

// Plausibility bounds for a 20-year real yield, in percent. Anything outside is rejected.
export const MIN_PLAUSIBLE_RATE = -5;
export const MAX_PLAUSIBLE_RATE = 10;

@Injectable({
  providedIn: 'root'
})
export class GetDataFromTreasuryAPIService {
  constructor(private http: HttpClient) {}

  // Resolves to the 20-year TIPS yield in percent (e.g. 3.12).
  // REJECTS if the rate can't be fetched or fails validation, so that the caller
  // falls back to its default rate instead of silently using a wrong number.
  async getInterestRate(): Promise<number> {
    let data: unknown;
    try {
      data = await firstValueFrom(this.http.get<unknown>(TIPS_RATE_URL));
    } catch (err: any) {
      console.warn('Could not fetch TIPS rate:', err?.status ?? '', err?.message ?? err);
      throw new Error('TIPS rate unavailable');
    }
    return validateTipsRate(data, new Date());
  }
}

// Exported for unit tests. Throws if the data isn't a usable, current rate.
export function validateTipsRate(data: unknown, now: Date): number {
  const d = data as { date?: unknown; rate?: unknown } | null;
  if (!d || typeof d !== 'object') {
    throw new Error('TIPS rate data is not an object');
  }
  if (typeof d.rate !== 'number' || !Number.isFinite(d.rate)) {
    throw new Error('TIPS rate is not a number');
  }
  if (d.rate < MIN_PLAUSIBLE_RATE || d.rate > MAX_PLAUSIBLE_RATE) {
    throw new Error('TIPS rate out of plausible range: ' + d.rate);
  }
  if (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
    throw new Error('TIPS rate date missing or malformed');
  }
  const rateDate = Date.parse(d.date + 'T00:00:00Z');
  if (isNaN(rateDate)) {
    throw new Error('TIPS rate date invalid: ' + d.date);
  }
  const ageDays = (now.getTime() - rateDate) / 86_400_000;
  if (ageDays > MAX_RATE_AGE_DAYS) {
    throw new Error('TIPS rate is stale (dated ' + d.date + ')');
  }
  if (ageDays < -2) {
    throw new Error('TIPS rate is dated in the future (' + d.date + ')');
  }
  return d.rate;
}
