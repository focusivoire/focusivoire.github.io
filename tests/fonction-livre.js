// Runs the real Edge Function "livre" in Node, on a storage and a database that are only JavaScript objects.
import { registerHooks } from "node:module";

registerHooks({
  resolve: (nom, contexte, suite) => nom.startsWith("jsr:@supabase/supabase-js")
    ? { url: "data:text/javascript,export const createClient = () => globalThis.fauxAdmin;", shortCircuit: true }
    : suite(nom, contexte),
});

/** `admin`: { rpc(nom, parametres), storage }. Returns the function that answers a Request. */
export async function chargerFonctionLivre(admin) {
  globalThis.fauxAdmin = admin;
  let repondre;
  globalThis.Deno = { env: { get: () => "local" }, serve: (f) => { repondre = f; } };
  await import(`../supabase/functions/livre/index.ts?${Math.random()}`);
  return repondre;
}
