/**
 * Intros, credits and advertisements a player skips, as `startStream` returns them
 * (`stream.markers`): the same whether the file plays as it is or through a DASH or HLS
 * manifest, which announces them too.
 */

/** The kinds a player offers to skip; a bookmark is a place to go back to, not to skip. */
const SKIPPABLE = new Set(['INTRO', 'CREDITS', 'COMMERCIAL']);

/** The button is not offered in the last second of a marker, where skipping gains nothing. */
const TAIL_SECONDS = 1;

/** The markers a player can skip, as spans in seconds, in the order they come. */
export function skippableSpans(markers) {
  return (markers ?? [])
    .filter((marker) => SKIPPABLE.has(marker.kind) && marker.endMs != null && marker.endMs > marker.startMs)
    .map((marker) => ({
      id: marker.id,
      kind: marker.kind,
      start: marker.startMs / 1000,
      end: marker.endMs / 1000,
      final: !!marker.final,
    }))
    .sort((a, b) => a.start - b.start);
}

/** The span playing at `time`, if any, while skipping it still gains something. */
export function spanAt(spans, time) {
  return spans.find((span) => time >= span.start && time < span.end - TAIL_SECONDS) ?? null;
}
