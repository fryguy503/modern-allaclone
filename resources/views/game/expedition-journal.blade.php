<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Expedition Journal</title>
  <link rel="stylesheet" href="{{ asset('game-journal/expedition-journal.css') }}">
  <script src="{{ asset('game-journal/expedition-journal.js') }}" defer></script>
</head>
<body>
<div id="bastion-expedition-journal">
  <div class="ej-window">
    <header class="ej-top">
      <div class="ej-brand">
        <span class="ej-emblem">@include('encounters.partials.icon', ['name' => 'book'])</span>
        <span>Expedition Journal</span>
      </div>
      <div class="ej-session-group">
        <button class="ej-refresh" type="button" data-refresh hidden>Refresh</button>
        <div class="ej-session" id="ej-session" data-live="false">
          <span aria-hidden="true" class="ej-dot"></span><span id="ej-character">Guide only</span>
        </div>
      </div>
    </header>
    <div class="ej-layout">
      <aside class="ej-sidebar">
        <nav aria-label="Journal destinations">
          <p class="ej-kicker">Castle Mistmoore</p>
          <button type="button" data-destination="eclipse" aria-pressed="true">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.6 15.3a9 9 0 0 1-11.9-11.9 9 9 0 1 0 11.9 11.9Z"/></svg>
            Mistmoore Eclipse
          </button>
          <button type="button" data-destination="vigil" aria-pressed="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3c1 4-1 6 1 8 1 1 3 1 4-1 1 2 3 4 3 7a8 8 0 0 1-16 0c0-4 3-6 4-10 1 2 2 4 3 4 1-2 1-4 1-8Z"/></svg>
            Midnight Vigil
          </button>
          <p class="ej-kicker ej-reward-label">Rewards</p>
          <button type="button" data-destination="copium" aria-pressed="false">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5h14l3 5-10 10L2 10l3-5Zm-3 5h20M9 5l-2 5 5 10 5-10-2-5"/></svg>
            Copium tracker
          </button>
        </nav>
        <a class="ej-library" href="{{ $catalog['libraryUrl'] }}" data-library target="_blank" rel="noopener noreferrer">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 19V5h4v14M8 19h7M11 7h4v12m4-14 2 13"/></svg>
          Bastion Library <span aria-hidden="true">↗</span>
        </a>
      </aside>
      <main class="ej-main">
        <section class="ej-hero" aria-labelledby="ej-title">
          <div class="ej-art" aria-hidden="true"><div class="ej-moon"></div><div class="ej-skyline"></div></div>
          <div class="ej-hero-content">
            <p class="ej-kicker" id="ej-eyebrow">Castle Mistmoore / Raid</p>
            <h2 id="ej-title">The Hour of the<br>Last Eclipse</h2>
            <p id="ej-subtitle">What can we run tonight?</p>
            <div class="ej-modes" id="ej-modes" role="group" aria-label="Raid difficulty">
              <button type="button" data-mode="normal" aria-pressed="true">Normal</button>
              <button type="button" data-mode="hard" aria-pressed="false">Bloodbound</button>
            </div>
          </div>
        </section>
        <div class="ej-tabs" id="ej-tabs" role="group" aria-label="Journal views">
          <button type="button" data-view="overview" aria-pressed="true">Overview</button>
          <button type="button" data-view="encounters" aria-pressed="false">Encounters</button>
          <button type="button" data-view="roster" aria-pressed="false">Roster</button>
        </div>
        <div id="ej-content" aria-live="polite"></div>
      </main>
    </div>
  </div>
</div>
<script type="application/json" id="expedition-journal-catalog">@json($catalog, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)</script>
</body>
</html>
