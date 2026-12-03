# Plan: Confirm before discarding a changed transaction

## Goal

Prevent accidental loss of transaction input with a compact dialog over the form. Keep the change within the mobile entry flow, with no persisted draft or automatic transaction save.

## Acceptance criteria

- Exit immediately when the current values equal the starting values, including after a no-op, restoring a value, or saving and starting a new entry.
- Ask before discarding an actual change, even when the transaction cannot yet be saved. Cover new, edited, and duplicated transactions.
- Keep the form and its scroll position behind the dialog. Continue editing and Android Back preserve the draft. Explicit discard returns to the previous screen without saving.
- The dialog uses translated labels and Flow theme colors. Touch and screen reader focus stay inside it until dismissed.

## Implementation and checks

Compare editable fields against the starting draft. Normalize amount display without converting invalid or oversized inputs to numbers. Render the confirmation inside the existing native modal window to avoid remounting the form.

Add unit cases for equivalent formats, blank and zero, reverting edits, and changing every field. Run workspace verification and Expo bundle export. Exercise back with the keyboard open, clean close, the previously reproduced false positives, cancel and discard, edit, save and add another, compact layout, both locales and themes, and TalkBack focus on Android. Record platform limitations explicitly.

## Risks and rollback

Check accessibility focus after opening and closing and verify that covered controls cannot be activated. The mobile UI change can be reverted without migrating or altering data.
