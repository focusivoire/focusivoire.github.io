// On GitHub, writes each failed test as an annotation: its reason is readable without opening the log.
export default async function* (source) {
  for await (const { type, data } of source) {
    if (type !== "test:fail" || !process.env.GITHUB_ACTIONS) continue;
    const e = data.details?.error?.cause ?? data.details?.error;
    const texte = `${data.name}: ${e?.message ?? e}`.slice(0, 900);
    yield `\n::error file=tests/${String(data.file).split(/[\\/]/).pop()},line=${data.line || 1}::${texte.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}\n`;
  }
}
