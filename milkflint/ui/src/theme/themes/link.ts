// Link: LinkWRT's default, in the colours of its logo. Monokai's near-black with a
// cyan link for actions, a green one for what is well, yellow and pink for the rest.
import type { Theme } from '../contract.ts';
import { logo } from '../primitives.ts';
import { monokaiMilk } from './monokai-milk.ts';

/** Greys with a breath of blue, instead of Monokai milk's purple. */
const grey = (color: string): string =>
  color.replace(/^oklch\((\S+) (\S+) 320/, (_, l: string, c: string) => `oklch(${l} ${String(Number(c) / 2)} 250`);
const shadows = <T extends Record<string, string>>(from: T): T =>
  Object.fromEntries(
    Object.entries(from).map(([name, value]) => [name, value.replace(/oklch\((\S+) 0\.02 320/g, 'oklch($1 0.01 250')]),
  ) as T;
const greys = <T extends Record<string, string>>(from: T): T =>
  Object.fromEntries(Object.entries(from).map(([name, value]) => [name, grey(value)])) as T;

const cyan = {
  50: 'oklch(96.5% 0.022 212)',
  100: 'oklch(92% 0.045 212)',
  200: 'oklch(88% 0.075 212)',
  300: 'oklch(88% 0.09 212)',
  400: '#66d9ef',
  600: 'oklch(48% 0.09 222)',
  700: 'oklch(41% 0.08 224)',
  800: 'oklch(35% 0.066 226)',
  900: 'oklch(33% 0.055 222)',
  950: 'oklch(25% 0.04 222)',
} as const;

const green = { 50: 'oklch(96.5% 0.04 125)', 400: '#a6e22e', 600: 'oklch(48% 0.12 130)', 950: 'oklch(25% 0.055 128)' } as const;
const yellow = { 50: 'oklch(97% 0.045 100)', 400: '#e6db74', 600: 'oklch(50% 0.105 88)', 950: 'oklch(26% 0.045 98)' } as const;
const pink = { 50: 'oklch(96.5% 0.022 5)', 400: 'oklch(70% 0.2 5)', 600: 'oklch(50% 0.2 5)', 950: 'oklch(23% 0.075 5)' } as const;

const { light, dark } = monokaiMilk.schemes;

export const link = {
  ...monokaiMilk,
  id: 'link',
  name: 'Link',
  description: 'The colours of the logo: cyan and green links on Monokai black, with a drop of yellow and pink.',
  schemes: {
    light: {
      color: {
        ...greys(light.color),
        primary: cyan[600],
        'primary-hover': cyan[700],
        'primary-subtle': cyan[50],
        'primary-subtle-foreground': cyan[800],
        success: green[600],
        'success-subtle': green[50],
        warning: yellow[600],
        'warning-subtle': yellow[50],
        destructive: pink[600],
        'destructive-subtle': pink[50],
        info: cyan[600],
        'info-subtle': cyan[50],
        ring: cyan[600],
        selection: cyan[100],
        'sidebar-primary': cyan[50],
        'sidebar-primary-foreground': cyan[800],
        'sidebar-ring': cyan[600],
        'ramp-1': cyan[100],
        'ramp-2': 'oklch(83% 0.09 212)',
        'ramp-3': 'oklch(67% 0.11 214)',
        'ramp-4': 'oklch(52% 0.1 220)',
        'ramp-5': cyan[800],
        'brand-green': logo.light.green,
        'brand-cyan': logo.light.cyan,
      },
      elevation: shadows(light.elevation),
      more: greys(light.more),
    },
    dark: {
      color: {
        ...greys(dark.color),
        primary: cyan[400],
        'primary-hover': cyan[300],
        'primary-subtle': cyan[950],
        'primary-subtle-foreground': cyan[200],
        success: green[400],
        'success-subtle': green[950],
        warning: yellow[400],
        'warning-subtle': yellow[950],
        destructive: pink[400],
        'destructive-subtle': pink[950],
        info: cyan[400],
        'info-subtle': cyan[950],
        ring: cyan[400],
        selection: cyan[900],
        'sidebar-primary': cyan[950],
        'sidebar-primary-foreground': cyan[200],
        'sidebar-ring': cyan[400],
        'ramp-1': cyan[900],
        'ramp-2': 'oklch(43% 0.075 220)',
        'ramp-3': 'oklch(56% 0.1 217)',
        'ramp-4': 'oklch(70% 0.115 213)',
        'ramp-5': cyan[400],
        'brand-green': logo.dark.green,
        'brand-cyan': logo.dark.cyan,
      },
      elevation: shadows(dark.elevation),
      more: greys(dark.more),
    },
  },
} as const satisfies Theme;
