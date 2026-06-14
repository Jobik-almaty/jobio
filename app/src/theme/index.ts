// Дизайн-токены Jobio. Единый источник цветов, отступов и типографики.
export const colors = {
  bg: '#0E1116',
  surface: '#171B22',
  surfaceAlt: '#1F2530',
  border: '#2A313D',
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  accent: '#22D3A5',
  text: '#F4F6F8',
  textMuted: '#9AA4B2',
  danger: '#EF4444',
  warning: '#F59E0B',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
} as const;

export const font = {
  h1: 28,
  h2: 22,
  h3: 18,
  body: 15,
  small: 13,
} as const;
