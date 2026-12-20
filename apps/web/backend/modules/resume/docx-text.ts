import { inflateRawSync } from "node:zlib";

// Partes do .docx com texto visível, na ordem de leitura. Muito modelo de currículo
// põe nome e contato no cabeçalho, então ele entra também.
const TEXT_PART = /^word\/(header\d*|document|footer\d*)\.xml$/;
const PART_ORDER = (name: string) => (name.includes("header") ? 0 : name.includes("document") ? 1 : 2);
// Tetos contra zip bomb, somando TODAS as partes: um zip forjado pode ter milhares de
// entradas apontando para o mesmo trecho comprimido. Um currículo real tem poucos KB e
// meia dúzia de cabeçalhos/rodapés.
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_PARTS = 30;

// ponytail: leitor de zip mínimo (diretório central, stored/deflate, sem zip64 nem criptografia)
// para não puxar dependência. Se aparecer .docx que ele não abre, trocar por `mammoth`.
function readTextParts(zip: Buffer): string[] {
    const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new Error("arquivo não é um .docx (zip) válido");

    const parts: { name: string; xml: string }[] = [];
    let budget = MAX_TOTAL_BYTES;
    let p = zip.readUInt32LE(eocd + 16);
    for (let i = zip.readUInt16LE(eocd + 10); i > 0; i--) {
        if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error("diretório do zip corrompido");
        const method = zip.readUInt16LE(p + 10);
        const size = zip.readUInt32LE(p + 20);
        const nameLen = zip.readUInt16LE(p + 28);
        const local = zip.readUInt32LE(p + 42);
        const name = zip.toString("utf8", p + 46, p + 46 + nameLen);
        p += 46 + nameLen + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);

        if (!TEXT_PART.test(name)) continue;
        if (parts.length >= MAX_TEXT_PARTS) throw new Error("docx com partes de texto demais");
        const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
        if (start + size > zip.length) throw new Error("entrada do zip fora do arquivo");
        const raw = zip.subarray(start, start + size);
        // inflateRawSync lança RangeError se passar do que sobra do orçamento total
        const data = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: Math.max(budget, 1) }) : null;
        if (!data) continue;
        budget -= data.length;
        if (budget < 0) throw new Error("docx grande demais depois de descomprimido");
        parts.push({ name, xml: data.toString("utf8") });
    }

    if (!parts.some((part) => part.name === "word/document.xml")) throw new Error("o zip não tem word/document.xml");
    return parts.sort((a, b) => PART_ORDER(a.name) - PART_ORDER(b.name)).map((part) => part.xml);
}

function wordXmlToText(xml: string): string {
    return xml
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<w:br[^>]*\/>/g, "\n")
        .replace(/<\/w:tc>/g, "\t")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}

/** Texto puro de um .docx (cabeçalho, corpo e rodapé). Lança erro se o arquivo não for .docx. */
export function docxToText(docx: Buffer): string {
    return readTextParts(docx)
        .map(wordXmlToText)
        .join("\n")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}
