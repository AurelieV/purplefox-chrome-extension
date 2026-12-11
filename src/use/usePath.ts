import { ref, computed } from "vue";

const currentUrl = ref("");

function updateCurrentUrl() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs.length > 0) {
            currentUrl.value = tabs[0].url ?? "";
        }
    });
}

updateCurrentUrl();

chrome.tabs.onActivated.addListener(updateCurrentUrl);
chrome.tabs.onUpdated.addListener(updateCurrentUrl);

window.addEventListener("unload", () => {
    chrome.tabs.onActivated.removeListener(updateCurrentUrl);
    chrome.tabs.onUpdated.removeListener(updateCurrentUrl);
});

const GEM_URL = /^https:\/\/(gem\.fabtcg\.com|[^/]+\.lssplayground\.com)\/gem\//;
// Riftbound Gaming Network. The host is matched exactly, so a look-alike domain is not detected.
const RGN_URL = /^https:\/\/rgn\.playriftbound\.com\//;

const currentSoftware = computed(() => {
    if (GEM_URL.test(currentUrl.value)) {
        return "gem";
    } else if (currentUrl.value.includes("carde.io")) {
        return "carde"
    } else if (RGN_URL.test(currentUrl.value)) {
        return "rgn";
    } else {
        return null;
    }
});

const currentEventId = computed(() => {
    const [, eventId] = currentUrl.value.match(/\/events\/(\d+)/) || [];
    return eventId ?? null;
});

export function usePath() {
    return {
        currentSoftware,
        currentEventId,
        canExtractResults: computed(() => {
            if (currentSoftware.value === "gem") {
                return currentUrl.value.includes("/report");
            } else if (currentSoftware.value === "carde") {
                return currentUrl.value.includes("/pairings");
            } else if (currentSoftware.value === "rgn") {
                // Every tab of a RGN event shares the same URL.
                return /\/events\/\d+/.test(currentUrl.value);
            } else {
                return false;
            }
        }),
        canExtractHeroes: computed(() => {
            if (currentSoftware.value === "gem") {
                return currentUrl.value.match(/\/run\/{0,1}$/);
            } else {
                return false;
            }
        }),
        canExtractStandings: computed(() => {
            if (currentSoftware.value === "carde") {
                return currentUrl.value.includes("/standings");
            } else if (currentSoftware.value === "rgn") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
        canExtractMeta: computed(() => {
            if (currentSoftware.value === "carde") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
        // Both read the players of the event, so any event page works.
        canExtractPlayers: computed(() => {
            if (currentSoftware.value === "carde") {
                return true;
            } else if (currentSoftware.value === "rgn") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
        // The seating extraction finds the player meeting round by itself, so any event page
        // works: no need to be on the pairings of that round.
        canExtractSeating: computed(() => {
            if (currentSoftware.value === "carde") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
        // Like the seating, the history walks every round of the event by itself.
        canExtractHistory: computed(() => {
            if (currentSoftware.value === "carde") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
        // Reads the registrations of the event, so any event page works.
        canExtractDecklist: computed(() => {
            if (currentSoftware.value === "carde") {
                return /\/events\/\d+/.test(currentUrl.value);
            }
            return false;
        }),
    };
}
