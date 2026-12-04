import { describe, expect, it } from 'vitest';
import { settingApplies, splitSettings } from './serverSettings';

const basic = { key: 'transcoder.tone_mapping.enabled', advanced: false };
const advanced = { key: 'transcoder.tone_mapping.peak', advanced: true };

describe('settingApplies', () => {
  const algorithm = (value) => ({ key: 'transcoder.tone_mapping.algorithm', value, advanced: true });
  const parameter = { key: 'transcoder.tone_mapping.parameter', advanced: true };
  const peak = { key: 'transcoder.tone_mapping.peak', advanced: true };

  it('hides the parameter for algorithms that ignore it', () => {
    for (const value of ['hable', 'bt2390']) expect(settingApplies(parameter, [algorithm(value), parameter])).toBe(false);
    for (const value of ['reinhard', 'mobius', 'clip']) expect(settingApplies(parameter, [algorithm(value), parameter])).toBe(true);
  });

  it('hides the peak for bt2390 only', () => {
    expect(settingApplies(peak, [algorithm('bt2390'), peak])).toBe(false);
    expect(settingApplies(peak, [algorithm('hable'), peak])).toBe(true);
  });

  it('hides every setting of tone mapping while it is off, but its switch', () => {
    const enabled = (value) => ({ key: 'transcoder.tone_mapping.enabled', value, advanced: false });
    const crf = { key: 'transcoder.h264.crf', advanced: false };
    const all = (value) => [enabled(value), algorithm('reinhard'), parameter, peak, crf];
    expect(splitSettings(all('false'))).toEqual({ basic: [enabled('false'), crf], advanced: [] });
    expect(splitSettings(all('true')).advanced.map((s) => s.key)).toEqual([
      'transcoder.tone_mapping.algorithm',
      'transcoder.tone_mapping.parameter',
      'transcoder.tone_mapping.peak',
    ]);
  });

  it('keeps every other setting', () => {
    expect(settingApplies(basic, [algorithm('hable'), basic])).toBe(true);
    expect(splitSettings([algorithm('hable'), parameter]).advanced.map((s) => s.key)).toEqual([
      'transcoder.tone_mapping.algorithm',
    ]);
  });
});

describe('splitSettings', () => {
  it('keeps advanced settings apart, each group in the API order', () => {
    const other = { key: 'transcoder.tone_mapping.algorithm', advanced: true };
    const { basic: shown, advanced: hidden } = splitSettings([other, basic, advanced]);
    expect(shown.map((s) => s.key)).toEqual([basic.key]);
    expect(hidden.map((s) => s.key)).toEqual([other.key, advanced.key]);
  });
});
