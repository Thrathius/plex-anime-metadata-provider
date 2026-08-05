import { AnidbAnime, AnidbCreator, AnidbEpisode } from '../types/anidb';
import { JikanAnime } from '../services/jikanClient';
import { PlexMetadata, PlexPerson } from '../models/Metadata';
import { MAIN_SEASON_INDEX, MetadataType, SPECIALS_SEASON_INDEX } from '../constants';
import { episodeRatingKey, guidFor, keyFor, seasonRatingKey, showRatingKey } from '../utils/guid';

export interface MergedSource {
  anidb: AnidbAnime;
  mal?: JikanAnime;
}

function year(dateStr?: string): number | undefined {
  if (!dateStr) return undefined;
  const y = parseInt(dateStr.slice(0, 4), 10);
  return Number.isNaN(y) ? undefined : y;
}

function preferredTitle(anidb: AnidbAnime, mal?: JikanAnime): string {
  // English title if present, else MAL's title, else AniDB main title (romaji).
  const en = anidb.titles.find((t) => t.type === 'official' && t.lang === 'en')?.title;
  return en ?? mal?.titleEnglish ?? mal?.title ?? anidb.mainTitle;
}

function originalTitle(anidb: AnidbAnime): string | undefined {
  return anidb.titles.find((t) => t.type === 'main')?.title;
}

function summary(anidb: AnidbAnime, mal?: JikanAnime): string | undefined {
  // MAL synopses are generally cleaner/more consumer-friendly than AniDB's
  // (which often carry wiki-style formatting); prefer MAL when available.
  return mal?.synopsis ?? anidb.description;
}

function genres(anidb: AnidbAnime, mal?: JikanAnime): string[] {
  const set = new Set<string>([...(mal?.genres ?? []), ...anidb.genres]);
  return [...set];
}

function guidsFor(anidb: AnidbAnime, mal?: JikanAnime): { id: string }[] {
  const out: { id: string }[] = [{ id: `anidb://${anidb.aid}` }];
  if (mal) out.push({ id: `mal://${mal.malId}` });
  return out;
}

// AniDB's <creators> list mixes the production studio in with individual
// crew members, each with its own free-text `type`. Route each type to the
// Plex field it actually belongs in, rather than lumping everything under
// "Studio" (the most visible symptom of not doing this: directors/composers
// showing up as if they were production studios).
const STUDIO_TYPES = new Set(['Animation Work', 'Work', 'Studio']);
const DIRECTOR_TYPES = new Set(['Direction', 'Chief Direction', 'Episode Direction']);
const WRITER_TYPES = new Set(['Series Composition', 'Script', 'Screenplay']);

function studiosOf(creators: AnidbCreator[]): AnidbCreator[] {
  return creators.filter((c) => STUDIO_TYPES.has(c.type));
}
function directorsOf(creators: AnidbCreator[]): PlexPerson[] {
  return creators.filter((c) => DIRECTOR_TYPES.has(c.type)).map((c) => ({ tag: c.name, role: c.type }));
}
function writersOf(creators: AnidbCreator[]): PlexPerson[] {
  return creators.filter((c) => WRITER_TYPES.has(c.type)).map((c) => ({ tag: c.name, role: c.type }));
}
function producersOf(creators: AnidbCreator[]): PlexPerson[] {
  // Everything else (Music, Character Design, Chief Animation Direction, Original
  // Work, etc.) is genuine crew but doesn't map cleanly to Plex's Producer
  // field either — surfaced here with its AniDB role label so it isn't lost.
  const known = new Set([...STUDIO_TYPES, ...DIRECTOR_TYPES, ...WRITER_TYPES]);
  return creators.filter((c) => !known.has(c.type)).map((c) => ({ tag: c.name, role: c.type }));
}

export function isMovie(anidb: AnidbAnime): boolean {
  return (anidb.type ?? '').toLowerCase() === 'movie';
}

function commonFields(anidb: AnidbAnime, mal: JikanAnime | undefined) {
  const studios = studiosOf(anidb.creators);
  return {
    Genre: genres(anidb, mal).map((tag) => ({ tag })),
    Guid: guidsFor(anidb, mal),
    Studio: studios.length ? studios.map((c) => ({ tag: c.name })) : mal?.studios.map((s) => ({ tag: s })),
    Director: directorsOf(anidb.creators),
    Writer: writersOf(anidb.creators),
    Producer: producersOf(anidb.creators),
    Role: anidb.characters?.map((c, i) => ({
      tag: c.seiyuu ?? 'Unknown',
      role: c.name,
      thumb: c.seiyuuPicture ?? c.picture,
      order: i,
    })),
    Rating: buildRatings(anidb, mal),
    Image: buildImages(anidb, mal),
  };
}

/** Build the top-level `show` (or `movie`) Metadata object. */
export function mapShowOrMovie(src: MergedSource): PlexMetadata {
  const { anidb, mal } = src;
  const studio = studiosOf(anidb.creators)[0]?.name ?? mal?.studios[0];

  if (isMovie(anidb)) {
    const ratingKey = `anidb-${anidb.aid}-movie`;
    return {
      ratingKey,
      key: keyFor(ratingKey),
      guid: guidFor(MetadataType.Movie, ratingKey),
      type: 'movie',
      title: preferredTitle(anidb, mal),
      originalTitle: originalTitle(anidb),
      originallyAvailableAt: anidb.startDate,
      year: year(anidb.startDate),
      summary: summary(anidb, mal),
      thumb: anidb.picture ?? mal?.poster,
      art: mal?.banner,
      studio,
      duration: anidb.episodes[0]?.length ? anidb.episodes[0].length * 60 * 1000 : undefined,
      ...commonFields(anidb, mal),
    };
  }

  const ratingKey = showRatingKey(anidb.aid);
  return {
    ratingKey,
    key: keyFor(ratingKey),
    guid: guidFor(MetadataType.Show, ratingKey),
    type: 'show',
    title: preferredTitle(anidb, mal),
    originalTitle: originalTitle(anidb),
    originallyAvailableAt: anidb.startDate,
    year: year(anidb.startDate),
    summary: summary(anidb, mal),
    thumb: anidb.picture ?? mal?.poster,
    art: mal?.banner,
    studio,
    duration: anidb.episodes.find((e) => e.type === 1)?.length
      ? anidb.episodes.find((e) => e.type === 1)!.length! * 60 * 1000
      : undefined,
    ...commonFields(anidb, mal),
  };
}

function buildRatings(anidb: AnidbAnime, mal?: JikanAnime) {
  const ratings: PlexMetadata['Rating'] = [];
  if (anidb.ratings?.permanent) {
    ratings.push({ image: 'themoviedb://image.rating', type: 'audience', value: anidb.ratings.permanent });
  }
  if (mal?.score) {
    ratings.push({ image: 'themoviedb://image.rating', type: 'audience', value: mal.score });
  }
  return ratings;
}

function buildImages(anidb: AnidbAnime, mal?: JikanAnime) {
  const images: NonNullable<PlexMetadata['Image']> = [];
  const poster = anidb.picture ?? mal?.poster;
  if (poster) images.push({ type: 'coverPoster', url: poster, alt: anidb.mainTitle });
  if (mal?.banner) images.push({ type: 'background', url: mal.banner, alt: anidb.mainTitle });
  return images;
}

/** Split AniDB episodes into the two seasons this provider exposes. */
export function splitSeasons(anidb: AnidbAnime): { specials: AnidbEpisode[]; main: AnidbEpisode[] } {
  const specials = anidb.episodes.filter((e) => e.type === 2).sort(sortByEpno);
  const main = anidb.episodes.filter((e) => e.type === 1).sort(sortByEpno);
  return { specials, main };
}

function sortByEpno(a: AnidbEpisode, b: AnidbEpisode): number {
  return parseFloat(a.epno.replace(/[^0-9.]/g, '')) - parseFloat(b.epno.replace(/[^0-9.]/g, ''));
}

export function mapSeason(anidb: AnidbAnime, seasonIndex: number, episodes: AnidbEpisode[]): PlexMetadata {
  const ratingKey = seasonRatingKey(anidb.aid, seasonIndex);
  const showKey = showRatingKey(anidb.aid);
  return {
    ratingKey,
    key: keyFor(ratingKey),
    guid: guidFor(MetadataType.Season, ratingKey),
    type: 'season',
    title: seasonIndex === SPECIALS_SEASON_INDEX ? 'Specials' : 'Season 1',
    index: seasonIndex,
    parentRatingKey: showKey,
    parentKey: keyFor(showKey),
    parentGuid: guidFor(MetadataType.Show, showKey),
    parentType: 'show',
    parentTitle: anidb.mainTitle,
    year: year(episodes[0]?.airdate),
    originallyAvailableAt: episodes[0]?.airdate,
  };
}

export function mapEpisode(anidb: AnidbAnime, seasonIndex: number, ep: AnidbEpisode, mal?: JikanAnime): PlexMetadata {
  const epNumber = ep.epno.replace(/^S/i, '');
  const ratingKey = episodeRatingKey(anidb.aid, seasonIndex, epNumber);
  const showKey = showRatingKey(anidb.aid);
  const seasonKey = seasonRatingKey(anidb.aid, seasonIndex);
  const title = ep.titles.find((t) => t.lang === 'en')?.title ?? ep.titles[0]?.title ?? `Episode ${epNumber}`;

  return {
    ratingKey,
    key: keyFor(ratingKey),
    guid: guidFor(MetadataType.Episode, ratingKey),
    type: 'episode',
    title,
    summary: ep.summary,
    originallyAvailableAt: ep.airdate,
    year: year(ep.airdate),
    duration: ep.length ? ep.length * 60 * 1000 : undefined,
    index: Number.isNaN(parseInt(epNumber, 10)) ? undefined : parseInt(epNumber, 10),
    parentIndex: seasonIndex,
    parentRatingKey: seasonKey,
    parentKey: keyFor(seasonKey),
    parentGuid: guidFor(MetadataType.Season, seasonKey),
    parentType: 'season',
    parentTitle: seasonIndex === SPECIALS_SEASON_INDEX ? 'Specials' : 'Season 1',
    grandparentRatingKey: showKey,
    grandparentKey: keyFor(showKey),
    grandparentGuid: guidFor(MetadataType.Show, showKey),
    grandparentType: 'show',
    grandparentTitle: anidb.mainTitle,
    Guid: [{ id: `anidb://${ep.epid}` }],
  };
}
