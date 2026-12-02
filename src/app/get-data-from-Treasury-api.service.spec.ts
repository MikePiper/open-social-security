import { TestBed } from '@angular/core/testing';

import {
  GetDataFromTreasuryAPIService, validateTipsRate, TIPS_RATE_URL
} from './get-data-from-Treasury-api.service';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing'

describe('GetDataFromTreasuryAPIService', () => {
  let service: GetDataFromTreasuryAPIService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });
    service = TestBed.inject(GetDataFromTreasuryAPIService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should not make any request until asked', () => {
    httpMock.expectNone(TIPS_RATE_URL);
    expect(() => httpMock.verify()).not.toThrow();
  });

  it('should resolve to the rate from a valid, current file', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const promise = service.getInterestRate();
    httpMock.expectOne(TIPS_RATE_URL).flush({ date: today, rate: 3.12 });
    expect(await promise).toBe(3.12);
  });

  it('should reject (not return 0) when the file cannot be fetched', async () => {
    const promise = service.getInterestRate();
    httpMock.expectOne(TIPS_RATE_URL).flush('Not Found', { status: 404, statusText: 'Not Found' });
    await expectAsync(promise).toBeRejected();
  });

  it('should reject when the file content is invalid', async () => {
    const promise = service.getInterestRate();
    httpMock.expectOne(TIPS_RATE_URL).flush({ date: '2026-12-01', rate: 'abc' });
    await expectAsync(promise).toBeRejected();
  });
});

describe('validateTipsRate', () => {
  const now = new Date('2026-12-02T15:00:00Z');

  it('should accept a current, plausible rate', () => {
    expect(validateTipsRate({ date: '2026-12-01', rate: 3.12 }, now)).toBe(3.12);
  });

  it('should accept a negative real yield within bounds', () => {
    expect(validateTipsRate({ date: '2026-12-01', rate: -0.5 }, now)).toBe(-0.5);
  });

  it('should accept a rate a few days old (weekend/holiday)', () => {
    expect(validateTipsRate({ date: '2026-11-26', rate: 3.05 }, now)).toBe(3.05);
  });

  it('should reject a stale rate', () => {
    expect(() => validateTipsRate({ date: '2026-11-01', rate: 3.0 }, now)).toThrow();
  });

  it('should reject a rate dated in the future', () => {
    expect(() => validateTipsRate({ date: '2026-12-10', rate: 3.0 }, now)).toThrow();
  });

  it('should reject implausible rates', () => {
    expect(() => validateTipsRate({ date: '2026-12-01', rate: 0.0312 * 1000 }, now)).toThrow();
    expect(() => validateTipsRate({ date: '2026-12-01', rate: -12 }, now)).toThrow();
  });

  it('should reject non-numeric or missing rates', () => {
    expect(() => validateTipsRate({ date: '2026-12-01', rate: '3.12' }, now)).toThrow();
    expect(() => validateTipsRate({ date: '2026-12-01', rate: NaN }, now)).toThrow();
    expect(() => validateTipsRate({ date: '2026-12-01' }, now)).toThrow();
  });

  it('should reject malformed dates and non-objects', () => {
    expect(() => validateTipsRate({ date: '12/01/2026', rate: 3.1 }, now)).toThrow();
    expect(() => validateTipsRate({ date: '2026-13-45', rate: 3.1 }, now)).toThrow();
    expect(() => validateTipsRate(null, now)).toThrow();
    expect(() => validateTipsRate('3.12', now)).toThrow();
  });
});
