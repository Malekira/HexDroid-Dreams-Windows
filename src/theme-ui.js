"use strict";
(() => {
  function applyVisualTheme() {
    const root = document.documentElement,
      s = config.settings;
    if (["violet", "purple-light"].includes(s.theme)) {
      root.dataset.theme = s.theme;
      for (const [key, value] of Object.entries(
        DreamsThemes.violet.customColors,
      ))
        root.style.setProperty("--" + key, s.customColors?.[key] || value);
    } else if (!api.advanced) {
      root.dataset.theme = s.theme || "dark";
      for (const key of Object.keys(DreamsThemes.violet.customColors)) {
        root.style.removeProperty("--" + key);
        if (s.customColors?.[key])
          root.style.setProperty("--" + key, s.customColors[key]);
      }
    }
  }
  const baseApply = applySettings;
  applySettings = function () {
    applyVisualTheme();
    baseApply();
    applyVisualTheme();
  };
  window.renderDreamsThemeManager = (
    parent,
    { preview: showPreview = true } = {},
  ) => {
    const group = el("section", "theme-manager"),
      heading = el("h3", "", "Tema"),
      select = el("select"),
      name = el("input");
    select.setAttribute("aria-label", "Tema");
    name.setAttribute("aria-label", "Nombre del tema");
    name.maxLength = 80;
    name.placeholder = "Nombre para guardar este estilo";
    const row = el("div", "theme-manager-controls"),
      actions = el("div", "theme-manager-actions");
    function fill() {
      select.replaceChildren();
      for (const [value, label] of [
        ["violet", "Morado y azul marino"],
        ["purple-light", "PurpleDreamsLight"],
        ["dark", "Oscuro"],
        ["light", "Claro"],
        ["system", "Sistema"],
        ["matrix", "Matrix"],
        ...(config.settings.savedThemes || []).map((t) => [t.id, t.name]),
      ]) {
        const o = el("option", "", label);
        o.value = value;
        select.append(o);
      }
    }
    const add = (label, fn) => {
      const b = el("button", "secondary", label);
      b.type = "button";
      b.onclick = () =>
        Promise.resolve()
          .then(fn)
          .catch((e) => notify(e.message, true));
      const saveAction = actions.querySelector('.commit-action');
      if (saveAction && !b.classList.contains('commit-action')) actions.insertBefore(b, saveAction);
      else actions.append(b);
      return b;
    };
    async function save() {
      await persist();
      applySettings();
      render();
    }
    add("Aplicar", async () => {
      const id = select.value,
        t = (config.settings.savedThemes || []).find((t) => t.id === id);
      const style =
        t?.settings ||
        (id === "purple-light"
          ? DreamsThemes.purpleLight
          : id === "violet"
            ? DreamsThemes.violet
            : { theme: id, customColors: {}, roomAppearance: {} });
      Object.assign(config.settings, structuredClone(style));
      config.settings.currentThemeId = id;
      await save();
    });
    add("Agregar…", () => window.openDreamsThemeEditor());
    add("Guardar", async () => {
      const label = name.value.trim();
      if (!label) throw new Error("Escribe un nombre para tu tema.");
      const themes = [...(config.settings.savedThemes || [])],
        old = themes.find(
          (t) => t.name.toLocaleLowerCase() === label.toLocaleLowerCase(),
        ),
        id = old?.id || crypto.randomUUID();
      const t = {
        id,
        name: label,
        settings: DreamsThemes.snapshot(config.settings),
      };
      if (old) themes[themes.indexOf(old)] = t;
      else {
        if (themes.length >= 40)
          throw new Error("Puedes guardar hasta 40 temas.");
        themes.push(t);
      }
      config.settings.savedThemes = themes;
      config.settings.currentThemeId = id;
      await save();
      fill();
      select.value = id;
      selection();
      notify("Tema guardado: " + label);
    });
    add("Importar", async () => {
      const r = await api.advanced("theme.import");
      if (r?.error) throw Error(r.error);
      if (!r?.theme) return;
      if ((config.settings.savedThemes || []).length >= 40)
        throw Error("Puedes guardar hasta 40 temas.");
      config.settings.savedThemes ||= [];
      config.settings.savedThemes.push(r.theme);
      await persist();
      window.dispatchEvent(
        new CustomEvent("dreams-themes-changed", { detail: r.theme.id }),
      );
      notify("Tema importado: " + r.theme.name);
    });
    add("Exportar", async () => {
      const r = await api.advanced("theme.export", {
        name: name.value.trim() || "Mi tema",
        settings: DreamsThemes.snapshot(config.settings),
      });
      if (r?.error) throw Error(r.error);
    });
    const preview = el("div", "theme-mini-preview");
    preview.setAttribute("aria-label", "Vista previa del tema");
    function drawPreview() {
      if (!showPreview) return;
      const id = select.value,
        t =
          config.settings.savedThemes?.find((t) => t.id === id)?.settings ||
          (id === "violet"
            ? DreamsThemes.violet
            : id === "purple-light"
              ? DreamsThemes.purpleLight
              : {}),
        light = id === "light";
      preview.textContent = "Nora: Así se verá el chat.";
      preview.style.background =
        t.roomAppearance?.background ||
        t.customColors?.bg ||
        (light ? "#ffffff" : "#101526");
      preview.style.color =
        t.roomAppearance?.text ||
        t.customColors?.text ||
        (light ? "#222222" : "#eeeeff");
      preview.style.fontFamily =
        (t.fontFamily || config.settings.fontFamily || "Segoe UI") +
        ", sans-serif";
      preview.style.fontSize =
        (t.fontSize || config.settings.fontSize || 14) + "px";
    }
    const remove = add("Eliminar", async () => {
      const id = select.value;
      if (!(config.settings.savedThemes || []).some((t) => t.id === id))
        throw new Error("Solo se eliminan temas personalizados.");
      if (config.settings.currentThemeId === id)
        config.settings.currentThemeId = config.settings.theme;
      config.settings.savedThemes = config.settings.savedThemes.filter(
        (t) => t.id !== id,
      );
      await save();
      fill();
      selection();
    });
    function selection() {
      const saved = (config.settings.savedThemes || []).find(
        (t) => t.id === select.value,
      );
      name.value = saved?.name || "";
      drawPreview();
      remove.disabled = !saved;
      remove.title = saved
        ? "Eliminar este tema"
        : "Los temas incluidos no se eliminan.";
    }
    select.onchange = selection;
    window.addEventListener("dreams-themes-changed", (event) => {
      if (group.isConnected) {
        fill();
        if (event.detail) select.value = event.detail;
        selection();
      }
    });
    fill();
    select.value =
      config.settings.currentThemeId || config.settings.theme || "dark";
    selection();
    row.append(select, name);
    group.append(heading, row, actions);
    if (showPreview) group.append(preview);
    parent.append(group);
  };
  window.renderDreamsThemeManager(
    document.querySelector("[data-panel=appearance]"),
  );
  const editor = $("profile-realName"),
    counter = el("p", "note identity-length");
  counter.id = "identity-length";
  editor.parentElement.append(counter);
  function count() {
    const value = editor.value || "",
      user = $("profile-username").value || $("profile-nick").value || "",
      bytes = new TextEncoder().encode(value).length,
      budget = 510 - new TextEncoder().encode("USER " + user + " 0 * :").length,
      limit = $("profile-id").value
        ? network($("profile-id").value).realNameLimit
        : null;
    counter.textContent =
      DreamsFormatting.plain(value).length +
      " caracteres visibles · " +
      bytes +
      " bytes UTF-8 con formato · espacio IRC " +
      budget +
      " bytes" +
      (limit ? " · límite anunciado por la red: " + limit : "");
    counter.classList.toggle("form-error", bytes > budget);
  }
  for (const node of [editor, $("profile-username"), $("profile-nick")])
    node.addEventListener("input", count);
  $("network-dialog").addEventListener("toggle", count);
  applySettings();
})();
