const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Calc command timeout boundary snapshots", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-text");
  });

  let editor;
  beforeEach(async () => {
    window.attachToDOM(lumine.workspace.getElement());
    await lumine.packages.activatePackage("calc-inline");
    editor = await lumine.workspace.open();
    lumine.config.set("calc-inline.evaluationTimeout", 20);
  });
  for (const source of [
    "throw new Proxy({}, {get(){while(true){}}})",
    "Promise.resolve().then(()=>{while(true){}})",
  ]) {
    it(`reports a bounded error without editing the source for ${source}`, async (t) => {
      editor.setText(source);
      editor.selectAll();
      const error = t.mock.method(lumine.notifications, "addError");
      await lumine.commands.dispatch(
        lumine.views.getView(editor),
        "calc-inline:replace",
      );
      assert.ok(error.mock.callCount() > 0);
      assert.equal(
        typeof error.mock.calls.at(-1).arguments[1].detail,
        "string",
      );
      assert.equal(editor.getText(), source);
    });
  }
});
