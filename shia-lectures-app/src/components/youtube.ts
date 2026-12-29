export type VideoEvent =
  | { type: 'time'; position: number; duration: number }
  | { type: 'playing' }
  | { type: 'ended' }
  | { type: 'error'; code: number };

export type VideoProps = { id: string; start: number; onEvent: (e: VideoEvent) => void };

export const youtubeUrl = (id: string, start = 0) =>
  `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${Math.floor(start)}s` : ''}`;

export function videoProblem(code: number): string {
  if (code === 100) return 'This video has been removed from YouTube.';
  // YouTube gives private and removed videos the same codes as ones that may not be embedded.
  if (code === 101 || code === 150) return 'This video is private, has been removed, or only plays on YouTube itself.';
  if (code === -1) return 'YouTube could not be reached. Check your connection.';
  return 'YouTube could not play this video here.';
}
