type P = { size?: number };
const base = (size = 24) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IconTree = ({ size }: P) => <svg {...base(size)}><path d="M12 22v-8M12 14c-4 0-7-2.5-7-6a7 7 0 0 1 14 0c0 3.5-3 6-7 6z" /></svg>;
export const IconPhoto = ({ size }: P) => <svg {...base(size)}><rect x="3" y="5" width="18" height="15" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M21 17l-5-5-8 8" /></svg>;
export const IconAward = ({ size }: P) => <svg {...base(size)}><circle cx="12" cy="9" r="5" /><path d="M9 13.5L7.5 21l4.5-2.5 4.5 2.5-1.5-7.5" /></svg>;
export const IconChat = ({ size }: P) => <svg {...base(size)}><path d="M4 5h16v11H9l-5 4z" /></svg>;
export const IconPin = ({ size }: P) => <svg {...base(size)}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
export const IconShare = ({ size }: P) => <svg {...base(size)}><path d="M12 3v13M7 8l5-5 5 5M5 14v5h14v-5" /></svg>;
export const IconChevron = ({ size }: P) => <svg {...base(size)}><path d="M9 6l6 6-6 6" /></svg>;
export const IconSend = ({ size }: P) => <svg {...base(size)}><path d="M4 12l16-8-6 16-2-7z" /></svg>;
export const IconCamera = ({ size }: P) => <svg {...base(size)}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
export const IconCheck = ({ size }: P) => <svg {...base(size)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
export const IconHeart = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z" /></svg>
);
export const IconDrop = ({ size }: P) => <svg {...base(size)}><path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z" /><path d="M9 15a3 3 0 0 0 3 3" /></svg>;
export const IconUser = ({ size }: P) => <svg {...base(size)}><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.8-4 3.6-6 7.5-6s6.700 2 7.500 6" /></svg>;
export const IconEye = ({ size }: P) => <svg {...base(size)}><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></svg>;
export const IconBox = ({ size }: P) => <svg {...base(size)}><path d="M3 7.500L12 3l9 4.500v9L12 21l-9-4.500z" /><path d="M3 7.500l9 4.500 9-4.500M12 12v9" /></svg>;
