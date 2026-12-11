# Changelog

All notable changes to this package are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package uses [Semantic Versioning](https://semver.org/).

## [2.1.0] — Every Public Prop Stays Live

sinwan-ui-core 2.1.0 needs **sinwan >= 2.7.0** (built with sinwan-compiler 2.x, whose output disposes computeds with their component).

### Fixed

- **Some props of exported components were read once.** The build ran bun-plugin-sinwan's cross-file analysis, which narrowed props to what this package's own files passed: `data-side`, `data-size`, `data-vaul-drawer-direction` and `data-slot` on dialog content, `data-variant`, `data-size` and `data-spacing` on toggle group items, and `children` of the portal and others kept their first value in apps that passed reactive ones (`<DialogContent data-side={side.value}>`). The build now compiles each file on its own (`cache: false`), so every prop of an exported component stays live.

### Changed

- **Built with sinwan-compiler 2.0.3 and bun-plugin-sinwan 2.0** (was 1.5.1 and 1.3): derived locals were already on; the peer range is `sinwan >=2.7.0 <3.0.0` (was `>=2.6.1`).
- **One set of compiler options** (`scripts/sinwan-compiler-options.ts`) for the build, the test preload and the new `check:jsx`, so the tests run the code that ships. `check:jsx` (CI and `prepublishOnly`) compiles `src` in development mode and fails on any compiler diagnostic.

## [2.0.0] — Layer Stack, Modal Dialogs, Form Controls, Accessible Tooltips, Agent Docs

sinwan-ui-core 2.0.0 needs **sinwan >= 2.6.1** (part ids from the component tree).

### Breaking

- **`useDirection()` returns a `Computed<Direction>`**: read `.value` (it returned the direction at mount, so a mounted component kept the first value).
- **Modal dialogs lock page scroll and hide the page from screen readers** while open (`DialogRoot` `modal`, default `true`; `modal={false}` keeps the old behaviour).
- **`DialogKey` is `InjectionKey<DialogApi>`** (`OpenApi & { modal }`) and **`TooltipKey` is `InjectionKey<TooltipApi>`** (`scheduleOpen`, `cancelOpen`, `contentId`).
- **Peer `sinwan` is `>=2.6.1 <3.0.0`.**

### Added

- **Dismiss layer stack** (`sinwan-ui-core/dismiss`): `useDismissLayer(open)` (`layer.isTop()`), `pushDismissLayer`, `isTopDismissLayer`. Dialog, Popover and Tooltip use it; sinwan-ui's menus, Select and Navigation Menu join it.
- **`TooltipProviderKey`**, `TooltipRoot` `delayDuration`; `SwitchRoot` `name`/`value`.
- **Agent docs** (`agents/`, shipped in the package): one `agents/llms.<name>.txt` per source file (`agents/internal/…` for `src/internal`) and a root `agents/llms.txt` with the rules for building components on the primitives. Every `dist/**/*.d.ts` starts with a pointer to its doc.
- **`check:agents`** script (in CI and the new `prepublishOnly`: typecheck, export map, agent docs, tests, build).
- **Menu keyboard** (`sinwan-ui-core/menu`, agents/llms.menu.txt): `useMenuFocus` (focus into a menu when it opens — the first item after a keyboard opening, the menu itself after a click — and back to the trigger when it closes; Tab closes), `handleMenuKeyDown` (ArrowDown / ArrowUp wrapping, Home / End, typeahead), `getMenuItems`, `focusMenuItem`, `isKeyboardClick`, `MENU_ITEM_SELECTOR`. sinwan-ui's dropdown menu, context menu and menubar use them.
- **`usePartId(prefix)`** (`sinwan-ui-core/core`): ids for `aria-controls` / `aria-activedescendant` targets, equal on the server and after hydration.
- **`MenuSubApi.openedByKeyboard`**; `MenuSubTriggerHandlers.onClick(event?)` takes the click event.

### Fixed

- **A controlled value arrived one poll late**: `useControllableState` polled it every 16 ms (a timer per controlled instance until unmount). It now follows the value with an effect.
- **`asChild` lost the child's `ref` and `style`**: `Slot` composes refs (both called) and merges styles (objects per property, strings joined, the slot wins).
- **One Escape closed every open layer** (a popover in a dialog closed both): only the topmost layer handles Escape.
- **A closing popover reported `onOpenChange(false)` again** on Escape during its exit animation.
- **Server-rendered ids did not match after hydration**: dialog and tab ids came from page counters that grow per server request; they now come from the component's position in the tree.
- **Checkbox, Switch and RadioGroup were not part of forms**: with a `name`, a hidden input submits their value, and form reset restores their default.
- **`ToggleGroupItem` had no pressed state for screen readers**: `aria-pressed` (multiple) or `role="radio"` + `aria-checked` (single).
- **Tooltips**: `delayDuration` is honoured, the trigger has `aria-describedby` while open, Escape closes, and moving onto the tooltip keeps it open (100 ms close delay; no reopen lock).
- **Submenus opened with ArrowRight in right-to-left layouts**: ArrowLeft there.
- **Submenus had no keyboard inside**: `MenuSubContentLayer` is `role="menu"`; a sub opened with a key (or Enter / Space on its trigger) focuses its first item, Arrow keys move between its items, and ArrowLeft (ArrowRight in right to left) or Escape closes it and refocuses its trigger without closing the parent menu.
- **`asChild` triggers lost their ARIA**: `CollapsibleTrigger`, `PopoverTrigger` and `DialogTrigger` with `asChild` now set `aria-expanded` (the child keeps its own `data-slot`); `DialogTrigger` and `PopoverTrigger` also set `aria-haspopup="dialog"`.

## [1.6.0]

### Added

- **Custom palettes, discovered from your stylesheet.** Write a palette in the same structure as the built-in ones (`html[data-palette="ocean"]` for light, `html[data-palette="ocean"].dark` for dark, and `html[data-palette="ocean"]:not(.light)` inside `@media (prefers-color-scheme: dark)`) in your `global.css`, then use it like a built-in: `<ThemeProvider defaultPalette="ocean">`, `forcedPalette="ocean"` or `setPalette("ocean")`. When `palettes` is omitted, `ThemeProvider` scans the page's stylesheets (inside `@media`, `@supports`, `@layer` and `@import` too, quoted or minified selectors) and lists every palette they define in `useTheme().palettes`, `carzow` first. It scans again on mount, when `setPalette` gets an unknown name, and on `refreshPalettes()`, so CSS that loads late still counts and a saved custom palette is restored. A palette under `:not(...)` is not counted. Cross-origin stylesheets cannot be read: pass `palettes` explicitly for those. When no stylesheet defines a palette (no DOM, tests), the list is the four built-ins, as before.
- `discoverPalettes(document?)`, `BUILT_IN_PALETTES`, the `BuiltInPalette` type and `ThemeApi.refreshPalettes()`.

### Changed

- `Palette` is now `BuiltInPalette | string`: any palette name type-checks, and the built-in names still autocomplete. `setPalette` still ignores a name that is not in the allowed list.
- **Breaking:** `ThemeApi.palettes` is a `Signal<Palette[]>` (like `palette` and `theme`), so a palette picker updates when new palettes are found. Read `palettes.value` instead of `palettes`. No alias is kept because sinwan-ui has no consumers outside the registry yet.
- An explicit `palettes` list is used as given and skips discovery, as before. `palettes={[]}` now means "discover", which falls back to the built-ins as before when nothing is found.

### Fixed

- The source of `src/internal/controlled.ts` (SW202 guard, 1.5.1) typechecks without Node or Bun types: it declares the `process.env.NODE_ENV` it reads. Builds are unchanged.

## [1.5.1]

### Fixed

- **The SW202 warning no longer ships in production bundles.** sinwan-ui-core is one bundle, and Bun inlined this package's own `process.env.NODE_ENV` while building `dist/`, so the SW202 check and its message stayed in every app's production bundle (it never printed, because `devWarn` is a no-op in sinwan's production build). The check is now guarded by `process.env.NODE_ENV !== "production"`, and `build.ts` leaves that expression in `dist/` for the app's bundler to replace (Bun by default, Vite for dependencies). A production build now drops the check, its message and the value read it needed; a development build keeps the warning.

## [1.5.0]

### Added

- **SW202, a controlled prop that is `undefined`**: in development, `TabsRoot`, `AccordionRoot`, `RadioGroupRoot` and `ToggleGroupRoot` (`value`), `CheckboxRoot` and `SwitchRoot` (`checked`), `DialogRoot`, `PopoverRoot`, `TooltipRoot` and `CollapsibleRoot` (`open`), and `useControllableState` warn once when the prop is present but `undefined`. For example: `[Sinwan] SW202: <SwitchRoot> checked is undefined: the control is controlled with no value and ignores input…`. Before, the control silently ignored clicks and keys. Behaviour is unchanged: a present prop still makes the control controlled. The check uses `devWarn` from `sinwan/dev`, so the production bundle of sinwan prints nothing and does no extra work.

### Changed

- **Requires `sinwan` 2.5.0 or later** (peer `>=2.5.0 <3.0.0`) for `sinwan/dev`. `sinwan/dev` is kept as a bare external import in `dist/`.

## [1.4.0]

### Added

- `voltzig` palette (Voltzig AI): `Palette` now accepts `"voltzig"` and `ThemeProvider`'s default `palettes` list is `["carzow", "jomlaty", "cazview", "voltzig"]`. Pair it with the registry stylesheet, which defines the `html[data-palette="voltzig"]` tokens: `#08090D` black and `#FFFFFF` white surfaces with a monochrome primary, `#A3A3A3` silver for secondary text in dark mode, and `#6C5CE7` electric violet for focus rings, accent tints, the first chart color and the brand gradient. Apps that pass their own `palettes` list are unaffected.

### Changed

- **Breaking:** the default palette `"credit-blue"` is renamed `"carzow"`. `Palette` no longer accepts `"credit-blue"`, and `ThemeProvider`'s `defaultPalette` is now `"carzow"`, so `<html>` gets `data-palette="carzow"`. Replace `"credit-blue"` with `"carzow"` in `defaultPalette`, `forcedPalette`, `palettes` and `setPalette` calls. A saved `sinwan-ui-palette=credit-blue` value is ignored and falls back to `carzow`, which is the same set of colors. No alias is kept because sinwan-ui has no consumers yet.

## [1.3.1]

### Fixed

- A closing `DialogContent` (dialogs, sheets, drawers, alert dialogs) gives focus back to what opened it only when focus is still inside the dialog or was lost. Before, it always refocused the trigger once the exit animation ended, about 200 ms after closing. That undid focus the app had moved on purpose: after scanning a label, the quantity field lost focus to the "Scan" button.

## [1.3.0]

### Added

- Tabs follow the WAI-ARIA tabs pattern (`controls`). The tab list has a single tab stop (the active tab, or the first enabled one). Left and Right move between tabs, Up and Down when the root is `orientation="vertical"`, and Home and End jump to the first and last tab. Moving selects the tab (automatic activation) and skips disabled tabs. Left and Right swap inside a `DirectionProvider dir="rtl"`. Each tab and its panel are linked (`id`, `aria-controls`, `aria-labelledby`), the panel is focusable, and the list has `aria-orientation`.
- `DialogTitle` and `DialogDescription` (`overlay`): a heading and a paragraph that name and describe their dialog. Inside a `DialogRoot`, `DialogContent` gets `aria-labelledby` and `aria-describedby` pointing at them, so screen readers announce the dialog's title when it opens. An `id` you pass is kept and used. `DialogLabelsKey` and the `DialogLabels` type are exported.
- `DialogContent` takes `role="alertdialog"` for dialogs that interrupt to ask for a decision (the default stays `dialog`), and passes `aria-*` attributes through. An `aria-labelledby` or `aria-describedby` you pass wins over the automatic one.
- `TabsKey` gains optional `orientation`, `idOf`, `register`, `tabStop` and `move`. A context provided by hand without them still works, without the keyboard behaviour.
- Exported types: `AriaProps`, `RovingMove`, `HeadingProps`, `ParagraphProps`.

### Fixed

- `SwitchRoot`, `RadioGroupRoot` and `TabsList` forward `aria-*` attributes to their element, as `ToggleGroupRoot` already did. Before, an `aria-label` such as "Payment method" was dropped, so screen readers announced an unnamed switch, radio group or tab list. Attributes the primitive owns (`aria-checked`, `aria-orientation`) still win.

### Changed

- The radio group shares its roving-focus code with tabs. Its behaviour is unchanged (its keyboard tests pass as before).

## [1.2.1]

### Fixed

- `ThemeProvider` (`theme`): switching the theme no longer replays entrance animations. The transition lock used to set `animation: none` as well, and lifting it restarts every CSS animation on the page, so `animate-in` blocks faded in again after each switch. The lock now only turns transitions off.
- The transition lock now actually stops themed colors from transitioning. It released on the next animation frame without computing styles first, and a browser runs that callback before the frame's style pass, so the new theme and the release were applied together and every `transition-colors` element still faded through the old theme. The lock now reads a computed style while transitions are off and releases before `setTheme` returns.

## [1.2.0]

### Added

- `RadioGroupRoot` / `RadioGroupItem` (`controls`) follow the WAI-ARIA radio group keyboard pattern. The group has a single tab stop: the checked radio, or the first enabled one when nothing is checked. ArrowDown/ArrowRight select and focus the next enabled radio, and ArrowUp/ArrowLeft the previous one. Both wrap and skip disabled radios, and ArrowLeft/ArrowRight swap inside a right-to-left `DirectionProvider`. Click and Space are unchanged. Before, every radio was its own tab stop and arrow keys did nothing.
- `RadioGroupKey` gains `register`, `tabStop` and `move`, and the `RadioGroupEntry` type is exported. Code that only reads `value` and `setValue` is unaffected.

## [1.1.1]

### Fixed

- `ToggleGroupRoot` (`controls`) forwards `aria-*` attributes to its `role="group"` element. Before, an `aria-label` such as "Billing period" was dropped, so screen readers announced an unnamed group. Values stay live when driven by a signal or getter.

## [1.1.0]

### Added

- `cazview` palette: `Palette` now accepts `"cazview"` and `ThemeProvider`'s default `palettes` list is `["credit-blue", "jomlaty", "cazview"]`. Pair it with the registry stylesheet, which defines the `html[data-palette="cazview"]` tokens (midnight `#111E2E` text, `#1A73E8` → `#3B52D9` → `#7B2CBF` brand gradient, `#FAFAFA` surface).

## [1.0.0]

Initial release: the headless primitives extracted from `sinwan-ui` 0.1.0, published separately so registry components copied into apps can depend on them.

### Added

- Modules `core`, `overlay`, `controls`, `floating`, `dismiss`, `menu-sub`, `slot`, `types`, `theme` and `direction`, each available as a subpath export and through the root barrel. They were previously `sinwan-ui/src/primitives/*`, `src/lib/slot.ts`, `src/lib/types.ts`, `src/theme/theme-provider.tsx` and `src/theme/direction.tsx`.
- `sinwan` is a peer dependency (`>=2.0.3 <3.0.0`) and stays a bare import in `dist/`; the build fails if a Sinwan runtime or an undeclared package is bundled. Sinwan 2.0.3 is required because older runtimes keep a submenu's portal in `document.body` when the parent menu unmounts during the submenu's exit animation.
- `createMenuSubApi` accepts `parentOpen`: when the enclosing menu or submenu closes, the submenu closes too (and reports `onOpenChange(false)`), so its Presence exit runs with the parent instead of leaving an open layer behind.
- `createMenuSubTriggerHandlers(api)`: shared sub-trigger handlers. Hover, click and ArrowRight open the submenu; a click never toggles it closed; leaving starts the hover close delay.

### Changed

- `MenuSubContentLayer` is headless: it renders only the `class` it receives. The former default Tailwind classes now live in the registry's `dropdown-menu`, `context-menu` and `menubar` components.

### Fixed

- `dist/` uses the production JSX runtime (`jsx` from `sinwan/jsx-runtime`). The build sets Bun's `jsx.development: false`; before, every JSX chunk imported `jsxDEV` from `sinwan/jsx-dev-runtime` even though the Sinwan compiler ran with `dev: false`. The dist check now fails on any `sinwan/jsx-dev-runtime` import.
