import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { useMediaState } from './useMediaState';

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

/** A video element as far as the hook reads it: jsdom plays nothing. */
function fakeVideo() {
  const video = new EventTarget();
  Object.assign(video, {
    duration: 120,
    currentTime: 0,
    paused: true,
    ended: false,
    volume: 1,
    muted: false,
    playbackRate: 1,
    buffered: { length: 0 },
    plays: 0,
    play() {
      this.plays += 1;
      this.paused = false;
      this.ended = false;
      this.dispatchEvent(new Event('play'));
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
    },
  });
  return video;
}

let root;
let container;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function mount(video) {
  const result = {};
  function Probe() {
    const ref = useRef(video);
    Object.assign(result, useMediaState(ref));
    return null;
  }
  container = document.createElement('div');
  root = createRoot(container);
  act(() => root.render(<Probe />));
  return result;
}

describe('useMediaState', () => {
  it('plays again from where a seek sends a video that had ended', async () => {
    const video = fakeVideo();
    const media = mount(video);
    act(() => {
      video.currentTime = 120;
      video.ended = true;
      video.dispatchEvent(new Event('ended'));
    });
    expect(media.ended).toBe(true);

    await act(async () => media.seek(30));
    expect(video.currentTime).toBe(30);
    expect(video.plays).toBe(1);
    expect(media.ended).toBe(false);
  });

  it('seeks within what is seekable when the duration is not a number', async () => {
    const video = fakeVideo();
    video.duration = Number.POSITIVE_INFINITY;
    video.seekable = { length: 1, end: () => 150 };
    const media = mount(video);
    await act(async () => media.seek(400));
    expect(video.currentTime).toBeCloseTo(149.9);
  });

  it('leaves a paused video paused where it is sent', async () => {
    const video = fakeVideo();
    const media = mount(video);
    await act(async () => media.seek(30));
    expect(video.currentTime).toBe(30);
    expect(video.plays).toBe(0);
  });

  it('plays a paused video from where a seek asking to play sends it', async () => {
    const video = fakeVideo();
    const media = mount(video);
    await act(async () => media.seek(30, { play: true }));
    expect(video.currentTime).toBe(30);
    expect(video.plays).toBe(1);
  });
});
