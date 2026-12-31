/**
 * The page of a release. Each router has its own since 4.0.2, "v4.0.6-gl-mt6000": without the router's
 * name there is no such page.
 */
export function releaseNotes(releases: string, version: string, board: string | undefined): string {
  const model = /^glinet,([a-z0-9-]+)$/.exec(board ?? '')?.[1];
  return model === undefined ? releases : `${releases}/tag/v${version}-${model}`;
}
