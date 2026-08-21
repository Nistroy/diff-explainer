---
name: flutter-conventions
description: Conventions that govern every Dart/Flutter change under apps/meetmindle/ — widget classes over widget-returning methods, const-correctness, design tokens over ad-hoc Theme.of lookups, ephemeral state vs Riverpod, and the enforced lint ruleset. Read this BEFORE editing, creating, or reviewing any .dart file in apps/meetmindle/, and before adding a widget, a page, or a theme value. Does not apply to TypeScript packages, services/, backend/, or apps/web/.
---

# Flutter conventions — apps/meetmindle

Enforced by `apps/meetmindle/analysis_options.yaml`; what no lint can check is written here.

Definition of done for any change in this app:

```bash
cd apps/meetmindle
flutter analyze   # must print "No issues found!"
flutter test      # must be fully green
```

Never weaken a test or add an `// ignore:` to get there. If a lint is genuinely
wrong for a case, say so and discuss disabling the rule in
`analysis_options.yaml`, documented the way the existing exclusions at the
bottom of that file are.

---

## 1. Widget classes, never widget-returning methods

No `Widget _buildSomething(...)`. Extract a `StatelessWidget` (or
`ConsumerWidget`): private (`_Header`) when it belongs to one file, public under
`lib/widgets/<feature>/` when it is reused. No lint covers this, so it is on you.

This holds even when the helper touches `setState`, `widget.` or `ref.` — pass
the values it needs down and callbacks back up; the `State` still owns the state.

Genuine exceptions are framework overrides that are *required* to be methods:
`ScrollBehavior.buildOverscrollIndicator`, `TransitionBuilder`,
`RouteTransitionsBuilder` and friends.

## 2. State

`AnimationController` and anything else needing a `TickerProvider` lives in a
`StatefulWidget`'s `State` — extracting a widget is never a reason to move one
into a provider. Riverpod holds state that outlives the widget or is shared
between screens. `cancel_subscriptions` and `close_sinks` are enforced.

## 3. Maximise `const`

`prefer_const_constructors`, `prefer_const_declarations` and
`prefer_const_literals_to_create_immutables` are enforced. The way to earn more
`const` is to stop passing runtime values into constructors that do not need
them (§4), **not** to hardcode colors.

## 4. Read the theme as little as possible

In order of preference:

**a. Let Material widgets style themselves.** `lib/theme/app_theme.dart` already
configures `textTheme`, `iconTheme`, `cardTheme`, `elevatedButtonTheme`,
`textButtonTheme`, `outlinedButtonTheme`, `inputDecorationTheme`, `appBarTheme`,
`listTileTheme`, `dialogTheme`, `snackBarTheme` and `bottomNavigationBarTheme`.
A plain `Card()`, `FilledButton()` or `TextField()` is already on-brand — do not
re-specify what the theme sets.

**b. Use `AppDesignTokens` for anything static** (`lib/theme/tokens.g.dart`,
generated from `packages/shared/src/tokens/tokens.json`, shared with `apps/web`).
Never edit `tokens.g.dart` by hand: change `tokens.json` and run `just gen-tokens`.

In new or extracted code **a literal spacing, radius, font size or font weight
is a defect**. Every one of them has a token:

| Literal | Token |
|---|---|
| `4 8 12 16 20 24 32 40 48 64` (padding, gaps, `SizedBox`) | `space1 space2 space3 space4 space5 space6 space8 space10 space12 space16` |
| `8 12 16 24` (`BorderRadius.circular`) | `radiusSm radiusMd radiusLg radiusXl` |
| `9999` / pill shapes | `radiusFull` |
| `12 14 16 18 20 24 30 36 48` (`fontSize`) | `fontSizeXs … fontSize5xl` |
| `FontWeight.w400 … w800` | `fontWeightNormal … fontWeightExtrabold` |
| `1.25 1.375 1.5 1.625` (`height`) | `lineHeightTight … lineHeightRelaxed` |

What the scale does **not** cover — icon sizes, stroke widths, alpha values,
animation durations, one-off layout dimensions — stays a literal, named as a
`static const` on the widget with a comment saying what it is. Do not force a
spacing token onto a value that is not a spacing just because the number matches.

**c. Only then reach for `Theme.of(context)`**, read once per `build` and passed
down. Take colors off `colorScheme`, never off the flat pre-Material-3
`ThemeData` properties. `lib/` no longer reads a single one of them; keep it
that way.

Half of them are exact aliases under this app's theme, half are not:

| Legacy property | Replace with | Same pixels? |
|---|---|---|
| `scaffoldBackgroundColor` | `colorScheme.surface` | yes |
| `cardColor` | `colorScheme.surface` | yes |
| `dividerColor` | `colorScheme.outline` | yes |
| `hintColor` | `colorScheme.onSurfaceVariant` | **no** — it is a flat black/white at 60% |
| `iconTheme.color` | `colorScheme.onSurface` | **no** — it is `Colors.black87` / `white` |
| `textTheme.*.color` | `colorScheme.onSurface` or `onSurfaceVariant` | **no** — it comes from `Typography` |
| `primaryColor` | `colorScheme.primary` | **no** in dark, where it resolves to `surface` |

The first three are safe mechanical swaps. The rest are visual changes: make
them deliberately, and expect tests asserting on the old color to move with them.

**d. Recurring custom styling becomes a shared widget** in `lib/widgets/`, not a
copy-pasted `Theme.of` block, so call sites can be `const`. Growing the shared
design system is preferred over local theme lookups.

## 5. Colors come from the theme, not from `Colors.*`

`Colors.white`, `Colors.black`, `Colors.grey` and `Color(0xFF...)` in feature
code break dark mode and bypass the shared tokens. Use `colorScheme` roles,
`AppDesignTokens`, or the `ChatColors` theme extension
(`lib/theme/chat_colors.dart`) — that is also the pattern for any
brightness-dependent color `ColorScheme` does not cover.

Legitimate exceptions: `Colors.transparent`, text or icons drawn on top of a
photo or scrim, and a brand color owned by a third party.
