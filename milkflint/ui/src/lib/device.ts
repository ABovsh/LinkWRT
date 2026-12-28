// What this router is and has: its ports, radios, memory and sensors. The menu
// shows the pages that fit it. Asked when the app shell opens (signed in), and
// again after a package was added. A router that can't say (an image without
// the feature) shows everything.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { LACKS } from './product';
import { call } from './ubus';

const portSchema = z.object({
  device: z.string(),
  /** wan, lan, or other: a card or socket that has no job out of the box */
  role: z.string(),
  label: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
  /** A port of a new switch (dsa), a network card, or a port of an old switch, which has no device of its own. */
  kind: z.enum(['dsa', 'nic', 'switch']),
  present: z.boolean().optional(),
  /** The fastest it goes, Mbit/s. */
  max: z
    .number()
    .nullish()
    .transform((v) => v ?? undefined),
  /** The number on the case. */
  case: z
    .number()
    .nullish()
    .transform((v) => v ?? undefined),
  chip: z
    .string()
    .nullish()
    .transform((v) => v ?? undefined),
});
export type DevicePort = z.output<typeof portSchema>;

const deviceSchema = z.object({
  model: z.string(),
  board: z.string().nullish(),
  switching: z.enum(['dsa', 'swconfig', 'none']),
  ports: z.array(portSchema),
  /** How it reaches the internet out of the box. */
  internet: z.enum(['port', 'modem', 'dsl', 'none']),
  radios: z.array(
    z.object({
      phy: z.string(),
      /** Where it sits in the router, as the wireless config names it. */
      path: z.string().nullish(),
      radio: z.number().nullish(),
      bands: z.array(z.object({ band: z.string(), generation: z.number(), width: z.number() })),
    }),
  ),
  memory: z.number().nullish(),
  storage: z.object({ total: z.number(), free: z.number() }).nullish(),
  sensors: z.object({
    temperature: z.boolean(),
    fan: z.boolean(),
    lights: z.boolean().optional(),
    switch: z.boolean().optional(),
  }),
  display: z.boolean(),
  usb: z.boolean(),
  /** What its Wi-Fi program can do: sae, mesh, 11r… */
  wpad: z.record(z.string(), z.boolean()),
  packages: z.record(z.string(), z.boolean()),
  quirks: z.array(z.string()),
});
export type Device = z.output<typeof deviceSchema>;

/** What a page can need of a router: hardware that cannot be added, or a package that only LinkWRT's image has. */
export interface Needs {
  wifi?: true;
  /** Wi-Fi in the kernel (mac80211) with hostapd. MediaTek's own driver in GL.iNet's firmware has neither. */
  mac80211?: true;
  /** The other way round: MediaTek's own driver. */
  vendorWifi?: true;
  display?: true;
  /** A fan, lights, or a switch on the side. */
  controls?: true;
  package?: string;
  /** OpenWrt's packages of today. GL.iNet's older firmware has opkg. */
  apk?: true;
}

/** Packages no source offers, so a page for one is there only with it. */
export const ONLY_IN_IMAGE = ['burrow'] as const;

export function fits(needs: Needs | undefined, device: Device | undefined, lacks: ReadonlySet<string> = LACKS): boolean {
  if ((needs?.wifi === true && lacks.has('wifi')) || (needs?.display === true && lacks.has('display'))) return false;
  // rare, so it shows only once the router has said that it has it
  if (needs?.vendorWifi === true && device?.quirks.includes('vendor-wifi') !== true) return false;
  if (needs === undefined || device === undefined) return true;
  if (needs.wifi === true && device.radios.length === 0) return false;
  if (needs.mac80211 === true && device.quirks.includes('vendor-wifi')) return false;
  if (needs.display === true && !device.display) return false;
  const s = device.sensors;
  if (needs.controls === true && !s.fan && s.lights === false && s.switch === false) return false;
  if (needs.apk === true && device.quirks.includes('no-apk')) return false;
  return needs.package === undefined || device.packages[needs.package] !== false;
}

let device: Device | undefined;
let asking: Promise<Device> | undefined;
const listeners = new Set<() => void>();

/** The description, asked once. */
export function getDevice(): Promise<Device> {
  if (device !== undefined) return Promise.resolve(device);
  asking ??= call('milkflint.device', 'describe', { packages: [...ONLY_IN_IMAGE] }, deviceSchema)
    .then((answer) => {
      device = answer;
      for (const listener of listeners) listener();
      return answer;
    })
    .finally(() => {
      asking = undefined;
    });
  return asking;
}

/** Ask the router again, as after a package was added or a card was plugged in. */
export function refreshDevice(): void {
  device = undefined;
  getDevice().catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The router; undefined until it has said, or when it can't. */
export function useDevice(): Device | undefined {
  return useSyncExternalStore(subscribe, () => device);
}

/** The port that the internet is on out of the box: wan on a Flint 4, eth1 on a Flint 2. */
export function factoryWan(): string {
  return device?.ports.find((p) => p.role === 'wan')?.device ?? 'wan';
}

/** Two radios of Wi-Fi 7, or a router that did not say. A Multi-Link network needs them. */
export function canMultiLink(d: Device | undefined): boolean {
  return d === undefined || d.radios.flatMap((r) => r.bands).filter((b) => b.generation >= 7).length >= 2;
}

/** For code outside a page: false once it is known that this router has no radio. */
export function hasWifi(): boolean {
  return fits({ wifi: true }, device);
}

/** Whether to speak of Wi-Fi: not on a router without a radio. */
export function useWifi(): boolean {
  return fits({ wifi: true }, useDevice());
}

/** False with opkg, the package manager of an OpenWrt before 25.12, as in GL.iNet's own firmware. */
export function useApk(): boolean {
  return fits({ apk: true }, useDevice());
}

/** False with a Wi-Fi driver of a maker's own: it counts power in percent, and has no Multi-Link or radar report. */
export function useKernelWifi(): boolean {
  return fits({ mac80211: true }, useDevice());
}
