const PATHS = {
  home: '<path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5V15h5v5.500"/>',
  remote: '<rect x="7" y="2.800" width="10" height="18.400" rx="3.600"/><circle cx="12" cy="8.200" r="2.200"/><path d="M12 13.600v.01M12 17.200v.01"/>',
  screen: '<rect x="2.800" y="4.800" width="18.400" height="12" rx="2.600"/><path d="M8.500 20h7"/>',
  gear: '<path d="M4 7.500h9M17.500 7.500H20M4 16.500h2.500M11 16.500h9"/><circle cx="15.200" cy="7.500" r="2.300"/><circle cx="8.800" cy="16.500" r="2.300"/>',
  send: '<path d="M12 19V5.500M6 11.200l6-6 6 6"/>',
  pin: '<path d="M9 3.800h6l-.8 6 3 3.400H6.800l3-3.400zM12 13.200V20.500"/>',
  play: '<path d="M5.500 5.200v13.600L14 12zM17 5.500v13M20.500 5.500v13"/>',
  back: '<path d="M9 6 4 11l5 5M4.500 11H15a5 5 0 0 1 0 10h-2.500"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  vol: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
  photo: '<rect x="3" y="4.500" width="18" height="15" rx="3"/><circle cx="8.500" cy="9.500" r="1.600"/><path d="M4 17.500l5-4.500 3.500 3 3.500-3.500 4.500 4"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.200V12l3.200 2"/>',
  calendar: '<rect x="3.800" y="5" width="16.400" height="15.200" rx="3"/><path d="M3.800 10h16.400M8.500 3v4M15.500 3v4"/>',
  news: '<path d="M4 5h13v13.500a1.500 1.500 0 0 0 3 0V9M4 5v13.500A1.500 1.500 0 0 0 5.500 20h13M7.500 9h6M7.500 12.500h6M7.500 16h3.500"/>',
  markets: '<path d="M4 17l5-5.500 3.500 3L20 6.500M15 6.500h5v5"/>',
  weather: '<path d="M7 18.500a4.200 4.200 0 0 1-.300-8.400 5.800 5.800 0 0 1 11.100 1A3.800 3.800 0 0 1 17.500 18.500z"/>',
  candles: '<path d="M8 10v10M16 10v10M5.500 20h13M8 7.500c1.200 0 1.700-1 0-3.500-1.700 2.500-1.200 3.500 0 3.500zM16 7.500c1.200 0 1.700-1 0-3.500-1.700 2.500-1.200 3.500 0 3.500z"/>',
  grip: '<path d="M5 8.500h14M5 12h14M5 15.500h14"/>', phone: '<rect x="7" y="2.800" width="10" height="18.400" rx="2.600"/><path d="M11 18.200h2"/>',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }} dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
);
