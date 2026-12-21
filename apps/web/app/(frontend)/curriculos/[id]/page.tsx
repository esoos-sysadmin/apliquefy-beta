"use client";

import { ResumeEditorLoader } from "../../../components/organisms/ResumeEditorLoader";

// Visualizar: campos travados. A edição fica em /curriculos/[id]/editar.
export default function ViewResumePage() {
    return <ResumeEditorLoader readOnly />;
}
