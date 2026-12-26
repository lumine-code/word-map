const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("word-map menu command scopes", () => {
  const commands = ["auto", "selected", "fixed-1", "fixed-2", "fixed-3", "fixed-4", "fixed-5"].map(
    (name) => `word-map:${name}`,
  );
  let editor, mini, button;

  beforeEach(async () => {
    globalThis.attachToDOM(lumine.workspace.getElement());
    await lumine.packages.activatePackage("word-map");
    editor = await lumine.workspace.open();
    mini = lumine.workspace.buildTextEditor({ mini: true });
    button = document.createElement("button");
    lumine.workspace.getElement().append(mini.getElement(), button);
  });

  afterEach(async () => {
    button.remove();
    mini.destroy();
    editor.destroy();
    await lumine.packages.deactivatePackage("word-map");
  });

  it("requires the focused writable editor rather than an unrelated surface", () => {
    for (const command of commands) {
      assert.equal(lumine.commands.canDispatch(editor.getElement(), command), true, command);
      assert.equal(lumine.commands.canDispatch(button, command), false, command);
      assert.equal(lumine.commands.canDispatch(mini.getElement(), command), false, command);
    }
    editor.getElement().setAttribute("readonly", "");
    for (const command of commands)
      assert.equal(lumine.commands.canDispatch(editor.getElement(), command), false, command);
  });

  it("does not consume mutation shortcuts in a read-only editor", () => {
    const element = editor.getElement();
    for (const name of ["auto"])
      assert.ok(
        lumine.keymaps.findKeyBindings({ target: element, command: `word-map:${name}` }).length > 0,
        name,
      );
    element.setAttribute("readonly", "");
    for (const name of ["auto"])
      assert.deepEqual(
        lumine.keymaps.findKeyBindings({ target: element, command: `word-map:${name}` }),
        [],
        name,
      );
    for (const name of [])
      assert.ok(
        lumine.keymaps.findKeyBindings({ target: element, command: `word-map:${name}` }).length > 0,
        name,
      );
  });

  it("does not offer document actions in an empty workspace", () => {
    editor.destroy();
    for (const command of commands)
      assert.equal(
        lumine.commands.canDispatch(lumine.workspace.getElement(), command),
        false,
        command,
      );
  });
});
