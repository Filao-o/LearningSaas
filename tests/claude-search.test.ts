import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { it } from "node:test";
import { claudeCodeProvider } from "../src/server/claude-search.ts";
import { resolveSearchEngineFor } from "../src/server/search.ts";
import type { RunClaude } from "../src/agent/claude-code/stream.ts";

// A fake CLI only: no process, network or subscription use.
function fakeClaude(lines: unknown[], end = true) {
	const seen = { args: [] as string[], query: "", killed: false };
	const run: RunClaude = async (args) => {
		seen.args = args;
		const child = Object.assign(new EventEmitter(), {
			stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
			kill() { seen.killed = true; setImmediate(() => child.emit("close", 0)); return true; },
		});
		child.stdin.on("data", (chunk) => { seen.query += chunk; });
		child.stdin.on("finish", () => {
			for (const line of lines) child.stdout.write(`${JSON.stringify(line)}\n`);
			if (end) child.stdout.end();
		});
		return child as never;
	};
	return { run, seen };
}

const hit = (n: number) => ({ title: `T${n}`, url: `https://example.com/${n}` });

it("returns the tool result's web hits, capped, and stops the CLI", async () => {
	const { run, seen } = fakeClaude([
		{ type: "system" },
		{ type: "user", message: { content: [] }, tool_use_result: { results: [{ content: [hit(1), hit(1), { title: "x", url: "file:///etc" }, hit(2), hit(3)] }, "summary"] } },
	], false);
	const hits = await claudeCodeProvider(run).search("a query", 2);
	assert.deepEqual(hits, [{ ...hit(1), snippet: "" }, { ...hit(2), snippet: "" }]);
	assert.equal(seen.query, "a query");
	assert.equal(seen.killed, true);
	assert.equal(seen.args[seen.args.indexOf("--tools") + 1], "WebSearch");
});

it("reports a signed-out CLI, an empty run, a missing binary and a timeout", async () => {
	const signedOut = fakeClaude([{ type: "assistant", error: "authentication_failed" }]);
	await assert.rejects(claudeCodeProvider(signedOut.run).search("q", 5), /signed in/i);
	const failed = fakeClaude([{ type: "result", is_error: true, result: "usage limit" }]);
	await assert.rejects(claudeCodeProvider(failed.run).search("q", 5), /usage limit/);
	await assert.rejects(claudeCodeProvider(fakeClaude([]).run).search("q", 5), /without search results/);
	await assert.rejects(claudeCodeProvider(async () => null).search("q", 5));
	await assert.rejects(claudeCodeProvider(fakeClaude([], false).run, 50).search("q", 5), /timed out/);
});

it("serves only when no engine is keyed or pinned", () => {
	assert.equal(resolveSearchEngineFor(undefined, {}, true).engine, "claude-code");
	assert.equal(resolveSearchEngineFor(undefined, { brave: "k" }, true).engine, "brave");
	assert.equal(resolveSearchEngineFor("exa", {}, true).available, false);
	assert.equal(resolveSearchEngineFor(undefined, {}).available, false);
});
