"use client";

import { useRef, useState } from "react";
import { Search } from "lucide-react";

export function TagInput({
    tags,
    onChange,
    placeholder = "Digite e pressione Enter",
    icon,
}: {
    tags: string[];
    onChange: (tags: string[]) => void;
    placeholder?: string;
    icon?: React.ReactNode;
}) {
    const [input, setInput] = useState("");
    const initial = useRef(new Set(tags));

    function commit() {
        const tag = input.trim();
        if (!tag) return;
        if (!tags.includes(tag)) onChange([...tags, tag]);
        setInput("");
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "Enter" && input.trim()) {
            e.preventDefault();
            commit();
        }
    }

    function removeTag(tag: string) {
        onChange(tags.filter((t) => t !== tag));
    }

    return (
        <div className="rounded-xl border border-line-strong bg-sunken px-4 py-2 focus-within:border-accent transition">
            <div className="flex items-center gap-3">
                {icon ?? <Search size={16} className="shrink-0 text-slate-500" />}
                <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onBlur={commit} // celular: sem Enter confiável, tocar fora também adiciona
                    placeholder={tags.length === 0 ? placeholder : "Adicionar mais..."}
                    className="h-10 min-w-0 w-full bg-transparent text-sm text-fg outline-none placeholder:text-slate-500"
                />
            </div>
            {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                    {tags.map((tag) => (
                        <span
                            key={tag}
                            className={`inline-flex items-center gap-1.5 rounded-full bg-overlay px-3 py-1 text-xs font-medium text-blue-400 ${initial.current.has(tag) ? "" : "animate-scale-in"}`}
                        >
                            {tag}
                            <button
                                type="button"
                                onClick={() => removeTag(tag)}
                                className="-mr-1.5 px-2 py-1.5 leading-none text-blue-400 hover:text-fg"
                            >
                                ×
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
