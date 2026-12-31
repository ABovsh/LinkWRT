// The live map of banIP, small. In a file of its own: the world and its countries load only for a
// Home that has this widget.
import type { ReactElement } from 'react';
import { usePoll } from '@/hooks/use-poll';
import { formatNumber } from '@/lib/format';
import { href } from '@/lib/router';
import { getStatusShared } from '../banip/api';
import { BanMap as Picture } from '../banip-map/ban-map';
import { countryName, highest } from '../banip-map/sky';
import { useBans } from '../banip-map/use-bans';
import { OffNote, WidgetLink } from './widget';

export function BanMap(): ReactElement {
  const { data: s, error } = usePoll(getStatusShared, 30_000);
  const on = s?.installed === true && s.enabled === true;
  const bans = useBans(on);
  if (s === undefined)
    return (
      <p className="m-auto px-5 text-sm text-muted-foreground">
        {error === undefined ? 'Reading banIP’s state…' : 'banIP didn’t answer.'}
      </p>
    );
  if (!on)
    return (
      <OffNote action={<WidgetLink href={href('banip')}>Turn on banIP</WidgetLink>}>
        The map shows who banIP blocks, live, once it is on.
      </OffNote>
    );
  const top = highest(bans.countries, 1)[0];
  return (
    <>
      {/* a picture: the wheel and a finger scroll Home, and the page itself has the zoom */}
      <div className="pointer-events-none min-h-0 flex-1">
        <Picture compact homeCc={bans.home} sky={bans.sky} countries={bans.countries} paused={false} />
      </div>
      <p data-fit="1" className="px-5 text-xs text-muted-foreground tabular">
        {formatNumber(s.drops?.day ?? 0)} blocked in 24 hours{top !== undefined && ` · most from ${countryName(top.key)}`}
      </p>
    </>
  );
}
