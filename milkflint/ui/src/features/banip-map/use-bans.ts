// What banIP blocked, as it happens: the last day once, then every three seconds what came since. The
// new ones are spread over those seconds, so they fly one after the other as they came.
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePoll } from '@/hooks/use-poll';
import { getLive, type Live, type LiveHit } from '../banip/api';
import { add, type Counts, portKey, rateOf, type Sample, sampleOf, Sky } from './sky';

const EVERY = 3000;
const NONE: Counts = new Map();

export interface Bans {
  sky: Sky;
  home: string;
  ready: boolean;
  error: unknown;
  /** newest first */
  feed: readonly LiveHit[];
  countries: Counts;
  ports: Counts;
  sets: Counts;
  networks: Counts;
  addresses: Counts;
  /** spread over the last day, oldest first */
  moments: readonly LiveHit[];
  rate: { perMinute: number; all: boolean } | undefined;
}

const counts = (rows: readonly { key: string; count: number }[] = []): Counts => new Map(rows.map((r) => [r.key, r.count]));

export function useBans(running: boolean): Bans {
  const [sky] = useState(() => new Sky());
  const [day, setDay] = useState<Live>();
  const [feed, setFeed] = useState<readonly LiveHit[]>([]);
  const [countries, setCountries] = useState(NONE);
  const [ports, setPorts] = useState(NONE);
  const [sets, setSets] = useState(NONE);
  const [networks, setNetworks] = useState(NONE);
  const [addresses, setAddresses] = useState(NONE);
  const [samples, setSamples] = useState<readonly Sample[]>([]);
  const nextRef = useRef('');
  const timersRef = useRef(new Set<number>());

  const show = useCallback(
    (hit: LiveHit): void => {
      sky.launch(hit);
      setFeed((f) => [hit, ...f].slice(0, 40));
      if (hit.cc !== '') setCountries((c) => add(c, hit.cc));
      setPorts((c) => add(c, portKey(hit)));
      setSets((c) => add(c, hit.set));
      if (hit.org !== '') setNetworks((c) => add(c, hit.org));
      setAddresses((c) => add(c, hit.ip));
    },
    [sky],
  );

  const load = async (): Promise<Live> => {
    const first = nextRef.current === '';
    const live = await getLive(nextRef.current);
    nextRef.current = live.next;
    setSamples((s) => [...s.filter((x) => live.now - x.now <= 60), sampleOf(live)]);
    if (first) {
      setDay(live);
      setFeed(live.rows);
      setCountries(new Map(Object.entries(live.countries ?? {})));
      setPorts(counts(live.ports));
      setSets(counts(live.sets));
      setNetworks(counts(live.networks));
      setAddresses(counts(live.addresses));
      return live;
    }
    const rows = [...live.rows].reverse();
    rows.forEach((hit, i) => {
      const timer = window.setTimeout(
        () => {
          timersRef.current.delete(timer);
          show(hit);
        },
        (i * EVERY) / rows.length,
      );
      timersRef.current.add(timer);
    });
    return live;
  };
  const { error } = usePoll(load, EVERY, '', running);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
      timers.clear();
    };
  }, []);

  return {
    sky,
    home: day?.home ?? '',
    ready: day !== undefined,
    error,
    feed,
    countries,
    ports,
    sets,
    networks,
    addresses,
    moments: day?.moments ?? [],
    rate: rateOf(samples),
  };
}
