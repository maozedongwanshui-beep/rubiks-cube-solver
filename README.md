# Rubik's Cube solver

Run `node main.ts [inputDir] [outputDir]` with Node 22.18 or later. The default paths are `/input` and `/output`, and the default run processes i001 through i010. An explicit input directory can contain any number of iNNN cases. Cases are processed in ID order in batches of up to ten.

The solver builds its coordinate tables in memory and searches three cube axes in both directions. Phase one combines paired orientation and slice bounds with joint twist, flip, and slice reachability within seven and eight moves. Phase two uses paired permutation bounds. The paired tables store distances and move masks for bounds that are tight.

The search core is tuned for speed: the coordinate tables are built with integer arithmetic and typed-array breadth-first frontiers, the middle-slice move table is precomputed, and the four-turn tail pass materializes its table lazily.

Each cube gets up to seven and a half million visits initially. A solution of 16 moves or more can use the balance of a 16-million-visit budget to search with one terminal turn factored out. A separate seven-and-a-half-million-visit fallback searches for a first solution if needed.

Once the batch has solutions, four passes factor two, three, four, and five turns at the same end in either search direction. Each pass considers simplified solutions of at least 16 moves, longest first, and keeps a candidate only when it shortens the output. The passes allow up to two and a half, three, one and a half, and one million visits per cube, respectively. Their cumulative batch allowances are 16.8, 18.8, 19.6, and 20 million visits per cube. The four-turn pass projects the fixed turns onto the phase-one coordinates and starts from middles that can reach phase two within eight moves.

The solver merges same-face turns, including turns separated by an opposite-face turn. It uses fixed search visit counts and deterministic candidate ordering.
