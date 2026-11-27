import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { invalidText, settingText } from './settingText';

const t = i18n.t.bind(i18n);

describe('settingText', () => {
  it('names each tone-mapping setting and states its recommended value from the API', () => {
    expect(settingText(t, { key: 'transcoder.tone_mapping.enabled' }).title).toBe('HDR tone mapping');
    expect(settingText(t, { key: 'transcoder.tone_mapping.enabled' }).description).toMatch(/on by default/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.algorithm', defaultValue: 'bt2390' }).title).toBe(
      'Tone mapping algorithm',
    );
    expect(settingText(t, { key: 'transcoder.tone_mapping.algorithm', defaultValue: 'bt2390' }).description).toMatch(
      /bt2390 recommended/i,
    );
    expect(settingText(t, { key: 'transcoder.tone_mapping.algorithm', defaultValue: 'hable' }).description).toMatch(
      /hable recommended/i,
    );

    expect(settingText(t, { key: 'transcoder.tone_mapping.range' }).title).toBe('Tone mapping range');
    expect(settingText(t, { key: 'transcoder.tone_mapping.range' }).description).toMatch(/auto/i);

    expect(settingText(t, { key: 'transcoder.tone_mapping.desaturation' }).title).toBe('Tone mapping desaturation');
    expect(settingText(t, { key: 'transcoder.tone_mapping.desaturation' }).description).toMatch(/0/);

    expect(settingText(t, { key: 'transcoder.tone_mapping.peak', defaultValue: '0' }).title).toBe('Tone mapping peak');
    expect(settingText(t, { key: 'transcoder.tone_mapping.peak', defaultValue: '0' }).description).toMatch(/0 \(recommended\)/);
    expect(settingText(t, { key: 'transcoder.tone_mapping.peak', defaultValue: '0' }).description).toMatch(/100 cd\/m/);

    expect(settingText(t, { key: 'transcoder.tone_mapping.parameter' }).title).toBe('Tone mapping parameter');
    expect(settingText(t, { key: 'transcoder.tone_mapping.parameter' }).description).toMatch(/empty|leave/i);
  });

  it('explains a refused DECIMAL in range terms', () => {
    expect(invalidText(t, { kind: 'DECIMAL' })).toMatch(/number|decimal|value/i);
  });
});
