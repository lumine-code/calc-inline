"use strict";
const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");

describe("Calc Inline command contracts", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-text");
  });

  let editor;
  let surface;

  beforeEach(async () => {
    window.attachToDOM(lumine.views.getView(lumine.workspace));
    editor = await lumine.workspace.open();
    surface = lumine.views.getView(editor);
    for (const [key, value] of Object.entries({
      extendedVariables: true,
      withMath: true,
      evaluateAllOnEmptySelection: true,
      countStartIndex: 0,
      evaluationTimeout: 100,
    }))
      lumine.config.set(`calc-inline.${key}`, value);
    await lumine.packages.activatePackage("calc-inline");
    lumine.notifications.clear();
  });

  afterEach(async () => {
    await lumine.packages.deactivatePackage("calc-inline");
  });

  function command(action, target = surface) {
    return lumine.commands.dispatch(target, `calc-inline:${action}`);
  }

  it("calculates line batches as one undo operation and preserves the cursor", async () => {
    const original = "7 * 9\n// note\n\n_1 + 4";
    editor.setText(original);
    editor.setCursorBufferPosition([3, 2]);
    await command("evaluate");
    assert.equal(editor.getText(), "7 * 9 = 63\n// note\n\n_1 + 4 = 67");
    assert.deepEqual(editor.getCursorBufferPosition().toArray(), [3, 2]);
    editor.undo();
    assert.equal(editor.getText(), original);
  });

  it("replaces selected ranges without touching surrounding text", async () => {
    editor.setText("left 9 * 8 right\nnext 4 + 5 end");
    editor.setSelectedBufferRanges([
      [
        [0, 5],
        [0, 10],
      ],
      [
        [1, 5],
        [1, 10],
      ],
    ]);
    await command("replace");
    assert.equal(editor.getText(), "left 72 right\nnext 9 end");
  });

  it("orders selection variables by document position", async () => {
    lumine.config.set("calc-inline.countStartIndex", 4);
    editor.setText("i\n_1 + i");
    editor.setSelectedBufferRanges([
      [
        [1, 0],
        [1, 6],
      ],
      [
        [0, 0],
        [0, 1],
      ],
    ]);
    await command("replace");
    assert.equal(editor.getText(), "4\n9");
  });

  it("requires saved editor focus for application menu actions", async () => {
    editor.setText("max(13, 17)");
    editor.selectAll();
    await command("replace", lumine.views.getView(lumine.workspace));
    assert.equal(editor.getText(), "max(13, 17)");
    assert.equal(
      lumine.commands.canDispatch(
        lumine.workspace.getElement(),
        "calc-inline:replace",
      ),
      false,
    );
    await command("replace", surface);
    assert.equal(editor.getText(), "17");
  });

  it("does not offer editing commands in mini or read-only editors", async () => {
    const mini = lumine.workspace.buildTextEditor({ mini: true });
    lumine.workspace.getElement().appendChild(mini.getElement());
    assert.equal(
      lumine.commands.canDispatch(mini.getElement(), "calc-inline:replace"),
      false,
    );
    mini.destroy();
    editor.setReadOnly(true);
    assert.equal(
      lumine.commands.canDispatch(surface, "calc-inline:replace"),
      false,
    );
  });

  it("uses the editor that received the command rather than an unrelated active editor", async () => {
    editor.setText("21 * 2");
    editor.selectAll();
    const other = await lumine.workspace.open();
    other.setText("untouched");
    await command("replace", surface);
    assert.equal(editor.getText(), "42");
    assert.equal(other.getText(), "untouched");
  });

  it("numbers empty document rows and keeps the trailing newline", async () => {
    lumine.config.set("calc-inline.countStartIndex", 12);
    editor.setText("\n\n");
    await command("count");
    assert.equal(editor.getText(), "12\n13\n");
  });

  it("honours disabled whole-document mode", async () => {
    lumine.config.set("calc-inline.evaluateAllOnEmptySelection", false);
    editor.setText("4 * 4\n5 * 5");
    await command("replace");
    assert.equal(editor.getText(), "4 * 4\n5 * 5");
  });

  it("keeps unsuccessful expressions and computes later valid input", async () => {
    editor.setText("missingValue\n16 / 4\nnull\nfalse");
    await command("replace");
    assert.equal(editor.getText(), "missingValue\n4\nnull\nfalse");
    const errors = lumine.notifications
      .getNotifications()
      .filter((notification) => notification.getType() === "error");
    assert.equal(errors.length, 1);
    assert.ok(errors[0].getDetail().includes("ReferenceError"));
  });

  it("interrupts slow evaluation and slow result formatting", async () => {
    lumine.config.set("calc-inline.evaluationTimeout", 15);
    for (const source of [
      "while (true) {}",
      "({toString() { while (true) {} }})",
    ]) {
      editor.setText(source);
      editor.selectAll();
      await command("replace");
      assert.equal(editor.getText(), source);
    }
    assert.equal(
      lumine.notifications
        .getNotifications()
        .filter((notification) => notification.getType() === "error").length,
      2,
    );
  });

  it("creates fresh execution state after reactivation", async () => {
    editor.setText("globalThis.remembered = 81");
    editor.selectAll();
    await command("replace");
    await lumine.packages.deactivatePackage("calc-inline");
    await lumine.packages.activatePackage("calc-inline");
    editor.setText("typeof remembered");
    editor.selectAll();
    await command("replace");
    assert.equal(editor.getText(), "undefined");
  });
});
