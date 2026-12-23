// Entirely synthetic. IDs, titles and text are invented.
const cues = [
  'Trailer teaser breakdown and the first shot', 'Trailer teaser breakdown and the camera', 'Trailer teaser breakdown, hero reveal', 'Trailer teaser breakdown, last shot',
  'Cricket stadium tickets and seating', 'Cricket stadium tickets and price', 'Cricket stadium tickets sold out', 'Cricket stadium tickets online',
].map((text, id) => ({id, startMs: id * 30000, text}))
const base = {sourceVersion: 'v1', language: 'en', durationMs: 240000, cues, chaptersKnown: false}

export const catalog = {
  revision: 'fixture',
  rights: {
    good: {status: 'active', sourceVersion: 'v1'},
    revoked: {status: 'revoked', sourceVersion: 'v1'},
    expired: {status: 'active', sourceVersion: 'v1', expires: '2020-01-01'},
  },
  episodes: {
    transcript1: {...base, videoId: 'transcript1', rightsRef: 'good'},
    original_01: {...base, videoId: 'original_01', rightsRef: 'good', chaptersKnown: true,
      originals: [{startMs: 0, title: 'Opening'}, {startMs: 118000, title: 'Stadium tickets'}]},
    brokenorig1: {...base, videoId: 'brokenorig1', rightsRef: 'good', originals: [{startMs: 9000, title: 'B'}, {startMs: 0, title: 'A'}]},
    revoked_001: {...base, videoId: 'revoked_001', rightsRef: 'revoked'},
    expired_001: {...base, videoId: 'expired_001', rightsRef: 'expired'},
    norights_01: {...base, videoId: 'norights_01', rightsRef: 'absent'},
    mismatched1: {...base, videoId: 'transcript1', rightsRef: 'good'},
    malformed_1: {...base, videoId: 'malformed_1', rightsRef: 'good', cues: [{id: 0, startMs: -5, text: 'x'}]},
  },
}
