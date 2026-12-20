"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Arrastar um arquivo para qualquer ponto da janela entrega o arquivo a `onFile`.
 * Escuta no window porque soltar fora da área da página faria o navegador abrir
 * o arquivo e sair do app. Devolve `isDragging` para a tela mostrar o aviso de "solte aqui".
 */
export function useFileDrop(onFile: (file: File) => void, enabled = true) {
    const [isDragging, setIsDragging] = useState(false);
    const onFileRef = useRef(onFile);
    onFileRef.current = onFile;

    useEffect(() => {
        if (!enabled) return;
        const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
        const onDragOver = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            setIsDragging(true);
        };
        const onDragLeave = (e: DragEvent) => {
            if (!e.relatedTarget) setIsDragging(false);
        };
        const onDrop = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer?.files[0];
            if (file) onFileRef.current(file);
        };
        window.addEventListener("dragover", onDragOver);
        window.addEventListener("dragleave", onDragLeave);
        window.addEventListener("drop", onDrop);
        return () => {
            window.removeEventListener("dragover", onDragOver);
            window.removeEventListener("dragleave", onDragLeave);
            window.removeEventListener("drop", onDrop);
            setIsDragging(false);
        };
    }, [enabled]);

    return isDragging;
}
