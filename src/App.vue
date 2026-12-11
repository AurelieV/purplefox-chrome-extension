<template>
  <!-- Fixed width so the popup does not jump between tabs or as messages come and go. -->
  <div class="w-[320px] bg-white text-md">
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
      <div v-if="canExtractPlayers" class="flex justify-center mt-2">
        <button
          class="button"
          @click="extractPlayers"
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
      <div v-if="canExtractStandings" class="flex justify-center mt-2">
        <button class="button" @click="extractStanding" :disabled="isLoading">
          Extract standings
        </button>
      </div>
      <p v-if="currentSoftware === 'rgn' && !canExtractResults" class="text-center mt-2">
        Open a RGN event to extract its data
      </p>
      <p
        v-else-if="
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
        <button class="button" @click="extractLorcanaMeta">
          Extract archetypes
        </button>
      </div>
      <div v-if="canExtractHistory" class="flex justify-center mt-2">
        <button class="button" @click="openHistory">
          Extract player history
        </button>
      </div>
      <div v-if="canExtractDecklist" class="flex justify-center mt-2">
        <button class="button" @click="openDecklist">Extract decklist</button>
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
          <!-- Wraps rather than overflows: "Copy archetypes (250)" and Dismiss side by side are
               within a few pixels of the popup's fixed 320, and a four-figure event would push
               Dismiss off the edge. -->
          <div class="flex flex-wrap justify-center gap-2">
            <button class="button" @click="copyMeta">
              Copy archetypes ({{ metaCount }})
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
            An archetype extraction from another event is still stored.
          </p>
          <button class="mt-2 button-secondary" @click="dismissMeta">
            Dismiss
          </button>
        </div>
      </div>
      <p v-if="message" class="mt-2 text-sm text-center">{{ message }}</p>
    </template>
    <template v-if="tab === 'decklist'">
      <div class="flex items-center gap-1">
        <button
          class="p-1 rounded text-purple-500 hover:bg-purple-100"
          title="Back to coverage"
          @click="tab = 'coverage'"
        >
          <svg
            viewBox="0 0 24 24"
            class="w-4 h-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span class="text-sm text-gray-600">Pick a player</span>
      </div>
      <!-- Fixed height: the popup must not resize as the list filters or a message appears. -->
      <div class="h-[248px] mt-2">
        <div
          v-if="decklistState === 'loading'"
          class="flex flex-col items-center justify-center h-full"
        >
          <div class="loader"></div>
          <p class="mt-2 text-sm text-center text-gray-600">
            Reading the registrations…
          </p>
        </div>
        <template v-else-if="decklistState === 'ready'">
          <input
            v-model="decklistSearch"
            type="text"
            placeholder="Search a player"
            class="w-full p-1 text-sm border rounded"
            @input="decklistSuccess = ''"
          />
          <ul
            class="h-[210px] mt-2 overflow-y-auto border border-gray-200 rounded"
          >
            <li v-for="player in filteredDecklistPlayers" :key="player.id">
              <button
                class="w-full px-2 py-1 text-sm text-left hover:bg-purple-100 disabled:opacity-50"
                :class="{
                  'bg-purple-100 text-purple-700 font-bold':
                    String(player.id) === String(selectedDecklistId),
                }"
                :disabled="isCopyingDecklist"
                @click="selectDecklistPlayer(player)"
              >
                {{ player.name }}
              </button>
            </li>
            <li
              v-if="filteredDecklistPlayers.length === 0"
              class="px-2 py-1 text-sm text-gray-500"
            >
              No player found
            </li>
          </ul>
        </template>
      </div>
      <!-- One slot, two kinds of message: the green confirmation wins over the status line, so
           they can never be mistaken for each other or for a row of the list. -->
      <div class="h-[42px] mt-2 overflow-hidden">
        <p
          v-if="decklistSuccess"
          class="px-2 py-1 text-sm font-bold text-center text-green-700 border border-green-300 rounded bg-green-50"
        >
          {{ decklistSuccess }}
        </p>
        <p
          v-else-if="decklistInfo"
          class="px-2 text-xs text-center"
          :class="decklistError ? 'text-red-600' : 'text-gray-500'"
        >
          {{ decklistInfo }}
        </p>
      </div>
    </template>
    <template v-if="tab === 'history'">
      <div class="flex items-center gap-1">
        <button
          class="p-1 rounded text-purple-500 hover:bg-purple-100"
          title="Back to coverage"
          @click="tab = 'coverage'"
        >
          <svg
            viewBox="0 0 24 24"
            class="w-4 h-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span class="text-sm text-gray-600">Pick a player</span>
      </div>
      <!-- Fixed height: the popup must not resize as the list filters or a message appears. -->
      <div class="h-[248px] mt-2">
        <div
          v-if="historyState === 'loading'"
          class="flex flex-col items-center justify-center h-full"
        >
          <div class="loader"></div>
          <p class="mt-2 text-sm text-center text-gray-600">
            Reading every round of the event…
          </p>
        </div>
        <template v-else-if="historyState === 'ready'">
          <input
            v-model="historySearch"
            type="text"
            placeholder="Search a player"
            class="w-full p-1 text-sm border rounded"
            @input="historySuccess = ''"
          />
          <ul
            class="h-[210px] mt-2 overflow-y-auto border border-gray-200 rounded"
          >
            <li v-for="player in filteredHistoryPlayers" :key="player.id">
              <button
                class="w-full px-2 py-1 text-sm text-left hover:bg-purple-100"
                :class="{
                  'bg-purple-100 text-purple-700 font-bold':
                    String(player.id) === String(selectedHistoryId),
                }"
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
      </div>
      <!-- One slot, two kinds of message: the green confirmation wins over the status line, so
           they can never be mistaken for each other or for a row of the list. -->
      <div class="h-[42px] mt-2 overflow-hidden">
        <p
          v-if="historySuccess"
          class="px-2 py-1 text-sm font-bold text-center text-green-700 border border-green-300 rounded bg-green-50"
        >
          {{ historySuccess }}
        </p>
        <p
          v-else-if="historyInfo"
          class="px-2 text-xs text-center"
          :class="historyError ? 'text-red-600' : 'text-gray-500'"
        >
          {{ historyInfo }}
        </p>
      </div>
    </template>
    </div>
  </div>
</template>

<script lang="ts">
import "./style.css";
import { defineComponent, ref } from "vue";
import { usePath } from "@/use/usePath";
import {
  fetchCardeRegistrations,
  fetchCardeDeck,
  buildDecklistTsv,
  getCardIndex,
} from "@/lorcanaMeta";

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
      canExtractPlayers,
      canExtractHistory,
      canExtractDecklist,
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
      canExtractPlayers,
      canExtractHistory,
      canExtractDecklist,
      currentEventId,
      tab: ref("main"),
      message: ref(""),
      isLoading: ref(false),
      historyState: ref(""),
      historyPlayers: ref([]),
      historyMatches: ref([]),
      historySearch: ref(""),
      selectedHistoryId: ref(null),
      // Kept apart from `message`, which the other extractions share: mixing the two made a copy
      // confirmation and a status line land in the same spot looking alike.
      historyInfo: ref(""),
      historyError: ref(false),
      historySuccess: ref(""),
      decklistState: ref(""),
      decklistPlayers: ref([]),
      decklistSearch: ref(""),
      selectedDecklistId: ref(null),
      decklistInfo: ref(""),
      decklistError: ref(false),
      decklistSuccess: ref(""),
      // The deck itself is only fetched on click, so unlike the history a pick is not instant.
      isCopyingDecklist: ref(false),
      // Fetched once when the picker opens, then reused for every player picked.
      cardIndex: ref(null),
      metaState: ref(""),
      metaTsv: ref(""),
      metaCount: ref(0),
      metaAt: ref(0),
      metaEventId: ref(null),
      token,
    };
  },
  methods: {
    // Shared end of the results, standings and players extractions.
    finishExtraction(results: any, toText: (value: any[]) => string) {
      this.isLoading = false;
      const result = results?.[0]?.result;
      if (!result) {
        // The script did not run in the page: host permission not granted yet, page that
        // cannot be scripted. Reading lastError keeps Chrome from logging it as unchecked.
        void chrome.runtime.lastError;
        this.message = "Could not read this page. Reload it and try again.";
        return;
      }
      // An empty export would only wipe what is already in the clipboard.
      if (result.value.length === 0) {
        this.message =
          result.errorCount === 0 ? "Nothing to copy on this page" : result.message;
        return;
      }
      navigator.clipboard.writeText(toText(result.value));
      this.message = result.message;
      if (result.errorCount === 0) {
        setTimeout(() => {
          this.message = "";
        }, 2000);
      }
    },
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
              : this.currentSoftware === "rgn"
              ? extractRgn
              : extractResultCarde,
          args:
            this.currentSoftware === "carde"
              ? [this.token ?? ""]
              : this.currentSoftware === "rgn"
              ? ["results"]
              : [],
        },
        (results: any) =>
          this.finishExtraction(results, (value) => JSON.stringify(value))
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
          function:
            this.currentSoftware === "rgn" ? extractRgn : extractStandingCarde,
          args:
            this.currentSoftware === "rgn" ? ["standings"] : [this.token ?? ""],
        },
        (results: any) =>
          this.finishExtraction(results, (value) => JSON.stringify(value))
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
      this.historySearch = "";
      this.selectedHistoryId = null;
      this.historyInfo = "";
      this.historyError = false;
      this.historySuccess = "";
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
          this.historyError = true;
          // Without this the popup would stay stuck on the loader.
          if (!result) {
            this.historyState = "";
            this.historyInfo =
              chrome.runtime.lastError?.message || "Extraction failed";
            return;
          }
          if (result.errorCount !== 0) {
            this.historyState = "";
            this.historyInfo = result.message;
            return;
          }
          this.historyPlayers = result.value.players;
          this.historyMatches = result.value.matches;
          this.historyState = "ready";
          this.historyError = false;
          this.historyInfo = result.message;
        }
      );
    },
    selectHistoryPlayer(player) {
      navigator.clipboard.writeText(
        buildHistoryTsv(player, this.historyMatches)
      );
      this.selectedHistoryId = player.id;
      this.historySuccess = `Copied ${player.name}`;
    },
    // Only the registrations are read here — one request. The deck of the player picked is
    // fetched on click, which is what keeps this off the minute-long path the meta takes.
    async openDecklist() {
      this.tab = "decklist";
      this.decklistSearch = "";
      this.selectedDecklistId = null;
      this.decklistInfo = "";
      this.decklistError = false;
      this.decklistSuccess = "";
      this.decklistState = "loading";
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) {
        this.decklistState = "";
        return;
      }
      // Warm the card index while the registrations load: the TSV needs it on the first click.
      this.loadCardIndex().catch(() => {});
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id as number },
          function: fetchCardeRegistrations,
          args: [this.token ?? ""],
        },
        (results: any) => {
          const result = results?.[0]?.result;
          this.decklistError = true;
          // Without this the popup would stay stuck on the loader.
          if (!result) {
            this.decklistState = "";
            this.decklistInfo =
              chrome.runtime.lastError?.message || "Extraction failed";
            return;
          }
          if (result.errorCount !== 0) {
            this.decklistState = "";
            this.decklistInfo = result.message;
            return;
          }
          this.decklistPlayers = result.value.players;
          this.decklistState = "ready";
          this.decklistError = false;
          this.decklistInfo = result.message;
        }
      );
    },
    // Asked of the service worker first, since it warms this on startup and usually answers from
    // storage with no network at all. But a worker can be asleep, restarting, or — after an
    // unpacked reload — still be the previous build with no handler for this, and then the message
    // goes unanswered. That is not a reason to fail: the popup can do the same job against the same
    // cache, so it just does it.
    async loadCardIndex() {
      if (this.cardIndex) return this.cardIndex;
      try {
        const response = await chrome.runtime.sendMessage({ action: "getCardIndex" });
        if (response?.index) {
          this.cardIndex = response.index;
          return this.cardIndex;
        }
      } catch {
        // No listener on the other end; fall through.
      }
      this.cardIndex = await getCardIndex();
      return this.cardIndex;
    },
    async selectDecklistPlayer(player) {
      this.isCopyingDecklist = true;
      this.decklistSuccess = "";
      this.decklistError = false;
      this.decklistInfo = `Fetching ${player.name}'s deck…`;
      try {
        // The card data is what turns names into a graphic, so a missing index is a hard stop
        // rather than a TSV with four empty columns.
        await this.loadCardIndex();
        let [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!tab) throw new Error("No active tab");
        const results: any = await chrome.scripting.executeScript({
          target: { tabId: tab.id as number },
          function: fetchCardeDeck,
          args: [this.token ?? "", player.deckId],
        });
        const result = results?.[0]?.result;
        if (!result) {
          throw new Error(
            chrome.runtime.lastError?.message || "Extraction failed"
          );
        }
        if (result.errorCount !== 0) throw new Error(result.message);
        await navigator.clipboard.writeText(
          buildDecklistTsv(result.value.cards, this.cardIndex)
        );
        this.selectedDecklistId = player.id;
        this.decklistSuccess = `Copied ${player.name}`;
        this.decklistInfo = result.message;
      } catch (e: any) {
        this.decklistError = true;
        this.decklistInfo = e?.message || "Extraction failed";
      } finally {
        this.isCopyingDecklist = false;
      }
    },
    async extractPlayers() {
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
            this.currentSoftware === "rgn" ? extractRgn : extractPlayersCarde,
          args:
            this.currentSoftware === "rgn" ? ["players"] : [this.token ?? ""],
        },
        (results: any) =>
          this.finishExtraction(results, (value) =>
            value.map((p) => `${p.gameId}\t${p.name}`).join("\n")
          )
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
    // Every coverage extraction is Carde-only, so the tab has nothing to offer anywhere else.
    hasCoverageActions() {
      return this.canExtractMeta || this.canExtractHistory || this.canExtractDecklist;
    },
    // The player pickers are steps inside the coverage tab, so they keep that tab highlighted.
    isCoverageTab() {
      return (
        this.tab === "coverage" ||
        this.tab === "history" ||
        this.tab === "decklist"
      );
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
    filteredDecklistPlayers() {
      const search = normalize(this.decklistSearch).trim();
      if (!search) return this.decklistPlayers;
      return this.decklistPlayers.filter((player) =>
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
  // events/{id}/tournament-phases/ answer 405 to a GET. The page holds a single round link (the
  // Pairings tab), but Carde renders the round list server-side, so the RSC payload embedded in
  // the page carries every round object in full. That is the source.

  // The payload sits inside JS string literals, so its quotes are backslash-escaped. Collapsing
  // any run of backslashes before a quote handles both single and double escaping.
  const html = document.documentElement.innerHTML.replace(/\\+"/g, '"');
  // A round has only scalar fields, so it never contains a nested object: excluding braces is
  // enough to capture exactly one round and hand it to JSON.parse.
  const rounds = [];
  const seen = {};
  (html.match(/\{[^{}]*"round_number":[^{}]*\}/g) || []).forEach((raw) => {
    let round;
    try {
      round = JSON.parse(raw);
    } catch {
      return;
    }
    if (!round || !round.id || seen[round.id]) return;
    seen[round.id] = true;
    // Those rounds hold seatings, not matches.
    if (SEATING_ROUND_TYPES.includes(round.round_type)) return;
    if (round.pairings_status !== "GENERATED") return;
    rounds.push({ id: round.id, number: round.round_number });
  });

  // Ids are handed out in creation order, so ascending id is play order — across phases too,
  // which the round numbers alone would not give (a top cut restarts at 1).
  rounds.sort((a: any, b: any) => Number(a.id) - Number(b.id));
  const source = `${rounds.length} rounds`;

  if (rounds.length === 0) {
    return {
      value: null,
      message:
        "No paired round found in this page. Open the pairings of a round and retry.",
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
        // A match without a physical table (a bye) comes back as table 0, sometimes negative.
        // The other extractions drop those rows; a history keeps them, or the round goes missing.
        tableNumber: match.table_number > 0 ? match.table_number : "",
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
      ? `${source} loaded`
      : `${source} loaded, no score field found (keys: ${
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

// RGN has no API that carries the pairings: the whole state of the event manager is in the
// Next.js RSC payload of the page, read with the session of the organizer. This function is
// injected in the page, so everything it needs has to be inside it: one function reads the
// state, then builds the export asked for.
async function extractRgn(kind: "results" | "standings" | "players") {
  const fail = (message: string) => ({ value: [], message, errorCount: 1 });
  if (!/\/events\/\d+/.test(window.location.pathname)) {
    return fail("Open a RGN event page");
  }
  let text = "";
  try {
    const response = await fetch(window.location.pathname, {
      credentials: "include",
      headers: { RSC: "1" },
    });
    if (!response.ok) {
      return fail(`Error fetching data: ${response.status}`);
    }
    text = await response.text();
  } catch (e) {
    return fail("Error fetching data from RGN");
  }

  // The props of the event manager are the object holding both keys. Its line number changes
  // from one deployment to the next, so every line that mentions it is searched.
  const findState = (node: any): any => {
    if (!node || typeof node !== "object") return null;
    if (
      !Array.isArray(node) &&
      node.eventManagerState &&
      typeof node.eventManagerState === "object" &&
      node.tournament
    ) {
      return node;
    }
    for (const child of Array.isArray(node) ? node : Object.values(node)) {
      const found = findState(child);
      if (found) return found;
    }
    return null;
  };
  let state: any = null;
  for (const line of text.split("\n")) {
    if (!line.includes('"eventManagerState"')) continue;
    try {
      state = findState(JSON.parse(line.slice(line.indexOf(":") + 1)));
    } catch (e) {
      // Not a JSON line
    }
    if (state) break;
  }
  if (!state) {
    return fail("Could not read the event data from RGN (page format changed?)");
  }

  // RGN names are "nickname#tag": only the nickname is exported.
  const nickname = (riotId: any) =>
    typeof riotId === "string" && riotId.includes("#")
      ? riotId.slice(0, riotId.lastIndexOf("#"))
      : riotId;

  if (kind === "players") {
    // playerNamesByTeam lists every player with its esports ID. It is a RSC reference ("$Q78") to another line of the payload, holding
    // [esports ID, ["nickname#tag"]] pairs.
    let teams: any = state.playerNamesByTeam;
    const [, ref] =
      (typeof teams === "string" && teams.match(/^\$Q([0-9a-f]+)$/)) || [];
    if (ref) {
      const line = text.split("\n").find((l) => l.startsWith(`${ref}:`));
      try {
        teams = line ? JSON.parse(line.slice(ref.length + 1)) : null;
      } catch (e) {
        teams = null;
      }
    }
    if (!Array.isArray(teams)) teams = [];

    // The names there are in lowercase. The standings, then the registrations, give the
    // spelling used in the other exports.
    const standings = Array.isArray(state.eventManagerState.standings)
      ? state.eventManagerState.standings
      : [];
    const standingNames = new Map<string, any>(
      standings.map((line: any) => [line.esportsTeamId, nickname(line.name)])
    );
    const registrants = Array.isArray(state.tournament.registrants)
      ? state.tournament.registrants
      : [];
    const registrantNames = new Map<string, any>();
    for (const registrant of registrants) {
      if (typeof registrant?.displayName !== "string") continue;
      registrantNames.set(
        `${registrant.displayName}#${registrant.tagLine}`.toLowerCase(),
        registrant.displayName
      );
    }

    const players = new Map<string, any>();
    for (const team of teams) {
      if (!Array.isArray(team) || typeof team[0] !== "string" || !team[0]) continue;
      const riotId = Array.isArray(team[1]) ? team[1][0] : undefined;
      players.set(
        team[0],
        standingNames.get(team[0]) ??
          registrantNames.get(String(riotId).toLowerCase()) ??
          nickname(riotId)
      );
    }
    for (const [gameId, name] of standingNames) {
      if (!players.has(gameId)) players.set(gameId, name);
    }
    // Before round 1 is paired, RGN has no esports ID for the players: the registrations only
    // carry internal UUIDs, which the results and standings never use.
    if (players.size === 0) {
      return fail("RGN gives no player ID before round 1 is paired");
    }
    const value = [...players].map(([gameId, name]) => ({ gameId, name }));
    return { value, message: "Copied to clipboard", errorCount: 0 };
  }

  if (kind === "standings") {
    const { eventManagerState } = state;
    const rounds = Array.isArray(eventManagerState.standingsRounds)
      ? eventManagerState.standingsRounds
      : [];
    let standings = eventManagerState.standings;
    if (rounds.some((round: any) => round.isTopCut === true)) {
      // During and after the top cut, the standings wanted are the ones ending the Swiss.
      standings = [...rounds]
        .reverse()
        .find((round: any) => round.isTopCut === false)?.standings;
    }
    // A string here is a RSC reference ("$..."), never the standings themselves.
    if (!Array.isArray(standings) || standings.length === 0) {
      return fail("No standings found on this RGN event");
    }
    // A missing value comes as the string "$undefined", so the numbers are checked before
    // being exported.
    const value = standings.map((line: any) => ({
      name: nickname(line.name),
      gameId: line.esportsTeamId,
      standing: typeof line.matchPoints === "number" ? line.matchPoints : undefined,
      isDropped: line.status === "dropped",
      rank: typeof line.rank === "number" ? line.rank : undefined,
    }));
    return { value, message: "Copied to clipboard", errorCount: 0 };
  }

  // A string here is a RSC reference ("$..."), never the matches themselves.
  const matches = state.eventManagerState.currentRound?.matches;
  if (!Array.isArray(matches) || matches.length === 0) {
    return fail("No pairings found on this RGN event");
  }

  const errorTables: number[] = [];
  const value = matches
    .filter((match: any) => !match.isBye && match.tableNumber >= 0)
    .map((match: any) => {
      const { player1, player2 } = match;
      let result;
      if (match.status === "complete") {
        const outcomes = Array.isArray(match.teamOutcomes) ? match.teamOutcomes : [];
        const outcomeOf = (player: any) =>
          outcomes.find((o: any) => o.esportsTeamId === player?.participantId)?.outcome;
        const outcome1 = outcomeOf(player1);
        const outcome2 = outcomeOf(player2);
        if (outcome1 && outcome2) {
          if (outcome1 === "WIN" && outcome2 !== "WIN") {
            result = "1WIN";
          } else if (outcome2 === "WIN" && outcome1 !== "WIN") {
            result = "2WIN";
          } else if (outcome1 === "TIE" && outcome2 === "TIE") {
            result = "DRAW";
          } else if (outcome1 === "FORFEIT" && outcome2 === "FORFEIT") {
            result = "LOSSALL";
          } else if (outcome1 === "FORFEIT") {
            result = "2WIN";
          } else if (outcome2 === "FORFEIT") {
            result = "1WIN";
          }
        } else if (
          outcomes.length === 0 &&
          typeof player1?.score === "number" &&
          typeof player2?.score === "number"
        ) {
          // No outcome reported with the match: the scores decide.
          result =
            player1.score > player2.score
              ? "1WIN"
              : player2.score > player1.score
              ? "2WIN"
              : "DRAW";
        }
        if (!result) errorTables.push(match.tableNumber);
      }
      return {
        tableNumber: match.tableNumber,
        playerName1: player1?.name || null,
        playerGameId1: player1?.participantId || null,
        playerName2: player2?.name || null,
        playerGameId2: player2?.participantId || null,
        result,
      };
    });

  const errorCount = errorTables.length;
  let message = "Copied to clipboard";
  if (errorCount > 0) {
    message = `${errorCount} results could not be read (table ${errorTables.join(
      ", "
    )}). Copied to clipboard`;
  }
  return { value, message, errorCount };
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
