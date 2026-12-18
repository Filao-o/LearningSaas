import assert from "node:assert/strict";
import { it } from "node:test";
import { transformMathDelimiters as show } from "../src/core/math-delims.ts";

it("renders pairs of dollar amounts as money, not math", () => {
	assert.equal(show("CPA $20. Trois créas ont dépensé $80 (4× le CPA)."), "CPA \\$20. Trois créas ont dépensé $80 (4× le CPA).");
	assert.equal(show("de $20-$30, puis $50 ou $80"), "de \\$20-\\$30, puis \\$50 ou $80");
	assert.equal(show("20 $ et 30 $ par jour"), "20 \\$ et 30 $ par jour");
	assert.equal(show("Mets 300 $, puis montez le budget à 400 $."), "Mets 300 \\$, puis montez le budget à 400 $.");
	assert.equal(show("Coût $20, soit $80 et $x^2$."), "Coût \\$20, soit \\$80 et $x^2$.");
});

it("leaves math and code alone", () => {
	for (const source of ["$x$", "$2x+1$", "$20$", "$ x $", "soit $n$ fois 2", "`$20 et $80`", "$$\n20 $$", "$80 seul"]) {
		assert.equal(show(source), source);
	}
});
