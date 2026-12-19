# Contributing to Plumbline

Thanks for helping. Plumbline checks leads with as little guessing as possible: each answer says what was checked and why. Changes that keep answers explainable are the easiest to accept.

## Before you start

- **Bugs:** open an issue with the "Something's broken" form. Say what you did, what you expected and what you saw.
- **Ideas:** open an issue with the "Idea" form before writing code, so we can agree on the shape first.
- **Small fixes** (typos, docs, a clear bug) can go straight to a pull request.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer. `npm install` adds two packages: `libphonenumber-js` for phone rules and `disposable-email-domains` for throwaway inboxes.

```bash
npm install     # two small packages: phone number rules and a disposable-email list
npm run dev     # the API at http://localhost:8080
npm test        # run the tests
```

How it fits together:

| Path | What it does |
| --- | --- |
| `src/email.js` | Email checks: syntax, typo suggestions, role and free addresses, disposable domains, mail servers. |
| `src/phone.js` | Phone checks with libphonenumber: valid or not, standard formats, country and line type. |
| `src/company.js` | Reads a company's own homepage for its name, description and social links. |
| `src/safe-fetch.js` | Fetches web pages safely: time and size limits, and no private or internal addresses. |
| `src/check.js` | Puts the checks together and gives the overall result. |
| `src/handler.js` | The HTTP endpoints, keys, rate limits and errors. |
| `server.mjs` | Runs Plumbline as a normal Node server (also used by the Docker image). |
| `api/` | The same handler for Vercel. |
| `site/` | The documentation page published on GitHub Pages, with a tester for your own server. |
| `test/` | Tests using Node's built-in test runner. They never touch the network. |

## Guidelines

- **Explain every answer.** Each check returns what it found and a plain reason, never a bare score.
- **No network in tests.** DNS and web requests are passed in, so tests use fakes.
- **Never reach private addresses.** Anything that fetches a URL goes through `src/safe-fetch.js`.
- **No mailbox probing.** Plumbline doesn't connect to mail servers to test addresses; see the README for why.
- **Plain language.** Messages and docs are read by people who aren't developers. Say what to do, not what went wrong inside.
- Add or update tests with your change, and run `npm test` before opening a pull request.

## Pull requests

Keep each one to a single change, describe what someone would see before and after, and add a screenshot for anything visual.

By contributing, you agree that your contribution is licensed under the [GNU Affero General Public Licence, version 3](LICENSE).

## Be kind

Assume good intent, keep feedback about the work, and help newcomers. Harassment of any kind isn't welcome here.
