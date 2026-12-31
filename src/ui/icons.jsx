const paths = {
  play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />,
  back: <path d="M17 5v14L8 12zM6 5v14" />,
  next: <path d="M7 5v14l9-7zM18 5v14" />,
  restart: <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4h4" />,
  ccw: <path d="M5 11a7.5 7.5 0 1 1 1.6 6M5 5v6h6" />,
  cw: <path d="M19 11a7.5 7.5 0 1 0-1.6 6M19 5v6h-6" />,
  undo: <path d="M9 6 4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-3" />,
  redo: <path d="m15 6 4.5 4.5L15 15M19 10.5h-9a5 5 0 0 0 0 10h3" />,
  shuffle: <path d="M3.5 7H7c5 0 5 10 10 10h3.5M3.5 17H7c1.8 0 3-1.3 4-3M14 9c.8-1.200 1.700-2 3-2h3.500M18 4.500 20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  left: <path d="m14.500 5-7 7 7 7" />,
  right: <path d="m9.500 5 7 7-7 7" />,
  view: <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z" />,
  keys: <path d="M3.500 7h17v10h-17zM7 10.500h.01M10.300 10.500h.01M13.600 10.500h.01M17 10.500h.01M8 14h8" />,
  letters: <path d="m4 18 5-12 5 12M5.700 14h6.600M20 11.500v6.500M20 15a2.600 2.600 0 1 1-5.200 0 2.600 2.600 0 0 1 5.200 0z" />,
  burst: <path d="M12 8.500 15.500 11l-1.300 4.200H9.800L8.500 11zM12 5V2.500M18.500 10l2.500-.8M16 17.500l1.500 2.200M8 17.500l-1.500 2.200M5.500 10 3 9.200" />,
  hand: <path d="M8 12V6.500a1.500 1.500 0 0 1 3 0V11m0-5.500V5a1.500 1.500 0 0 1 3 0v6m0-4a1.500 1.500 0 0 1 3 0v7a6 6 0 0 1-6 6c-3 0-4-1.500-5.500-4L4.300 13.500a1.500 1.500 0 0 1 2.500-1.600L8 13.500" />,
};
export default function Icon({ name, size = 20 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export function Logo() {
  return (
    <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinejoin="round">
      <path d="M32 5 57.700 23.700 47.900 53.800H16.100L6.300 23.700z" />
      <path d="M32 19.500 43.900 28.100 39.300 42.100H24.700L20.100 28.100z" fill="var(--accent)" />
      <path d="M32 5v14.500M57.700 23.700l-13.800 4.400M47.900 53.800l-8.600-11.700M16.100 53.800l8.600-11.700M6.300 23.700l13.800 4.400" />
    </svg>
  );
}
