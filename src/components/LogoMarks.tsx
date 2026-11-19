import React, { useId } from 'react';

export type LogoVariant = '1' | '2' | '3' | '4';

export interface LogoConcept {
  id: '1' | '2' | '3' | '4';
  name: string;
  subtitle: string;
  svgPath: string;
  palette: string[];
}

export const LOGO_CONCEPTS: LogoConcept[] = [
  {
    id: '1',
    name: 'Küp Kilit 3D',
    subtitle: 'İzometrik kobalt & kehribar 3D kilit küpler',
    svgPath: '/logos/logo-1.svg',
    palette: ['#DCE2EC', '#326CE5', '#E39D1E', '#FFFDF8'],
  },
  {
    id: '2',
    name: 'Mücevher Karo 3D',
    subtitle: 'Play Store tarzı 4 açılı pahlı 3D blok kümesi',
    svgPath: '/logos/logo-2.svg',
    palette: ['#0F172A', '#E11D48', '#10B981', '#3B82F6', '#FBBF24'],
  },
  {
    id: '3',
    name: 'İzometrik Kule 3D',
    subtitle: '30° mimari basamaklı kule & ortografik gölge',
    svgPath: '/logos/logo-3.svg',
    palette: ['#1E2733', '#F4EFE6', '#E05A47', '#147D8B'],
  },
  {
    id: '4',
    name: 'Ahşap & Altın 3D',
    subtitle: 'Oyma akçaağaç, ceviz & fırçalanmış altın 3D',
    svgPath: '/logos/logo-4.svg',
    palette: ['#251A13', '#E4B47A', '#9A5F34', '#FCD34D'],
  },
];

export interface GridDashLogoProps {
  variant?: '1' | '2' | '3' | '4';
  className?: string;
}

/**
 * Renders the selected handcrafted 3D studio Grid Dash brand icon inline.
 * Uses instance-scoped SVG defs IDs via React useId() so multiple variants
 * can be rendered simultaneously without <defs> or <clipPath> ID collisions.
 */
export function GridDashLogo({
  variant = '3',
  className = 'w-9 h-9',
}: GridDashLogoProps): React.ReactElement {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  if (variant === '2') {
    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        className={className}
        role="img"
        aria-label="Grid Dash — Mücevher Karo 3D"
      >
        <defs>
          <linearGradient id={`${uid}-frame`} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E2942" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <linearGradient id={`${uid}-tray`} x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#090F1D" />
            <stop offset="100%" stopColor="#111A2E" />
          </linearGradient>
          <clipPath id={`${uid}-c1`}><rect x="20" y="20" width="42" height="42" rx="7" /></clipPath>
          <clipPath id={`${uid}-c2`}><rect x="66" y="20" width="42" height="42" rx="7" /></clipPath>
          <clipPath id={`${uid}-c3`}><rect x="20" y="66" width="42" height="42" rx="7" /></clipPath>
          <clipPath id={`${uid}-c4`}><rect x="66" y="66" width="42" height="42" rx="7" /></clipPath>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill={`url(#${uid}-frame)`} stroke="#334155" strokeWidth="1.5" />
        <rect x="14" y="14" width="100" height="100" rx="18" fill={`url(#${uid}-tray)`} stroke="#24314A" strokeWidth="1.2" />
        <rect x="21" y="23" width="42" height="42" rx="7" fill="#020617" fillOpacity="0.72" />
        <rect x="67" y="23" width="42" height="42" rx="7" fill="#020617" fillOpacity="0.72" />
        <rect x="21" y="69" width="42" height="42" rx="7" fill="#020617" fillOpacity="0.72" />
        <rect x="67" y="69" width="42" height="42" rx="7" fill="#020617" fillOpacity="0.72" />

        <g clipPath={`url(#${uid}-c1)`}>
          <rect x="20" y="20" width="42" height="42" fill="#E11D48" />
          <polygon points="20,20 62,20 56,26 26,26" fill="#FDA4AF" />
          <polygon points="20,20 26,26 26,56 20,62" fill="#FB7185" />
          <polygon points="62,20 62,62 56,56 56,26" fill="#BE123C" />
          <polygon points="20,62 26,56 56,56 62,62" fill="#881337" />
          <rect x="26" y="26" width="30" height="30" rx="3" fill="#F43F5E" />
          <polyline points="27,54 27,27 54,27" stroke="#FFE4E6" strokeWidth="1" strokeOpacity="0.65" />
        </g>

        <g clipPath={`url(#${uid}-c2)`}>
          <rect x="66" y="20" width="42" height="42" fill="#F59E0B" />
          <polygon points="66,20 108,20 102,26 72,26" fill="#FEF08A" />
          <polygon points="66,20 72,26 72,56 66,62" fill="#FDE047" />
          <polygon points="108,20 108,62 102,56 102,26" fill="#D97706" />
          <polygon points="66,62 72,56 102,56 108,62" fill="#92400E" />
          <rect x="72" y="26" width="30" height="30" rx="3" fill="#FBBF24" />
          <polyline points="73,54 73,27 100,27" stroke="#FEF9C3" strokeWidth="1" strokeOpacity="0.75" />
        </g>

        <g clipPath={`url(#${uid}-c3)`}>
          <rect x="20" y="66" width="42" height="42" fill="#2563EB" />
          <polygon points="20,66 62,66 56,72 26,72" fill="#93C5FD" />
          <polygon points="20,66 26,72 26,102 20,108" fill="#60A5FA" />
          <polygon points="62,66 62,108 56,102 56,72" fill="#1D4ED8" />
          <polygon points="20,108 26,102 56,102 62,108" fill="#1E3A8A" />
          <rect x="26" y="72" width="30" height="30" rx="3" fill="#3B82F6" />
          <polyline points="27,100 27,73 54,73" stroke="#DBEAFE" strokeWidth="1" strokeOpacity="0.65" />
        </g>

        <g clipPath={`url(#${uid}-c4)`}>
          <rect x="66" y="66" width="42" height="42" fill="#059669" />
          <polygon points="66,66 108,66 102,72 72,72" fill="#A7F3D0" />
          <polygon points="66,66 72,72 72,102 66,108" fill="#34D399" />
          <polygon points="108,66 108,108 102,102 102,72" fill="#047857" />
          <polygon points="66,108 72,102 102,102 108,108" fill="#064E3B" />
          <rect x="72" y="72" width="30" height="30" rx="3" fill="#10B981" />
          <polyline points="73,100 73,73 100,73" stroke="#D1FAE5" strokeWidth="1" strokeOpacity="0.65" />
        </g>
      </svg>
    );
  }

  if (variant === '3') {
    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        className={className}
        role="img"
        aria-label="Grid Dash — İzometrik Kule 3D"
      >
        <defs>
          <linearGradient id={`${uid}-bg`} x1="10" y1="8" x2="118" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E2733" />
            <stop offset="100%" stopColor="#111720" />
          </linearGradient>
          <linearGradient id={`${uid}-rim`} x1="10" y1="10" x2="118" y2="118" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-rim)`} strokeWidth="1.5" />
        <polygon points="30,87.6 64,107.2 74,111 108,92.6 98,87.6 64,68" fill="#060A0F" fillOpacity="0.48" />
        <polygon points="64,21.0 81,30.8 64,40.6 47,30.8" fill="#FAF7F0" />
        <polygon points="47,30.8 64,40.6 64,87.6 47,77.8" fill="#EAE2D3" />
        <polygon points="81,30.8 81,77.8 64,87.6 64,40.6" fill="#C7BDA9" />
        <polyline points="47,30.8 64,40.6 81,30.8" stroke="#FFFFFF" strokeWidth="0.9" strokeOpacity="0.9" />
        <polygon points="81,45.5 98,55.3 81,65.1 64,55.3" fill="#22A3B4" />
        <polygon points="81,45.5 90,50.7 73,60.5 64,55.3" fill="#0B4F58" fillOpacity="0.52" />
        <polygon points="64,55.3 81,65.1 81,97.4 64,87.6" fill="#147D8B" />
        <polygon points="98,55.3 98,87.6 81,97.4 81,65.1" fill="#0B545E" />
        <polyline points="64,55.3 81,65.1 98,55.3" stroke="#67E8F9" strokeWidth="0.8" strokeOpacity="0.45" />
        <polygon points="47,51.3 64,61.1 47,70.9 30,61.1" fill="#F27866" />
        <polygon points="30,61.1 47,70.9 47,97.4 30,87.6" fill="#E05A47" />
        <polygon points="64,61.1 64,72.9 47,82.7 47,70.9" fill="#9E3122" />
        <polygon points="64,72.9 81,82.7 64,92.5 47,82.7" fill="#EA6A57" />
        <polygon points="64,72.9 72,77.5 55,87.3 47,82.7" fill="#8C281A" fillOpacity="0.45" />
        <polygon points="47,82.7 64,92.5 64,107.2 47,97.4" fill="#D4503D" />
        <polygon points="81,82.7 81,97.4 64,107.2 64,92.5" fill="#9E3122" />
        <polyline points="30,61.1 47,70.9 64,61.1" stroke="#FDBAAD" strokeWidth="0.9" strokeOpacity="0.8" />
        <polyline points="47,82.7 64,92.5 81,82.7" stroke="#FDBAAD" strokeWidth="0.9" strokeOpacity="0.7" />
      </svg>
    );
  }

  if (variant === '4') {
    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        className={className}
        role="img"
        aria-label="Grid Dash — Ahşap ve Altın 3D"
      >
        <defs>
          <linearGradient id={`${uid}-board`} x1="10" y1="8" x2="118" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#332217" />
            <stop offset="100%" stopColor="#19100A" />
          </linearGradient>
          <linearGradient id={`${uid}-well`} x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1A110B" />
            <stop offset="100%" stopColor="#241810" />
          </linearGradient>
          <linearGradient id={`${uid}-maple`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ECC28C" />
            <stop offset="100%" stopColor="#C88B4B" />
          </linearGradient>
          <linearGradient id={`${uid}-walnut`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#B07346" />
            <stop offset="100%" stopColor="#7F4A26" />
          </linearGradient>
          <linearGradient id={`${uid}-gold`} x1="65" y1="18" x2="103" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="35%" stopColor="#FCD34D" />
            <stop offset="75%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`${uid}-gold-wall`} x1="65" y1="52" x2="103" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="50%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill={`url(#${uid}-board)`} stroke="#543927" strokeWidth="1.5" />
        <rect x="14" y="14" width="100" height="100" rx="18" fill={`url(#${uid}-well)`} stroke="#3D291C" strokeWidth="1.2" />
        <rect x="23" y="25" width="38" height="42" rx="8" fill="#0B0603" fillOpacity="0.72" />
        <rect x="23" y="67" width="38" height="42" rx="8" fill="#0B0603" fillOpacity="0.75" />
        <rect x="67" y="67" width="38" height="42" rx="8" fill="#0B0603" fillOpacity="0.75" />
        <rect x="67" y="24" width="38" height="43" rx="8" fill="#0B0603" fillOpacity="0.82" />
        <rect x="22" y="26" width="38" height="36" rx="7" fill="#7D4920" />
        <rect x="22" y="20" width="38" height="36" rx="7" fill={`url(#${uid}-maple)`} />
        <path d="M 27 29 Q 40 27 54 31" stroke="#8C5324" strokeWidth="1.2" strokeOpacity="0.22" strokeLinecap="round" />
        <path d="M 27 42 Q 42 44 55 40" stroke="#8C5324" strokeWidth="1.2" strokeOpacity="0.2" strokeLinecap="round" />
        <polyline points="24,52 24,22 57,22" stroke="#FBE5C4" strokeWidth="1.1" strokeOpacity="0.65" />
        <rect x="22" y="68" width="38" height="36" rx="7" fill="#492710" />
        <rect x="22" y="62" width="38" height="36" rx="7" fill={`url(#${uid}-walnut)`} />
        <path d="M 27 72 Q 39 75 54 70" stroke="#3B1D0A" strokeWidth="1.2" strokeOpacity="0.25" strokeLinecap="round" />
        <path d="M 28 85 Q 43 82 55 87" stroke="#3B1D0A" strokeWidth="1.2" strokeOpacity="0.22" strokeLinecap="round" />
        <polyline points="24,94 24,64 57,64" stroke="#E0B187" strokeWidth="1.1" strokeOpacity="0.45" />
        <rect x="66" y="68" width="38" height="36" rx="7" fill="#7D4920" />
        <rect x="66" y="62" width="38" height="36" rx="7" fill={`url(#${uid}-maple)`} />
        <path d="M 71 71 Q 84 74 98 69" stroke="#8C5324" strokeWidth="1.2" strokeOpacity="0.22" strokeLinecap="round" />
        <path d="M 72 86 Q 86 83 99 87" stroke="#8C5324" strokeWidth="1.2" strokeOpacity="0.2" strokeLinecap="round" />
        <polyline points="68,94 68,64 101,64" stroke="#FBE5C4" strokeWidth="1.1" strokeOpacity="0.65" />
        <rect x="66" y="25" width="38" height="37" rx="7" fill={`url(#${uid}-gold-wall)`} />
        <rect x="66" y="18" width="38" height="36" rx="7" fill={`url(#${uid}-gold)`} />
        <rect x="70" y="21" width="30" height="30" rx="4.5" stroke="#B45309" strokeWidth="0.9" strokeOpacity="0.35" />
        <polyline points="68,50 68,20 101,20" stroke="#FFFBEB" strokeWidth="1.3" strokeOpacity="0.85" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      role="img"
      aria-label="Grid Dash — Küp Kilit 3D"
    >
      <defs>
        <linearGradient id={`${uid}-base`} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ECEFF4" />
          <stop offset="55%" stopColor="#DCE2EC" />
          <stop offset="100%" stopColor="#C6CFDE" />
        </linearGradient>
        <linearGradient id={`${uid}-base-rim`} x1="10" y1="10" x2="118" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="28" fill={`url(#${uid}-base)`} stroke={`url(#${uid}-base-rim)`} strokeWidth="1.5" />
      <polygon
        points="29,92 43,100 64,90 88,104 112,92 106,80 64,76 28,84"
        fill="#1E293B"
        fillOpacity="0.2"
      />
      <polygon
        points="25,87 38,94 64,84 93,97 109,88 92,76 64,74 36,78"
        fill="#0F172A"
        fillOpacity="0.14"
      />
      <polygon points="50,35 64,43 50,51 36,43" fill="#6098FF" />
      <polygon points="36,60 50,68 36,76 22,68" fill="#5B95FF" />
      <polygon points="36,43 50,51 50,68 36,60" fill="#326CE5" />
      <polygon points="22,68 36,76 36,93 22,85" fill="#2E67DF" />
      <polygon points="64,43 64,77 36,93 36,76 50,68 50,51" fill="#1D439E" />
      <polyline points="36,43 50,51 64,43" stroke="#9EC2FF" strokeWidth="0.9" strokeOpacity="0.85" />
      <polyline points="22,68 36,76 50,68" stroke="#9EC2FF" strokeWidth="0.9" strokeOpacity="0.75" />
      <polygon points="78,35 92,43 78,51 64,43" fill="#FFD15C" />
      <polygon points="92,60 106,68 92,76 78,68" fill="#FFC947" />
      <polygon points="64,43 78,51 78,68 92,76 92,93 64,77" fill="#E39D1E" />
      <polygon points="92,43 92,60 78,68 78,51" fill="#A6690B" />
      <polygon points="106,68 106,85 92,93 92,76" fill="#9E6309" />
      <polyline points="64,43 78,51 92,43" stroke="#FFEAAD" strokeWidth="0.9" strokeOpacity="0.9" />
      <polyline points="78,68 92,76 106,68" stroke="#FFEAAD" strokeWidth="0.9" strokeOpacity="0.85" />
      <polygon points="64,60 78,68 64,76 50,68" fill="#FFFDF8" />
      <polygon points="50,68 64,76 64,93 50,85" fill="#E6DFD2" />
      <polygon points="78,68 78,85 64,93 64,76" fill="#BDB3A2" />
      <polyline points="50,68 64,76 78,68" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.95" />
    </svg>
  );
}
