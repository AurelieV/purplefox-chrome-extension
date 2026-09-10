// Extracts fetchCardeDeck from the built bundle and runs it against fixture data.
// Running the *bundled* copy is the point: it proves the function is still self-contained
// after minification, which is what chrome.scripting.executeScript requires. It matters more
// here than for the history, because this one lives in lorcanaMeta.ts — a chunk shared with the
// service worker, so the minifier has neighbours it could hoist a helper into.
//
// Run with: npm run build && node script/test-decklist.mjs
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = readdirSync(`${root}/dist/assets`).find((n) => n.startsWith("lorcanaMeta"));
if (!file) throw new Error("lorcanaMeta chunk not found — run npm run build first");
const bundle = readFileSync(`${root}/dist/assets/${file}`, "utf8");

// A string literal unique to fetchCardeDeck: literals survive minification, and anchoring on a
// shared one (like an API path) silently picks up a neighbouring extraction instead.
function extract(marker, label) {
    const at = bundle.indexOf(marker);
    if (at === -1) throw new Error(`${label} not found in the bundle`);
    const start = bundle.lastIndexOf("async function", at);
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
    return bundle.slice(start, end);
}

const source = extract("That deck came back empty", "fetchCardeDeck");

const card = (name) => ({ card: { display_name: name } });
const withQty = (name, quantity) => ({ ...card(name), quantity });

// A deck as Carde is expected to return it: a main section plus a smaller one that must not win.
const DECKS = {
    // Quantities on the entries.
    1: {
        sections: [
            { name: "Side", cards: [withQty("Amber Coil", 1)] },
            {
                name: "Main",
                cards: [
                    withQty("Rhino - Motivational Speaker", 4),
                    withQty("King Stefan - New Father", 3),
                    withQty("Good Job!", 2),
                    // Same card twice in one section: must merge, not render two tiles.
                    withQty("Good Job!", 1),
                ],
            },
        ],
    },
    // No quantity field anywhere: the list repeats an entry per copy.
    2: {
        sections: [
            {
                name: "Main",
                cards: [
                    card("Rhino - Motivational Speaker"),
                    card("Rhino - Motivational Speaker"),
                    card("Rhino - Motivational Speaker"),
                    card("Good Job!"),
                ],
            },
        ],
    },
    3: { sections: [{ name: "Main", cards: [] }] },
};

const fakeFetch = async (url) => {
    const [, id] = url.match(/deck_ids=(\d+)/) || [];
    const deck = DECKS[id];
    return {
        ok: true,
        statusText: "OK",
        json: async () => ({ decks: deck ? [deck] : [] }),
    };
};

const fetchCardeDeck = new Function("fetch", `return ${source}`)(fakeFetch);

let failures = 0;
function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
    if (!ok) console.log(`       expected ${JSON.stringify(expected)}\n       got      ${JSON.stringify(actual)}`);
}

console.log("=== quantities on the entries ===");
const a = await fetchCardeDeck("t", 1);
console.log(a.message);
check("picks the biggest section, merges the repeat", a.value.cards, [
    { name: "Rhino - Motivational Speaker", quantity: 4 },
    { name: "King Stefan - New Father", quantity: 3 },
    { name: "Good Job!", quantity: 3 },
]);
check("errorCount", a.errorCount, 0);

console.log("\n=== no quantity field: entries repeat per copy ===");
const b = await fetchCardeDeck("t", 2);
console.log(b.message);
check("counts the duplicates", b.value.cards, [
    { name: "Rhino - Motivational Speaker", quantity: 3 },
    { name: "Good Job!", quantity: 1 },
]);
check("says how it read them", b.message.includes("counted duplicates"), true);

console.log("\n=== empty deck ===");
const c = await fetchCardeDeck("t", 3);
check("reports instead of returning nothing", c.errorCount, 1);
console.log(`     ${c.message}`);

console.log("\n=== deck missing altogether ===");
const d = await fetchCardeDeck("t", 99);
check("reports instead of throwing", d.errorCount, 1);
console.log(`     ${d.message}`);

// Rebuilt here because buildDecklistTsv is a plain export, not the injected function.
const DECKLIST_HEADER = ["Quantity", "Name", "Cost", "Type", "Color", "Image"].join("\t");
function buildDecklistTsv(cards, index) {
    return [
        DECKLIST_HEADER,
        ...cards.map((c) => {
            const info = index[c.name];
            return [
                c.quantity,
                c.name,
                info?.cost ?? "",
                info?.type ?? "",
                info?.color ?? "",
                info?.image ?? "",
            ].join("\t");
        }),
    ].join("\n");
}

const INDEX = {
    "Rhino - Motivational Speaker": {
        color: "Amber, Steel",
        cost: 6,
        type: "Character",
        image: "https://lorcana-api.com/images/rhino/motivational_speaker/rhino-motivational_speaker-large.png",
    },
    "King Stefan - New Father": {
        color: "Amber",
        cost: 5,
        type: "Character",
        image: "https://lorcana-api.com/images/king_stefan/new_father/king_stefan-new_father-large.png",
    },
    // Deliberately absent: "Good Job!" exercises the blank-cells path PurpleFox resolves by name.
};

console.log("\n=== TSV ===");
const tsv = buildDecklistTsv(a.value.cards, INDEX);
console.log(tsv);
const lines = tsv.split("\n");
check("header first", lines[0], DECKLIST_HEADER);
check("one line per card", lines.length, a.value.cards.length + 1);
check("six columns", [...new Set(lines.map((l) => l.split("\t").length))], [6]);
check("unknown card leaves the cells blank", lines[3], "3\tGood Job!\t\t\t\t");

console.log(`\n${failures ? `${failures} FAILURE(S)` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
