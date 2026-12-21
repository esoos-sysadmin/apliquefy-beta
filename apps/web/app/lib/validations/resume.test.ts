/**
 * npx tsx app/lib/validations/resume.test.ts
 *
 * Link sem "https://" (como a IA extrai do PDF e como o placeholder sugere) não pode
 * travar o salvar do currículo: o schema completa o protocolo e grava já normalizado.
 * Link que nem com https vira URL continua recusado, no caminho do campo, para o
 * editor contornar o input certo.
 */
import assert from "node:assert/strict";
import { resumeSchema } from "./resume";
import { flattenZodErrorTree } from "../format-field-errors";

const base = {
    title: "Currículo Dev",
    personalInfo: { name: "Ana Fictícia", jobTitle: "Desenvolvedora", email: "ana@exemplo.com", contact: "81 99999-0000" },
    experience: [],
    education: [],
    skills: [],
    idioms: [],
};

const ok = resumeSchema.safeParse({
    ...base,
    personalInfo: { ...base.personalInfo, linkedinUrl: "linkedin.com/in/ana", portfolio: " ana.dev ", github: "https://github.com/ana" },
});
assert.ok(ok.success, JSON.stringify(ok.error?.format()));
assert.equal(ok.data.personalInfo.linkedinUrl, "https://linkedin.com/in/ana");
assert.equal(ok.data.personalInfo.portfolio, "https://ana.dev");
assert.equal(ok.data.personalInfo.github, "https://github.com/ana");

// campo vazio segue aceito
assert.ok(resumeSchema.safeParse({ ...base, personalInfo: { ...base.personalInfo, github: "" } }).success);

// lixo continua recusado, com o caminho que o editor usa para contornar o campo
const bad = resumeSchema.safeParse({ ...base, personalInfo: { ...base.personalInfo, github: "meu github" } });
assert.equal(bad.success, false);
const paths = flattenZodErrorTree(bad.error?.format()).map((e) => e.path);
assert.ok(paths.includes("personalInfo.github"), paths.join(", "));

// experiência sem área de atuação: mensagem em português no caminho do campo
const noArea = resumeSchema.safeParse({ ...base, experience: [{ companyName: "ACME", jobArea: "" }] });
assert.equal(noArea.success, false);
const areaErr = flattenZodErrorTree(noArea.error?.format()).find((e) => e.path === "experience.0.jobArea");
assert.equal(areaErr?.message, "Informe a área de atuação (ex.: Tecnologia)");

console.log("ok resume schema");
