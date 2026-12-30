# Dependency scan follow-up

Source: bun audit --json, 2026-12-30, candidate lockfile.

Patched Vite, Vitest, cross-spawn, shell-quote, ws, source-map-js, launch-editor, Seroval (1.6.11), nanoid, js-yaml and terser. Removed the unused Workbox/PWA builder.

Remaining findings require upstream and compatibility review. They are not proof of reachable exploitation and have not been silently waived. Never expose development servers publicly.

| Package | Severity | Advisory |
|---|---|---|
| brace-expansion | high | [brace-expansion: DoS via unbounded expansion length causing an out-of-memory process crash](https://github.com/advisories/GHSA-mh99-v99m-4gvg) |
| brace-expansion | high | [brace-expansion: DoS via unbounded intermediate arrays, bypassing the CVE-2026-14257 mitigation](https://github.com/advisories/GHSA-rgw5-rvv9-x895) |
| brace-expansion | high | [brace-expansion: DoS via uncontrolled recursion in parseCommaParts causing stack exhaustion](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) |
| brace-expansion | moderate | [brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) |
| brace-expansion | high | [brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion](https://github.com/advisories/GHSA-qhr7-859c-m2p7) |
| esbuild | moderate | [esbuild enables any website to send any requests to the development server and read the response](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| parse5 | high | [parse5: denial of service through incorrect low-surrogate pairing](https://github.com/advisories/GHSA-wp8c-jm64-5g84) |
| semver | moderate | [node-semver has Regular Expression Denial of Service (ReDoS) in range parsing](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) |
| zod | high | [Zod can exhaust memory while validating oversized constrained collections](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |

These include build/test dependencies. Runtime reachability is not verified for every advisory. Some fixes require upstream changes or major-version upgrades; do not force an incompatible global override just to make a scanner green. Keep the public beta gate open until triage is complete.
