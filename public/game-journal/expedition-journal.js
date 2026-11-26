(() => {
  "use strict";

  const root = document.getElementById("bastion-expedition-journal");
  const catalog = JSON.parse(document.getElementById("expedition-journal-catalog").textContent);
  const byId = (id) => root.querySelector("#ej-" + id);
  const content = byId("content");
  const bridge = typeof window.hailstone?.post === "function" ? window.hailstone : null;
  const modes = new Set(["normal", "hard", "vigil", "copium"]);
  const maxRosterAge = 30_000;
  const requestTimeout = 10_000;
  const reasons = {
    leader_only: "Ask the roster leader to check eligibility.",
    raid_required: "Assemble a raid to request this mode.",
    group_required: "Assemble a group to request this mode.",
    too_few_members: "The roster is below the minimum size.",
    too_many_members: "The roster exceeds the maximum size.",
    level_requirement: "Minimum level requirement",
    level_spread: "Level range requirement",
    active_shared_task: "Assigned to another shared task",
    active_expedition: "Assigned to another expedition",
    replay_lockout: "Replay lockout",
    request_lockout: "Request lockout",
    event_lockout: "Encounter lockout",
    roster_changed: "Roster changed. Refresh to check again.",
    roster_sealed: "The active run has a sealed roster.",
    records_unavailable: "Some roster records are unavailable.",
    cursor_occupied: "Stow the item on your cursor before entering.",
    admission_pending: "Hail the Archivist to check admission.",
  };
  const snapshots = new Map();
  const pending = new Map();
  const view = { destination: "eclipse", mode: "normal", tab: "overview", relicId: null };
  let characterName = "";
  let renderedPane = "";
  let displayedClock = "";

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }

  function number(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }

  function currentMode() {
    return view.destination === "eclipse" ? view.mode : view.destination;
  }

  function requestKey(mode, relicId) {
    return mode === "copium" && relicId ? mode + ":" + relicId : mode;
  }

  function readCatalog(mode) {
    return catalog.modes[mode === "hard" ? "bloodbound" : mode];
  }

  function rows(values) {
    return '<dl class="ej-rows">' + values.map(([label, value]) =>
      "<div><dt>" + escape(label) + "</dt><dd>" + escape(value) + "</dd></div>").join("") + "</dl>";
  }

  function libraryLink(label) {
    return '<a data-library href="' + escape(catalog.libraryUrl) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
  }

  function card(title, body) {
    return '<section class="ej-card"><h3>' + title + "</h3>" + body + "</section>";
  }

  function details(id, label, body) {
    return '<details data-detail="' + id + '"><summary>' + label + "</summary>" + body + "</details>";
  }

  function duration(seconds) {
    if (seconds <= 0) return "Expired";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds % 86400 / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    if (!days && !hours && !minutes) return "Less than 1m left";
    return [days && days + "d", hours && hours + "h", minutes && minutes + "m"].filter(Boolean).join(" ") + " left";
  }

  function remaining(snapshot, deadline) {
    const now = number(snapshot?.data.serverNow);
    if (!now || !number(deadline)) return null;
    return deadline - now - Math.floor((performance.now() - snapshot.receivedAt) / 1000);
  }

  function canRejoin(snapshot) {
    const run = snapshot?.data.run;
    const seconds = remaining(snapshot, run?.expiresAt);
    return run?.state === "rejoin" && (seconds === null || seconds > 0);
  }

  function replayState(snapshot) {
    const replay = snapshot?.data.replay;
    const seconds = remaining(snapshot, replay?.expiresAt);
    if (replay?.state === "locked" && seconds !== null && seconds <= 0) return "unavailable";
    return replay?.state ?? "unavailable";
  }

  function rosterStatus(snapshot) {
    if (!snapshot?.data.roster) return { state: "unavailable" };
    if (performance.now() - snapshot.receivedAt >= maxRosterAge) return { state: "stale" };
    return snapshot.data.roster;
  }

  function unlockLabel(unlock, info) {
    if (unlock?.state === "pending") return "Offering accepted";
    if (unlock?.state === "unlocked") return "Unlocked";
    if (unlock?.state === "not_required") return "None required";
    if (unlock?.state !== "locked") return "Unavailable";
    if (info.unlock.kind === "writ") return "Writ required";
    const quantities = Array.isArray(unlock.relics) ? unlock.relics : [];
    const found = info.unlock.items.filter((item) =>
      quantities.some((relic) => relic.id === item.id && number(relic.quantity) > 0));
    return quantities.length ? found.length + " of " + info.unlock.items.length + " relics held" : "Admission relics required";
  }

  function runHeadline(mode, snapshot, info) {
    const data = snapshot?.data;
    if (!data && pending.has(mode)) return ["Checking availability", "Reading your character’s status from Bastion."];
    if (!data) {
      return mode === "vigil"
        ? ["Collect the four raid relics", "Check personal status and group eligibility at the Archivist."]
        : ["Check availability at the Archivist", "Personal status and roster eligibility are unavailable."];
    }
    if (canRejoin(snapshot)) {
      const assignment = mode !== "vigil" && data.run.sealed ? "the sealed " + info.label + " raid" : "this " + info.label + " run";
      const note = data.run.reason === "cursor_occupied" ? reasons.cursor_occupied
        : "You are still assigned to " + assignment + ". The replay timer applies to fresh requests.";
      return ["Rejoin your saved run", note];
    }
    if (data.unlock?.state === "pending") return ["Follow up on your request", "The Archivist recorded an offering for this run. Hail to check its status."];
    if (replayState(snapshot) === "locked") return ["Fresh request on replay", "Your replay lockout applies to this mode."];
    if (data.unlock?.state === "locked") {
      if (mode === "hard") return ["Unlock Bloodbound requests", "The requester needs to redeem a Blood-Sealed Writ with the Archivist."];
      return ["Prepare your admission relics", "The raid leader needs all four relics for a first Normal request. Midnight Vigil supplies them."];
    }
    if (rosterStatus(snapshot).state === "blocked") return ["Fresh request blocked", "The server found a roster blocker. Open Roster for details."];
    if (data.run?.state === "none" && replayState(snapshot) === "clear" && ["unlocked", "not_required"].includes(data.unlock?.state)) {
      const roster = rosterStatus(snapshot);
      if (roster.state === "ready" && roster.kind === "request") {
        return ["Ready to request", "The server preflight cleared the current roster. The Archivist confirms admission when you ask."];
      }
      return ["Personal checks clear", "Ask the Archivist to validate the roster before a fresh request."];
    }
    return ["Check availability at the Archivist", "Bastion could not verify every personal requirement."];
  }

  function raidEntry(mode, snapshot, info) {
    if (canRejoin(snapshot)) {
      return "Return to the Archivist of the Eclipse and say <strong>" + escape(info.enterKeyword) + "</strong> while you still belong to the shared task.";
    }
    const unlock = snapshot?.data.unlock?.state;
    if (unlock === "pending") return "Hail the Archivist to follow up on the recorded offering.";
    if (unlock === "locked") {
      return mode === "hard"
        ? "Give one Blood-Sealed Writ of the Last Eclipse to the Archivist to unlock Bloodbound requests."
        : "Hand all four different relics to the Archivist together once the raid is assembled.";
    }
    const request = info.requestKeywords.map((keyword) => "<strong>" + escape(keyword) + "</strong>").join(" or ");
    return "An unlocked leader says " + request + " to request. Members say <strong>" + escape(info.enterKeyword) + "</strong>.";
  }

  function relicList(items, inventory) {
    const possessions = new Map(Array.isArray(inventory) ? inventory.map(({id, quantity}) => [id, number(quantity)]) : []);
    return "<ul>" + items.map((item) => {
      const count = possessions.get(item.id);
      const owned = count == null ? "" : count > 0 ? " · Held" : " · Needed";
      return "<li>" + escape(item.name + owned) + "</li>";
    }).join("") + "</ul>";
  }

  function runPanel(mode, snapshot, info) {
    const [headline, note] = runHeadline(mode, snapshot, info);
    const run = snapshot?.data.run;
    const replay = snapshot?.data.replay;
    const runTime = remaining(snapshot, run?.expiresAt);
    const replayTime = remaining(snapshot, replay?.expiresAt);
    const saved = canRejoin(snapshot) ? runTime === null ? "Available" : duration(runTime)
      : run?.state === "none" ? "No saved run" : runTime !== null && runTime <= 0 ? "Expired" : "Unavailable";
    const replayLabel = replayState(snapshot) === "clear" ? "Clear"
      : replayState(snapshot) === "locked" ? replayTime === null ? "Locked" : duration(replayTime) : "Unavailable";
    let entry = mode === "vigil"
      ? "The group leader says <strong>vigil</strong> to request. Members say <strong>enter vigil</strong> to enter or return while assigned."
      : raidEntry(mode, snapshot, info);
    if (mode === "vigil") entry += " If an eligible saved expedition is available, its leader can restore it through DZ Manager.";
    return '<section class="ej-card ej-state"><p class="ej-kicker">Tonight</p><h3>' + headline +
      '</h3><p class="ej-dim">' + note + "</p>" +
      rows([["Saved run", saved], ["Your " + info.replaySeconds / 3600 + "h replay", replayLabel]]) +
      details("entry", "Entry instructions", "<p>" + entry + "</p>") + "</section>";
  }

  function accessPanel(mode, info, snapshot) {
    const isVigil = mode === "vigil";
    const unlock = snapshot?.data.unlock;
    const size = info.minRoster + "–" + info.maxRoster + " characters";
    const tuning = info.tunedFor || info.label;
    const access = [[isVigil ? "Group size" : "Raid size", size],
      [isVigil ? "Minimum level" : "Difficulty", isVigil ? info.minLevel : tuning],
      ["Instance length", info.instanceSeconds / 3600 + " hours"]];
    if (!isVigil) access.push(["Your request unlock", unlockLabel(unlock, info)]);
    const requirements = mode === "hard"
      ? "<p>Redeem one Blood-Sealed Writ of the Last Eclipse. This permanently unlocks Bloodbound and TOFS raid requests for that character.</p>"
      : "<p>On the first request, the leader hands in all four relics together. This unlocks Normal permanently for that character and requests the raid.</p>" +
        relicList(info.unlock.items, unlock?.relics) + "<p>If the Archivist already accepted an offering, hail to check its status.</p>";
    return card("Entry &amp; access", "<p>" + escape(catalog.entry.name) + '</p><p class="ej-dim">' +
      escape(catalog.entry.location) + "</p>" + rows(access) +
      (isVigil ? "" : details("unlock", "Unlock requirements",
        "<p>Only the requester needs the permanent flag. Characters of any level can join.</p>" + requirements)));
  }

  function encounterGuide(mode, info, expanded) {
    const isVigil = mode === "vigil";
    const heading = expanded && !isVigil ? "Four district guardians" : "Quick encounter guide";
    const note = isVigil
      ? "Clear Mistmoore servants to recover four different relics for a first Normal raid request."
      : "Clear each district to call out its guardian. The four districts can be tackled in any order.";
    const guide = info.guide.map((entry) => {
      const label = escape(entry.title);
      const title = entry.url && !bridge
        ? '<a href="' + escape(entry.url) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>"
        : label;
      return "<div><h4>" + title + "</h4><p>" + escape(entry.summary) + "</p></div>";
    }).join("");
    const replay = isVigil ? "The replay timer begins when the group accepts the expedition."
      : "Fresh requests go on a 72-hour replay timer once the roster seals. The first guardian normally seals it" +
        (mode === "hard" ? ", with a separate Bloodbound encounter able to seal it earlier" : "") + ".";
    const footer = expanded
      ? '<div class="ej-note"><p>' + replay + "</p><p>Full guides and rewards are in the " + libraryLink("Bastion Library") + ".</p></div>"
      : "";
    const body = guide ? '<div class="ej-guardians">' + guide + "</div>" : '<p class="ej-note ej-dim">No published encounter guide is available for this mode.</p>';
    return card(heading, '<p class="ej-dim">' + note + "</p>" + body + footer);
  }

  function overview(mode, snapshot, info) {
    const admission = mode === "vigil" ? card("Admission relics", relicList(readCatalog("normal").unlock.items,
      snapshot?.data.unlock?.relics)) : "";
    return '<div class="ej-stack"><div class="ej-columns">' + runPanel(mode, snapshot, info) +
      accessPanel(mode, info, snapshot) + "</div>" + encounterGuide(mode, info, false) + admission + "</div>";
  }

  function renderRoster(mode, snapshot) {
    const roster = rosterStatus(snapshot);
    const reason = Object.hasOwn(reasons, roster.reason) ? reasons[roster.reason] : "";
    const members = Array.isArray(roster.members) ? roster.members : [];
    const savedRun = roster.kind === "run";
    const eligible = members.filter((member) => member.state === "eligible").length;
    const blocked = members.filter((member) => member.state === "blocked").length;
    let note = "The Archivist validates the current roster when you request.";
    if (roster.state === "stale") note = "Refresh to check the current roster.";
    else if (!snapshot && pending.has(mode)) note = "Checking roster eligibility.";
    else if (savedRun) note = "Assigned members can return while the run is active.";
    else if (members.length) note = "Refresh after a roster change.";
    const data = members.map((member) => {
      const available = member.state === "eligible";
      const declined = member.state === "blocked";
      let status = Object.hasOwn(reasons, member.reason) ? reasons[member.reason]
        : available ? (savedRun ? "Can rejoin" : "Pass") : declined ? "Blocked" : "Unavailable";
      const time = remaining(snapshot, member.expiresAt);
      if (time !== null && declined) status += " · " + duration(time);
      return "<tr><td>" + escape(member.name) + (member.isLeader === true ? " · Leader" : "") + '</td><td class="' +
        (available ? "ej-green" : declined ? "ej-red" : "ej-dim") + '">' + escape(status) + "</td></tr>";
    }).join("");
    const table = data ? '<table class="ej-table"><thead><tr><th scope="col">Character</th><th scope="col">Server status</th></tr></thead><tbody>' +
      data + "</tbody></table>" : "";
    let heading = "Roster eligibility";
    if (members.length) {
      heading = savedRun ? members.length + " assigned · saved run"
        : eligible + " of " + members.length + " pass" + (blocked ? " · " + blocked + " blocked" : "");
    }
    return card(heading, '<p class="ej-dim">' + (reason || note) + "</p>" + table);
  }

  const creditLabels = { credited: "Credited", uncredited: "Credit required", unavailable: "Unavailable" };
  const rewardLabels = {
    available: "Available", lore_conflict: "Lore conflict", unavailable: "Availability unknown",
    credit_required: "Boss credit required", relic_required: "Relic required",
  };

  function renderCopium() {
    const list = snapshots.get("copium")?.data.relics;
    if (!Array.isArray(list) || !list.length) {
      const note = pending.has("copium") ? "Checking relics and boss credit." : "Relic inventory and boss credit are unavailable.";
      return card("Redemption status unavailable", '<p class="ej-dim">' + note + "</p>");
    }
    const choices = list.map((relic) => {
      const id = number(relic.relicId);
      if (!id) return "";
      const count = number(relic.quantity);
      return '<option value="' + id + '"' + (id === view.relicId ? " selected" : "") + ">" +
        escape(relic.name) + (count ? " · " + count + " held" : "") + "</option>";
    }).join("");
    const picker = '<div class="ej-relic-picker"><label for="ej-relic">Relic</label><select id="ej-relic">' + choices + "</select></div>";
    const key = requestKey("copium", view.relicId);
    const detail = snapshots.get(key)?.data.relic;
    const relic = detail || list.find((entry) => entry.relicId === view.relicId);
    if (!relic) return card("Choose a relic", picker);
    const count = number(relic.quantity);
    let headline = "Redemption status unavailable";
    if (relic.credit === "uncredited") headline = "Boss credit required";
    else if (relic.credit === "credited" && count !== null) headline = count ? "Ready to visit Copium" : "Relic needed";
    const creditText = relic.relicId === 170009 ? "Successfully rescue Jelvan in Anguish." : "Recorded credit for " + escape(relic.name) + ".";
    const rewards = Array.isArray(detail?.rewards) ? detail.rewards : [];
    const rewardList = rewards.map((reward) => {
      const itemId = number(reward.itemId);
      const label = Object.hasOwn(rewardLabels, reward.availability) ? rewardLabels[reward.availability] : "Availability unknown";
      const highlight = reward.availability === "available" ? "ej-green" : reward.availability === "lore_conflict" ? "ej-red" : "";
      return "<li><span>" + escape(reward.name || "Item") + '<small class="' + highlight + '">' +
        label + "</small></span>" + (itemId ? "<code>" + itemId + "</code>" : "") + "</li>";
    }).join("");
    const rewardStatus = pending.has(key) ? "Checking reward choices." : "Reward choices are unavailable.";
    const tracker = '<section class="ej-card ej-state"><p class="ej-kicker">' + escape(relic.name) + "</p><h3>" +
      headline + '</h3><p class="ej-dim">Master Artificer Copium · Plane of Knowledge</p>' +
      rows([["Inventory", count === null ? "Unavailable" : count + " held"],
        ["Boss credit", Object.hasOwn(creditLabels, relic.credit) ? creditLabels[relic.credit] : "Unavailable"]]) + "</section>";
    const credit = card("Exact credit", "<p>" + creditText + "</p>" + rows([["Relic", relic.relicId],
      ["Achievement", relic.achievementId], ["Component", relic.componentId], ["Component type", relic.componentType]]));
    return '<div class="ej-stack">' + card("Choose a relic", picker) + '<div class="ej-columns">' + tracker + credit +
      "</div>" + card(rewards.length ? rewards.length + " relic reward choices" : "Relic reward choices",
        rewardList ? '<p class="ej-dim">Copium checks credit, inventory and lore conflicts when you claim a reward.</p><ul class="ej-rewards">' +
          rewardList + "</ul>" : '<p class="ej-dim">' + rewardStatus + "</p>") + "</div>";
  }

  function render() {
    const mode = currentMode();
    const raid = view.destination === "eclipse";
    const vigil = mode === "vigil";
    const snapshot = snapshots.get(mode);
    root.querySelector(".ej-hero").dataset.destination = view.destination;
    byId("eyebrow").textContent = raid ? "Castle Mistmoore / Raid" : vigil ? "Castle Mistmoore / Group" : "Relic redemption";
    byId("title").innerHTML = raid ? "The Hour of the<br>Last Eclipse" : vigil ? "The Archivist’s<br>Midnight Vigil" : "Copium Tracker";
    byId("subtitle").textContent = raid ? "What can we run tonight?" : vigil ? "The route to your first Normal raid" : "Check boss credit and compare relic rewards";
    byId("session").dataset.live = String(Boolean(snapshot));
    byId("character").textContent = snapshot ? (characterName || "Live character")
      : pending.has(mode) ? "Checking character" : "Guide only";
    const refresh = root.querySelector("[data-refresh]");
    refresh.hidden = !bridge;
    refresh.disabled = pending.has(mode) || (mode === "copium" && pending.has(requestKey(mode, view.relicId)));
    byId("modes").hidden = !raid;
    byId("tabs").hidden = mode === "copium";
    root.querySelectorAll("[data-destination], [data-mode], [data-view]").forEach((button) => {
      const { destination, mode: difficulty, view: tab } = button.dataset;
      const active = destination === view.destination || difficulty === view.mode || tab === view.tab;
      button.setAttribute("aria-pressed", String(active));
    });
    const pane = mode + ":" + view.tab;
    const open = renderedPane === pane
      ? [...content.querySelectorAll("details[open]")].map((entry) => entry.dataset.detail) : [];
    const pickerFocused = document.activeElement?.id === "ej-relic";
    const info = readCatalog(mode);
    content.innerHTML = mode === "copium" ? renderCopium()
      : view.tab === "roster" ? renderRoster(mode, snapshot)
        : view.tab === "encounters" ? encounterGuide(mode, info, true) : overview(mode, snapshot, info);
    for (const detail of content.querySelectorAll("details")) detail.open = open.includes(detail.dataset.detail);
    if (pickerFocused) byId("relic")?.focus({ preventScroll: true });
    renderedPane = pane;
    displayedClock = clockKey();
  }

  function clockKey() {
    const snapshot = snapshots.get(currentMode());
    if (!snapshot || currentMode() === "copium") return "";
    const deadlines = [snapshot.data.run?.expiresAt, snapshot.data.replay?.expiresAt,
      ...(Array.isArray(snapshot.data.roster?.members) ? snapshot.data.roster.members.map((member) => member.expiresAt) : [])];
    return JSON.stringify([rosterStatus(snapshot).state, ...deadlines.map((deadline) => {
      const seconds = remaining(snapshot, deadline);
      return seconds === null ? null : duration(seconds);
    })]);
  }

  function stopRequest(key) {
    clearTimeout(pending.get(key));
    pending.delete(key);
  }

  function request(mode, relicId = null) {
    if (!bridge) return;
    const key = requestKey(mode, relicId);
    if (pending.has(key)) return;
    pending.set(key, setTimeout(() => {
      pending.delete(key);
      snapshots.delete(key);
      render();
    }, requestTimeout));
    bridge.post("BJR1:refresh:" + key);
  }

  function chooseRelic() {
    const relics = snapshots.get("copium")?.data.relics;
    if (!Array.isArray(relics)) return;
    const current = relics.find((relic) => relic.relicId === view.relicId);
    const choice = current || relics.find((relic) => number(relic.quantity) > 0) ||
      relics.find((relic) => relic.relicId === 170009) || relics[0];
    view.relicId = number(choice?.relicId);
    if (view.relicId) request("copium", view.relicId);
  }

  function receive(message) {
    if (typeof message !== "string" || message.length > 65535) return;
    let packet;
    try {
      packet = JSON.parse(message);
    } catch {
      return;
    }
    if (packet?.version !== 1) return;
    const mode = packet.mode;
    if (packet.type === "expeditionJournalAvailable" && mode == null) {
      request(currentMode());
      render();
      return;
    }
    if (packet.type === "expeditionJournalUnavailable" && mode == null) {
      for (const key of pending.keys()) stopRequest(key);
      snapshots.clear();
      characterName = "";
      view.relicId = null;
      render();
      return;
    }
    if (!modes.has(mode)) return;
    if (packet.type === "expeditionJournalUnavailable") {
      const key = requestKey(mode, number(packet.relicId));
      stopRequest(key);
      snapshots.delete(key);
    } else if (packet.type === "expeditionJournalStatus" && packet.state && typeof packet.state === "object") {
      const data = packet.state;
      const relic = mode === "copium" ? number(data.relic?.relicId) : null;
      if (mode === "copium" && !relic && !Array.isArray(data.relics)) return;
      if (mode !== "copium" && !data.unlock && !data.run && !data.replay) return;
      const key = requestKey(mode, relic);
      if (!pending.has(key)) return;
      if (typeof data.character === "string") characterName = data.character.slice(0, 64);
      stopRequest(key);
      if (mode === "copium" && !relic) {
        for (const stored of snapshots.keys()) {
          if (stored.startsWith("copium:")) snapshots.delete(stored);
        }
      }
      snapshots.set(key, { data, receivedAt: performance.now() });
      if (mode === "copium" && !relic && currentMode() === mode) chooseRelic();
    } else {
      return;
    }
    if (mode === currentMode()) render();
  }

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-library]") && bridge) {
      event.preventDefault();
      bridge.post("BJR1:open-library");
      return;
    }
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const before = currentMode();
    if (button.hasAttribute("data-refresh")) request(before);
    if (button.dataset.destination) {
      view.destination = button.dataset.destination;
      view.tab = "overview";
    }
    if (button.dataset.mode) view.mode = button.dataset.mode;
    if (button.dataset.view) view.tab = button.dataset.view;
    const after = currentMode();
    if (before !== after || (button.dataset.view === "roster" && rosterStatus(snapshots.get(after)).state === "stale")) request(after);
    if (button.dataset.destination || button.dataset.mode || button.dataset.view || button.hasAttribute("data-refresh")) render();
  });

  root.addEventListener("change", (event) => {
    if (event.target.id !== "ej-relic") return;
    view.relicId = number(Number(event.target.value));
    if (view.relicId) request("copium", view.relicId);
    render();
  });

  if (bridge) {
    bridge.onmessage = receive;
    bridge.post("BJR1:ready");
    request("normal");
    setInterval(() => {
      if (displayedClock !== clockKey()) render();
    }, 1000);
  }
  render();
})();
