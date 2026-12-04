import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { serverUrl } from '../../servers/serverStore';
import { formatClock } from '../../utils/format';
import styles from './SeekBar.module.css';

const clamp = (v) => Math.max(0, Math.min(1, v));

/**
 * The address of the thumbnail shown nearest `seconds`, from the file's `previewThumbnails`.
 * The time is rounded to `intervalMs`, finer than which no other picture is found, so that
 * hovering asks each step once and the browser's cache answers the rest. Pictures drawn from
 * key frames sit at their own times, not on those steps: the server answers the nearest, and
 * the last one past the end.
 */
export function thumbnailUrl(thumbnails, seconds) {
  if (!thumbnails?.count || !thumbnails.intervalMs) return null;
  const step = Math.max(0, Math.round((seconds * 1000) / thumbnails.intervalMs));
  return serverUrl(`${thumbnails.url}/${step * thumbnails.intervalMs}`);
}

/**
 * The bar's pieces, as ratios of `duration`: one per chapter, from its start to the next
 * one's, and a first piece before the first chapter when it starts late. A single piece
 * spanning the bar when there are fewer than two chapters. `chapter` is null for a piece no
 * chapter covers.
 */
export function chapterSegments(chapters, duration) {
  const whole = [{ start: 0, end: 1, chapter: null }];
  if (!(duration > 0) || !chapters?.length) return whole;
  const sorted = chapters
    .filter((c) => c.startMs / 1000 < duration)
    .sort((a, b) => a.startMs - b.startMs);
  if (sorted.length < 2) return whole;
  const segments = [];
  sorted.forEach((chapter, i) => {
    const start = clamp(chapter.startMs / 1000 / duration);
    const end = i + 1 < sorted.length ? clamp(sorted[i + 1].startMs / 1000 / duration) : 1;
    if (end > start) segments.push({ start, end, chapter });
  });
  if (segments[0].start > 0) segments.unshift({ start: 0, end: segments[0].start, chapter: null });
  return segments;
}

/** How far `ratio` fills the segment: 0 before it, 1 past it. */
const fillOf = (segment, ratio) => clamp((ratio - segment.start) / (segment.end - segment.start));

/**
 * Progress bar: played / buffered ranges, a time tooltip under the pointer, with the
 * picture shown then when the file has `thumbnails`, drag to scrub (the video only seeks on
 * release), arrow keys for ±5 s. `onScrubChange` follows a drag: the ratio under the
 * pointer, then null once it ends. `chapters` cut the bar into pieces, as YouTube does: the
 * one under the pointer grows, and the tooltip names it.
 */
export default function SeekBar({ currentTime, duration, buffered, onSeek, onScrubChange, thumbnails, chapters }) {
  const { t } = useTranslation();
  const trackRef = useRef(null);
  const tooltipRef = useRef(null);
  const [hover, setHover] = useState(null); // ratio under the pointer
  const [scrub, setScrub] = useState(null); // ratio while dragging

  const ratioAt = (clientX) => {
    const rect = trackRef.current.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width);
  };

  const onPointerDown = (e) => {
    if (!duration) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = ratioAt(e.clientX);
    setScrub(r);
    onScrubChange?.(r);
  };
  const onPointerMove = (e) => {
    const r = ratioAt(e.clientX);
    setHover(r);
    if (scrub !== null) {
      setScrub(r);
      onScrubChange?.(r);
    }
  };
  const onPointerUp = (e) => {
    if (scrub === null) return;
    const r = ratioAt(e.clientX);
    setScrub(null);
    onScrubChange?.(null);
    onSeek(r * duration);
  };
  const onKeyDown = (e) => {
    const steps = { ArrowLeft: -5, ArrowRight: 5, PageDown: -60, PageUp: 60 };
    if (e.key in steps) {
      e.preventDefault();
      e.stopPropagation();
      onSeek(currentTime + steps[e.key]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      onSeek(e.key === 'Home' ? 0 : duration);
    }
  };

  const played = scrub ?? (duration ? currentTime / duration : 0);
  const bufferedRatio = duration ? clamp(buffered / duration) : 0;
  const tipRatio = scrub ?? hover;
  const showTip = tipRatio !== null && duration > 0;
  const preview = showTip ? thumbnailUrl(thumbnails, tipRatio * duration) : null;
  const segments = useMemo(() => chapterSegments(chapters, duration), [chapters, duration]);
  const chaptered = segments.length > 1;
  const tipSegment = showTip && chaptered ? segments.find((s) => tipRatio < s.end) ?? segments.at(-1) : null;
  const tipChapter = tipSegment?.chapter;
  const chapterLabel = tipChapter ? tipChapter.title || t('Chapter {{number}}', { number: tipChapter.index }) : null;

  // The tooltip follows the pointer, held inside the bar by its own width, which a chapter's
  // name makes vary.
  useLayoutEffect(() => {
    const tip = tooltipRef.current;
    const track = trackRef.current;
    if (!tip || !track || tipRatio === null) return;
    const width = track.clientWidth;
    const half = Math.min(tip.offsetWidth / 2, width / 2);
    tip.style.left = `${Math.max(half, Math.min(width - half, tipRatio * width))}px`;
  });

  return (
    <div
      ref={trackRef}
      className={styles.seek}
      data-scrubbing={scrub !== null || undefined}
      role="slider"
      tabIndex={0}
      aria-label={t('Seek')}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      aria-valuetext={t('{{current}} of {{total}}', {
        current: formatClock(currentTime),
        total: formatClock(duration),
      })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        setScrub(null);
        onScrubChange?.(null);
      }}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
    >
      <div className={styles.rail}>
        {segments.map((segment) => (
          <div
            key={segment.start}
            className={styles.segment}
            data-active={(segment === tipSegment) || undefined}
            style={{ left: `${segment.start * 100}%`, width: `${(segment.end - segment.start) * 100}%` }}
          >
            <div className={styles.buffered} style={{ transform: `scaleX(${fillOf(segment, bufferedRatio)})` }} />
            {hover !== null && scrub === null && (
              <div className={styles.hoverFill} style={{ transform: `scaleX(${fillOf(segment, hover)})` }} />
            )}
            <div className={styles.played} style={{ transform: `scaleX(${fillOf(segment, played)})` }} />
          </div>
        ))}
      </div>
      <div className={styles.thumb} style={{ left: `${played * 100}%` }} />
      {showTip && (
        <div ref={tooltipRef} className={styles.tooltip} data-preview={preview ? true : undefined}>
          {preview && <img className={styles.preview} src={preview} alt="" />}
          <div className={styles.label}>
            <span className={styles.clock}>{formatClock(tipRatio * duration)}</span>
            {chapterLabel && <span className={styles.chapter}>{chapterLabel}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
