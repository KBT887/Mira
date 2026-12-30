# Contributing

Bug reports and small fixes are welcome. For a larger change, open an issue first so we can agree on it before you spend time.

## Make a change

1. Fork the repository and branch from `dev`.
2. Run `npm test`. It needs Node.js 22.13 or newer. Without Playwright the browser tests are skipped; the [README](README.md#commands) shows how to install it.
3. For a bug, add a test that fails before your fix and passes after it.
4. Open a pull request into `dev` and paste the test results.

For automatic local checks before pushing, run `git config --local core.hooksPath .githooks` once in a clone without custom hooks. The [pre-push hook](.githooks/pre-push) runs the suite with Chromium required and validates evidence and learning records. Push from the clean checkout you tested. The hook checks the working tree.

## Suggest a design lesson

A lesson needs a public source, a time in the video, and three parts: when it applies, what to do, and how to check it. See the [lesson format](_shared/lesson.md). Write it in your own words and leave out anything the source doesn't show.

## Please leave out

- Client work, private screenshots or personal details
- Video files, captions or long quotes from a source
- Personal taste written as a rule

By contributing, you agree that your work is shared under the [MIT license](LICENSE).
