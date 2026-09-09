<template>
  <div class="w-max bg-white text-md min-w-[280px]">
    <div class="flex border-b border-gray-200">
      <button class="tab" :class="{ '-active': tab === 'main' }" @click="tab = 'main'">
        Actions
      </button>
      <button
        class="tab"
        :class="{ '-active': isCoverageTab }"
        @click="tab = 'coverage'"
      >
        Coverage{{ hasMetaWaiting ? " •" : "" }}
      </button>
    </div>
    <div class="px-2 py-3">
    <template v-if="tab === 'main'">
      <p class="text-center" v-if="currentSoftware">
        Currently detecting
        <span class="font-bold text-purple-500">{{ currentSoftware }}</span>
      </p>
      <p class="text-center" v-else>No known software detected</p>
      <div v-if="currentSoftware === 'carde'" class="flex justify-center mt-2">
        <button
          class="button"
          @click="extractCardePlayers"
          :disabled="isLoading"
        >
          Extract players
        </button>
      </div>
      <div v-if="canExtractSeating" class="flex justify-center mt-2">
        <button class="button" @click="extractSeating" :disabled="isLoading">
          Extract seating
        </button>
      </div>
      <div v-if="canExtractHeroes" class="flex justify-center mt-2">
        <button class="button" @click="extractHeroes" :disabled="isLoading">
          Extract heroes
        </button>
      </div>
      <div v-else-if="canExtractResults" class="flex justify-center mt-2">
        <button class="button" @click="extractResults" :disabled="isLoading">
          Extract results
        </button>
      </div>
      <div v-else-if="canExtractStandings" class="flex justify-center mt-2">
        <button class="button" @click="extractStanding" :disabled="isLoading">
          Extract standings
        </button>
      </div>
      <p
        v-if="
          currentSoftware &&
          currentSoftware !== 'carde' &&
          !canExtractHeroes &&
          !canExtractResults &&
          !canExtractStandings
        "
      >
        No action possible on this page
      </p>
      <div v-if="isLoading" class="loader"></div>
      <p v-if="message" class="mt-2">{{ message }}</p>
    </template>
    <template v-if="tab === 'coverage'">
      <p v-if="!hasCoverageActions" class="text-sm text-center text-gray-600">
        Open a Carde event page to use these.
      </p>
      <div v-if="canExtractMeta" class="flex justify-center">
        <button class="button" @click="extractLorcanaMeta">Extract meta</button>
      </div>
      <div v-if="canExtractHistory" class="flex justify-center mt-2">
        <button class="button" @click="openHistory">Player history</button>
      </div>
      <div
        v-if="metaState === 'loading'"
        class="flex flex-col items-center mt-2"
      >
        <div class="loader"></div>
        <p class="mt-2 text-sm text-center text-gray-600">
          Fetching all decks from carde… this can take up to a minute. You can
          close this popup, the result will be kept.
        </p>
      </div>
      <div v-else-if="metaState === 'done' && metaTsv" class="mt-2">
        <template v-if="isMetaForCurrentEvent">
          <div class="flex justify-center gap-2">
            <button class="button" @click="copyMeta">
              Copy meta ({{ metaCount }})
            </button>
            <button class="button-secondary" @click="dismissMeta">
              Dismiss
            </button>
          </div>
          <p v-if="metaTimeLabel" class="mt-1 text-xs text-center text-gray-500">
            Extracted at {{ metaTimeLabel }}
          </p>
          <textarea
            readonly
            :value="metaTsv"
            rows="3"
            class="w-full p-1 mt-1 text-xs border rounded"
          ></textarea>
        </template>
        <div v-else class="flex flex-col items-center">
          <p class="text-sm text-center text-gray-600">
            A meta extraction from another event is still stored.
          </p>
          <button class="mt-2 button-secondary" @click="dismissMeta">
            Dismiss
          </button>
        </div>
      </div>
      <p v-if="message" class="mt-2 text-sm text-center">{{ message }}</p>
    </template>
    <template v-if="tab === 'history'">
      <div v-if="historyState === 'loading'" class="flex flex-col items-center">
        <div class="loader"></div>
        <p class="mt-2 text-sm text-center text-gray-600">
          Reading every round of the event…
        </p>
      </div>
      <template v-else-if="historyState === 'ready'">
        <p class="text-sm text-center text-gray-600">
          Pick a player to copy their history
        </p>
        <input
          v-model="historySearch"
          type="text"
          placeholder="Search a player"
          class="w-[260px] p-1 mt-2 text-sm border rounded"
        />
        <ul class="mt-2 w-[260px] max-h-[240px] overflow-y-auto">
          <li v-for="player in filteredHistoryPlayers" :key="player.id">
            <button
              class="w-full px-2 py-1 text-sm text-left rounded hover:bg-purple-100"
              @click="selectHistoryPlayer(player)"
            >
              {{ player.name }}
            </button>
          </li>
          <li
            v-if="filteredHistoryPlayers.length === 0"
            class="px-2 py-1 text-sm text-gray-500"
          >
            No player found
          </li>
        </ul>
      </template>
      <p v-if="message" class="mt-2 text-sm text-center">{{ message }}</p>
      <button
        class="block mt-3 ml-auto text-xs text-purple-500 underline hover:text-purple-700"
        @click="tab = 'coverage'"
      >
        Back to coverage
      </button>
    </template>
    </div>
  </div>
</template>

<script lang="ts">
import "./style.css";
import { defineComponent, ref } from "vue";
import { usePath } from "@/use/usePath";

export default defineComponent({
  name: "App",
  setup() {
    const {
      currentSoftware,
      canExtractResults,
      canExtractHeroes,
      canExtractStandings,
      canExtractMeta,
      canExtractSeating,
      canExtractHistory,
      currentEventId,
    } = usePath();

    const token = ref("");
    chrome.storage.local.get("token", function ({ token: value }) {
      token.value = value;
      console.log("Loaded token from storage", value);
    });

    return {
      currentSoftware,
      canExtractResults,
      canExtractHeroes,
      canExtractStandings,
      canExtractMeta,
      canExtractSeating,
      canExtractHistory,
      currentEventId,
      tab: ref("main"),
      message: ref(""),
      isLoading: ref(false),
      historyState: ref(""),
      historyPlayers: ref([]),
      historyMatches: ref([]),
      historySearch: ref(""),
      metaState: ref(""),
      metaTsv: ref(""),
      metaCount: ref(0),
      metaAt: ref(0),
      metaEventId: ref(null),
      token,
    };
  },
  methods: {
    async extractResults() {
      this.isLoading = true;
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) return;
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function:
            this.currentSoftware === "gem"
              ? extractResultGem
              : extractResultCarde,
          args: this.currentSoftware === "gem" ? [] : [this.token ?? ""],
        },
        (results: any) => {
          const { result } = results[0];
          navigator.clipboard.writeText(JSON.stringify(result.value));
          this.message = result.message;
          if (result.errorCount === 0) {
            setTimeout(() => {
              this.message = "";
            }, 2000);
          }
          this.isLoading = false;
        }
      );
    },
    async extractHeroes() {
      this.isLoading = true;
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) return;
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: exportHeroes,
        },
        (results: any) => {
          const { result } = results[0];
          this.isLoading = false;
          navigator.clipboard.writeText(JSON.stringify(result));
        }
      );
    },
    async extractStanding() {
      this.isLoading = true;
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) return;
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: extractStandingCarde,
          args: [this.token ?? ""],
        },
        (results: any) => {
          const { result } = results[0];
          navigator.clipboard.writeText(JSON.stringify(result.value));
          this.message = result.message;
          if (result.errorCount === 0) {
            setTimeout(() => {
              this.message = "";
            }, 2000);
          }
          this.isLoading = false;
        }
      );
    },
    async extractSeating() {
      this.isLoading = true;
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) {
        this.isLoading = false;
        return;
      }
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: extractSeatingCarde,
          args: [this.token ?? ""],
        },
        (results: any) => {
          const { result } = results[0];
          // Nothing usable to copy when the round could not be resolved.
          if (result.errorCount === 0) {
            navigator.clipboard.writeText(JSON.stringify(result.value));
            setTimeout(() => {
              this.message = "";
            }, 2000);
          }
          this.message = result.message;
          this.isLoading = false;
        }
      );
    },
    // Walking every round is a handful of sequential requests, so it stays in the popup (like
    // the seating) rather than going through the service worker as the meta extraction does.
    async openHistory() {
      this.tab = "history";
      this.message = "";
      this.historySearch = "";
      this.historyState = "loading";
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) {
        this.historyState = "";
        return;
      }
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: fetchCardeHistory,
          args: [this.token ?? ""],
        },
        (results: any) => {
          const result = results?.[0]?.result;
          // Without this the popup would stay stuck on the loader.
          if (!result) {
            this.historyState = "";
            this.message =
              chrome.runtime.lastError?.message || "Extraction failed";
            return;
          }
          if (result.errorCount !== 0) {
            this.historyState = "";
            this.message = result.message;
            return;
          }
          this.historyPlayers = result.value.players;
          this.historyMatches = result.value.matches;
          this.historyState = "ready";
          this.message = result.message;
        }
      );
    },
    selectHistoryPlayer(player) {
      navigator.clipboard.writeText(
        buildHistoryTsv(player, this.historyMatches)
      );
      this.message = `Copied ${player.name} to clipboard`;
    },
    async extractCardePlayers() {
      this.isLoading = true;
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) return;
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: extractPlayersCarde,
          args: [this.token ?? ""],
        },
        (results: any) => {
          const { result } = results[0];
          navigator.clipboard.writeText(result.value.map((p) => `${p.gameId}\t${p.name}`).join("\n"));
          this.message = result.message;
          if (result.errorCount === 0) {
            setTimeout(() => {
              this.message = "";
            }, 2000);
          }
          this.isLoading = false;
        }
      );
    },
    async extractLorcanaMeta() {
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) return;
      const [, eventId] = (tab.url || "").match(/\/events\/(\d+)/) || [];
      // Triggered in the service worker: it survives the popup being closed.
      this.metaState = "loading";
      this.metaTsv = "";
      this.message = "";
      chrome.runtime.sendMessage({
        action: "extractMeta",
        tabId: tab.id,
        eventId,
      });
    },
    async copyMeta() {
      try {
        await navigator.clipboard.writeText(this.metaTsv);
        this.message = `Copied ${this.metaCount} decks to clipboard`;
        setTimeout(() => {
          this.message = "";
        }, 2000);
      } catch {
        this.message = "Copy failed — click inside the popup, then retry";
      }
    },
    dismissMeta() {
      chrome.storage.local.remove(["metaResult", "metaStatus"]);
      this.metaState = "";
      this.metaTsv = "";
      this.metaCount = 0;
      this.metaAt = 0;
      this.metaEventId = null;
      this.message = "";
    },
    loadMetaFromStorage() {
      chrome.storage.local.get(
        ["metaStatus", "metaResult"],
        ({ metaStatus, metaResult }) => {
          const state = metaStatus?.state || "";
          // Safeguard: a too-old "loading" state (SW killed) must not block the UI.
          const isStale =
            state === "loading" && Date.now() - (metaStatus?.at || 0) > 180000;
          this.metaState = isStale ? "" : state;
          if (state === "error") {
            this.message = metaStatus.message || "Extraction failed";
          }
          if (metaResult) {
            this.metaTsv = metaResult.tsv || "";
            this.metaCount = metaResult.count || 0;
            this.metaAt = metaResult.at || 0;
            this.metaEventId = metaResult.eventId ?? null;
          } else {
            // Dismissed or never extracted: without this the refs keep the last result.
            this.metaTsv = "";
            this.metaCount = 0;
            this.metaAt = 0;
            this.metaEventId = null;
          }
        }
      );
    },
  },
  computed: {
    // Both coverage extractions are Carde-only, so the tab has nothing to offer anywhere else.
    hasCoverageActions() {
      return this.canExtractMeta || this.canExtractHistory;
    },
    // The player picker is a step inside the coverage tab, so it keeps that tab highlighted.
    isCoverageTab() {
      return this.tab === "coverage" || this.tab === "history";
    },
    // The meta extraction outlives the popup, so the main tab has to hint the result is ready:
    // it is no longer displayed there.
    hasMetaWaiting() {
      return (
        this.metaState === "done" && !!this.metaTsv && this.isMetaForCurrentEvent
      );
    },
    filteredHistoryPlayers() {
      const search = normalize(this.historySearch).trim();
      if (!search) return this.historyPlayers;
      return this.historyPlayers.filter((player) =>
        normalize(player.name).includes(search)
      );
    },
    // The stored result outlives the event it was extracted from, so only offer it on that
    // event. When either id is unknown there is nothing to compare: keep showing it.
    isMetaForCurrentEvent() {
      if (!this.metaEventId || !this.currentEventId) return true;
      return String(this.metaEventId) === String(this.currentEventId);
    },
    metaTimeLabel() {
      return this.metaAt ? new Date(this.metaAt).toLocaleTimeString() : "";
    },
  },
  mounted() {
    this.loadMetaFromStorage();
    // The popup is recreated on each open: this listener dies with it (no leak).
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && (changes.metaStatus || changes.metaResult)) {
        this.loadMetaFromStorage();
      }
    });
  },
});

// Accent-insensitive, so "Herve" finds "Hervé".
function normalize(str) {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const HISTORY_HEADER = [
  "Player",
  "Round",
  "Table",
  "Opponent",
  "Opponent ID",
  "Pseudo",
  "Deck",
  "Result",
  "Score",
].join("\t");

// The Pseudo and Deck columns are emitted empty on purpose: PurpleFox resolves both from the
// opponent id on paste. Filling them by hand in the sheet overrides whatever PurpleFox knows,
// which is the way out when an opponent is unknown there or has nothing imported.
function buildHistoryTsv(player, matches) {
  const isPlayer = (seat) => seat && String(seat.id) === String(player.id);

  const rows = matches
    .filter((match) => match.seats.some(isPlayer))
    .sort((a, b) => a.order - b.order)
    .map((match) => {
      const mine = match.seats.filter(isPlayer)[0];
      const opponent = match.seats.filter((seat) => seat && !isPlayer(seat))[0];
      let result = "";
      if (!opponent) {
        result = "BYE";
      } else if (match.isComplete) {
        result =
          String(match.winnerId) === String(player.id)
            ? "W"
            : String(match.winnerId) === String(opponent.id)
            ? "L"
            : "D";
      }
      const hasScore =
        opponent && mine?.score !== null && opponent.score !== null;
      return [
        player.name,
        match.round,
        match.tableNumber,
        opponent?.name ?? "",
        opponent?.id ?? "",
        "",
        "",
        result,
        hasScore ? `${mine.score} - ${opponent.score}` : "",
      ].join("\t");
    });

  return [HISTORY_HEADER, ...rows].join("\n");
}

// Injected into the carde.io page: reads every paired round of the event and returns both the
// matches and the players met, so the popup can offer a picker without a second request.
// IMPORTANT: self-contained — must not reference any module variable.
async function fetchCardeHistory(token) {
  // Same exclusion as the seating extraction: those rounds hold seatings, not matches.
  const SEATING_ROUND_TYPES = ["PLAYER_MEETING", "RANDOM_PLAYER_MEETING"];
  const get = (url) =>
    fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Token ${token}`,
      },
      credentials: "include",
    });

  const [, eventId] = window.location.pathname.match(/\/events\/(\d+)/) || [];
  if (!eventId) {
    return {
      value: null,
      message: "Open an event page on Carde first",
      errorCount: 1,
    };
  }

  // Carde exposes no readable list of rounds: every flat route 404s, and both events/{id}/ and
  // events/{id}/tournament-phases/ answer 405 to a GET. The round navigation in the page is the
  // only source, and it carries what is needed: the id in the link, the round in its label.
  const base = "https://api.admin.carde.io/api/v2/organize";
  const links = Array.from(
    document.querySelectorAll('a[href*="/pairings/round/"]')
  );

  const seen = {};
  const pageRounds = [];
  links.forEach((link: any) => {
    const [, id] =
      (link.getAttribute("href") || "").match(/\/pairings\/round\/(\d+)/) || [];
    if (!id || seen[id]) return;
    seen[id] = true;
    pageRounds.push({ id, label: (link.textContent || "").trim() });
  });

  // The round being displayed is usually rendered as plain text rather than a link, so it would
  // otherwise be the one round missing from its own history.
  const [, currentId] =
    window.location.pathname.match(/\/pairings\/round\/(\d+)/) || [];
  if (currentId && !seen[currentId]) {
    pageRounds.push({ id: currentId, label: "" });
  }

  if (pageRounds.length === 0) {
    return {
      value: null,
      message:
        "No round found in this page. Open the pairings of any round and retry.",
      errorCount: 1,
    };
  }

  // Ids are handed out in creation order, so ascending id is play order — across phases too,
  // which the round numbers alone would not give (a top cut restarts at 1).
  pageRounds.sort((a: any, b: any) => Number(a.id) - Number(b.id));

  const SEATING_LABEL = /player\s*meeting|seating/i;
  // Only "Round 3" or "3" is a round number. Matching any digit would turn a "Top 8" label into
  // round 8, so anything else is kept as written — which reads better in the graphic anyway.
  const ROUND_LABEL = /^\s*(?:round\s*)?(\d+)\s*$/i;
  const rounds = [];
  pageRounds.forEach(({ id, label }: any) => {
    if (SEATING_LABEL.test(label)) return;
    const [, labelNumber] = label.match(ROUND_LABEL) || [];
    rounds.push({
      id,
      number: labelNumber ? Number(labelNumber) : label || rounds.length + 1,
    });
  });
  // Deliberately not re-sorted on the round number: the ascending id order set above is the real
  // play order, and a top cut restarting at 1 would jump ahead of the last swiss rounds.
  const labels = pageRounds.map((round: any) => round.label || "?").join(", ");
  const source = `${rounds.length} of ${pageRounds.length} rounds in the page [${labels}]`;

  if (rounds.length === 0) {
    return {
      value: null,
      message: "No paired round on this event",
      errorCount: 1,
    };
  }

  // Carde's field for games won per player is not documented. Try the plausible names, and if
  // none matched, report the keys actually available so the right one can be wired in.
  const SCORE_FIELDS = ["wins", "game_wins", "games_won", "match_wins", "score"];
  let relationshipKeys = null;
  let foundScore = false;

  const names = {};
  const matches = [];
  // `order` keeps the play order across phases: round_number alone would sort the first top cut
  // round before the last swiss one.
  for (let order = 0; order < rounds.length; order++) {
    const round = rounds[order];
    const response = await get(
      `https://api.admin.carde.io/api/v2/organize/tournament-rounds/${round.id}/matches-list/?round_id=${round.id}&avoid_cache=true&page=1&page_size=3000`
    );
    if (!response.ok) {
      return {
        value: null,
        message: `Error fetching round ${round.number}: ${response.statusText}`,
        errorCount: 1,
      };
    }
    const { results } = await response.json();
    (results || []).forEach((match: any) => {
      const seats = (match.player_match_relationships || []).map(
        (relationship: any) => {
          const player = relationship?.player;
          if (!player) return null;
          if (!relationshipKeys) {
            relationshipKeys = Object.keys(relationship).join(", ");
          }
          let score = null;
          for (const field of SCORE_FIELDS) {
            if (typeof relationship[field] === "number") {
              score = relationship[field];
              foundScore = true;
              break;
            }
          }
          names[player.id] = `${player.last_name}, ${player.first_name}`;
          return { id: player.id, name: names[player.id], score };
        }
      );
      matches.push({
        order,
        round: round.number,
        // Carde marks matches without a physical table (byes) with a negative number. The other
        // extractions drop those rows; a history must keep them, or the round goes missing.
        tableNumber: match.table_number < 0 ? "" : match.table_number,
        isComplete: match.status === "COMPLETE",
        winnerId: match.winning_player_id ?? null,
        seats,
      });
    });
  }

  const players = Object.keys(names)
    .map((id) => ({ id, name: names[id] }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    value: { players, matches },
    message: foundScore
      ? `${rounds.length} rounds loaded from ${source}`
      : `${rounds.length} rounds loaded from ${source}, no score field found (keys: ${
          relationshipKeys || "none"
        })`,
    errorCount: 0,
  };
}

function extractResultGem() {
  const PLAYER_REGEXP = /^(.+) \((.+)\)$/;
  const TRANSLATE = {
    "Player 1 Win": "1WIN",
    "Player 2 Win": "2WIN",
    Draw: "DRAW",
  };
  const result = {};

  // ACCEPTED RESULTS
  document.querySelectorAll(".match-row").forEach((row) => {
    const cells = row.querySelectorAll(".match-element");
    // The player cell now holds an extra "Assign Match Hero"/hero line below the
    // name, so match only the first line (the "Name (GameId)" line).
    const player1Text = (cells[1]?.innerText || "").trim().split("\n")[0].trim();
    const player2Text = (cells[2]?.innerText || "").trim().split("\n")[0].trim();
    const [, playerName1 = null, playerGameId1 = null] =
      player1Text.match(PLAYER_REGEXP) || [];
    const [, playerName2 = null, playerGameId2 = null] =
      player2Text.match(PLAYER_REGEXP) || [];

    const tableNumber = parseInt(cells[0]?.innerText);
    result[tableNumber] = {
      tableNumber,
      playerName1,
      playerGameId1,
      playerName2,
      playerGameId2,
      result: cells[3]?.querySelector("select")?.value || null,
    };
  });

  // REPORTED RESULT (NOT ACCEPTED)
  const LINE_REGEXP = "";
  let errorCount = 0;
  document.querySelectorAll("#refresh ul li").forEach((line) => {
    if (line.getAttribute("id") === "report-drops") return;
    if (line.getAttribute("id") === "report-undrop") return;
    const text = line.querySelector("span")?.innerText?.trim();
    const [rawTable, rawPlayer1, rawPlayer2] = text?.split("\n") || [];
    const [, rawTableNumber] = rawTable?.match(/Table (\d+)/) || [];
    const tableNumber = parseInt(rawTableNumber);
    if (isNaN(tableNumber)) return;
    const [, playerName1, playerGameId1] =
      rawPlayer1?.match(/^Player 1 (.*) \((.*)\)/) || [];
    const [, playerName2, playerGameId2] =
      rawPlayer2?.match(/^Player 2 (.*) \((.*)\)/) || [];

    const reportedBy1 = rawPlayer1?.match(/reported (.*)$/)?.[1];
    const reportedBy2 = rawPlayer2?.match(/reported (.*)$/)?.[1];

    if (
      reportedBy1 !== reportedBy2 &&
      reportedBy1 !== "None" &&
      reportedBy2 !== "None"
    ) {
      errorCount = errorCount + 1;
      result[tableNumber] = {
        tableNumber,
        playerName1,
        playerName2,
        playerGameId1,
        playerGameId2,
        result: null,
      };
      return;
    }
    const finalResult = reportedBy1 === "None" ? reportedBy2 : reportedBy1;
    result[tableNumber] = {
      tableNumber,
      playerName1,
      playerName2,
      playerGameId1,
      playerGameId2,
      result: TRANSLATE[finalResult] || finalResult,
    };
  });

  let message = "Copied to clipboard";
  if (errorCount > 0) {
    message = `${errorCount} errors found. Copied to clipboard`;
  }

  return { value: Object.values(result), message, errorCount };
}

async function extractResultCarde(token) {
  const [, eventId, roundId] =
    window.location.pathname.match(/\/events\/(\d+)\/pairings\/round\/(\d+)/) ||
    [];
  const url = `https://api.admin.carde.io/api/v2/organize/tournament-rounds/${roundId}/matches-list/?round_id=${roundId}&avoid_cache=true&page=1&page_size=3000`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Token ${token}`,
    },
    credentials: "include",
  });
  if (!response.ok) {
    return {
      value: [],
      message: `Error fetching data: ${response.statusText}`,
      errorCount: 1,
    };
  }
  const { results: matches } = await response.json();

  const result = matches
    .map((match: any) => {
      if (match.table_number < 0) return;
      const player1 = match?.player_match_relationships?.[0];
      const player2 = match?.player_match_relationships?.[1];
      let matchResult;
      if (match.status === "COMPLETE") {
        matchResult =
          match.winning_player_id === player1?.player?.id
            ? "1WIN"
            : match.winning_player_id === player2?.player?.id
            ? "2WIN"
            : "DRAW";
      }
      return {
        tableNumber: match.table_number,
        playerName1: player1?.player
          ? `${player1.player.last_name}, ${player1.player.first_name}`
          : null,
        playerGameId1: player1?.player?.id || null,
        playerName2: player2?.player
          ? `${player2.player.last_name}, ${player2.player.first_name}`
          : null,
        playerGameId2: player2?.player?.id || null,
        result: matchResult,
      };
    })
    .filter((m: any) => m !== undefined);

  let errorCount = 0;
  let message = "Copied to clipboard";
  if (errorCount > 0) {
    message = `${errorCount} errors found. Copied to clipboard`;
  }
  return { value: result, message, errorCount: 0 };
}

async function extractStandingCarde(token) {
  const [, eventId, roundId] =
    window.location.pathname.match(
      /\/events\/(\d+)\/standings\/round\/(\d+)/
    ) || [];
  const url = `https://api.admin.carde.io/api/v2/organize/tournament-rounds/${roundId}/standings?avoid_cache=true&page=1&page_size=3000`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Token ${token}`,
    },
    credentials: "include",
  });
  if (!response.ok) {
    return {
      value: [],
      message: `Error fetching data: ${response.statusText}`,
      errorCount: 1,
    };
  }
  const { results: players } = await response.json();

  const result = players.map((line) => {
    return {
      name: line.user_event_status?.user?.last_first,
      gameId: line.player?.id,
      standing: line.points,
      isDropped: line.user_event_status?.registration_status === "DROPPED",
      rank: line?.rank,
    };
  });

  let errorCount = 0;
  let message = "Copied to clipboard";
  if (errorCount > 0) {
    message = `${errorCount} errors found. Copied to clipboard`;
  }
  return { value: result, message, errorCount: 0 };
}

// Carde calls the R0 seating a "player meeting" round. It is not exposed under a seating
// route (that name is taken by draft seatings), so the round is found by its type, then read
// through the regular matches-list endpoint.
async function extractSeatingCarde(token) {
  const SEATING_ROUND_TYPES = ["PLAYER_MEETING", "RANDOM_PLAYER_MEETING"];
  const get = (url) =>
    fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Token ${token}`,
      },
      credentials: "include",
    });

  const [, eventId] = window.location.pathname.match(/\/events\/(\d+)/) || [];
  if (!eventId) {
    return {
      value: [],
      message: "Open an event page on Carde first",
      errorCount: 1,
    };
  }

  // Being on the pairings of a round means that round is the one wanted.
  let [, roundId] =
    window.location.pathname.match(/\/pairings\/round\/(\d+)/) || [];

  if (!roundId) {
    const phasesUrl = `https://api.admin.carde.io/api/v2/organize/events/${eventId}/tournament-phases/?avoid_cache=true`;
    const phasesResponse = await get(phasesUrl);
    if (!phasesResponse.ok) {
      return {
        value: [],
        message: `Error fetching rounds: ${phasesResponse.statusText}`,
        errorCount: 1,
      };
    }
    const phasesData = await phasesResponse.json();
    const phases = phasesData?.results || phasesData;
    if (!Array.isArray(phases)) {
      return {
        value: [],
        message: "Unexpected answer from carde when listing rounds",
        errorCount: 1,
      };
    }

    const rounds = [];
    phases.forEach((phase: any) =>
      (phase?.rounds || []).forEach((round: any) => rounds.push(round))
    );
    const seatingRound = rounds
      .filter(
        (round: any) =>
          SEATING_ROUND_TYPES.includes(round?.round_type) &&
          round?.pairings_status === "GENERATED"
      )
      .sort((a: any, b: any) => a.round_number - b.round_number)[0];

    if (!seatingRound) {
      return {
        value: [],
        message: "No player meeting round with generated pairings",
        errorCount: 1,
      };
    }
    roundId = seatingRound.id;
  }

  const url = `https://api.admin.carde.io/api/v2/organize/tournament-rounds/${roundId}/matches-list/?round_id=${roundId}&avoid_cache=true&page=1&page_size=3000`;
  const response = await get(url);
  if (!response.ok) {
    return {
      value: [],
      message: `Error fetching data: ${response.statusText}`,
      errorCount: 1,
    };
  }
  const { results: matches } = await response.json();

  const result = matches
    .map((match: any) => {
      if (match.table_number < 0) return;
      const player1 = match?.player_match_relationships?.[0];
      const player2 = match?.player_match_relationships?.[1];
      return {
        tableNumber: match.table_number,
        playerName1: player1?.player
          ? `${player1.player.last_name}, ${player1.player.first_name}`
          : null,
        playerGameId1: player1?.player?.id || null,
        playerName2: player2?.player
          ? `${player2.player.last_name}, ${player2.player.first_name}`
          : null,
        playerGameId2: player2?.player?.id || null,
      };
    })
    .filter((m: any) => m !== undefined);

  return {
    value: result,
    message: `Copied ${result.length} tables to clipboard`,
    errorCount: 0,
  };
}

async function extractPlayersCarde(token) {
  const [, eventId] = window.location.pathname.match(/\/events\/(\d+)/) || [];
  const url = `https://api.admin.carde.io/api/v2/organize/events/${eventId}/registrations-slim?avoid_cache=true&page=1&include_deaths=true&page_size=5000`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Token ${token}`,
    },
    credentials: "include",
  });
  if (!response.ok) {
    return {
      value: [],
      message: `Error fetching data: ${response.statusText}`,
      errorCount: 1,
    };
  }
  const { results: players } = await response.json();

  const result = players.filter(line => line.registration_status === 'COMPLETE' || line.registration_status === 'ELIMINATED').map((line) => {
    return {
      name: line?.user?.last_first,
      gameId: line.user?.id,
    };
  });

  let errorCount = 0;
  let message = "Copied to clipboard";
  if (errorCount > 0) {
    message = `${errorCount} errors found. Copied to clipboard`;
  }
  return { value: result, message, errorCount: 0 };
}

function exportHeroes() {
  const PLAYER_REGEXP = /^\s+(.+?) \((\d+)\)/;
  const HERO_REGEXP = /^\s+(.+)\n/;
  const result = [];
  document.querySelectorAll("ol li div.row").forEach((player) => {
    const cells = player.querySelectorAll("div");
    const [, playerName = null, playerGameId = null] =
      cells[0].children[0].innerHTML.match(PLAYER_REGEXP) || [];
    const [, hero = null] = cells[1].innerHTML.match(HERO_REGEXP) || [];
    result.push({
      name: playerName,
      gameId: playerGameId,
      hero: hero,
    });
  });
  return result;
}
</script>

<style scoped>
.button {
  @apply block bg-purple-500 text-white font-bold py-2 px-4 rounded hover:bg-purple-700 active:bg-transparent active:border-purple-500 active:text-purple-500 border border-transparent;
}
.button-secondary {
  @apply block bg-white text-purple-500 font-bold py-2 px-4 rounded border border-purple-500 hover:bg-purple-50;
}
.tab {
  @apply flex-1 py-2 px-4 text-sm font-bold text-gray-500 border-b-2 border-transparent hover:text-purple-500;
}
.tab.-active {
  @apply text-purple-500 border-purple-500;
}
.loader {
  animation: rotate 2s infinite;
  height: 50px;
  width: 50px;
}

.loader:before,
.loader:after {
  border-radius: 50%;
  content: "";
  display: block;
  height: 20px;
  width: 20px;
}
.loader:before {
  animation: ball1 2s infinite;
  @apply bg-purple-500;
  box-shadow: 30px 0 0 #ffa317;
  margin-bottom: 10px;
}
.loader:after {
  animation: ball2 2s infinite;
  background-color: "#FFA317";
  box-shadow: 30px 0 0 #814bb8;
}

@keyframes rotate {
  0% {
    transform: rotate(0deg) scale(0.8);
  }
  50% {
    transform: rotate(360deg) scale(1.2);
  }
  100% {
    transform: rotate(720deg) scale(0.8);
  }
}

@keyframes ball1 {
  0% {
    box-shadow: 30px 0 0 #ffa317;
  }
  50% {
    box-shadow: 0 0 0 #ffa317;
    margin-bottom: 0;
    transform: translate(15px, 15px);
  }
  100% {
    box-shadow: 30px 0 0 #ffa317;
    margin-bottom: 10px;
  }
}

@keyframes ball2 {
  0% {
    box-shadow: 30px 0 0 #814bb8;
  }
  50% {
    box-shadow: 0 0 0 #814bb8;
    margin-top: -20px;
    transform: translate(15px, 15px);
  }
  100% {
    box-shadow: 30px 0 0 #814bb8;
    margin-top: 0;
  }
}
</style>
