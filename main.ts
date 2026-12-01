import * as fs from 'node:fs';

const NODE_BUDGET = 15_000_000;
const INITIAL_NODE_BUDGET = 9_000_000;
const MAX_PHASE_ONE = 14;
const FALLBACK_PHASE_ONE = 12;
const MAX_SOLUTION = 24;
const FACES = 'URFDLB';
const SUFFIX = ['', '2', "'"];
const PHASE_TWO = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

type Cubie = { cp: number[]; co: number[]; ep: number[]; eo: number[] };

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);
const solved = (): Cubie => ({ cp: identity(8), co: Array(8).fill(0), ep: identity(12), eo: Array(12).fill(0) });

const CORNERS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGES = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const face = (sticker: number) => Math.floor(sticker / 9);

function parse(input: string): Cubie {
  const cube = solved();
  for (const [slots, permutation, orientation] of [[CORNERS, cube.cp, cube.co], [EDGES, cube.ep, cube.eo]] as const) {
    const colors = slots.map(group => group.map(sticker => FACES[face(sticker)]).join(''));
    slots.forEach((group, position) => {
      const stickers = group.map(sticker => input[sticker]);
      for (let shift = 0; shift < group.length; shift++) {
        const piece = colors.indexOf(stickers.slice(shift).concat(stickers.slice(0, shift)).join(''));
        if (piece < 0) continue;
        permutation[position] = piece;
        orientation[position] = shift;
        return;
      }
      throw new Error('Invalid facelets');
    });
  }
  return cube;
}

const quarterTurns: Cubie[] = [
  { cp: [3,0,1,2,4,5,6,7], co: [0,0,0,0,0,0,0,0], ep: [3,0,1,2,4,5,6,7,8,9,10,11], eo: [0,0,0,0,0,0,0,0,0,0,0,0] },
  { cp: [4,1,2,0,7,5,6,3], co: [2,0,0,1,1,0,0,2], ep: [8,1,2,3,11,5,6,7,4,9,10,0], eo: [0,0,0,0,0,0,0,0,0,0,0,0] },
  { cp: [1,5,2,3,0,4,6,7], co: [1,2,0,0,2,1,0,0], ep: [0,9,2,3,4,8,6,7,1,5,10,11], eo: [0,1,0,0,0,1,0,0,1,1,0,0] },
  { cp: [0,1,2,3,5,6,7,4], co: [0,0,0,0,0,0,0,0], ep: [0,1,2,3,5,6,7,4,8,9,10,11], eo: [0,0,0,0,0,0,0,0,0,0,0,0] },
  { cp: [0,2,6,3,4,1,5,7], co: [0,1,2,0,0,2,1,0], ep: [0,1,10,3,4,5,9,7,8,2,6,11], eo: [0,0,0,0,0,0,0,0,0,0,0,0] },
  { cp: [0,1,3,7,4,5,2,6], co: [0,0,1,2,0,0,2,1], ep: [0,1,2,11,4,5,6,10,8,9,3,7], eo: [0,0,0,1,0,0,0,1,0,0,1,1] },
];

function apply(cube: Cubie, move: Cubie): Cubie {
  return {
    cp: move.cp.map(i => cube.cp[i]),
    co: move.cp.map((i, j) => (cube.co[i] + move.co[j]) % 3),
    ep: move.ep.map(i => cube.ep[i]),
    eo: move.ep.map((i, j) => cube.eo[i] ^ move.eo[j]),
  };
}

const moves = quarterTurns.flatMap(move => {
  const twice = apply(move, move);
  return [move, twice, apply(twice, move)];
});

function encodeOrientation(values: number[], base: number): number {
  let rank = 0;
  for (let i = 0; i < values.length - 1; i++) rank = rank * base + values[i];
  return rank;
}

function decodeOrientation(rank: number, size: number, base: number): number[] {
  const values = Array(size).fill(0);
  let sum = 0;
  for (let i = size - 2; i >= 0; i--) {
    values[i] = rank % base;
    sum += values[i];
    rank = Math.floor(rank / base);
  }
  values[size - 1] = (base - sum % base) % base;
  return values;
}

const sliceMasks: number[] = [];
const sliceRank = new Uint16Array(4096);
for (let mask = 4095; mask > 0; mask--) {
  let count = 0;
  for (let bits = mask; bits; bits &= bits - 1) count++;
  if (count === 4) {
    sliceRank[mask] = sliceMasks.length;
    sliceMasks.push(mask);
  }
}

function encodeSlice(edges: number[]): number {
  let mask = 0;
  for (let i = 0; i < 12; i++) if (edges[i] >= 8) mask |= 1 << i;
  return sliceRank[mask];
}

function decodeSlice(rank: number): number[] {
  let regular = 0;
  let middle = 8;
  return identity(12).map(i => (sliceMasks[rank] & (1 << i)) ? middle++ : regular++);
}

const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

const bitCount = new Uint8Array(256);
for (let i = 1; i < bitCount.length; i++) bitCount[i] = bitCount[i >> 1] + (i & 1);

function encodePermutation(values: number[]): number {
  let rank = 0;
  let used = 0;
  for (let i = 0; i < values.length - 1; i++) {
    const piece = values[i];
    const bit = 1 << piece;
    rank = rank * (values.length - i) + piece - bitCount[used & (bit - 1)];
    used |= bit;
  }
  return rank;
}

function decodePermutation(rank: number, size: number): number[] {
  const available = identity(size);
  return identity(size).map(i => {
    const stride = factorial[size - i - 1];
    const [piece] = available.splice(Math.floor(rank / stride), 1);
    rank %= stride;
    return piece;
  });
}

function moveTable(size: number, indices: number[], decode: (cube: Cubie, rank: number) => void,
                   encode: (cube: Cubie) => number): Uint16Array {
  const table = new Uint16Array(size * indices.length);
  for (let rank = 0; rank < size; rank++) {
    const cube = solved();
    decode(cube, rank);
    indices.forEach((move, column) => {
      table[rank * indices.length + column] = encode(apply(cube, moves[move]));
    });
  }
  return table;
}

const allMoves = identity(18);
const twist = (cube: Cubie) => encodeOrientation(cube.co, 3);
const flip = (cube: Cubie) => encodeOrientation(cube.eo, 2);
const slice = (cube: Cubie) => encodeSlice(cube.ep);
const twistMove = moveTable(2187, allMoves, (c, r) => { c.co = decodeOrientation(r, 8, 3); }, twist);
const flipMove = moveTable(2048, allMoves, (c, r) => { c.eo = decodeOrientation(r, 12, 2); }, flip);
const sliceMove = moveTable(495, allMoves, (c, r) => { c.ep = decodeSlice(r); }, slice);

function permutationMoves(size: number, offset: number, indices: number[], edge: boolean): Uint16Array {
  const width = indices.length;
  const map = indices.map(move => (edge ? moves[move].ep : moves[move].cp)
    .slice(offset, offset + size).map(from => from - offset));
  const table = new Uint16Array(factorial[size] * width);
  for (let rank = 0; rank < factorial[size]; rank++) {
    const positions = decodePermutation(rank, size);
    for (let move = 0; move < width; move++) {
      const sources = map[move];
      let used = 0;
      let next = 0;
      for (let i = 0; i < size - 1; i++) {
        const piece = positions[sources[i]];
        const bit = 1 << piece;
        next = next * (size - i) + piece - bitCount[used & (bit - 1)];
        used |= bit;
      }
      table[rank * width + move] = next;
    }
  }
  return table;
}

const cornerMoves = permutationMoves(8, 0, allMoves, false);
const edgeChanges = Uint8Array.from(moves.flatMap(move =>
  move.ep.flatMap((source, dest) => source === dest ? [] : [dest, source])));
const middleRanks = new Uint8Array(4096);
for (let rank = 0; rank < 24; rank++) {
  const [a, b, c, d] = decodePermutation(rank, 4);
  middleRanks[(a << 9) | (b << 6) | (c << 3) | d] = rank;
}
function regularEdgeRank(edges: Uint8Array, start: number): number {
  let used = 0;
  let rank = 0;
  for (let i = 0; i < 7; i++) {
    const piece = edges[start + i];
    const bit = 1 << piece;
    rank = rank * (8 - i) + piece - bitCount[used & (bit - 1)];
    used |= bit;
  }
  return rank;
}

const cornerMove = new Uint16Array(40320 * 10);
for (let c = 0; c < 40320; c++) {
  for (let column = 0; column < 10; column++) {
    cornerMove[c * 10 + column] = cornerMoves[c * 18 + PHASE_TWO[column]];
  }
}
const edgeMove = permutationMoves(8, 0, PHASE_TWO, true);
const middleMove = permutationMoves(4, 8, PHASE_TWO, true);

function pruning(first: Uint16Array, second: Uint16Array, width: number): Uint8Array {
  const stride = second.length / width;
  const distances = new Uint8Array(first.length / width * stride).fill(255);
  const queue = new Uint32Array(distances.length);
  distances[0] = 0;
  let end = 1;
  for (let head = 0; head < end; head++) {
    const index = queue[head];
    const distance = distances[index] + 1;
    const a = Math.floor(index / stride) * width;
    const b = (index % stride) * width;
    for (let move = 0; move < width; move++) {
      const next = first[a + move] * stride + second[b + move];
      if (distances[next] !== 255) continue;
      distances[next] = distance;
      queue[end++] = next;
    }
  }
  return distances;
}

// Swapping opposite faces preserves the phase-two subgroup. These eight
// symmetries act separately on the twist, flip and slice coordinates.
const axisSymmetries = identity(8).map(symmetry =>
  identity(6).map(f => (symmetry & (1 << (f % 3))) ? (f + 3) % 6 : f));

function symmetrySlots(groups: number[][], mapping: number[]): number[] {
  return groups.map(group => {
    const colors = group.map(sticker => mapping[face(sticker)]);
    return groups.findIndex(candidate => candidate.every(sticker => colors.includes(face(sticker))));
  });
}

const twistSym = axisSymmetries.map((mapping, symmetry) => {
  const slots = symmetrySlots(CORNERS, mapping);
  const sign = bitCount[symmetry] % 2 ? 2 : 1;
  return Uint16Array.from(identity(2187), rank => {
    const from = decodeOrientation(rank, 8, 3);
    const to = Array(8).fill(0);
    slots.forEach((slot, i) => { to[slot] = from[i] * sign % 3; });
    return encodeOrientation(to, 3);
  });
});
const flipSym = axisSymmetries.map(mapping => {
  const slots = symmetrySlots(EDGES, mapping);
  return Uint16Array.from(identity(2048), rank => {
    const from = decodeOrientation(rank, 12, 2);
    const to = Array(12).fill(0);
    slots.forEach((slot, i) => { to[slot] = from[i]; });
    return encodeOrientation(to, 2);
  });
});
const sliceSym = axisSymmetries.map(mapping => {
  const slots = symmetrySlots(EDGES, mapping);
  return Uint16Array.from(sliceMasks, mask => {
    let mapped = 0;
    slots.forEach((slot, i) => { if (mask & (1 << i)) mapped |= 1 << slot; });
    return sliceRank[mapped];
  });
});

const twistRepresentatives: number[] = [];
const twistOrbit = new Uint16Array(2187);
const twistToRepresentative = new Uint8Array(2187);
const twistStabilizers: number[][] = [];
for (let t = 0; t < 2187; t++) {
  let sym = 0;
  for (let i = 1; i < 8; i++) if (twistSym[i][t] < twistSym[sym][t]) sym = i;
  const representative = twistSym[sym][t];
  if (representative === t) {
    twistOrbit[t] = twistRepresentatives.length;
    twistRepresentatives.push(t);
    twistStabilizers.push(identity(8).filter(i => i !== 0 && twistSym[i][t] === t));
  }
  twistOrbit[t] = twistOrbit[representative];
  twistToRepresentative[t] = sym;
}

const EXACT_PHASE_ONE = 8;
// Pad the 495 slice ranks to 512 so the triple coordinates occupy
// separate bit fields and the breadth-first search can unpack them cheaply.
const tripleStride = 2048 * 512;
// Put the symmetry in the low bits of the twist offset. The stride is
// divisible by eight, so the row and the symmetry fit in one lookup.
const tripleTwist = Uint32Array.from(twistOrbit, (orbit, t) =>
  orbit * tripleStride + twistToRepresentative[t]);
const tripleFlip = Uint32Array.from(flipSym.flatMap(row => Array.from(row, f => f << 9)));
const tripleSlice = Uint16Array.from(sliceSym.flatMap(row => Array.from({ length: 512 }, (_, s) => row[s] ?? 0)));

function tripleIndex(t: number, f: number, s: number): number {
  const key = tripleTwist[t];
  const sym = key & 7;
  return (key - sym) + tripleFlip[(sym << 11) + f] + tripleSlice[(sym << 9) + s];
}

function triplePruning(): [Uint32Array, Uint32Array] {
  const twistKeys = Uint32Array.from(twistRepresentatives.flatMap(t =>
    allMoves.map(move => tripleTwist[twistMove[t * 18 + move]])));
  const reached = new Uint32Array(Math.ceil(twistRepresentatives.length * tripleStride / 32));
  reached[0] = 1;
  let withinSeven = reached;
  let frontier = [0];
  for (let depth = 1; depth <= EXACT_PHASE_ONE; depth++) {
    const next: number[] = [];
    if (depth === 8) withinSeven = reached.slice();
    for (let i = 0; i < frontier.length; i++) {
      const index = frontier[i];
      const orbit = index >>> 20;
      const t = orbit * 18;
      const f = ((index >>> 9) & 2047) * 18;
      const s = (index & 511) * 18;
      for (let move = 0; move < 18; move++) {
        const key = twistKeys[t + move];
        const sym = key & 7;
        const child = (key - sym) + tripleFlip[(sym << 11) + flipMove[f + move]]
          + tripleSlice[(sym << 9) + sliceMove[s + move]];
        const bit = 1 << (child & 31);
        if (reached[child >>> 5] & bit) continue;
        reached[child >>> 5] |= bit;
        // Several symmetries can map a twist to its representative.
        // Mark every equivalent edge state so one fixed map suffices for lookup.
        const childOrbit = child >>> 20;
        const stabilizers = twistStabilizers[childOrbit];
        if (stabilizers.length) {
          const childFlip = (child >>> 9) & 2047;
          const childSlice = child & 511;
          for (const sym of stabilizers) {
            const twin = childOrbit * tripleStride + (flipSym[sym][childFlip] << 9) + sliceSym[sym][childSlice];
            reached[twin >>> 5] |= 1 << (twin & 31);
          }
        }
        if (depth < EXACT_PHASE_ONE) next.push(child);
      }
    }
    frontier = next;
  }
  return [withinSeven, reached];
}

const [withinSeven, withinEight] = triplePruning();

const twistSlice = pruning(twistMove, sliceMove, 18);
const flipSlice = pruning(flipMove, sliceMove, 18);
// For each pair, cache the moves that decrease its bound and those
// that leave the bound unchanged or decrease it.
function pruningMoves(first: Uint16Array, second: Uint16Array, distances: Uint8Array, width = 18): Uint32Array {
  const stride = second.length / width;
  const masks = new Uint32Array(distances.length * 2);
  for (let index = 0; index < distances.length; index++) {
    const a = Math.floor(index / stride) * width;
    const b = index % stride * width;
    const here = distances[index];
    let decrease = 0;
    let noIncrease = 0;
    for (let move = 0; move < width; move++) {
      const next = distances[first[a + move] * stride + second[b + move]];
      if (next < here) decrease |= 1 << move;
      if (next <= here) noIncrease |= 1 << move;
    }
    masks[index * 2] = decrease;
    masks[index * 2 + 1] = noIncrease;
  }
  return masks;
}

const twistSliceChoices = pruningMoves(twistMove, sliceMove, twistSlice);
const flipSliceChoices = pruningMoves(flipMove, sliceMove, flipSlice);
const cornerMiddle = pruning(cornerMove, middleMove, 10);
const edgeMiddle = pruning(edgeMove, middleMove, 10);
const cornerMiddleChoices = pruningMoves(cornerMove, middleMove, cornerMiddle, 10);
const edgeMiddleChoices = pruningMoves(edgeMove, middleMove, edgeMiddle, 10);

function allowedMoves(indices: number[]): number[][] {
  return identity(7).map(previous => identity(indices.length).filter(column => {
    const current = Math.floor(indices[column] / 3);
    // Opposite faces commute, so keep one ordering for adjacent opposite turns.
    return current !== previous && previous - current !== 3;
  }));
}

const allowedOne = allowedMoves(allMoves).map(columns => columns.reduce((mask, move) => mask | 1 << move, 0));
const phaseOneExitTurns = [3, 5, 6, 8, 12, 14, 15, 17];
const phaseOneExitMoves = phaseOneExitTurns.reduce((mask, move) => mask | 1 << move, 0);
const allowedTwo = allowedMoves(PHASE_TWO).map(columns => columns.reduce((mask, column) => mask | 1 << column, 0));
const moveFace = allMoves.map(move => Math.floor(move / 3));
const suffixInverse = [2, 1, 0];

function frame(mapping: number[]) {
  const slots = identity(54);
  for (const groups of [CORNERS, EDGES]) {
    for (const group of groups) {
      const colors = group.map(sticker => mapping[face(sticker)]);
      const destination = groups.find(candidate => colors.every(color => candidate.some(sticker => face(sticker) === color)))!;
      group.forEach((sticker, i) => {
        slots[destination.find(other => face(other) === colors[i])!] = sticker;
      });
    }
  }
  return {
    convert: (input: string) => parse(slots.map(sticker => FACES[mapping[FACES.indexOf(input[sticker])]]).join('')),
    unmap: (move: number) => 3 * mapping.indexOf(moveFace[move]) + move % 3,
  };
}

const frames = [frame([0,1,2,3,4,5]), frame([1,2,0,4,5,3]), frame([2,0,1,5,3,4])];

function inverse(cube: Cubie): Cubie {
  const result = solved();
  cube.cp.forEach((piece, i) => {
    result.cp[piece] = i;
    result.co[piece] = (3 - cube.co[i]) % 3;
  });
  cube.ep.forEach((piece, i) => {
    result.ep[piece] = i;
    result.eo[piece] = cube.eo[i];
  });
  return result;
}

function phaseOneBound(t: number, f: number, s: number): number {
  return Math.max(twistSlice[t * 495 + s], flipSlice[f * 495 + s]);
}

function solve(input: string): { solution: number[]; nodes: number } {
  if (input === [...FACES].map(color => color.repeat(9)).join('')) return { solution: [], nodes: 0 };
  function variant(cube: Cubie, rotation: typeof frames[number], direction: number, suffix = -1) {
    return { cube, t: twist(cube), f: flip(cube), s: slice(cube), rotation, direction, suffix };
  }

  const variants = frames.flatMap(rotation => {
    const direct = rotation.convert(input);
    return [variant(direct, rotation, 0), variant(inverse(direct), rotation, 1)];
  });

  let nodes = 0;
  let limit = INITIAL_NODE_BUDGET;
  let best: number[] | undefined;
  let target = MAX_SOLUTION;
  let depthOne = 0;
  let start = variants[0];
  const path = new Int8Array(MAX_SOLUTION);
  const replayPath = new Int8Array(MAX_PHASE_ONE).fill(-1);
  const corners = new Uint16Array(MAX_PHASE_ONE + 1);
  // Each replay row holds twelve edge IDs. Copy the row in three words,
  // then update the four edge positions affected by the turn.
  const edgeWords = new Uint32Array(3 * (MAX_PHASE_ONE + 1));
  const edges = new Uint8Array(edgeWords.buffer);

  function phaseTwo(c: number, e: number, m: number, left: number, previous: number, depth: number): boolean {
    if (nodes >= limit) return false;
    nodes++;
    // The caller's lower bound and the move masks keep both bounds within left.
    if (left === 0) return true;
    const ci = c * 10;
    const ei = e * 10;
    const mi = m * 10;
    const cm = c * 24 + m;
    const dc = left - cornerMiddle[cm];
    let choices = allowedTwo[previous];
    if (dc < 2) choices &= cornerMiddleChoices[2 * cm + dc];
    if (!choices) return false;
    const em = e * 24 + m;
    const de = left - edgeMiddle[em];
    if (de < 2) choices &= edgeMiddleChoices[2 * em + de];
    while (choices) {
      const column = 31 - Math.clz32(choices & -choices);
      choices &= choices - 1;
      const move = PHASE_TWO[column];
      path[depth] = move;
      if (phaseTwo(cornerMove[ci + column], edgeMove[ei + column], middleMove[mi + column],
        left - 1, moveFace[move], depth + 1)) return true;
      if (nodes >= limit) return false;
    }
    return false;
  }

  function finish(previous: number): boolean {
    let firstChanged = 0;
    while (firstChanged < depthOne && path[firstChanged] === replayPath[firstChanged]) firstChanged++;
    for (let depth = firstChanged; depth < depthOne; depth++) {
      replayPath[depth] = path[depth];
      const move = path[depth];
      corners[depth + 1] = cornerMoves[corners[depth] * 18 + move];
      const from = depth * 12;
      const to = from + 12;
      const word = depth * 3;
      edgeWords[word + 3] = edgeWords[word];
      edgeWords[word + 4] = edgeWords[word + 1];
      edgeWords[word + 5] = edgeWords[word + 2];
      for (let i = move * 8, end = i + 8; i < end; i += 2) {
        edges[to + edgeChanges[i]] = edges[from + edgeChanges[i + 1]];
      }
    }
    const c = corners[depthOne];
    const offset = depthOne * 12;
    const middle = ((edges[offset + 8] & 7) << 9) | ((edges[offset + 9] & 7) << 6)
      | ((edges[offset + 10] & 7) << 3) | (edges[offset + 11] & 7);
    const m = middleRanks[middle];
    const cornerBound = cornerMiddle[c * 24 + m];
    if (cornerBound > target - depthOne) return false;
    const e = regularEdgeRank(edges, offset);
    const lower = Math.max(cornerBound, edgeMiddle[e * 24 + m]);
    for (let length = lower; length <= target - depthOne && nodes < limit; length++) {
      if (!phaseTwo(c, e, m, length, previous, depthOne)) continue;
      best = Array.from(path.subarray(0, depthOne + length), start.rotation.unmap);
      if (start.suffix >= 0) best.push(start.rotation.unmap(start.suffix));
      if (start.direction) {
        best.reverse();
        best = best.map(move => 3 * moveFace[move] + suffixInverse[move % 3]);
      }
      target = best.length - (start.suffix < 0 ? 1 : 2);
      return true;
    }
    return false;
  }

  let firstOnly = false;
  function phaseOne(t: number, f: number, s: number, left: number, previous: number): boolean {
    // Propagate a stop through the recursion on budget exhaustion or
    // when the fallback pass finds its first solution.
    if (++nodes >= limit) return true;
    if (depthOne > target) return false;
    if (left === 0) {
      const found = finish(previous);
      return nodes >= limit || (found && firstOnly);
    }
    const depth = depthOne - left;
    let choices = allowedOne[previous];
    // Move the phase boundary left if the prefix ends in a subgroup move.
    if (left === 1) choices &= phaseOneExitMoves;
    const ts = t * 495 + s;
    const dt = left - twistSlice[ts];
    if (dt < 2) choices &= twistSliceChoices[2 * ts + dt];
    if (!choices) return false;

    const fs = f * 495 + s;
    const df = left - flipSlice[fs];
    if (df < 2) choices &= flipSliceChoices[2 * fs + df];
    if (!choices) return false;

    const ti = t * 18;
    const fi = f * 18;
    const si = s * 18;
    const reachable = left === 8 ? withinSeven : left === 9 ? withinEight : undefined;
    while (choices) {
      const move = 31 - Math.clz32(choices & -choices);
      choices &= choices - 1;
      const nextT = twistMove[ti + move];
      const nextF = flipMove[fi + move];
      const nextS = sliceMove[si + move];
      if (reachable) {
        const index = tripleIndex(nextT, nextF, nextS);
        if (!(reachable[index >>> 5] & (1 << (index & 31)))) continue;
      }
      path[depth] = move;
      if (phaseOne(nextT, nextF, nextS, left - 1, moveFace[move])) return true;
    }
    return false;
  }

  function search(): boolean {
    if (phaseOneBound(start.t, start.f, start.s) > depthOne) return false;
    replayPath[0] = -1;
    corners[0] = encodePermutation(start.cube.cp);
    edges.set(start.cube.ep);
    return phaseOne(start.t, start.f, start.s, depthOne, 6);
  }

  function searchFrames(candidates: typeof variants) {
    // Visit each phase-one depth across the frames with the current target.
    for (depthOne = 0; depthOne <= MAX_PHASE_ONE && depthOne <= target && nodes < limit; depthOne++) {
      for (start of candidates) {
        if (nodes >= limit) break;
        search();
      }
    }
  }

  searchFrames(variants);

  if (best && best.length >= 16) {
    // To allow a terminal turn M outside the subgroup, solve M * cube
    // and append M in the frame before reversing any inverse solution.
    const alternatives = variants.flatMap(({ cube, rotation, direction }) =>
      phaseOneExitTurns.map(move => variant(apply(moves[move], cube), rotation, direction, move)));
    limit = NODE_BUDGET;
    target = best.length - 2;
    searchFrames(alternatives);
  }

  if (!best) {
    limit = nodes + INITIAL_NODE_BUDGET;
    firstOnly = true;
    start = variants[0];
    for (depthOne = phaseOneBound(start.t, start.f, start.s); depthOne <= FALLBACK_PHASE_ONE && nodes < limit; depthOne++) {
      if (search()) break;
    }
  }
  if (!best) throw new Error('Search budget exhausted without a solution');
  return { solution: best, nodes };
}

const inputDir = process.argv[2] ?? '/input';
const outputDir = process.argv[3] ?? '/output';
const lastId = process.argv[2] === undefined ? 10 : 999;
for (const id of fs.readdirSync(inputDir).filter(name => /^i\d{3}$/.test(name)).sort()) {
  if (Number(id.slice(1)) < 1 || Number(id.slice(1)) > lastId) continue;
  const inputPath = `${inputDir}/${id}/cube.txt`;
  if (!fs.existsSync(inputPath)) continue;
  const { solution, nodes } = solve(fs.readFileSync(inputPath, 'utf8').trim());
  const destination = `${outputDir}/${id}`;
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(`${destination}/solution.txt`, solution.map(move => FACES[moveFace[move]] + SUFFIX[move % 3]).join(' '));
  console.error(`${id} ${solution.length} moves ${nodes} nodes`);
}
