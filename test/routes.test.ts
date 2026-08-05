import request from 'supertest';

jest.mock('../src/services/resolver', () => {
  const actual = jest.requireActual('../src/mappers/animeMapper');
  const anidb = {
    aid: 23,
    type: 'TV Series',
    startDate: '1998-04-03',
    titles: [
      { type: 'main', lang: 'x-jat', title: 'Cowboy Bebop' },
      { type: 'official', lang: 'en', title: 'Cowboy Bebop' },
    ],
    mainTitle: 'Cowboy Bebop',
    description: 'desc',
    ratings: { permanent: 8.6 },
    genres: ['Space'],
    characters: [],
    creators: [{ name: 'Sunrise', type: 'Animation Work' }],
    resources: [],
    episodes: [
      { epid: 1, epno: '1', type: 1, length: 24, airdate: '1998-04-03', titles: [{ lang: 'en', title: 'Asteroid Blues' }] },
      { epid: 3, epno: 'S1', type: 2, length: 10, airdate: '1998-01-01', titles: [{ lang: 'en', title: 'Pilot' }] },
    ],
  };
  return {
    resolveByTitle: jest.fn().mockResolvedValue({ anidb, mal: undefined }),
    resolveByAid: jest.fn().mockResolvedValue({ anidb, mal: undefined }),
  };
});

import { createApp } from '../src/app';

const app = createApp();

test('GET / returns a valid MediaProvider descriptor', async () => {
  const res = await request(app).get('/');
  expect(res.status).toBe(200);
  expect(res.body.MediaProvider.identifier).toMatch(/^tv\.plex\.agents\.custom\./);
  expect(res.body.MediaProvider.Feature.map((f: any) => f.type)).toEqual(expect.arrayContaining(['metadata', 'match']));
});

test('POST /library/metadata/matches resolves a title to a show', async () => {
  const res = await request(app).post('/library/metadata/matches').send({ title: 'Cowboy Bebop', type: 2 });
  expect(res.status).toBe(200);
  expect(res.body.MediaContainer.Metadata[0].ratingKey).toBe('anidb-23');
});

test('GET /library/metadata/anidb-23/children returns Season 0 (specials) and Season 1', async () => {
  const res = await request(app).get('/library/metadata/anidb-23/children');
  expect(res.status).toBe(200);
  const indexes = res.body.MediaContainer.Metadata.map((m: any) => m.index);
  expect(indexes).toEqual([0, 1]);
});

test('GET /library/metadata/anidb-23-s1/children returns episode 1', async () => {
  const res = await request(app).get('/library/metadata/anidb-23-s1/children');
  expect(res.status).toBe(200);
  expect(res.body.MediaContainer.Metadata[0].title).toBe('Asteroid Blues');
});

test('GET /library/metadata/anidb-23-s1-e1 returns the single episode', async () => {
  const res = await request(app).get('/library/metadata/anidb-23-s1-e1');
  expect(res.status).toBe(200);
  expect(res.body.MediaContainer.Metadata[0].title).toBe('Asteroid Blues');
});

test('GET /library/metadata/:ratingKey/images returns an Image array', async () => {
  const res = await request(app).get('/library/metadata/anidb-23/images');
  expect(res.status).toBe(200);
  expect(Array.isArray(res.body.MediaContainer.Image)).toBe(true);
});

test('unknown ratingKey returns 404', async () => {
  const res = await request(app).get('/library/metadata/not-a-real-key');
  expect(res.status).toBe(404);
});
