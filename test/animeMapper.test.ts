import { mapEpisode, mapSeason, mapShowOrMovie, splitSeasons, isMovie } from '../src/mappers/animeMapper';
import { env } from '../src/config/env';
import { AnidbAnime } from '../src/types/anidb';
import { JikanAnime } from '../src/services/jikanClient';

const anidb: AnidbAnime = {
  aid: 23,
  type: 'TV Series',
  episodeCount: 26,
  startDate: '1998-04-03',
  endDate: '1999-04-24',
  titles: [
    { type: 'main', lang: 'x-jat', title: 'Cowboy Bebop' },
    { type: 'official', lang: 'en', title: 'Cowboy Bebop' },
  ],
  mainTitle: 'Cowboy Bebop',
  description: 'AniDB synopsis text.',
  picture: 'https://cdn.anidb.net/images/main/12345.jpg',
  ratings: { permanent: 8.6 },
  genres: ['Space', 'Adult Cast'],
  characters: [{ name: 'Spike Spiegel', seiyuu: 'Koichi Yamadera', picture: undefined, seiyuuPicture: undefined }],
  creators: [
    { name: 'Sunrise', type: 'Animation Work' },
    { name: 'Watanabe Shinichiro', type: 'Direction' },
    { name: 'Nobumoto Keiko', type: 'Series Composition' },
    { name: 'Kanno Yoko', type: 'Music' },
  ],
  resources: [{ type: '2', id: '1' }],
  episodes: [
    { epid: 1, epno: '1', type: 1, length: 24, airdate: '1998-04-03', titles: [{ lang: 'en', title: 'Asteroid Blues' }] },
    { epid: 2, epno: '2', type: 1, length: 24, airdate: '1998-04-10', titles: [{ lang: 'en', title: 'Stray Dog Strut' }] },
    { epid: 3, epno: 'S1', type: 2, length: 10, airdate: '1998-01-01', titles: [{ lang: 'en', title: 'Pilot' }] },
  ],
};

const mal: JikanAnime = {
  malId: 1,
  title: 'Cowboy Bebop',
  titleEnglish: 'Cowboy Bebop',
  synopsis: 'MAL synopsis text.',
  score: 8.75,
  genres: ['Action', 'Sci-Fi'],
  studios: ['Sunrise'],
  poster: 'https://cdn.myanimelist.net/images/anime/4/19644.jpg',
};

test('isMovie is false for a TV Series', () => {
  expect(isMovie(anidb)).toBe(false);
});

test('mapShowOrMovie builds a show with merged AniDB+MAL fields and a valid GUID', () => {
  const md = mapShowOrMovie({ anidb, mal });
  expect(md.type).toBe('show');
  expect(md.ratingKey).toBe('anidb-23');
  expect(md.guid).toBe(`${env.providerIdentifier}://show/anidb-23`);
  expect(md.title).toBe('Cowboy Bebop');
  expect(md.summary).toBe('MAL synopsis text.'); // MAL preferred over AniDB
  expect(md.Guid).toEqual([{ id: 'anidb://23' }, { id: 'mal://1' }]);
  expect(md.Genre?.map((g) => g.tag).sort()).toEqual(['Action', 'Adult Cast', 'Sci-Fi', 'Space'].sort());
});

test('creators are routed to the correct Plex fields by AniDB role type, not lumped into Studio', () => {
  const md = mapShowOrMovie({ anidb, mal });
  expect(md.Studio).toEqual([{ tag: 'Sunrise' }]);
  expect(md.studio).toBe('Sunrise');
  expect(md.Director).toEqual([{ tag: 'Watanabe Shinichiro', role: 'Direction' }]);
  expect(md.Writer).toEqual([{ tag: 'Nobumoto Keiko', role: 'Series Composition' }]);
  expect(md.Producer).toEqual([{ tag: 'Kanno Yoko', role: 'Music' }]);
});

test('splitSeasons separates specials (type 2) from the main run (type 1)', () => {
  const { specials, main } = splitSeasons(anidb);
  expect(main.map((e) => e.epno)).toEqual(['1', '2']);
  expect(specials.map((e) => e.epno)).toEqual(['S1']);
});

test('mapSeason produces correct parent linkage', () => {
  const { main } = splitSeasons(anidb);
  const season = mapSeason(anidb, 1, main);
  expect(season.ratingKey).toBe('anidb-23-s1');
  expect(season.parentRatingKey).toBe('anidb-23');
  expect(season.title).toBe('Season 1');
});

test('mapEpisode produces correct grandparent/parent linkage and AniDB episode GUID', () => {
  const { main } = splitSeasons(anidb);
  const ep = mapEpisode(anidb, 1, main[0], mal);
  expect(ep.ratingKey).toBe('anidb-23-s1-e1');
  expect(ep.index).toBe(1);
  expect(ep.parentIndex).toBe(1);
  expect(ep.grandparentRatingKey).toBe('anidb-23');
  expect(ep.title).toBe('Asteroid Blues');
  expect(ep.Guid).toEqual([{ id: 'anidb://1' }]);
});
