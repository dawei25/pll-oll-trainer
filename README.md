# PLL and OLL trainer

A visual trainer for the 3x3 last layer: all 21 PLL and 57 OLL cases, sorted from most to least likely, each with an animated 3D cube (powered by [cubing.js](https://js.cubing.net/cubing/)).

- PLL and OLL lists with case pictures, odds, move counts, and recognition hints
- Click a case to watch it solved step by step, with the current move highlighted
- Mark cases as learned (saved in your browser)
- Practice mode: random cases weighted by real-solve odds, at a random angle
- Notation guide with animated moves

Every algorithm was checked in a cube simulator: each preserves the first two layers and solves a distinct case, covering the full PLL and OLL sets.

## Run locally

Open with any static server, for example `python3 -m http.server`, then visit http://localhost:8000.
