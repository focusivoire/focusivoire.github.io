// Search bar: what a typed query turns into. No Supabase needed.
import { test } from "node:test";
import assert from "node:assert";
import { fold, terms, wordFilters } from "../scripts/search.js";

test("accents and case don't matter", () => {
  assert.strictEqual(fold("Mathématiques ÉTUDIÉE Œuvre"), "mathematiques etudiee oeuvre");
  assert.deepStrictEqual(terms("Sujets de Maths, Terminale D 2023"), ["maths", "terminale", "2023"]);
  assert.deepStrictEqual(terms("  "), []);
});

test("each word becomes one filter on title, subject, level, class or type", () => {
  assert.deepStrictEqual(wordFilters("Français corrigé"), [
    'search_text.ilike.*francais*,subject.in.("francais")',
    'search_text.ilike.*corrige*,kind.in.("corrige")',
  ]);
  assert.deepStrictEqual(wordFilters("terminale"), ['search_text.ilike.*terminale*,classe.in.("terminale")']);
  assert.deepStrictEqual(wordFilters("chimie"), ['search_text.ilike.*chimie*,subject.in.("physique-chimie","chimie")']);
  assert.deepStrictEqual(wordFilters("prépa"), ['search_text.ilike.*prepa*,level.in.("prepa"),classe.in.("prepa1","prepa2")']);
  // Characters PostgREST treats specially never reach the filter.
  assert.deepStrictEqual(wordFilters("a,b).or(x*"), ["search_text.ilike.*or*"]);
});
