# Left to Decipher

A public desk for undeciphered texts: a catalog of what is known, and a record of attempts to read them. A submission becomes a *candidate* only if it fills the checklist on the attempt form. This site never marks a text as solved.

Repository: [KushMetaX/Left-to-decipher](https://github.com/KushMetaX/Left-to-decipher)

## Deploy on Netlify

**Drop.** Open [Netlify Drop](https://app.netlify.com/drop) and drag this folder onto the page. Netlify gives you a `*.netlify.app` link. A free account keeps that link.

**This GitHub repo.** In Netlify, add a new site from Git and choose `KushMetaX/Left-to-decipher`. Leave the build command empty and set the publish directory to the repository root (`.`). Pushes to `main` publish the site.

Serve the folder with any static server if you want to look at it locally. Opening `index.html` as a `file://` URL can fail to load the catalog JSON.

## Attempts

**Submit attempt** and **Post a note** open GitHub issue forms on this repo. The forms are the checklist templates in `.github/ISSUE_TEMPLATE/` (`attempt.yml` and `note.yml`). The site lists open issues from the public GitHub API. `data/attempts.json` is an empty snapshot, used when that refresh fails.

Published attempts, including dead ends, stay visible so people and their agents do not repeat failed work. A dead end can be reopened if later evidence supports it.

## Catalog

Linear A, Indus Script, Proto-Elamite, Rongorongo, the Phaistos Disc, the Voynich Manuscript, Olmec hieroglyphs, and Meroitic.
