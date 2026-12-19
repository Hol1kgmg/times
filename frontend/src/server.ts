import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { withMarkdownNotFound } from "./app/markdown-not-found.server";

// script-src は GA・SSR のインラインスクリプトの洗い出しが要るので、まだ入れない
const CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";

const fetchWithMarkdownNotFound = withMarkdownNotFound(handler.fetch);

export default createServerEntry({
  fetch: async (request, opts) => {
    const res = await fetchWithMarkdownNotFound(request, opts);
    // fetch で取ってきた Response のヘッダーは変更不可なので作り直す
    const out = new Response(res.body, res);
    out.headers.set("Content-Security-Policy", CSP);
    return out;
  },
});
