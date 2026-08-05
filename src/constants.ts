// Plex Custom Metadata Provider numeric metadata types.
// https://developer.plex.tv (Metadata Providers) — Movie=1, Show=2, Season=3, Episode=4, Collection=18
export enum MetadataType {
  Movie = 1,
  Show = 2,
  Season = 3,
  Episode = 4,
  Collection = 18,
}

export const METADATA_TYPE_NAME: Record<number, string> = {
  [MetadataType.Movie]: 'movie',
  [MetadataType.Show]: 'show',
  [MetadataType.Season]: 'season',
  [MetadataType.Episode]: 'episode',
  [MetadataType.Collection]: 'collection',
};

// Convention used by this provider for anime seasoning, since AniDB does not
// natively split a series into seasons the way TVDB/TMDB do:
//   - Season 1 -> AniDB "regular" episodes (epType 1), in AniDB's own numbering.
//   - Season 0 -> AniDB "special" episodes (epType 2), treated as Plex specials.
// Sequels/prequels are exposed as separate AniDB anime ids/shows (as AniDB itself
// models them), not folded into one show — this is the "AniDB native numbering"
// behavior selected for this build.
export const SPECIALS_SEASON_INDEX = 0;
export const MAIN_SEASON_INDEX = 1;

export const PROVIDER_IDENTIFIER_PREFIX = 'tv.plex.agents.custom.';
