/**
 * npx tsx backend/modules/resume/docx-text.test.ts
 *
 * O import de .docx lê o zip na mão (sem dependência). Este check monta um .docx
 * mínimo em memória, com uma parte comprimida e outra não, e trava o contrato:
 * cabeçalho antes do corpo, parágrafos em linhas, entidades decodificadas,
 * e erro claro para arquivo que não é .docx.
 */
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { docxToText } from "./docx-text";

function zip(files: Record<string, { xml: string; deflate: boolean }>): Buffer {
    const locals: Buffer[] = [];
    const centrals: Buffer[] = [];
    let offset = 0;
    for (const [name, { xml, deflate }] of Object.entries(files)) {
        const raw = Buffer.from(xml, "utf8");
        const data = deflate ? deflateRawSync(raw) : raw;
        const nameBuf = Buffer.from(name, "utf8");

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(deflate ? 8 : 0, 8);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(raw.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(deflate ? 8 : 0, 10);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(raw.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt32LE(offset, 42);

        locals.push(local, nameBuf, data);
        centrals.push(central, nameBuf);
        offset += 30 + nameBuf.length + data.length;
    }
    const dir = Buffer.concat(centrals);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(Object.keys(files).length, 10);
    eocd.writeUInt32LE(dir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, dir, eocd]);
}

const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;

const docx = zip({
    "[Content_Types].xml": { xml: "<Types/>", deflate: false },
    "word/document.xml": {
        xml: `<w:document><w:body>${p("Experiência")}${p("Dev na ACME &amp; Cia<w:tab/>2020")}<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>React</w:t></w:r></w:p></w:body></w:document>`,
        deflate: true,
    },
    "word/header1.xml": { xml: `<w:hdr>${p("Maria Fictícia · maria@exemplo.com")}</w:hdr>`, deflate: false },
});

assert.equal(
    docxToText(docx),
    "Maria Fictícia · maria@exemplo.com\n\nExperiência\nDev na ACME & Cia\t2020\nReact",
);

assert.throws(() => docxToText(Buffer.from("%PDF-1.7 não é zip")), /não é um \.docx/);
assert.throws(
    () => docxToText(zip({ "xl/workbook.xml": { xml: "<x/>", deflate: true } })),
    /word\/document\.xml/,
);

// zip bomb: muitas partes de texto é recusado antes de descomprimir tudo
const many: Record<string, { xml: string; deflate: boolean }> = { "word/document.xml": { xml: p("x"), deflate: true } };
for (let i = 1; i <= 40; i++) many[`word/header${i}.xml`] = { xml: p("h"), deflate: true };
assert.throws(() => docxToText(zip(many)), /partes de texto demais/);

// zip bomb: uma parte que estoura o orçamento total descomprimido
const huge = "<w:p>" + "a".repeat(21 * 1024 * 1024) + "</w:p>";
assert.throws(() => docxToText(zip({ "word/document.xml": { xml: huge, deflate: true } })));

console.log("ok docx-text");
