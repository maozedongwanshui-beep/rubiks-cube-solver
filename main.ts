import * as fs from 'node:fs';

const NODE_BUDGET = 16_000_000;
const INITIAL_NODE_BUDGET = 7_500_000;
const MAX_PHASE_ONE = 14;
const MIN_PAR = 14;
const BATCH_SIZE = 10;
const BATCH_NODES_PER_CUBE = 14_500_000;
const ENDPOINT_NODES_PER_CUBE = 0;
const ENDPOINT_MIN_LENGTH = 17;
const SAME_END_MIN_LENGTH = 16;
const SAME_END_PASSES = [
  { turns: 2, visits: 2_500_000, batchVisitsPerCube: 16_800_000 },
  { turns: 3, visits: 3_000_000, batchVisitsPerCube: 18_800_000 },
  { turns: 4, visits: 1_500_000, batchVisitsPerCube: 19_600_000 },
  { turns: 5, visits: 1_000_000, batchVisitsPerCube: 20_000_000 },
] as const;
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

function encodeMiddleSlicePerm(ep: number[]): number {
  let mask = 0;
  let packed = 0;
  for (let i = 0; i < 12; i++) {
    const e = ep[i];
    if (e >= 8) {
      mask |= 1 << i;
      packed = (packed << 3) | (e & 7);
    }
  }
  return sliceRank[mask] * 24 + middleRanks[packed];
}

const middleMovesAll = new Uint16Array(11880 * 18);
{
  const ep = new Array<number>(12);
  const nextEp = new Array<number>(12);
  for (let s = 0; s < 495; s++) {
    const mask = sliceMasks[s];
    for (let m = 0; m < 24; m++) {
      const perm = decodePermutation(m, 4);
      let k = 0, reg = 0;
      for (let i = 0; i < 12; i++) ep[i] = (mask & (1 << i)) ? 8 + perm[k++] : reg++;
      const base = (s * 24 + m) * 18;
      for (let mv = 0; mv < 18; mv++) {
        const mep = moves[mv].ep;
        for (let i = 0; i < 12; i++) nextEp[i] = ep[mep[i]];
        middleMovesAll[base + mv] = encodeMiddleSlicePerm(nextEp);
      }
    }
  }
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
  const stride = (second.length / width) | 0;
  const distances = new Uint8Array((first.length / width) * stride).fill(255);
  const queue = new Uint32Array(distances.length);
  distances[0] = 0;
  let end = 1;
  for (let head = 0; head < end; head++) {
    const index = queue[head];
    const distance = distances[index] + 1;
    const q = (index / stride) | 0;
    const a = q * width;
    const b = (index - q * stride) * width;
    for (let move = 0; move < width; move++) {
      const next = first[a + move] * stride + second[b + move];
      if (distances[next] !== 255) continue;
      distances[next] = distance;
      queue[end++] = next;
    }
  }
  return distances;
}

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
const tripleStride = 2048 * 512;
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
  let frontier = new Uint32Array(1);
  let frontierLen = 1;
  const bigFrontier = new Uint32Array(25_000_000);
  for (let depth = 1; depth <= EXACT_PHASE_ONE; depth++) {
    if (depth === 8) withinSeven = reached.slice();
    const keepNext = depth < EXACT_PHASE_ONE;
    const next = !keepNext ? frontier : depth === 7 ? bigFrontier : new Uint32Array(frontierLen * 15 + 16);
    let nextLen = 0;
    for (let i = 0; i < frontierLen; i++) {
      const index = frontier[i];
      const orbit = index >>> 20;
      const t = orbit * 18;
      const f = ((index >>> 9) & 2047) * 18;
      const s = (index & 511) * 18;
      for (let move = 0; move < 18; move++) {
        const key = twistKeys[t + move];
        const sym = key & 7;
        const child = (key & ~7) + tripleFlip[(sym << 11) + flipMove[f + move]]
          + tripleSlice[(sym << 9) + sliceMove[s + move]];
        const bit = 1 << (child & 31);
        const wordIdx = child >>> 5;
        if (reached[wordIdx] & bit) continue;
        reached[wordIdx] |= bit;
        const childOrbit = child >>> 20;
        const stabilizers = twistStabilizers[childOrbit];
        if (stabilizers.length) {
          const childFlip = (child >>> 9) & 2047;
          const childSlice = child & 511;
          for (let j = 0; j < stabilizers.length; j++) {
            const st = stabilizers[j];
            const twin = childOrbit * tripleStride + (flipSym[st][childFlip] << 9) + sliceSym[st][childSlice];
            reached[twin >>> 5] |= 1 << (twin & 31);
          }
        }
        if (keepNext) next[nextLen++] = child;
      }
    }
    frontier = next;
    frontierLen = nextLen;
  }
  return [withinSeven, reached];
}

const [withinSeven, withinEight] = triplePruning();

const twistSlice = pruning(twistMove, sliceMove, 18);
const flipSlice = pruning(flipMove, sliceMove, 18);

function pruningMoves18(first: Uint16Array, second: Uint16Array, distances: Uint8Array): Uint32Array {
  const stride = (second.length / 18) | 0;
  const paired = new Uint32Array(distances.length * 2);
  let index = 0;
  for (let a = 0; a < first.length; a += 18) {
    for (let b = 0; b < second.length; b += 18, index++) {
      const here = distances[index];
      let decrease = 0;
      let noIncrease = 0;
      for (let move = 0; move < 18; move++) {
        const next = distances[first[a + move] * stride + second[b + move]];
        if (next < here) decrease |= 1 << move;
        if (next <= here) noIncrease |= 1 << move;
      }
      paired[index * 2] = (here << 18) | decrease;
      paired[index * 2 + 1] = noIncrease;
    }
  }
  return paired;
}

function pruningMoves10(first: Uint16Array, second: Uint16Array, distances: Uint8Array): Uint32Array {
  const stride = (second.length / 10) | 0;
  const masks = new Uint32Array(distances.length);
  let index = 0;
  for (let a = 0; a < first.length; a += 10) {
    for (let b = 0; b < second.length; b += 10, index++) {
      const here = distances[index];
      let decrease = 0;
      let noIncrease = 0;
      for (let move = 0; move < 10; move++) {
        const next = distances[first[a + move] * stride + second[b + move]];
        if (next < here) decrease |= 1 << move;
        if (next <= here) noIncrease |= 1 << move;
      }
      masks[index] = (here << 20) | (noIncrease << 10) | decrease;
    }
  }
  return masks;
}

const twistSlicePaired = pruningMoves18(twistMove, sliceMove, twistSlice);
const flipSlicePaired = pruningMoves18(flipMove, sliceMove, flipSlice);
const cornerMiddle = pruning(cornerMove, middleMove, 10);
const edgeMiddle = pruning(edgeMove, middleMove, 10);
const cornerMiddleChoices = pruningMoves10(cornerMove, middleMove, cornerMiddle);
const edgeMiddleChoices = pruningMoves10(edgeMove, middleMove, edgeMiddle);

function allowedMoves(indices: number[]): number[][] {
  return identity(7).map(previous => identity(indices.length).filter(column => {
    const current = Math.floor(indices[column] / 3);
    return previous === 6 || (current !== previous && previous - current !== 3);
  }));
}

const allowedOne = Uint32Array.from(allowedMoves(allMoves).map(columns => columns.reduce((mask, move) => mask | 1 << move, 0)));
const phaseOneExitTurns = [3, 5, 6, 8, 12, 14, 15, 17];
const phaseOneExitMoves = phaseOneExitTurns.reduce((mask, move) => mask | 1 << move, 0);
const allowedTwo = Uint32Array.from(allowedMoves(PHASE_TWO).map(columns => columns.reduce((mask, column) => mask | 1 << column, 0)));
// At the Phase-1 -> Phase-2 boundary, allow opposite-face half-turns (R2 after L, F2 after B)
// because L/B are outside G1 while R2/F2 are inside G1!
const allowedTwoFirst = Uint32Array.from(identity(7).map(previous =>
  identity(PHASE_TWO.length)
    .filter(column => Math.floor(PHASE_TWO[column] / 3) !== previous)
    .reduce((mask, column) => mask | (1 << column), 0)
));
const phaseTwoFaceBit = Uint32Array.from(identity(6).map(f =>
  identity(PHASE_TWO.length)
    .filter(column => Math.floor(PHASE_TWO[column] / 3) === f)
    .reduce((mask, column) => mask | (1 << column), 0)
));
const moveFace = Uint8Array.from(allMoves.map(move => Math.floor(move / 3)));
const phaseTwoMove = Uint8Array.from(PHASE_TWO);
const phaseTwoFace = Uint8Array.from(PHASE_TWO.map(move => Math.floor(move / 3)));
const suffixInverse = [2, 1, 0];

// True when mNext is an opposite-face half-turn to mInner (commutes across mInner into G1)
function commutesIntoG1(mInner: number, mNext: number): boolean {
  return Math.abs(moveFace[mInner] - moveFace[mNext]) === 3 && (mNext % 3 === 1);
}

const cornerOrientationWeights = [729, 243, 81, 27, 9, 3, 1];
const cornerOrientations = identity(2187).map(rank => decodeOrientation(rank, 8, 3));
const edgeOrientations = identity(2048).map(rank => decodeOrientation(rank, 12, 2));
const tailWords: { packed: number; t: number; f: number; s: number }[] = [];
function prepareTails() {
  const word = new Uint8Array(4);
  function grow(depth: number, previous: number, packed: number) {
    if (depth === 4) {
      let t = 0;
      let f = 0;
      let s = 0;
      for (let i = 4 - 1; i >= 0; i--) {
        const move = word[i];
        t = twistMove[t * 18 + move];
        f = flipMove[f * 18 + move];
        s = sliceMove[s * 18 + move];
      }
      tailWords.push({ packed, t, f, s });
      return;
    }
    const allowed = depth === 4 - 1 ? phaseOneExitTurns : allMoves;
    for (const move of allowed) {
      if (!(allowedOne[moveFace[move]] & (1 << previous))) continue;
      if (depth === 3 && commutesIntoG1(move, previous)) continue;
      word[depth] = move;
      grow(depth + 1, move, (packed << 5) | move);
    }
  }
  for (const move of allMoves) {
    word[0] = move;
    grow(1, move, (1 << 5) | move);
  }
}
prepareTails();

function projection(cube: Cubie): [Uint16Array, Uint16Array, Uint16Array] {
  const twists = Uint16Array.from(cornerOrientations, orient => {
    let rank = 0;
    for (let i = 0; i < 7; i++) rank += cornerOrientationWeights[i] * ((orient[cube.cp[i]] + cube.co[i]) % 3);
    return rank;
  });
  const flips = Uint16Array.from(edgeOrientations, orient => {
    let rank = 0;
    for (let i = 0; i < 11; i++) rank = (rank << 1) | (orient[cube.ep[i]] ^ cube.eo[i]);
    return rank;
  });
  const slices = Uint16Array.from(sliceMasks, mask => {
    let shifted = 0;
    for (let i = 0; i < 12; i++) if (mask & (1 << cube.ep[i])) shifted |= 1 << i;
    return sliceRank[shifted];
  });
  return [twists, flips, slices];
}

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
type Frame = typeof frames[number];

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
  const a = twistSlice[t * 495 + s];
  const b = flipSlice[f * 495 + s];
  return a > b ? a : b;
}

function simplify(solution: number[]): number[] {
  const reduced: number[] = [];
  for (const move of solution) {
    const current = moveFace[move];
    let match = reduced.length - 1;
    if (match >= 0 && Math.abs(moveFace[reduced[match]] - current) === 3) match--;
    if (match >= 0 && moveFace[reduced[match]] === current) {
      const turns = (reduced[match] % 3 + move % 3 + 2) % 4;
      if (turns) reduced[match] = current * 3 + turns - 1;
      else reduced.splice(match, 1);
    } else {
      reduced.push(move);
    }
  }
  return reduced;
}

type Variant = {
  cube: Cubie | null;
  baseCube?: Cubie;
  packedTail?: number;
  outerMove?: number;
  t: number;
  f: number;
  s: number;
  c0: number;
  m0: number;
  rotation: Frame;
  direction: number;
  tail: number[];
  prefix: number;
};

let sNodes = 0;
let sLimit = 0;
let sTarget = 0;
let sDepthOne = 0;
let sFirstOnly = false;
let sStopAtPar = false;
let sBest: number[] | undefined = undefined;
let sStart!: Variant;

const sPath = new Int8Array(MAX_SOLUTION);
const sReplayPath = new Int8Array(MAX_PHASE_ONE).fill(-1);
const sEdgeReplayPath = new Int8Array(MAX_PHASE_ONE).fill(-1);
const sCorners = new Uint16Array(MAX_PHASE_ONE + 1);
const sMiddles = new Uint16Array(MAX_PHASE_ONE + 1);
const sEdgeWords = new Uint32Array(3 * (MAX_PHASE_ONE + 1));
const sEdges = new Uint8Array(sEdgeWords.buffer);

function phaseTwo(c: number, e: number, m: number, left: number, choicesMask: number, depth: number): boolean {
  if (sNodes >= sLimit) return false;
  sNodes++;
  if (left === 0) return true;
  const cm = c * 24 + m;
  const cornerEntry = cornerMiddleChoices[cm];
  const dc = left - (cornerEntry >>> 20);
  let choices = choicesMask;
  if (dc < 2) choices &= cornerEntry >>> (10 * dc);
  if (!choices) return false;
  const em = e * 24 + m;
  const edgeEntry = edgeMiddleChoices[em];
  const de = left - (edgeEntry >>> 20);
  if (de < 2) choices &= edgeEntry >>> (10 * de);
  if (!choices) return false;
  const ci = c * 10;
  const ei = e * 10;
  const mi = m * 10;
  while (choices) {
    const column = 31 - Math.clz32(choices & -choices);
    choices &= choices - 1;
    sPath[depth] = phaseTwoMove[column];
    if (phaseTwo(cornerMove[ci + column], edgeMove[ei + column], middleMove[mi + column],
      left - 1, allowedTwo[phaseTwoFace[column]], depth + 1)) return true;
    if (sNodes >= sLimit) return false;
  }
  return false;
}

function finish(previous: number): boolean {
  const d1 = sDepthOne;
  let firstChanged = 0;
  while (firstChanged < d1 && sPath[firstChanged] === sReplayPath[firstChanged]) firstChanged++;
  for (let depth = firstChanged; depth < d1; depth++) {
    const move = sPath[depth];
    sReplayPath[depth] = move;
    sCorners[depth + 1] = cornerMoves[sCorners[depth] * 18 + move];
    sMiddles[depth + 1] = middleMovesAll[sMiddles[depth] * 18 + move];
  }
  const c = sCorners[d1];
  const m = sMiddles[d1];
  const maxP2 = sTarget - d1;
  const cornerBound = cornerMiddle[c * 24 + m];
  if (cornerBound > maxP2) return false;

  let edgeChanged = 0;
  while (edgeChanged < d1 && sPath[edgeChanged] === sEdgeReplayPath[edgeChanged]) edgeChanged++;
  for (let depth = edgeChanged; depth < d1; depth++) {
    const move = sPath[depth];
    sEdgeReplayPath[depth] = move;
    const from = depth * 12;
    const to = from + 12;
    const word = depth * 3;
    sEdgeWords[word + 3] = sEdgeWords[word];
    sEdgeWords[word + 4] = sEdgeWords[word + 1];
    sEdgeWords[word + 5] = sEdgeWords[word + 2];
    for (let i = move * 8, end = i + 8; i < end; i += 2) {
      sEdges[to + edgeChanges[i]] = sEdges[from + edgeChanges[i + 1]];
    }
  }
  const e = regularEdgeRank(sEdges, d1 * 12);
  const edgeBound = edgeMiddle[e * 24 + m];
  const lower = cornerBound > edgeBound ? cornerBound : edgeBound;
  let firstMask = allowedTwoFirst[previous];
  if (d1 >= 2) {
    const prev2 = moveFace[sPath[d1 - 2]];
    if (Math.abs(prev2 - previous) === 3) firstMask &= ~phaseTwoFaceBit[prev2];
  }
  for (let length = lower; length <= maxP2 && sNodes < sLimit; length++) {
    if (!phaseTwo(c, e, m, length, firstMask, d1)) continue;
    let sol = Array.from(sPath.subarray(0, d1 + length), sStart.rotation.unmap);
    for (const move of sStart.tail) sol.push(sStart.rotation.unmap(move));
    if (sStart.prefix >= 0) sol.unshift(sStart.rotation.unmap(sStart.prefix));
    if (sStart.direction) {
      sol.reverse();
      for (let i = 0; i < sol.length; i++) sol[i] = 3 * moveFace[sol[i]] + suffixInverse[sol[i] % 3];
    }
    sol = simplify(sol);
    if (!sBest || sol.length < sBest.length) {
      sBest = sol;
      if (sStopAtPar && sol.length <= MIN_PAR) {
        sTarget = -1;
        return true;
      }
      sTarget = sol.length - 1 - sStart.tail.length - Number(sStart.prefix >= 0);
    } else {
      sTarget = d1 + length - 1;
    }
    return true;
  }
  return false;
}

function phaseOne(t: number, f: number, s: number, left: number, previous: number): boolean {
  if (++sNodes >= sLimit) return true;
  if (sDepthOne > sTarget) return false;
  if (left === 0) {
    const found = finish(previous);
    return sNodes >= sLimit || sTarget < 0 || (found && sFirstOnly);
  }
  const depth = sDepthOne - left;
  let choices = allowedOne[previous];
  if (left === 1) choices &= phaseOneExitMoves;

  const ts2 = (t * 495 + s) * 2;
  const twistEntry = twistSlicePaired[ts2];
  const dt = left - (twistEntry >>> 18);
  if (dt < 2) choices &= dt === 0 ? twistEntry : twistSlicePaired[ts2 + 1];
  if (!choices) return false;

  const fs2 = (f * 495 + s) * 2;
  const flipEntry = flipSlicePaired[fs2];
  const df = left - (flipEntry >>> 18);
  if (df < 2) choices &= df === 0 ? flipEntry : flipSlicePaired[fs2 + 1];
  if (!choices) return false;

  if (left === 1) {
    while (choices) {
      if (++sNodes >= sLimit) return true;
      if (sDepthOne > sTarget) return false;
      const move = 31 - Math.clz32(choices & -choices);
      choices &= choices - 1;
      sPath[depth] = move;
      const found = finish(moveFace[move]);
      if (sNodes >= sLimit || sTarget < 0 || (found && sFirstOnly)) return true;
    }
    return false;
  }

  const ti = t * 18;
  const fi = f * 18;
  const si = s * 18;
  if (left === 8 || left === 9) {
    const reachable = left === 8 ? withinSeven : withinEight;
    while (choices) {
      const move = 31 - Math.clz32(choices & -choices);
      choices &= choices - 1;
      const nextT = twistMove[ti + move];
      const nextF = flipMove[fi + move];
      const nextS = sliceMove[si + move];
      const index = tripleIndex(nextT, nextF, nextS);
      if (!(reachable[index >>> 5] & (1 << (index & 31)))) continue;
      sPath[depth] = move;
      if (phaseOne(nextT, nextF, nextS, left - 1, moveFace[move])) return true;
    }
    return false;
  }

  while (choices) {
    const move = 31 - Math.clz32(choices & -choices);
    choices &= choices - 1;
    sPath[depth] = move;
    if (phaseOne(twistMove[ti + move], flipMove[fi + move], sliceMove[si + move], left - 1, moveFace[move])) return true;
  }
  return false;
}

function makeVariant(cube: Cubie, rotation: Frame, direction: number, tail: number[] = [], prefix = -1): Variant {
  return {
    cube,
    t: twist(cube),
    f: flip(cube),
    s: slice(cube),
    c0: -1,
    m0: -1,
    rotation,
    direction,
    tail,
    prefix,
  };
}

function ensureMaterialized(v: Variant): Cubie {
  let cube = v.cube;
  if (!cube) {
    const tail: number[] = [];
    for (let code = v.packedTail!; code > 1; code >>>= 5) tail.push(code & 31);
    let shifted = v.baseCube!;
    for (let i = tail.length - 1; i >= 0; i--) shifted = apply(moves[tail[i]], shifted);
    if (v.outerMove !== undefined) tail.push(v.outerMove);
    v.cube = cube = shifted;
    v.tail = tail;
  }
  if (v.c0 < 0) {
    v.c0 = encodePermutation(cube.cp);
    v.m0 = encodeMiddleSlicePerm(cube.ep);
  }
  return cube;
}

function exactMinDepth(v: Variant): number {
  const { t, f, s } = v;
  const bound = phaseOneBound(t, f, s);
  if (bound > 8) return bound;
  const index = tripleIndex(t, f, s);
  const bit = 1 << (index & 31);
  if (withinSeven[index >>> 5] & bit) return bound;
  return (withinEight[index >>> 5] & bit) ? 8 : 9;
}

function runSearch(): boolean {
  if (phaseOneBound(sStart.t, sStart.f, sStart.s) > sDepthOne) return false;
  const cube = ensureMaterialized(sStart);
  sReplayPath[0] = -1;
  sEdgeReplayPath[0] = -1;
  sCorners[0] = sStart.c0;
  sMiddles[0] = sStart.m0;
  sEdges.set(cube.ep);
  return phaseOne(sStart.t, sStart.f, sStart.s, sDepthOne, 6);
}

function searchOrdered(candidates: Variant[]) {
  const ordered = candidates.map((entry, idx) => ({ entry, depth: exactMinDepth(entry), idx }))
    .sort((a, b) => a.depth - b.depth || a.idx - b.idx);
  for (sDepthOne = ordered[0]?.depth ?? MAX_PHASE_ONE + 1; sDepthOne <= MAX_PHASE_ONE && sDepthOne <= sTarget && sNodes < sLimit; sDepthOne++) {
    let end = 0;
    while (end < ordered.length && ordered[end].depth <= sDepthOne) end++;
    // Visit tightest slack (largest depth <= sDepthOne) first, preserving original order within equal depth
    let blockEnd = end;
    while (blockEnd > 0 && sNodes < sLimit && sTarget >= 0) {
      const d = ordered[blockEnd - 1].depth;
      let blockStart = blockEnd - 1;
      while (blockStart > 0 && ordered[blockStart - 1].depth === d) blockStart--;
      for (let i = blockStart; i < blockEnd; i++) {
        if (sNodes >= sLimit || sTarget < 0) break;
        sStart = ordered[i].entry;
        runSearch();
      }
      blockEnd = blockStart;
    }
  }
}

function solve(input: string, incumbent?: number[], endpointBudget = 0, tailLength: 0 | 2 | 3 | 4 | 5 = 0):
  { solution: number[]; nodes: number } {
  if (input === [...FACES].map(color => color.repeat(9)).join('')) return { solution: [], nodes: 0 };

  const variants = frames.flatMap(rotation => {
    const direct = rotation.convert(input);
    return [makeVariant(direct, rotation, 0), makeVariant(inverse(direct), rotation, 1)];
  });

  sNodes = 0;
  sLimit = incumbent ? endpointBudget : INITIAL_NODE_BUDGET;
  sBest = incumbent;
  sTarget = incumbent ? incumbent.length - 1 - (tailLength || 2) : MAX_SOLUTION;
  sDepthOne = 0;
  sFirstOnly = false;
  sStopAtPar = true;
  sStart = variants[0];

  if (incumbent) {
    const alternatives: Variant[] = [];
    for (const { cube, rotation, direction } of variants) {
      if (tailLength === 5) {
        if (incumbent.length < 17) continue;
        for (const outer of allMoves) {
          const outerFace = moveFace[outer];
          const c1 = apply(moves[outer], cube!);
          const [twists, flips, slices] = projection(c1);
          for (let i = 0; i < tailWords.length; i++) {
            const word = tailWords[i];
            const prev = (word.packed >>> 15) & 31;
            if (!(allowedOne[moveFace[prev]] & (1 << outer))) continue;
            const t = twists[word.t];
            const f = flips[word.f];
            const s = slices[word.s];
            const index = tripleIndex(t, f, s);
            if (!(withinSeven[index >>> 5] & (1 << (index & 31)))) continue;
            alternatives.push({
              cube: null,
              baseCube: c1,
              packedTail: word.packed,
              outerMove: outer,
              t, f, s,
              c0: -1, m0: -1,
              rotation, direction,
              tail: [], prefix: -1,
            });
          }
        }
        continue;
      }
      if (tailLength === 4) {
        const [twists, flips, slices] = projection(cube!);
        for (let i = 0; i < tailWords.length; i++) {
          const word = tailWords[i];
          const t = twists[word.t];
          const f = flips[word.f];
          const s = slices[word.s];
          const index = tripleIndex(t, f, s);
          if (!(withinEight[index >>> 5] & (1 << (index & 31)))) continue;
          alternatives.push({
            cube: null,
            baseCube: cube!,
            packedTail: word.packed,
            t,
            f,
            s,
            c0: -1,
            m0: -1,
            rotation,
            direction,
            tail: [],
            prefix: -1,
          });
        }
        continue;
      }
      for (const last of tailLength ? allMoves : phaseOneExitTurns) {
        const adjusted = apply(moves[last], cube!);
        if (!tailLength) {
          for (const first of phaseOneExitTurns) {
            alternatives.push(makeVariant(apply(adjusted, moves[first]), rotation, direction, [last], first));
          }
          continue;
        }
        for (const second of tailLength === 2 ? phaseOneExitTurns : allMoves) {
          if (!(allowedOne[moveFace[second]] & (1 << last))) continue;
          if (tailLength === 2 && commutesIntoG1(second, last)) continue;
          const shifted = apply(moves[second], adjusted);
          if (tailLength === 2) {
            alternatives.push(makeVariant(shifted, rotation, direction, [second, last]));
            continue;
          }
          for (const third of phaseOneExitTurns) {
            if (!(allowedOne[moveFace[third]] & (1 << second))) continue;
            if (commutesIntoG1(third, second)) continue;
            alternatives.push(makeVariant(apply(moves[third], shifted), rotation, direction, [third, second, last]));
          }
        }
      }
    }
    searchOrdered(alternatives);
    return { solution: sBest!, nodes: sNodes };
  }

  searchOrdered(variants);

  if (sBest && sBest.length >= 16) {
    const alternatives = variants.flatMap(({ cube, rotation, direction }) =>
      phaseOneExitTurns.map(move => makeVariant(apply(moves[move], cube!), rotation, direction, [move])));
    sLimit = NODE_BUDGET;
    sTarget = sBest.length - 2;
    searchOrdered(alternatives);
  }

  if (!sBest) {
    sLimit = sNodes + INITIAL_NODE_BUDGET;
    sFirstOnly = true;
    sStopAtPar = false;
    sStart = variants[0];
    for (sDepthOne = exactMinDepth(sStart); sDepthOne <= FALLBACK_PHASE_ONE && sNodes < sLimit; sDepthOne++) {
      if (runSearch()) break;
    }
  }
  if (!sBest) throw new Error('Search budget exhausted without a solution');
  return { solution: sBest, nodes: sNodes };
}

const inputDir = process.argv[2] ?? '/input';
const outputDir = process.argv[3] ?? '/output';
const lastId = process.argv[2] === undefined ? 10 : 999;
const cases = fs.readdirSync(inputDir).filter(id => {
  if (!/^i\d{3}$/.test(id)) return false;
  const number = Number(id.slice(1));
  return number >= 1 && number <= lastId && fs.existsSync(`${inputDir}/${id}/cube.txt`);
}).sort();

for (let offset = 0; offset < cases.length; offset += BATCH_SIZE) {
  const batch = cases.slice(offset, offset + BATCH_SIZE).map(id => {
    const input = fs.readFileSync(`${inputDir}/${id}/cube.txt`, 'utf8').trim();
    return { id, input, ...solve(input) };
  });
  let remaining = batch.length * BATCH_NODES_PER_CUBE
    - batch.reduce((total, cube) => total + cube.nodes, 0);
  const hardest = batch.filter(cube => cube.solution.length >= ENDPOINT_MIN_LENGTH)
    .sort((a, b) => b.solution.length - a.solution.length);
  for (const cube of hardest) {
    if (remaining <= 0) break;
    const result = solve(cube.input, cube.solution, Math.min(ENDPOINT_NODES_PER_CUBE, remaining));
    cube.solution = result.solution;
    cube.nodes += result.nodes;
    remaining -= result.nodes;
  }
  for (const cube of batch) cube.solution = simplify(cube.solution);
  for (const { turns, visits, batchVisitsPerCube } of SAME_END_PASSES) {
    let available = batch.length * batchVisitsPerCube - batch.reduce((total, cube) => total + cube.nodes, 0);
    const candidates = batch.filter(cube => cube.solution.length >= SAME_END_MIN_LENGTH)
      .sort((a, b) => b.solution.length - a.solution.length);
    for (const cube of candidates) {
      if (available <= 0) break;
      const result = solve(cube.input, cube.solution, Math.min(visits, available), turns);
      const improved = simplify(result.solution);
      if (improved.length < cube.solution.length) cube.solution = improved;
      cube.nodes += result.nodes;
      available -= result.nodes;
    }
  }
  for (const { id, solution, nodes } of batch) {
    const destination = `${outputDir}/${id}`;
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(`${destination}/solution.txt`, solution.map(move => FACES[moveFace[move]] + SUFFIX[move % 3]).join(' '));
    console.error(`${id} ${solution.length} moves ${nodes} nodes`);
  }
}
