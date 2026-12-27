# Last Layer Lab

A visual trainer for the 3x3 last layer: all 21 PLL and 57 OLL cases, sorted from most to least likely, each animated on a 3D cube (powered by [cubing.js](https://js.cubing.net/cubing/)).

Live: https://dawei25.github.io/pll-oll-trainer/

## Features

- Every case opens at rest on its starting position (yellow on top, green in front), so you can study it before pressing play
- Step through an algorithm move by move, change speed, or loop it with a pause on the starting position
- Finger-trick groups shown in the algorithm, the current move highlighted, and tap any move to jump to it
- Recognition hints for every PLL, odds and move counts for every case
- Compact grid, large cards, or a list with algorithms; search and filters by group or shape
- Mark cases as learned and see how much of real solves your learned cases cover
- Practice mode: random cases weighted by real-solve odds at a random angle, with a recognition timer and got it / missed tracking
- Combos view: read any algorithm as named move combos (sexy move, sledgehammer, sune, …), play it one combo at a time, hear each combo said out loud, and name your own combos so they show up in every case that uses them
- Notation guide with animated moves and a library of move combos, each with the cases that use it
- Light and dark themes, keyboard shortcuts (press ? to see them), and links to a single case such as `#pll/Jb`

Every algorithm was checked in a cube simulator: each keeps the first two layers solved and solves its case, covering the full PLL and OLL sets.

## Run locally

Serve the folder with any static server, for example `python3 -m http.server`, then visit http://localhost:8000.
