# Category creation and icon picker

Implement the [approved Figma flow](https://www.figma.com/design/IuM1EIfu8R43lY9TWne25k?node-id=52-1238) in the mobile category editor. Ship the change in the next stable patch release. Category hierarchy, storage rules and the transaction form's inline subcategory shortcut stay outside this change.

## Acceptance criteria

- Create a category by entering a name, selecting the type directly, and saving. The save action is disabled for a blank name and remains reachable on a compact screen.
- Select an icon in the form or in the grouped picker. Returning from the picker preserves the draft, and reopened categories show their saved icon. Editing a category or adding a subcategory preserves existing type and inheritance rules.
- Show the 20 Figma options, including six new assets, and keep legacy icon choices available. The gift option reads Quà tặng in Vietnamese and Gifts in English.

## Implementation and verification

1. Reuse the category command and form components, add localized icon groups and bundle the six exported assets.
2. Test catalog integrity, old icon IDs, localized labels and recommendations. Run the repository checks and both Expo exports.
3. On Android and iOS, check compact layouts, larger text, both themes, and selecting, canceling and saving with synthetic data. Record actual results in `docs/evidence`.
4. Merge after PR checks pass. Tag verified main and follow the release guide for the two native builds and the release draft.

The responsive grid and keyboard affect the available space. Keep controls readable and scrollable, and verify native interaction separately from the bundle export.
