// Builds the distributable zip for the Companion extension.
//
// The archive keeps the `dist/` prefix on purpose: the install instructions tell testers to
// unzip and pick the `dist` folder inside, and every previous release is shaped that way.
//
// The zip is written here rather than shelled out to Compress-Archive or `zip`: Windows
// PowerShell 5.1 writes backslash separators, which the zip spec forbids and which earlier
// releases did not have.
import { deflateRawSync } from "node:zlib";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CRC_TABLE = (() => {
    const table = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[i] = c;
    }
    return table;
})();

function crc32(buffer) {
    let c = -1;
    for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
}

// Zip stores modification times as DOS date/time, which starts in 1980 and has a 2s resolution.
function dosDateTime(date) {
    const year = Math.max(date.getFullYear(), 1980);
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
        date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
}

function listFiles(dir, prefix) {
    const entries = [];
    readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : 1))
        .forEach((entry) => {
            const full = join(dir, entry.name);
            const name = `${prefix}/${entry.name}`;
            if (entry.isDirectory()) entries.push(...listFiles(full, name));
            else entries.push({ name, full });
        });
    return entries;
}

function zip(files) {
    const UTF8 = 0x800;
    const chunks = [];
    const central = [];
    let offset = 0;

    files.forEach(({ name, full }) => {
        const content = readFileSync(full);
        const compressed = deflateRawSync(content);
        const nameBuffer = Buffer.from(name, "utf8");
        const crc = crc32(content);
        const { time, date } = dosDateTime(statSync(full).mtime);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(UTF8, 6);
        local.writeUInt16LE(8, 8);
        local.writeUInt16LE(time, 10);
        local.writeUInt16LE(date, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(compressed.length, 18);
        local.writeUInt32LE(content.length, 22);
        local.writeUInt16LE(nameBuffer.length, 26);
        chunks.push(local, nameBuffer, compressed);

        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(20, 6);
        header.writeUInt16LE(UTF8, 8);
        header.writeUInt16LE(8, 10);
        header.writeUInt16LE(time, 12);
        header.writeUInt16LE(date, 14);
        header.writeUInt32LE(crc, 16);
        header.writeUInt32LE(compressed.length, 20);
        header.writeUInt32LE(content.length, 24);
        header.writeUInt16LE(nameBuffer.length, 28);
        header.writeUInt32LE(offset, 42);
        central.push(header, nameBuffer);

        offset += local.length + nameBuffer.length + compressed.length;
    });

    const centralBuffer = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(files.length, 8);
    end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(centralBuffer.length, 12);
    end.writeUInt32LE(offset, 16);

    return Buffer.concat([...chunks, centralBuffer, end]);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

let files;
try {
    files = listFiles(dist, "dist");
} catch {
    console.error("No dist/ folder — run the build first (npm run package does it for you).");
    process.exit(1);
}

const { version } = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const target = join(root, `PurpleFoxCompanion_${version}.zip`);
writeFileSync(target, zip(files));

console.log(`Packaged ${version} (${files.length} files) → ${target}`);
