# Contributing to High Water

## Set up

You need Git, a browser and a current version of Node (only for the tests).

```sh
git clone https://github.com/SabryTarek/high-water.git
cd high-water
node --test
```

Then open `index.html` in a browser. There is nothing to install or build.

## Where things are

| File | What it does |
|---|---|
| `model.js` | The district, the water flow and the plan search. It never touches the page. |
| `app.js` | Drawing, controls and keyboard support |
| `model.test.js` | Tests for the model |
| `index.html`, `style.css` | The page |

## Pick an issue

1. Comment on an open issue with a sentence or two on your approach, and wait for me to assign it.
2. Take one issue at a time.
3. Found something that isn't listed? Open an issue before writing code.

Labels show the difficulty: `level-1` is a good first issue, `level-2` needs some reading of the code, and `level-3` needs design work, so agree the approach with me first.

## Open a pull request

- Work on a branch in your fork. Keep it to one fix or feature.
- Write `Closes #123` in the description.
- Run `node --test`. If you change `model.js`, add or update a test.
- For visible changes, include before and after screenshots, and check that the page still works by keyboard and on a narrow screen.
- Be ready to explain every line you submit, whatever tools you used to write it.

## Keep these true

- The page works by opening `index.html` directly, with no build step and no added libraries.
- The Content Security Policy stays at least as strict, and no data leaves the browser.
- Water is conserved: all rain ends up on the surface, in the soil, in the drains or in storage.
- If a change alters the results, update the table in `README.md`.

I may close pull requests that only make trivial edits or that have no agreed issue.
