// Extracts fetchCardeHistory from the built bundle and runs it against fixture data.
// Running the *bundled* copy is the point: it proves the function is still self-contained
// after minification, which is what chrome.scripting.executeScript requires.
//
// Run with: npm run build && node script/test-history.mjs
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = readdirSync(`${root}/dist/assets`).find((n) => n.startsWith("popup.html"));
const bundle = readFileSync(`${root}/dist/assets/${file}`, "utf8");

// A string literal unique to fetchCardeHistory: literals survive minification, and anchoring on
// a shared one (like an API path) silently picks up a neighbouring extraction instead.
const marker = bundle.indexOf("rounds in the page payload");
if (marker === -1) throw new Error("fetchCardeHistory not found in the bundle");
const start = bundle.lastIndexOf("async function", marker);
let depth = 0;
let end = bundle.indexOf("{", start);
for (let i = end; i < bundle.length; i++) {
    if (bundle[i] === "{") depth++;
    if (bundle[i] === "}") depth--;
    if (depth === 0) {
        end = i + 1;
        break;
    }
}
const source = bundle.slice(start, end);

const PHASES = [
    {
        rounds: [
            { id: 10, round_number: 0, round_type: "PLAYER_MEETING", pairings_status: "GENERATED" },
            { id: 11, round_number: 1, round_type: "SWISS", pairings_status: "GENERATED" },
            { id: 12, round_number: 2, round_type: "SWISS", pairings_status: "GENERATED" },
            { id: 13, round_number: 3, round_type: "SWISS", pairings_status: "PENDING" },
        ],
    },
    {
        rounds: [{ id: 20, round_number: 1, round_type: "SINGLE_ELIMINATION", pairings_status: "GENERATED" }],
    },
];

const seat = (id, first, last, wins) => ({ player: { id, first_name: first, last_name: last }, wins });
const A = seat(1, "Alice", "Adams", 2);
const B = seat(2, "Bob", "Blake", 1);
const C = seat(3, "Carl", "Cross", 2);
const D = seat(4, "Dana", "Doe", 0);
// The top cut round carries no score field, to exercise the empty-score path.
const bare = (s) => ({ player: s.player });

const MATCHES = {
    10: [{ table_number: 1, status: "PENDING", player_match_relationships: [A, B] }],
    11: [
        { table_number: 1, status: "COMPLETE", winning_player_id: 1, player_match_relationships: [A, B] },
        // A real Carde bye: table 0, a single seat, and a winner.
        { table_number: 0, status: "COMPLETE", winning_player_id: 3, player_match_relationships: [C] },
        { table_number: -1, status: "COMPLETE", winning_player_id: 4, player_match_relationships: [D] },
    ],
    12: [
        { table_number: 1, status: "COMPLETE", winning_player_id: 3, player_match_relationships: [A, C] },
        { table_number: 3, status: "PENDING", player_match_relationships: [B, D] },
        { table_number: 4, status: "COMPLETE", winning_player_id: null, player_match_relationships: [D, B] },
    ],
    20: [
        { table_number: 1, status: "COMPLETE", winning_player_id: 1, player_match_relationships: [bare(A), bare(D)] },
    ],
};

// Rounds returned flat, the way `tournament-rounds/?event_id=` would: same data as PHASES but
// without the nesting, so the normaliser has to rebuild the phase order from `tournament_phase`.
const FLAT_ROUNDS = PHASES.flatMap((phase, index) =>
    phase.rounds.map((round) => ({ ...round, tournament_phase: index + 1 }))
);

const SHAPE = process.argv[3] || "flat";

const fakeFetch = async (url) => {
    const [, roundId] = url.match(/tournament-rounds\/(\d+)\//) || [];
    return { ok: true, json: async () => ({ results: MATCHES[roundId] || [] }) };
};

// Sitting on round 12, which is deliberately absent from the links below.
const fakeWindow = { location: { pathname: "/events/1234/pairings/round/12" } };

// The RSC payload as Carde embeds it: round objects inside a JS string literal, so every quote
// is backslash-escaped. Shaped after a real capture from an event page.
const PAYLOAD_ROUNDS = [
    { id: 10, round_number: 0, pairings_status: "GENERATED", round_type: "PLAYER_MEETING", status: "COMPLETE" },
    { id: 11, round_number: 1, pairings_status: "GENERATED", round_type: "PLAY_VS_OPPONENT", status: "COMPLETE" },
    { id: 12, round_number: 2, pairings_status: "GENERATED", round_type: "PLAY_VS_OPPONENT", status: "COMPLETE" },
    { id: 13, round_number: 3, pairings_status: "PENDING", round_type: "PLAY_VS_OPPONENT", status: "PENDING" },
    { id: 20, round_number: 1, pairings_status: "GENERATED", round_type: "SINGLE_ELIMINATION", status: "COMPLETE" },
];
// The payload is repeated across streamed chunks, hence the duplication: ids must be deduped.
const escaped = JSON.stringify({ phases: [{ rounds: PAYLOAD_ROUNDS }] }).replace(/"/g, '\\"');
const fakeDocument = {
    documentElement: {
        innerHTML: `<script>self.__next_f.push([1,"${escaped}"])</script><script>self.__next_f.push([1,"${escaped}"])</script>`,
    },
};

const fetchCardeHistory = new Function("fetch", "window", "document", `return ${source}`)(
    fakeFetch,
    fakeWindow,
    fakeDocument
);
const { value, message, errorCount } = await fetchCardeHistory("fake-token");

console.log("message:", message, "| errorCount:", errorCount);
console.log("players:", value.players.map((p) => `${p.id}:${p.name}`).join(" | "));
console.log("rounds seen:", [...new Set(value.matches.map((m) => `${m.order}=R${m.round}`))].join(" "));

// Rebuilt here because buildHistoryTsv lives in the popup, not in the injected function.
const HISTORY_HEADER = ["Player", "Round", "Table", "Opponent", "Opponent ID", "Pseudo", "Deck", "Result", "Score"].join(
    "\t"
);
function buildHistoryTsv(player, matches) {
    const isPlayer = (s) => s && String(s.id) === String(player.id);
    const rows = matches
        .filter((match) => match.seats.some(isPlayer))
        .sort((a, b) => a.order - b.order)
        .map((match) => {
            const mine = match.seats.filter(isPlayer)[0];
            const opponent = match.seats.filter((s) => s && !isPlayer(s))[0];
            let result = "";
            if (!opponent) result = "BYE";
            else if (match.isComplete)
                result =
                    String(match.winnerId) === String(player.id)
                        ? "W"
                        : String(match.winnerId) === String(opponent.id)
                        ? "L"
                        : "D";
            const hasScore = opponent && mine?.score !== null && opponent.score !== null;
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

for (const id of [1, 3, 2, 4]) {
    const player = value.players.find((p) => String(p.id) === String(id));
    console.log(`\n=== ${player.name} ===`);
    console.log(buildHistoryTsv(player, value.matches));
}
