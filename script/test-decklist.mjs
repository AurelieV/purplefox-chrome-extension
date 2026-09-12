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

// Rebuilt here because buildDecklistTsv, getOffInkNames and getLorcanaArchetype are plain exports,
// not the injected function. Names are compared without normalizeCardName, as the copy above
// already looks the index up on the raw name.
const OFF_INK_ENABLER = "christopher robin - hunny sage";
const OFF_INK_CARDS = [
    "rabbit - hunny paladin",
    "kanga - hunny bard",
    "gopher - hunny cook",
    "roo - hunny rogue",
    "tigger - hunny barbarian",
    "owl - hunny ranger",
];
function getOffInkNames(cardNames) {
    if (!cardNames.map((name) => name.toLowerCase()).includes(OFF_INK_ENABLER)) return new Set();
    return new Set(OFF_INK_CARDS);
}

const DECKLIST_HEADER = ["Quantity", "Name", "Cost", "Type", "Color", "Image", "IgnoreInk"].join(
    "\t"
);
function buildDecklistTsv(cards, index) {
    const offInk = getOffInkNames(cards.map((c) => c.name));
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
                offInk.has(c.name.toLowerCase()) ? "TRUE" : "FALSE",
            ].join("\t");
        }),
    ].join("\n");
}

function getLorcanaArchetype(cardNames, map) {
    const offInk = getOffInkNames(cardNames);
    return [
        ...new Set(
            cardNames
                .filter((name) => !offInk.has(name.toLowerCase()))
                .map((name) => map[name]?.split(", "))
                .flat()
        ),
    ]
        .filter(Boolean)
        .sort()
        .join("/");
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
    // The one exception in the pool, taken from a real tournament deck: Kanga and Tigger sit
    // outside the pair, and Christopher Robin is both the card that makes them legal and a Hunny
    // card himself — his own inks are the pair, so he must keep counting.
    "Cheshire Cat - Inexplicable": {
        color: "Amethyst",
        cost: 3,
        type: "Character",
        image: "https://api.lorcana.ravensburger.com/images/en/set10/60_1b85e0c0de6462be1083080957c4240fb9c9e8e7.jpg",
    },
    "Let It Go": {
        color: "Sapphire",
        cost: 5,
        type: "Action - Song",
        image: "https://lorcana-api.com/images/let_it_go/let_it_go-large.png",
    },
    "Christopher Robin - Hunny Sage": {
        color: "Amethyst, Sapphire",
        cost: 6,
        type: "Character",
        image: "https://api.lorcana.ravensburger.com/images/en/set13/61_cdd6f969c4085ec3d6eccab7536cb4ad192baf22.jpg",
    },
    "Kanga - Hunny Bard": {
        color: "Amber",
        cost: 3,
        type: "Character",
        image: "https://api.lorcana.ravensburger.com/images/en/set13/23_185139199fa41a3cc3d43f247c5262b560f100ad.jpg",
    },
    "Tigger - Hunny Barbarian": {
        color: "Ruby",
        cost: 4,
        type: "Character",
        image: "https://api.lorcana.ravensburger.com/images/en/set13/126_45ce1466e1ed78926a708d01f463d369b520f0da.jpg",
    },
};

// The shape of the real deck the rule was written for, trimmed to one entry per distinct card.
const HUNNY_DECK = [
    { name: "Cheshire Cat - Inexplicable", quantity: 4 },
    { name: "Let It Go", quantity: 4 },
    { name: "Kanga - Hunny Bard", quantity: 4 },
    { name: "Tigger - Hunny Barbarian", quantity: 3 },
    { name: "Christopher Robin - Hunny Sage", quantity: 1 },
];

console.log("\n=== TSV ===");
const tsv = buildDecklistTsv(a.value.cards, INDEX);
console.log(tsv);
const lines = tsv.split("\n");
check("header first", lines[0], DECKLIST_HEADER);
check("one line per card", lines.length, a.value.cards.length + 1);
check("seven columns", [...new Set(lines.map((l) => l.split("\t").length))], [7]);
check("unknown card leaves the cells blank", lines[3], "3\tGood Job!\t\t\t\t\tFALSE");
// The cell has to reach PurpleFox as the word, on every line: a blank would be read as "not said"
// and answered by its own copy of the rule instead.
check("the flag is written on a normal card", lines[1].split("\t")[6], "FALSE");
check(
    "only the off-ink cards are flagged",
    buildDecklistTsv(HUNNY_DECK, INDEX)
        .split("\n")
        .slice(1)
        .map((l) => l.split("\t")[6]),
    ["FALSE", "FALSE", "TRUE", "TRUE", "FALSE"]
);

console.log("\n=== archetype ===");
const COLORS = Object.fromEntries(Object.entries(INDEX).map(([name, i]) => [name, i.color]));
check(
    "off-ink Hunny cards add no ink",
    getLorcanaArchetype(
        HUNNY_DECK.map((c) => c.name),
        COLORS
    ),
    "Amethyst/Sapphire"
);
// Without the enabler, Kanga can only be in a deck that plays Amber anyway, so her ink counts —
// dropping it could leave such a deck with one ink, or none.
check(
    "a deck without the enabler keeps its Hunny ink",
    getLorcanaArchetype(["King Stefan - New Father", "Kanga - Hunny Bard"], COLORS),
    "Amber"
);
check(
    "a normal deck is untouched",
    getLorcanaArchetype(["Rhino - Motivational Speaker", "King Stefan - New Father"], COLORS),
    "Amber/Steel"
);
check(
    "a card the index does not know is skipped",
    getLorcanaArchetype(["King Stefan - New Father", "Good Job!"], COLORS),
    "Amber"
);

console.log(`\n${failures ? `${failures} FAILURE(S)` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
