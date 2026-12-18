/**
 * Keyless web search through the learner's own Claude Code CLI: one small,
 * separate `claude -p` call whose only tool is WebSearch. The hits come from
 * the CLI's structured tool result, so the child is stopped as soon as they
 * arrive, before the model writes an answer.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createClaudeLauncher } from "../agent/claude-code/launch.ts";
import type { RunClaude } from "../agent/claude-code/stream.ts";
import { externalCliEnv } from "../core/auth-env.ts";
import { ClaudeCodeError } from "../agent/claude-code/constants.ts";
import type { SearchHit, SearchProvider } from "../core/search.ts";

const TIMEOUT_MS = 60_000;

const ARGS = [
	"-p",
	"--output-format", "stream-json",
	"--verbose",
	"--model", "haiku",
	"--system-prompt", "Call WebSearch exactly once with the user's message as the query. Do nothing else.",
	"--tools", "WebSearch",
	"--allowedTools", "WebSearch",
	"--strict-mcp-config",
	"--setting-sources", "user",
	"--settings", JSON.stringify({ disableAllHooks: true, outputStyle: "default", env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" } }),
	"--disable-slash-commands",
	"--no-session-persistence",
	"--permission-mode", "default",
	"--permission-prompts", "none",
];

type CliLine = {
	type?: string;
	error?: string;
	is_error?: boolean;
	result?: unknown;
	message?: { content?: unknown };
	tool_use_result?: unknown;
};

/** `{results: [{content: [{title, url}]}, "summary"]}` → hits, web URLs only. */
function toHits(toolResult: unknown): SearchHit[] | null {
	const results = (toolResult as { results?: unknown } | null | undefined)?.results;
	if (!Array.isArray(results)) return null;
	const hits = new Map<string, SearchHit>();
	for (const group of results) {
		const content = (group as { content?: unknown } | null)?.content;
		if (!Array.isArray(content)) continue;
		for (const row of content as Array<{ title?: unknown; url?: unknown } | null>) {
			const url = row?.url;
			if (typeof url !== "string" || !/^https?:\/\//i.test(url)) continue;
			hits.set(url, { title: typeof row?.title === "string" && row.title ? row.title : url, url, snippet: "" });
		}
	}
	return [...hits.values()];
}

export function claudeCodeProvider(
	runClaude: RunClaude = createClaudeLauncher(),
	timeoutMs: number = TIMEOUT_MS,
): SearchProvider {
	return {
		id: "claude-code",
		async search(query: string, count: number): Promise<SearchHit[]> {
			const cwd = await mkdtemp(join(tmpdir(), "claude-search-"));
			const signal = AbortSignal.timeout(timeoutMs);
			try {
				const env = { ...externalCliEnv(), CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" };
				const child = await runClaude(ARGS, { cwd, env, signal });
				if (!child) throw new Error(ClaudeCodeError.CliNotFound);
				const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
				try {
					const hits = await new Promise<SearchHit[]>((resolve, reject) => {
						const timedOut = () => reject(new Error("Claude Code web search timed out"));
						if (signal.aborted) timedOut();
						signal.addEventListener("abort", timedOut, { once: true });
						child.once("error", () => reject(new Error("Claude Code failed to start")));
						child.stderr.resume();
						child.stdin.on("error", () => {});
						const lines = createInterface({ input: child.stdout });
						lines.on("line", (line) => {
							let event: CliLine;
							try {
								event = JSON.parse(line) as CliLine;
							} catch {
								return;
							}
							if (event.error === "authentication_failed") return reject(new Error(ClaudeCodeError.NotSignedIn));
							if (event.type === "user") {
								const found = toHits(event.tool_use_result);
								if (found) return resolve(found);
								const blocks = event.message?.content;
								if (Array.isArray(blocks) && blocks.some((b) => (b as { is_error?: boolean }).is_error)) {
									reject(new Error("Claude Code's web search tool returned an error"));
								}
							}
							if (event.type === "result") {
								const detail = event.is_error && typeof event.result === "string" ? `: ${event.result.slice(0, 200)}` : "";
								reject(new Error(`Claude Code returned no search results${detail}`));
							}
						});
						// After the last buffered line, so a final result line wins.
						lines.once("close", () => reject(new Error("Claude Code exited without search results")));
						child.stdin.end(query);
					});
					return hits.slice(0, count);
				} finally {
					child.kill();
					// Windows cannot remove the working folder while the child holds it.
					await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 2_000).unref())]);
				}
			} finally {
				await rm(cwd, { recursive: true, force: true }).catch(() => {});
			}
		},
	};
}
