import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { extractResumeFromPdf, extractResumeFromText } from "../../../../backend/modules/resume/resume-ai";
import { docxToText } from "../../../../backend/modules/resume/docx-text";

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ message: "Usuário não autenticado" }, { status: 401 });
        }

        const form = await request.formData();
        const file = form.get("file");

        if (!(file instanceof File)) {
            return NextResponse.json({ message: "Envie o currículo no campo 'file'" }, { status: 400 });
        }
        if (file.size === 0 || file.size > MAX_BYTES) {
            return NextResponse.json({ message: "O arquivo deve ter entre 1 byte e 10 MB" }, { status: 400 });
        }

        // tipo pelos primeiros bytes, não pelo MIME: o navegador às vezes manda .docx sem tipo,
        // e arquivo errado só queimaria chamada de IA
        const bytes = Buffer.from(await file.arrayBuffer());
        const isPdf = bytes.subarray(0, 4).toString("latin1") === "%PDF";
        const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
        if (!isPdf && !isZip) {
            return NextResponse.json({ message: "O arquivo precisa ser PDF ou DOCX" }, { status: 400 });
        }

        let text = "";
        if (isZip) {
            try {
                text = docxToText(bytes);
            } catch (error) {
                console.warn("DOCX ilegível no import", error);
                return NextResponse.json(
                    { message: "Não consegui ler esse DOCX. Salve de novo no Word ou exporte como PDF." },
                    { status: 400 },
                );
            }
            if (text.length < 20) {
                return NextResponse.json({ message: "O DOCX não tem texto para importar" }, { status: 400 });
            }
        }

        try {
            const data = isPdf
                ? await extractResumeFromPdf(bytes.toString("base64"), file.name || "curriculo.pdf")
                : await extractResumeFromText(text);
            return NextResponse.json({ success: true, data });
        } catch (error) {
            console.error("Falha ao extrair currículo do arquivo", error);
            return NextResponse.json(
                { message: error instanceof Error ? error.message : "Falha ao ler o currículo com a IA" },
                { status: 502 },
            );
        }
    } catch (error) {
        console.error("Erro na rota POST /api/resumes/import", error);
        return NextResponse.json({ message: "Falha ao importar o currículo" }, { status: 500 });
    }
}
