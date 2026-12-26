"use strict";
const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");

const path = require("node:path");

describe("Calc Inline with no grammar", () => {
  let editor;
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-text");
    await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    editor = await lumine.workspace.open();
    editor.setText("1 + 2\n3 + 4");
    lumine.config.set("calc-inline.evaluateAllOnEmptySelection", true);
  });
  afterEach(() => {
    editor?.destroy();
    lumine.config.unset("calc-inline.evaluateAllOnEmptySelection");
  });

  it("does not read or evaluate the whole document and becomes available on resume", async (t) => {
    const grammar = lumine.grammars.grammarForScopeName("text.plain");
    editor.setGrammar(lumine.grammars.nullGrammar);
    t.mock.method(editor, "getText");
    for (const action of ["evaluate", "replace", "count"]) {
      assert.equal(
        lumine.commands.canDispatch(
          editor.getElement(),
          `calc-inline:${action}`,
        ),
        false,
      );
      await lumine.commands.dispatch(
        editor.getElement(),
        `calc-inline:${action}`,
      );
    }
    assert.equal(editor.getText.mock.callCount(), 0);
    editor.setGrammar(grammar);
    await lumine.commands.dispatch(editor.getElement(), "calc-inline:evaluate");
    assert.equal(editor.getText(), "1 + 2 = 3\n3 + 4 = 7");
  });
});
