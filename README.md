# Rubik's Cube solver

Run `node main.ts [inputDir] [outputDir]` with Node 22.18 or later in the Node 22 line. The default paths are `/input` and `/output`, and the default run processes i001 through i010. With an explicit input directory, the solver processes every present iNNN case so the same entry point can run the 30-case harness.

The solver builds its coordinate tables in memory. It searches three cube axes in both directions and tightens the total-length bound when it finds a shorter solution. Phase one uses paired orientation and slice bounds plus joint twist, flip, and slice reachability within seven and eight moves. Eight cube symmetries reduce the size of the joint tables. Phase two uses paired permutation bounds to filter moves before visiting them.

The initial search uses up to `INITIAL_NODE_BUDGET` DFS visits per cube. For solutions of 16 moves or more, the solver can use the rest of `NODE_BUDGET` to search with a terminal turn outside phase two. A separate first-solution fallback also has an `INITIAL_NODE_BUDGET` cap. Search limits depend only on the input and node counts.
