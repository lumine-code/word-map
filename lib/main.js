const { CompositeDisposable, Disposable } = require("lumine");

module.exports = {
  provideBackgroundTips() {
    return {
      packageName: "word-map",
      tips: [
        "You can turn a short trigger such as a or sqrt into the character it maps to with {{ 'word-map:auto' | keystroke }}",
      ],
    };
  },

  MAP: {
    q: "θ",
    θ: "q",
    w: "ω",
    ω: "w",
    e: "ε",
    ε: "e",
    r: "ρ",
    ρ: "r",
    t: "τ",
    τ: "t",
    y: "ψ",
    ψ: "y",
    u: "υ",
    υ: "u",
    i: "ι",
    ι: "i",
    o: "ο",
    ο: "o",
    p: "π",
    π: "p",
    a: "α",
    α: "a",
    s: "σ",
    σ: "s",
    d: "δ",
    δ: "d",
    f: "φ",
    φ: "f",
    g: "γ",
    γ: "g",
    h: "η",
    η: "h",
    j: "ϕ",
    ϕ: "j",
    k: "κ",
    κ: "k",
    l: "λ",
    λ: "l",
    z: "ζ",
    ζ: "z",
    x: "ξ",
    ξ: "x",
    c: "χ",
    χ: "c",
    b: "β",
    β: "b",
    n: "ν",
    ν: "n",
    m: "μ",
    μ: "m",
    Q: "Θ",
    Θ: "Q",
    W: "Ω",
    Ω: "W",
    E: "Σ",
    Y: "Ψ",
    Ψ: "Y",
    P: "Π",
    Π: "P",
    S: "Σ",
    Σ: "S",
    D: "Δ",
    Δ: "D",
    F: "ϑ",
    ϑ: "F",
    G: "Γ",
    Γ: "G",
    J: "Φ",
    Φ: "J",
    L: "Λ",
    Λ: "L",
    X: "Ξ",
    Ξ: "X",
    C: "Χ",
    Χ: "C",
    V: "ς",
    ς: "V",
    1: "°",
    "°": "1",
    2: "ʾ",
    ʾ: "2",
    3: "ϵ",
    ϵ: "3",
    5: "‰",
    "‰": "5",
    sqrt: "√",
    "√": "sqrt",
    "(C)": "©",
    "©": "(C)",
    "(R)": "®",
    "®": "(R)",
    "(TM)": "™",
    "™": "(TM)",
    "...": "…",
    "…": "...",
    "'": '"',
    '"': "'",
  },

  activate() {
    this.disposables = new CompositeDisposable();
    this.disposables.add(
      lumine.commands.add("lumine-text-editor:not([mini]):not([readonly])", {
        "word-map:auto": {
          description: "Map the word before the cursor, or the selection if there is one.",
          didDispatch: (e) => this.convert(e, 0, 1),
        },
        "word-map:selected": {
          description: "Map only what is selected, never the word before the cursor.",
          didDispatch: (e) => this.convert(e, 2),
        },
        "word-map:fixed-1": {
          description: "Map the single character before the cursor.",
          didDispatch: (e) => this.convert(e, 1, 1),
        },
        "word-map:fixed-2": {
          description: "Map the two characters before the cursor.",
          didDispatch: (e) => this.convert(e, 1, 2),
        },
        "word-map:fixed-3": {
          description: "Map the three characters before the cursor.",
          didDispatch: (e) => this.convert(e, 1, 3),
        },
        "word-map:fixed-4": {
          description: "Map the four characters before the cursor.",
          didDispatch: (e) => this.convert(e, 1, 4),
        },
        "word-map:fixed-5": {
          description: "Map the five characters before the cursor.",
          didDispatch: (e) => this.convert(e, 1, 5),
        },
      }),
      lumine.commands.add("lumine-workspace", {
        "word-map:add-mapping": {
          description: "Save a custom trigger and its replacement text.",
          didDispatch: (event) => this.addMapping(event.context?.window),
        },
      }),
      lumine.config.observe("word-map.customMAP", (value) => {
        this.parseAndSetFromString(value);
      }),
    );
  },

  addMapping(window) {
    const owner = this.disposables;
    const host = lumine.workspace.addInputDialog(
      {
        fields: [
          {
            id: "trigger",
            placeholderText: "Trigger",
            infoMessage: "Enter a short word or symbol.",
            validate: (value) => {
              const key = value.trim();
              if (!key || /[:,\r\n]/.test(key)) return "Enter a trigger without a comma or colon.";
              if (Object.hasOwn(this.customMAP, key)) return "This custom trigger already exists.";
            },
          },
          {
            id: "replacement",
            placeholderText: "Replacement",
            infoMessage: "Enter the text that should replace the trigger.",
            validate: (value) =>
              !value.trim() || /[,\r\n]/.test(value)
                ? "Enter a replacement without commas or line breaks."
                : null,
          },
        ],
      },
      { window, crumb: "Add mapping", className: "word-map" },
    );
    const lease = new Disposable(() => host.destroy());
    owner.add(lease);
    host.onDidDestroy(() => owner.remove(lease));
    host.onDidHide(() => queueMicrotask(() => lease.dispose()));
    host.getModel().onDidConfirm(({ values }) => {
      if (!host.isVisible() || owner.disposed) return;
      const previous = lumine.config.get("word-map.customMAP");
      const entry = values.trigger.trim() + ":" + values.replacement.trim();
      lumine.config.set("word-map.customMAP", previous.trim() ? previous + ", " + entry : entry);
      host.hide();
    });
    return host.show();
  },

  deactivate() {
    this.disposables?.dispose();
    this.disposables = null;
  },

  convert(e, mode = 0, wLen = 1) {
    const editor = lumine.workspace.getTextEditorForElement(e?.target, { includeMini: false });
    if (!editor) {
      return;
    }

    let maximum;
    editor.mutateSelectedText((selection) => {
      let word;
      if ((mode === 0 && selection.isEmpty()) || mode === 1) {
        let lpoint = selection.cursor.getBufferPosition();
        selection.setBufferRange([[lpoint.row, lpoint.column - wLen], lpoint]);
        word = selection.getText();
        if (word === "") {
          if (!lumine.config.get("word-map.silentQ")) {
            lumine.notifications.addWarning("The selection is empty");
          }
          return;
        }
      } else if (selection.getBufferRange().isSingleLine()) {
        const range = selection.getBufferRange();
        const length = range.end.column - range.start.column;
        maximum ??= [this.customMAP, this.MAP].reduce(
          (limit, map) => Object.keys(map).reduce((size, key) => Math.max(size, key.length), limit),
          0,
        );
        if (length > maximum) {
          if (!lumine.config.get("word-map.silentQ"))
            lumine.notifications.addWarning("The selected text is longer than every mapping key");
          return;
        }
        word = selection.getText();
        if (word === "") {
          if (!lumine.config.get("word-map.silentQ")) {
            lumine.notifications.addWarning("The selection is empty");
          }
          return;
        }
      } else {
        if (!lumine.config.get("word-map.silentQ")) {
          lumine.notifications.addWarning("The multiline selection is not supported");
        }
        return;
      }

      if (Object.prototype.hasOwnProperty.call(this.customMAP, word)) {
        selection.insertText(this.customMAP[word]);
      } else if (Object.prototype.hasOwnProperty.call(this.MAP, word)) {
        selection.insertText(this.MAP[word]);
      } else if (!lumine.config.get("word-map.silentQ")) {
        lumine.notifications.addWarning(`Word "${word}" map do not exists`);
      }
    });
  },

  parseAndSetFromString(text) {
    const entries = [];
    for (const pair of text.split(",")) {
      const delimiter = pair.indexOf(":");
      if (delimiter === -1) continue;
      entries.push([pair.slice(0, delimiter).trim(), pair.slice(delimiter + 1).trim()]);
    }
    // Define literal keys, including __proto__, without invoking object setters.
    this.customMAP = Object.fromEntries(entries);
  },
};
