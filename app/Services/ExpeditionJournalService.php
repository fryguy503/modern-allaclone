<?php

namespace App\Services;

class ExpeditionJournalService
{
    public const MISTMOORE = 'mistmoore-eclipse';

    private const ZONE = 'mistmoore';

    private const ADMISSION_RELICS = [
        ['id' => 147700, 'name' => 'Seal of the Hollow Grave'],
        ['id' => 147701, 'name' => 'Blood of the First Betrayal'],
        ['id' => 147702, 'name' => 'Thorn of the Unending Hunt'],
        ['id' => 147703, 'name' => 'Canticle of the Stolen Dawn'],
    ];

    private const MODES = [
        'normal' => [
            'label' => 'Normal',
            'zoneVersion' => 10,
            'minRoster' => 12,
            'maxRoster' => 36,
            'minLevel' => null,
            'tunedFor' => 'Level 60',
            'instanceSeconds' => 21600,
            'replaySeconds' => 259200,
            'requestKeywords' => ['raid', 'normal'],
            'enterKeyword' => 'enter',
            'unlock' => ['kind' => 'relics', 'items' => self::ADMISSION_RELICS],
            'guides' => ['gravekeeper-vhal', 'castellan-veyr', 'huntmaster-draeven', 'cantor-selindra'],
        ],
        'bloodbound' => [
            'label' => 'Bloodbound',
            'zoneVersion' => 12,
            'minRoster' => 12,
            'maxRoster' => 36,
            'minLevel' => null,
            'tunedFor' => 'Geared level 60',
            'instanceSeconds' => 21600,
            'replaySeconds' => 259200,
            'requestKeywords' => ['hard', 'bloodbound'],
            'enterKeyword' => 'enter hard',
            'unlock' => [
                'kind' => 'writ',
                'items' => [['id' => 147760, 'name' => 'Blood-Sealed Writ of the Last Eclipse']],
            ],
            'guides' => ['bloodbound-gravekeeper-vhal', 'bloodbound-castellan-veyr', 'bloodbound-huntmaster-draeven', 'bloodbound-cantor-selindra'],
        ],
        'vigil' => [
            'label' => 'Midnight Vigil',
            'zoneVersion' => 11,
            'minRoster' => 3,
            'maxRoster' => 6,
            'minLevel' => 50,
            'tunedFor' => 'Level 50 and higher',
            'instanceSeconds' => 28800,
            'replaySeconds' => 28800,
            'requestKeywords' => ['vigil'],
            'enterKeyword' => 'enter vigil',
            'unlock' => ['kind' => 'none', 'items' => []],
            'guides' => ['mistmoore-the-archivist-s-midnight-vigil'],
        ],
    ];

    public function __construct(private readonly EncounterJournalService $journal) {}

    public function find(string $id): ?array
    {
        if ($id !== self::MISTMOORE || ! $this->journal->enabled()
            || in_array(self::ZONE, config('everquest.ignore_zones', []), true)) {
            return null;
        }

        $entries = array_column($this->journal->entries(), null, 'slug');
        $modes = [];
        foreach (self::MODES as $key => $mode) {
            $guide = [];
            foreach ($mode['guides'] as $slug) {
                $entry = $entries[$slug] ?? null;
                if ($entry === null || $entry['status'] !== 'published' || $entry['spoiler']
                    || $entry['zone']['short_name'] !== self::ZONE || $entry['zone']['version'] !== $mode['zoneVersion']) {
                    continue;
                }

                $summary = $this->journal->summary($entry);
                $guide[] = [
                    'slug' => $summary['slug'],
                    'title' => $summary['title'],
                    'summary' => $summary['summary'],
                    'url' => route('encounters.show', $summary['slug']),
                ];
            }
            unset($mode['guides']);
            $modes[$key] = $mode + ['guide' => $guide];
        }

        return [
            'version' => 1,
            'id' => $id,
            'title' => 'The Hour of the Last Eclipse',
            'zone' => ['shortName' => self::ZONE, 'name' => 'Castle Mistmoore'],
            'entry' => ['name' => 'Archivist of the Eclipse', 'location' => 'Public Castle Mistmoore entrance'],
            'modes' => $modes,
            'libraryUrl' => route('encounters.index'),
        ];
    }
}
