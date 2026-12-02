import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { decimalValue, invalidText, recommendedLabel, settingText } from './settingText';

const t = i18n.t.bind(i18n);

const peak = { kind: 'DECIMAL', optional: false, decimalMinimum: 0, decimalMaximum: 100, value: '0' };
const parameter = { kind: 'DECIMAL', optional: true, decimalMinimum: 0, decimalMaximum: 100, value: '' };

describe('settingText', () => {
  it('names each tone-mapping setting without hardcoding recommended values', () => {
    expect(settingText(t, { key: 'transcoder.tone_mapping.enabled' }).title).toBe('HDR tone mapping');
    expect(settingText(t, { key: 'transcoder.tone_mapping.enabled' }).description).not.toMatch(/recommended|by default/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.algorithm' }).title).toBe('Tone mapping algorithm');
    expect(settingText(t, { key: 'transcoder.tone_mapping.algorithm' }).description).not.toMatch(
      /bt2390|hable|recommended/i,
    );

    expect(settingText(t, { key: 'transcoder.tone_mapping.range' }).title).toBe('Tone mapping range');
    expect(settingText(t, { key: 'transcoder.tone_mapping.range' }).description).toMatch(/auto/i);
    expect(settingText(t, { key: 'transcoder.tone_mapping.range' }).description).not.toMatch(/recommended/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.desaturation' }).title).toBe('Tone mapping desaturation');
    expect(settingText(t, { key: 'transcoder.tone_mapping.desaturation' }).description).toMatch(/0 turns it off/i);
    expect(settingText(t, { key: 'transcoder.tone_mapping.desaturation' }).description).not.toMatch(/recommended/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.peak' }).title).toBe('Tone mapping peak');
    expect(settingText(t, { key: 'transcoder.tone_mapping.peak' }).description).toMatch(/100 cd\/m/);
    expect(settingText(t, { key: 'transcoder.tone_mapping.peak' }).description).toMatch(/0 uses the peak/i);
    expect(settingText(t, { key: 'transcoder.tone_mapping.peak' }).description).not.toMatch(/recommended/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.parameter' }).title).toBe('Tone mapping parameter');
    expect(settingText(t, { key: 'transcoder.tone_mapping.parameter' }).description).toMatch(/Automatic/);
    expect(settingText(t, { key: 'transcoder.tone_mapping.parameter' }).description).not.toMatch(/recommended/i);
  });

  it('explains a refused DECIMAL in range terms', () => {
    expect(invalidText(t, { kind: 'DECIMAL' })).toMatch(/number|decimal|value/i);
  });
});

describe('recommendedLabel', () => {
  it('formats defaultValue from the API for each kind', () => {
    expect(recommendedLabel(t, { kind: 'BOOLEAN', defaultValue: 'true' })).toBe('On');
    expect(recommendedLabel(t, { kind: 'BOOLEAN', defaultValue: 'false' })).toBe('Off');
    expect(recommendedLabel(t, { kind: 'CHOICE', defaultValue: 'hable' })).toBe('hable');
    expect(recommendedLabel(t, { kind: 'DECIMAL', defaultValue: '0' })).toBe('0');
    expect(recommendedLabel(t, { kind: 'DECIMAL', defaultValue: '' })).toBe('empty');
    expect(recommendedLabel(t, { key: 'transcoder.tone_mapping.parameter', kind: 'DECIMAL', defaultValue: '' })).toBe(
      'Automatic',
    );
  });
});

describe('decimalValue', () => {
  it('reads a number within bounds in canonical form', () => {
    expect(decimalValue(peak, ' 0.50 ')).toBe('0.5');
    expect(decimalValue(peak, '00.3')).toBe('0.3');
    expect(decimalValue(peak, '1.0')).toBe('1');
    expect(decimalValue(peak, '0')).toBe('0');
    expect(decimalValue(peak, '100')).toBe('100');
  });

  it('takes empty for none only when the setting is optional', () => {
    expect(decimalValue(parameter, '  ')).toBe('');
    expect(decimalValue(peak, '')).toBeUndefined();
  });

  it('refuses what is not a finite number within bounds', () => {
    for (const text of ['101', '-1', 'abc', '1e1', '.']) expect(decimalValue(peak, text)).toBeUndefined();
  });
});
