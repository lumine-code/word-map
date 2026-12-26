const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("word-map", () => {
  let editor, editorElement, mainModule;

  beforeEach(async () => {
    globalThis.attachToDOM(lumine.views.getView(lumine.workspace));
    editor = await lumine.workspace.open();
    editorElement = lumine.views.getView(editor);

    // The package defers activation until one of its commands is dispatched.
    const activation = lumine.packages.activatePackage("word-map");
    lumine.commands.dispatch(editorElement, "word-map:auto");
    mainModule = (await activation).mainModule;
    lumine.config.set("word-map.silentQ", false);
    lumine.config.set("word-map.customMAP", "");
  });

  it("activates and registers its commands", () => {
    const commands = lumine.commands
      .findCommands({ target: editorElement })
      .map((command) => command.name);
    for (const name of ["word-map:auto", "word-map:selected", "word-map:fixed-3"]) {
      assert.ok(commands.includes(name));
    }
  });

  it("adds a custom mapping and rejects duplicate triggers", async () => {
    globalThis.attachToDOM(lumine.workspace.getElement());
    const add = async () => {
      await lumine.commands.dispatch(lumine.workspace.getElement(), "word-map:add-mapping");
      return lumine.workspace
        .getModalPanels()
        .find((panel) => panel.isVisible())
        .getItem();
    };
    const dialog = await add();
    await dialog.setValues({ trigger: "star", replacement: "★" });
    dialog.confirm();
    assert.equal(lumine.config.get("word-map.customMAP"), "star:★");
    editor.setText("star");
    editor.selectAll();
    await lumine.commands.dispatch(editorElement, "word-map:selected");
    assert.equal(editor.getText(), "★");
    const again = await add();
    await again.setValues({ trigger: "star", replacement: "*" });
    again.confirm();
    assert.equal(lumine.config.get("word-map.customMAP"), "star:★");
    await again.destroy();
  });

  describe("word-map:auto", () => {
    it("converts the single character before the cursor when nothing is selected", () => {
      editor.setText("a");
      editor.setCursorBufferPosition([0, 1]);
      lumine.commands.dispatch(editorElement, "word-map:auto");
      assert.equal(editor.getText(), "α");
    });

    it("converts the selected text when the selection is not empty", () => {
      editor.setText("sqrt");
      editor.setSelectedBufferRange([
        [0, 0],
        [0, 4],
      ]);
      lumine.commands.dispatch(editorElement, "word-map:auto");
      assert.equal(editor.getText(), "√");
    });

    it("converts in both directions", () => {
      editor.setText("α");
      editor.setCursorBufferPosition([0, 1]);
      lumine.commands.dispatch(editorElement, "word-map:auto");
      assert.equal(editor.getText(), "a");
    });

    it("converts every cursor independently", () => {
      editor.setText("a\nb\n");
      editor.setCursorBufferPosition([0, 1]);
      editor.addCursorAtBufferPosition([1, 1]);
      lumine.commands.dispatch(editorElement, "word-map:auto");
      assert.equal(editor.getText(), "α\nβ\n");
    });
  });

  describe("word-map:fixed-N", () => {
    it("converts the N characters before the cursor", () => {
      editor.setText("x = sqrt");
      editor.setCursorBufferPosition([0, 8]);
      lumine.commands.dispatch(editorElement, "word-map:fixed-4");
      assert.equal(editor.getText(), "x = √");
    });
  });

  describe("word-map:selected", () => {
    it("warns on multi-line selections without changing the text", () => {
      lumine.notifications.clear();
      editor.setText("a\nb");
      editor.setSelectedBufferRange([
        [0, 0],
        [1, 1],
      ]);
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "a\nb");
      const warnings = lumine.notifications
        .getNotifications()
        .filter((notification) => notification.getType() === "warning");
      assert.equal(warnings.length, 1);
    });
  });

  describe("custom mapping", () => {
    it("checks the longest key only once across a multi-selection and keeps one undo step", () => {
      lumine.config.set("word-map.customMAP", "long-key:Ω, a:@");
      const original = mainModule.customMAP;
      let passes = 0;
      mainModule.customMAP = new Proxy(original, {
        ownKeys(target) {
          passes++;
          return Reflect.ownKeys(target);
        },
      });
      try {
        const words = ["a", "long-key", "sqrt", "a"];
        editor.setText(words.join("\n"));
        editor.setSelectedBufferRanges(
          words.map((word, row) => [
            [row, 0],
            [row, word.length],
          ]),
        );
        editor.getBuffer().clearUndoStack();
        lumine.commands.dispatch(editorElement, "word-map:selected");
        assert.equal(editor.getText(), "@\nΩ\n√\n@");
        assert.ok(passes <= 1);
        editor.undo();
        assert.equal(editor.getText(), words.join("\n"));
      } finally {
        mainModule.customMAP = original;
      }
    });

    it("preserves every colon after the mapping delimiter", () => {
      lumine.config.set("word-map.customMAP", "clock:12:00, uri:https://example.test:8443/a");
      assert.deepEqual(mainModule.customMAP, {
        clock: "12:00",
        uri: "https://example.test:8443/a",
      });

      editor.setText("clock");
      editor.selectAll();
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "12:00");
    });

    it("keeps trimming, empty values, duplicate overrides and malformed-entry handling", () => {
      lumine.config.set(
        "word-map.customMAP",
        " ignored, ,  a : first , a: last , remove: , : empty ",
      );
      assert.deepEqual(mainModule.customMAP, { a: "last", remove: "", "": "empty" });

      editor.setText("remove");
      editor.selectAll();
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "");
    });

    it("treats prototype property names as literal triggers", () => {
      lumine.config.set("word-map.customMAP", "__proto__:mapped, constructor:ctor, toString:text");
      assert.equal(Object.getPrototypeOf(mainModule.customMAP), Object.prototype);
      assert.equal(Object.hasOwn(mainModule.customMAP, "__proto__"), true);
      assert.equal(mainModule.customMAP.constructor, "ctor");
      assert.equal(mainModule.customMAP.toString, "text");

      editor.setText("__proto__");
      editor.selectAll();
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "mapped");
    });

    it("extends and overrides the built-in mapping", () => {
      lumine.config.set("word-map.customMAP", "zz:ω, a:@");
      assert.deepEqual(mainModule.customMAP, { zz: "ω", a: "@" });

      editor.setText("zz");
      editor.setSelectedBufferRange([
        [0, 0],
        [0, 2],
      ]);
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "ω");

      editor.setText("a");
      editor.setCursorBufferPosition([0, 1]);
      lumine.commands.dispatch(editorElement, "word-map:auto");
      assert.equal(editor.getText(), "@");
    });
  });

  describe("unknown words", () => {
    it("rejects selections longer than every dictionary key without reading text", (t) => {
      editor.setText("x".repeat(10000));
      editor.selectAll();
      const read = t.mock.method(editor.getLastSelection(), "getText", () => {
        throw new Error("unbounded dictionary key");
      });
      try {
        assert.doesNotThrow(() => mainModule.convert({ target: editorElement }));
        assert.equal(read.mock.callCount(), 0);
      } finally {
        read.mock.restore();
      }
      assert.equal(editor.getSelectedBufferRange().end.column, 10000);
      assert.equal(editor.getText(), "x".repeat(10000));
    });

    it("retains complete custom keys longer than the built-in dictionary", () => {
      const key = "x".repeat(10000);
      lumine.config.set("word-map.customMAP", key + ":mapped");
      editor.setText(key);
      editor.selectAll();
      mainModule.convert({ target: editorElement });
      assert.equal(editor.getText(), "mapped");
    });
    it("warns when the word has no mapping", () => {
      lumine.notifications.clear();
      editor.setText("qq");
      editor.setSelectedBufferRange([
        [0, 0],
        [0, 2],
      ]);
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(editor.getText(), "qq");
      assert.equal(lumine.notifications.getNotifications().length, 1);
    });

    it("stays silent in silent mode", () => {
      lumine.config.set("word-map.silentQ", true);
      lumine.notifications.clear();
      editor.setText("qq");
      editor.setSelectedBufferRange([
        [0, 0],
        [0, 2],
      ]);
      lumine.commands.dispatch(editorElement, "word-map:selected");
      assert.equal(lumine.notifications.getNotifications().length, 0);
    });
  });
});
