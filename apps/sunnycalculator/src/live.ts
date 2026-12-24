/** Small drawings on the home cards. Each is drawn once more when its card comes into view. */
export const LIVE: Record<string, { box: string; stretch?: boolean; svg: string }> = {
  loan: {
    box: '0 0 320 64', stretch: true,
    svg: '<path class="live-fill" d="M0 6C110 10 230 30 320 62V64H0Z"/><path class="live-line" pathLength="1" d="M0 6C110 10 230 30 320 62"/>',
  },
  percentage: {
    box: '0 0 64 64',
    svg: '<circle class="live-rest" cx="32" cy="32" r="25"/><path class="live-line live-ring" pathLength="1" d="M32 7A25 25 0 1 1 7 32"/>',
  },
  graphing: {
    box: '0 0 120 64',
    svg: '<path class="live-axis" d="M0 34H120M60 0V64"/><path class="live-line" pathLength="1" d="M3 50C20 -14 38 -14 57 34S98 82 117 12"/>',
  },
  bmi: {
    box: '0 0 120 64',
    svg: '<path class="live-rest" d="M8 32H112"/><circle class="live-dot" cx="50" cy="32" r="10"/>',
  },
};
