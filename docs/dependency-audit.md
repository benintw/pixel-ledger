# Dependency scan follow-up

Source: bun audit --json against the candidate lockfile, 2026-12-30.

Vite, Vitest, cross-spawn, shell-quote, ws, source-map-js and launch-editor were patched. Seroval is patched to 1.6.11. Removed the unused Workbox/PWA builder.

Remaining audit findings are release-review items; they are not proof of a reachable vulnerability and are not silently waived. Do not expose development servers publicly.

| Package | Severity | Advisory |
|---|---|---|
| brace-expansion | high | [brace-expansion: DoS via unbounded expansion length causing an out-of-memory process crash](https://github.com/advisories/GHSA-mh99-v99m-4gvg) |
| brace-expansion | high | [brace-expansion: DoS via unbounded intermediate arrays, bypassing the CVE-2026-14257 mitigation](https://github.com/advisories/GHSA-rgw5-rvv9-x895) |
| brace-expansion | high | [brace-expansion: DoS via uncontrolled recursion in parseCommaParts causing stack exhaustion](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) |
| brace-expansion | moderate | [brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) |
| brace-expansion | high | [brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion](https://github.com/advisories/GHSA-qhr7-859c-m2p7) |
| esbuild | moderate | [esbuild enables any website to send any requests to the development server and read the response](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| js-yaml | high | [JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj) |
| js-yaml | high | [js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources](https://github.com/advisories/GHSA-2883-xcg3-v3hh) |
| nanoid | high | [nanoid: custom generators can loop indefinitely when size is zero](https://github.com/advisories/GHSA-2v37-7h3g-55p8) |
| parse5 | high | [parse5: denial of service through incorrect low-surrogate pairing](https://github.com/advisories/GHSA-wp8c-jm64-5g84) |
| semver | moderate | [node-semver has Regular Expression Denial of Service (ReDoS) in range parsing](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) |
| terser | moderate | [Terser: Input sourcemap sourcesContent leaks, revealing input source code](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) |
| zod | high | [Zod can exhaust memory while validating oversized constrained collections](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |

These include build/test tooling. Runtime reachability has not been demonstrated for every finding. Upstream-only or major-version upgrades need separate compatibility checks; keep the free public beta gate open until triage is complete.
