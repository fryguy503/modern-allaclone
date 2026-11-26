<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ExpeditionJournalTest extends TestCase
{
    public function test_public_catalog_groups_mistmoore_modes_and_links_to_published_guides(): void
    {
        $response = $this->getJson('/api/v1/expeditions/mistmoore-eclipse')->assertOk();
        $response->assertJsonPath('version', 1)
            ->assertJsonPath('entry.name', 'Archivist of the Eclipse')
            ->assertJsonPath('modes.normal.replaySeconds', 259200)
            ->assertJsonPath('modes.normal.unlock.items.3.id', 147703)
            ->assertJsonPath('modes.bloodbound.enterKeyword', 'enter hard')
            ->assertJsonPath('modes.bloodbound.unlock.items.0.id', 147760)
            ->assertJsonPath('modes.vigil.minLevel', 50)
            ->assertJsonPath('modes.vigil.instanceSeconds', 28800)
            ->assertJsonPath('modes.normal.guide.0.url', route('encounters.show', 'gravekeeper-vhal'))
            ->assertJsonCount(4, 'modes.normal.guide')
            ->assertJsonCount(4, 'modes.bloodbound.guide')
            ->assertJsonCount(1, 'modes.vigil.guide');

        $this->assertSame(['slug', 'title', 'summary', 'url'], array_keys($response->json('modes.normal.guide.0')));
    }

    public function test_catalog_keeps_drafts_spoilers_and_wrong_zone_versions_private(): void
    {
        $directory = sys_get_temp_dir().'/expedition-journal-'.bin2hex(random_bytes(8));
        File::makeDirectory($directory);
        config()->set('everquest.encounter_journal.path', $directory);
        config()->set('everquest.encounter_journal.preview_drafts', true);

        try {
            $overrides = [
                'gravekeeper-vhal' => ['status' => 'draft'],
                'castellan-veyr' => ['spoiler' => true],
                'huntmaster-draeven' => ['zone' => ['version' => 0]],
                'cantor-selindra' => [],
            ];
            foreach ($overrides as $slug => $changes) {
                $document = json_decode(File::get(resource_path("data/encounters/{$slug}.json")), true, 64, JSON_THROW_ON_ERROR);
                File::put("{$directory}/{$slug}.json", json_encode(array_replace_recursive($document, $changes), JSON_THROW_ON_ERROR));
            }

            $this->getJson('/api/v1/expeditions/mistmoore-eclipse')
                ->assertOk()
                ->assertJsonCount(1, 'modes.normal.guide')
                ->assertJsonPath('modes.normal.guide.0.slug', 'cantor-selindra')
                ->assertJsonCount(0, 'modes.bloodbound.guide');
        } finally {
            File::deleteDirectory($directory);
        }
    }

    public function test_game_page_bootstraps_the_public_catalog_without_a_session(): void
    {
        $this->get('/game/expedition-journal')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex')
            ->assertCookieMissing(config('session.cookie'))
            ->assertSee('mistmoore-eclipse')
            ->assertSee('game-journal/expedition-journal.js');
    }

    public function test_both_routes_follow_the_library_visibility_rules(): void
    {
        $this->getJson('/api/v1/expeditions/unknown')->assertNotFound();

        config()->set('everquest.ignore_zones', ['mistmoore']);
        $this->getJson('/api/v1/expeditions/mistmoore-eclipse')->assertNotFound();
        $this->get('/game/expedition-journal')->assertNotFound();

        config()->set('everquest.ignore_zones', []);
        config()->set('everquest.encounter_journal.enable', false);
        $this->getJson('/api/v1/expeditions/mistmoore-eclipse')->assertNotFound();
        $this->get('/game/expedition-journal')->assertNotFound();
    }
}
