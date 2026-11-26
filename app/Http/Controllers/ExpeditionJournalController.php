<?php

namespace App\Http\Controllers;

use App\Services\ExpeditionJournalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class ExpeditionJournalController extends Controller
{
    public function show(ExpeditionJournalService $journal): Response
    {
        $catalog = $journal->find(ExpeditionJournalService::MISTMOORE);
        abort_if($catalog === null, 404);

        return response()->view('game.expedition-journal', compact('catalog'))
            ->header('Cache-Control', 'no-store')
            ->header('X-Robots-Tag', 'noindex');
    }

    public function catalog(string $id, ExpeditionJournalService $journal): JsonResponse
    {
        $catalog = $journal->find($id);
        abort_if($catalog === null, 404);

        return response()->json($catalog)->header('Cache-Control', 'public, no-cache');
    }
}
