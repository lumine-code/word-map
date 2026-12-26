const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Word Map logical selected lines", () => {
  let editor, element;
  beforeEach(async (t) => {
    for (const method of ["openPath", "openExternal", "openApplication", "showItemInFolder"])
      t.mock.method(lumine.shell, method, async () => {});
    t.mock.method(lumine.application, "openWindow", async () => {});
    await lumine.packages.activatePackage("word-map");
    lumine.config.set("editor.softWrapMaxColumn", 4);
    editor = await lumine.workspace.open();
    element = lumine.views.getView(editor);
    globalThis.attachToDOM(lumine.workspace.getElement());
    lumine.config.set("word-map.customMAP", "abcdefghijkl:Ω");
    lumine.config.set("word-map.silentQ", false);
    t.mock.method(lumine.notifications, "addWarning", () => {});
  });
  afterEach(async () => {
    editor?.destroy();
    await lumine.packages.deactivatePackage("word-map");
  });
  for (const command of ["word-map:auto", "word-map:selected"]) {
    it(`converts one logical line across native soft wraps through ${command}`, () => {
      editor.setText("abcdefghijkl");
      editor.setSoftWrapped(true);
      editor.setEditorWidthInChars(4);
      assert.equal(editor.getSoftWrapColumn(), 4);
      editor.setSelectedBufferRange([
        [0, 0],
        [0, 12],
      ]);
      assert.equal(editor.getLastSelection().getScreenRange().isSingleLine(), false);
      editor.getBuffer().clearUndoStack();
      lumine.commands.dispatch(element, command);
      assert.equal(editor.getText(), "Ω");
      assert.equal(lumine.notifications.addWarning.mock.callCount(), 0);
      editor.undo();
      assert.equal(editor.getText(), "abcdefghijkl");
    });
  }
  it("retains the multiline rejection for two logical buffer lines", () => {
    editor.setText("abc\ndef");
    editor.selectAll();
    lumine.commands.dispatch(element, "word-map:selected");
    assert.equal(editor.getText(), "abc\ndef");
    assert.deepEqual(
      lumine.notifications.addWarning.mock.calls.map((call) => call.arguments),
      [["The multiline selection is not supported"]],
    );
  });
});
