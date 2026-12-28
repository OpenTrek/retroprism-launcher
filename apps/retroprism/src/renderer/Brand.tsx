import { useId, type ReactNode } from 'react';

/** The shapes of the RetroPrism banner, drawn as vectors: docs/images/retroprism.svg in that repository. */
const R = 'M0 0H61L74 13V45L60 58H56L78 86H50L28 56H22V86H0ZM22 18V39H49L52 36V21L49 18Z';
const SPECTRUM = [
  ['#ff6389', 'M1124 142L1400 13V47L1128 149Z'], ['#ff9964', 'M1128 149L1400 47V81L1132 156Z'], ['#ffda79', 'M1132 156L1400 81V115L1136 163Z'],
  ['#55f4db', 'M1136 163L1400 115V149L1140 170Z'], ['#48b6ff', 'M1140 170L1400 149V183L1144 177Z'], ['#9878ff', 'M1144 177L1400 183V217L1148 184Z'],
] as const;

function Drawing({ box, className, children }: { box: string; className: string; children?: (id: string) => ReactNode }) {
  const id = useId().replace(/\W/g, '');
  return <svg className={className} viewBox={box} aria-hidden="true">
    <defs>
      <linearGradient id={id + 'glass'} x1="0" x2=".9" y2="1"><stop stopColor="#4be4ff" /><stop offset=".47" stopColor="#123b79" /><stop offset=".89" stopColor="#111735" /><stop offset="1" stopColor="#4053bd" /></linearGradient>
      <linearGradient id={id + 'side'} x1=".2" x2=".55" y2="1"><stop stopColor="#dbfaff" /><stop offset=".45" stopColor="#5787e9" /><stop offset="1" stopColor="#28265b" /></linearGradient>
      <linearGradient id={id + 'beam'}><stop stopColor="#86dfff" stopOpacity="0" /><stop offset=".5" stopColor="#9af8ff" /><stop offset="1" stopColor="white" /></linearGradient>
      <linearGradient id={id + 'ice'} x2=".05" y2="1"><stop stopColor="#b6ffff" /><stop offset=".45" stopColor="#5df3f1" /><stop offset="1" stopColor="#33b9eb" /></linearGradient>
      <radialGradient id={id + 'light'}><stop stopColor="#fff" /><stop offset=".17" stopColor="#b4ffff" stopOpacity=".8" /><stop offset="1" stopColor="#4bcaff" stopOpacity="0" /></radialGradient>
    </defs>
    <path className="prism-side" fill={`url(#${id}side)`} stroke="#94cfff" strokeWidth="2" d="M1063 37L1114 57L1218 212L1178 238Z" />
    <path className="prism-glass" fill={`url(#${id}glass)`} stroke="#cefaff" strokeWidth="4" strokeLinejoin="round" d="M941 238L1063 37L1178 238Z" />
    <path className="prism-beam" fill={`url(#${id}beam)`} d="M800 136L1000 132V142L800 138Z" />
    <g className="prism-spectrum">{SPECTRUM.map(([colour, path]) => <path key={colour} fill={colour} d={path} />)}</g>
    <path className="prism-ray" d="M1000 137L1124 143" stroke="white" strokeWidth="5" />
    <circle className="prism-entry" cx="1001" cy="137" r="33" fill={`url(#${id}light)`} /><circle className="prism-exit" cx="1126" cy="145" r="30" fill={`url(#${id}light)`} />
    {children?.(id)}
  </svg>;
}

/** The prism and the name, for the top bar. */
export function Logo() {
  return <Drawing className="logo" box="860 20 1500 232">{id => <g fill="#effaff" transform="translate(1470 80) skewX(-11) scale(1.05 1.2)">
    <path fillRule="evenodd" d={R} /><path transform="translate(85)" d="M0 0H67V18H22V33H62V51H22V68H67V86H0Z" /><path transform="translate(160)" d="M0 0H74V20H48V86H26V20H0Z" />
    <path fillRule="evenodd" transform="translate(243)" d={R} /><path fillRule="evenodd" transform="translate(329)" d="M14 0H63L77 14V72L63 86H14L0 72V14ZM26 19L22 23V63L26 67H51L55 63V23L51 19Z" />
    <g transform="translate(422)" fill={`url(#${id}ice)`}><path fillRule="evenodd" d="M0 0H61L74 13V46L61 59H22V86H0ZM22 18V41H49L52 38V21L49 18Z" /><path fillRule="evenodd" transform="translate(84)" d={R} /><path d="M169 0H191V86H169Z" />
      <path transform="translate(203)" d="M13 0H71V18H25L22 21V30L25 33H60L73 46V73L60 86H1V68H48L51 65V54L48 51H13L0 38V13Z" /><path transform="translate(288)" d="M0 0H24L46 36L68 0H92V86H70V35L48 69H44L22 35V86H0Z" /></g>
  </g>}</Drawing>;
}

/** Light enters the prism, crosses it and opens into colour, for as long as there is something to wait for. */
export function Loader() { return <Drawing className="loader" box="790 0 620 262" />; }
