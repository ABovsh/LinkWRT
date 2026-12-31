import { lazy, type ReactElement, Suspense } from 'react';
import { href } from '@/lib/router';
import { Widget, WidgetLink } from './widget';

const BanMap = lazy(() => import('./ban-map').then((m) => ({ default: m.BanMap })));

/** Who banIP blocks now, on a flat map; its page has the rest. */
export function BanMapCard(): ReactElement {
  return (
    <Widget aside={<WidgetLink href={href('banip-map')}>banIP Map</WidgetLink>}>
      <Suspense fallback={<div className="flex-1" />}>
        <BanMap />
      </Suspense>
    </Widget>
  );
}
