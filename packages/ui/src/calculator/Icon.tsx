// 24x24 stroke icons drawn for this project
const PATHS: Record<string, string> = {
  copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
  share: 'M12 15V4M8 7.500 12 3.500l4 4M5 12v8h14v-8',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9h.01',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  csv: 'M12 4v11M8 11.500l4 4 4-4M5 20h14',
  float: 'M4 5h16v14H4zM12 12h6v5h-6z',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  reset: 'M5 5v5h5M5.500 10A7.500 7.500 0 1 1 5 14.500',
};
export const Icon = ({ name }: { name: string }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
