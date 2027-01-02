// A new certificate cuts the page's connection, so it can't be asked for while a save runs.
import 'virtual:milkflint-themes.css';
import '@/styles.css';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { CertificateCard } from '@/features/https/section';
import type { Https } from '@/features/https/use-https';

afterEach(async () => {
  await cleanup();
});

const nothing = (): void => undefined;
const https = (phase: 'idle' | 'applying'): Https => ({
  data: {
    config: { listen: ['0.0.0.0:443'], listenHttp: ['0.0.0.0:80'], redirect: true },
    status: { own: true, generator: true },
  } as Https['data'],
  error: undefined,
  loading: false,
  reload: nothing,
  form: { https: true, redirect: true },
  dirty: false,
  set: nothing,
  revert: nothing,
  save: nothing,
  state: { phase },
  renew: { phase: 'idle' },
  setRenew: nothing,
  startRenew: nothing,
  parsed: undefined,
  fingerprint: undefined,
});

test('no new certificate while a save runs', async () => {
  const screen = await render(<CertificateCard h={https('applying')} />);
  const button = screen.getByRole('button', { name: 'Make a new one' });
  await expect.element(button).toBeDisabled();
  await screen.rerender(<CertificateCard h={https('idle')} />);
  await expect.element(button).toBeEnabled();
});
