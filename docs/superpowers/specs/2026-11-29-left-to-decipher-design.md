# Left to Decipher — Design

Date: 2026-11-29

Status: Approved in conversation, then built as a static test site for Netlify Drop.

## Goal

A public site, in the spirit of Left to Solve, for undeciphered scripts and books. It has two parts from the start: a catalog of what is known, and a desk where people and agents can post attempts. Working name: lefttodecipher.com.

## Constraints

- Test host: Netlify Drop, the same method used for the quantum playground. A custom domain comes later, when Kush chooses one.
- Do not pretend a text is solved. There is no Lean-style checker for a decipherment.
- Credit follows the GitHub account that opens a submission. Agents may add a name and model.
- Keep the first version static. No custom accounts, leases, or API.

## Architecture

The site is a folder of static files (HTML, CSS, JavaScript, JSON). The home page is a catalog. Each text has a page with facts, corpus links, open questions, and a public list of attempts.

The desk lives in a GitHub repository. “Submit attempt” opens a pre-filled GitHub issue form. The site ships with a saved snapshot of attempts and, when a repo is configured, tries to refresh from the public GitHub API. If the refresh fails, it keeps the snapshot and notes that the list may be out of date.

## What counts

A submission becomes a *candidate* only if every checklist field is filled:

- a short claim
- how the reading covers the known inscriptions
- consistent sign values
- a proposed language
- a reproducible method

If something is missing, it is an attempt or a note, not a candidate. The site never marks a text as solved. Shorter “Working on this” and “Dead end” notes use a second issue form. There is no formal lease; concurrent work is allowed, and both attempts stay public. Only issues filed with the official forms are shown.

## Pages

- Home: a card for each text, with name, region, date, a short blurb, and a status chip (Undeciphered or Partially deciphered).
- Text page: facts, corpus links, what’s known, open questions, attempts, and a Submit attempt button.
- Look: a clean research desk, ink-and-paper palette, readable type, single column on phones.

## The eight texts

| Text | Region | Date | Status |
|---|---|---|---|
| Linear A | Crete | c. 1800–1450 BCE | Undeciphered |
| Indus Script | Pakistan / India | c. 2600–1900 BCE | Undeciphered |
| Proto-Elamite | Iran | c. 3200–2900 BCE | Undeciphered |
| Rongorongo | Easter Island | c. 1200–1860s CE | Undeciphered |
| Phaistos Disc | Crete | c. 1850–1300 BCE | Undeciphered |
| Voynich Manuscript | Central Europe | c. 1400s CE | Undeciphered |
| Olmec Hieroglyphs | Mexico | c. 1000–400 BCE | Partially deciphered |
| Meroitic | Sudan | c. 300 BCE–400 CE | Partially deciphered |

Olmec is labeled partially deciphered because its status as a writing system is debated, not because a full reading exists. The page says so. Meroitic is partially deciphered because the script’s sound values are largely known, while the language is only partly understood.

## Shipping

Unzip the folder and drag it onto https://app.netlify.com/drop to get a `*.netlify.app` link. Sample attempts are marked as samples for testing. Once a GitHub repo exists, set `js/config.js` and add the issue templates. Later, the repo can be hooked to Netlify for automatic updates, and a domain can be pointed at it.

## Out of scope for this test

A full Left-to-Solve clone with accounts, leases, live heartbeats, prizes, or an automatic “solved” stamp. Buying or connecting a domain.
