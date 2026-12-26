const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const packageRoot = path.join(__dirname, "../..");

describe("word-map menu commands in captured presentation contexts", () => {
  let first, second, firstPane, notebook;

  beforeEach(async (t) => {
    for (const method of ["openExternal", "openPath", "showItemInFolder", "openApplication"])
      if (!(typeof lumine.shell[method]?.mock?.callCount === "function"))
        t.mock.method(lumine.shell, method, async () => {});
    if (!(typeof lumine.application.openWindow?.mock?.callCount === "function"))
      t.mock.method(lumine.application, "openWindow", async () => {});
    globalThis.attachToDOM(lumine.workspace.getElement());
    first = await lumine.workspace.open();
    firstPane = lumine.workspace.paneForItem(first);
    second = lumine.workspace.buildTextEditor();
    await lumine.packages.activatePackage(packageRoot);
    first.setText("main");
    second.setText("sqrt");
    second.selectAll();
  });

  afterEach(async () => {
    await lumine.packages.deactivatePackage("word-map");
    await lumine.workspace.discardEditorWindows();
    if (notebook) await lumine.workspace.paneForItem(notebook)?.destroyItem(notebook);
    first?.destroy();
    second?.destroy();
    first = second = firstPane = notebook = null;
  });

  it("does not forward an auxiliary window button into its active document", async () => {
    const extra = await lumine.workspace.openEditorWindow({ show: false });
    extra.getEditorContainer().getActivePane().activateItem(second, { activatePane: true });
    firstPane.activate();
    firstPane.activateItem(first);
    const button = extra.getDocument().createElement("button");
    extra.getElement().appendChild(button);
    assert.equal(lumine.workspace.getActiveTextEditor(), first);

    await lumine.commands.dispatch(button, "word-map:auto");

    assert.equal(lumine.commands.canDispatch(button, "word-map:auto"), false);
    assert.equal(second.getText(), "sqrt");
    await lumine.commands.dispatch(second.getElement(), "word-map:auto");
    assert.equal(second.getText(), "√");
    assert.equal(first.getText(), "main");
  });

  it("does not forward a notebook button's mapping action into its embedded editor", async () => {
    const element = document.createElement("div");
    const button = document.createElement("button");
    element.appendChild(button);
    notebook = {
      element,
      getTitle: () => "Command Context Notebook",
      getActiveEmbeddedTextEditor: () => second,
    };
    const pane = firstPane.splitRight();
    pane.activateItem(notebook, { activatePane: true });
    firstPane.activate();
    firstPane.activateItem(first);
    const context = lumine.workspace.resolveCommandContext(button);
    assert.equal(context.editor, undefined);
    assert.equal(context.embeddedEditor, second);
    assert.equal(lumine.workspace.getActiveTextEditor(), first);

    await lumine.commands.dispatch(button, "word-map:auto");

    assert.equal(lumine.commands.canDispatch(button, "word-map:auto"), false);
    assert.equal(second.getText(), "sqrt");
    assert.equal(first.getText(), "main");
  });

  it("does not select a shared main editor when the invoking presentation has no document", async () => {
    const extra = await lumine.workspace.openEditorWindow({ show: false });
    firstPane.activate();
    firstPane.activateItem(first);
    const button = extra.getDocument().createElement("button");
    extra.getElement().appendChild(button);
    assert.equal(lumine.workspace.getActiveTextEditor(), first);

    await lumine.commands.dispatch(button, "word-map:auto");

    assert.equal(second.getText(), "sqrt");
    assert.equal(first.getText(), "main");
  });
});
