/**
 * What Klapz's sender and its Cast receiver (`receiver.html`) say to each other beside the
 * standard media messages, as JSON on their own namespace:
 *
 * - sender → receiver `{ type: 'GET_CAPABILITIES' }`;
 * - receiver → sender `{ type: 'CAPABILITIES', capabilities }`, also sent unasked to each sender
 *   that connects. `capabilities` is
 *   `{ video, videoUhd, hdr, hdrUhd, dolbyVision, dolbyVisionUhd, audio }`: the video codecs the
 *   device decodes up to 1080p and up to 2160p; by transfer (`pq`, `hlg`), those whose HDR the TV
 *   displays at each size; the Dolby Vision profiles it decodes at each size (`5`, `8`); and its
 *   audio codecs. Codecs as `MediaStream.codec` names them.
 */
export const CAST_NAMESPACE = 'urn:x-cast:io.klapz.cast';
