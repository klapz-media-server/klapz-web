import { describe, expect, it } from 'vitest';
import { decimalCommitValue, decimalDraftValid, visibleSettings } from './serverSettings';

const basic = { key: 'transcoder.tone_mapping.enabled', advanced: false };
const advanced = { key: 'transcoder.tone_mapping.peak', advanced: true };

describe('visibleSettings', () => {
  it('hides advanced settings until the toggle is on', () => {
    const all = [basic, advanced];
    expect(visibleSettings(all, false).map((s) => s.key)).toEqual([basic.key]);
    expect(visibleSettings(all, true).map((s) => s.key)).toEqual([basic.key, advanced.key]);
  });
});

describe('decimalDraftValid', () => {
  const peak = { kind: 'DECIMAL', allowsEmpty: false, decimalMinimum: 0, decimalMaximum: 10000, value: '100' };
  const parameter = { kind: 'DECIMAL', allowsEmpty: true, decimalMinimum: 0, decimalMaximum: 100, value: '' };

  it('accepts a number inside the bounds', () => {
    expect(decimalDraftValid(peak, '100')).toBe(true);
    expect(decimalDraftValid(peak, '0.5')).toBe(true);
    expect(decimalDraftValid(peak, '10001')).toBe(false);
    expect(decimalDraftValid(peak, '-1')).toBe(false);
    expect(decimalDraftValid(peak, 'abc')).toBe(false);
  });

  it('allows empty only when the setting says so', () => {
    expect(decimalDraftValid(peak, '')).toBe(false);
    expect(decimalDraftValid(peak, '   ')).toBe(false);
    expect(decimalDraftValid(parameter, '')).toBe(true);
    expect(decimalDraftValid(parameter, '   ')).toBe(true);
  });
});

describe('decimalCommitValue', () => {
  const peak = { kind: 'DECIMAL', allowsEmpty: false, decimalMinimum: 0, decimalMaximum: 10000, value: '100' };
  const parameter = { kind: 'DECIMAL', allowsEmpty: true, decimalMinimum: 0, decimalMaximum: 100, value: '1' };

  it('returns the trimmed text to save, or null when unchanged or invalid', () => {
    expect(decimalCommitValue(peak, '100')).toBeNull();
    expect(decimalCommitValue(peak, ' 200 ')).toBe('200');
    expect(decimalCommitValue(peak, '')).toBeNull();
    expect(decimalCommitValue(parameter, '')).toBe('');
    expect(decimalCommitValue(parameter, '1')).toBeNull();
  });
});
