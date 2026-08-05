import { env } from '../config/env';
import { MetadataType } from '../constants';

export function buildMediaProviderDescriptor() {
  return {
    MediaProvider: {
      identifier: env.providerIdentifier,
      title: env.providerTitle,
      version: '0.1.0',
      Types: [
        { type: MetadataType.Show, Scheme: [{ scheme: env.providerIdentifier }] },
        { type: MetadataType.Season, Scheme: [{ scheme: env.providerIdentifier }] },
        { type: MetadataType.Episode, Scheme: [{ scheme: env.providerIdentifier }] },
        { type: MetadataType.Movie, Scheme: [{ scheme: env.providerIdentifier }] },
      ],
      Feature: [
        { type: 'metadata', key: '/library/metadata' },
        { type: 'match', key: '/library/metadata/matches' },
      ],
    },
  };
}
