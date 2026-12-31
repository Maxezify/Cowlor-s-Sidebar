/**
 * Réponses au format de YouTube, avec des textes inventés.
 * Aucun sous-titre réel n'est conservé dans le dépôt.
 */
export interface FakeLine {
  start: number;
  text: string;
}
export interface FakeSection {
  chapter?: string;
  lines: FakeLine[];
}

const clock = (s: number): string => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(Math.floor(s % 60))}` : `${m}:${two(Math.floor(s % 60))}`;
};

export const NO_CAPTIONS = { responseContext: {}, trackingParams: 'x' };

export const panelResponse = (videoId: string, sections: FakeSection[]) => ({
  responseContext: {},
  content: {
    engagementPanelSectionListRenderer: {
      panelIdentifier: 'PAmodern_transcript_view',
      content: {
        sectionListRenderer: {
          contents: sections.map(({ chapter, lines }, i) => ({
            itemSectionRenderer: {
              ...(chapter && {
                header: {
                  macroMarkersPanelItemViewModel: {
                    item: { timelineChapterViewModel: { title: `Chapitre\u00a0${i + 1}\u00a0: ${chapter}`, index: i } },
                  },
                },
              }),
              contents: lines.map((line) => ({
                macroMarkersPanelItemViewModel: {
                  item: {
                    timelineItemViewModel: {
                      timestamp: clock(line.start),
                      contentItems: [{ transcriptSegmentViewModel: { simpleText: line.text, timestamp: clock(line.start) } }],
                    },
                  },
                  onTap: { innertubeCommand: { watchEndpoint: { videoId, startTimeSeconds: line.start } } },
                },
              })),
            },
          })),
        },
      },
    },
  },
});

export interface FakeVideo {
  id: string;
  title: string;
  channel?: string;
  channelId?: string;
  duration?: string;
  age?: string;
}

const lockup = (v: FakeVideo) => ({
  lockupViewModel: {
    contentId: v.id,
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    contentImage: {
      thumbnailViewModel: {
        overlays: [
          { thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: v.duration ?? '10:00' } }] } },
          { thumbnailHoverOverlayToggleActionsViewModel: {} },
        ],
      },
    },
    metadata: {
      lockupMetadataViewModel: {
        title: { content: v.title },
        image: {
          decoratedAvatarViewModel: {
            rendererContext: { commandContext: { onTap: { innertubeCommand: { browseEndpoint: { browseId: v.channelId } } } } },
          },
        },
        metadata: {
          contentMetadataViewModel: {
            metadataRows: [
              {
                metadataParts: [
                  {
                    text: {
                      content: v.channel,
                      commandRuns: [{ onTap: { innertubeCommand: { browseEndpoint: { browseId: v.channelId } } } }],
                    },
                  },
                ],
              },
              { metadataParts: [{ text: { content: '1,2 k vues' } }, { text: { content: v.age ?? 'il y a 2 mois' } }] },
            ],
          },
        },
      },
    },
  },
});

const next = (token: string) => ({
  continuationItemViewModel: {
    continuationCommand: { innertubeCommand: { continuationCommand: { token, request: 'CONTINUATION_REQUEST_TYPE_BROWSE' } } },
  },
});

export const listResponse = (o: { title: string; owner: string; total: number; videos: FakeVideo[]; token?: string }) => ({
  responseContext: {},
  contents: {
    twoColumnBrowseResultsRenderer: {
      tabs: [
        {
          tabRenderer: {
            content: {
              sectionListRenderer: {
                contents: [
                  { itemSectionRenderer: { contents: [...o.videos.map(lockup), ...(o.token ? [next(o.token)] : [])] } },
                  // Suggestions de YouTube : elles ne font pas partie de la playlist.
                  next('suggestions'),
                ],
              },
            },
          },
        },
      ],
    },
  },
  header: {
    playlistHeaderRenderer: {
      numVideosText: { runs: [{ text: o.total.toLocaleString('fr-FR') }, { text: ' vidéos' }] },
      ownerText: { runs: [{ text: o.owner }] },
    },
  },
  metadata: { playlistMetadataRenderer: { title: o.title } },
});

export const moreResponse = (videos: FakeVideo[], token?: string) => ({
  responseContext: {},
  onResponseReceivedActions: [
    { appendContinuationItemsAction: { continuationItems: [...videos.map(lockup), ...(token ? [next(token)] : [])] } },
  ],
});
