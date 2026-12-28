/** Descompressão LZMA e LZMA2. A própria saída serve de dicionário. */
const DAMAGED = "Este arquivo 7-Zip está danificado.";
const PROB_INIT = 1024;
const STEP = 1 << 20;

const probabilities = (size: number) => new Uint16Array(size).fill(PROB_INIT);

class LengthDecoder {
  choice = probabilities(2);
  low = probabilities(16 << 3);
  mid = probabilities(16 << 3);
  high = probabilities(256);
  reset() {
    for (const probs of [this.choice, this.low, this.mid, this.high]) probs.fill(PROB_INIT);
  }
}

class LzmaDecoder {
  position = 0;
  dictionaryStart = 0;
  private readonly input: Uint8Array;
  private readonly output: Uint8Array;
  private at = 0;
  private end = 0;
  private range = 0;
  private code = 0;
  private lc = 0;
  private lpMask = 0;
  private pbMask = 0;
  private state = 0;
  private rep0 = 0;
  private rep1 = 0;
  private rep2 = 0;
  private rep3 = 0;
  private literals = probabilities(0);
  private readonly isMatch = probabilities(12 << 4);
  private readonly isRep = probabilities(12);
  private readonly isRepG0 = probabilities(12);
  private readonly isRepG1 = probabilities(12);
  private readonly isRepG2 = probabilities(12);
  private readonly isRep0Long = probabilities(12 << 4);
  private readonly slots = probabilities(4 << 6);
  private readonly special = probabilities(128);
  private readonly align = probabilities(16);
  private readonly lengths = new LengthDecoder();
  private readonly repLengths = new LengthDecoder();

  constructor(input: Uint8Array, output: Uint8Array) {
    this.input = input;
    this.output = output;
  }

  setProperties(value: number) {
    if (value >= 225) throw new Error(DAMAGED);
    this.lc = value % 9;
    const rest = Math.floor(value / 9);
    this.lpMask = (1 << rest % 5) - 1;
    this.pbMask = (1 << Math.floor(rest / 5)) - 1;
    this.literals = probabilities(0x300 << (this.lc + (rest % 5)));
  }

  resetState() {
    this.state = 0;
    this.rep0 = this.rep1 = this.rep2 = this.rep3 = 0;
    for (const probs of [
      this.literals, this.isMatch, this.isRep, this.isRepG0, this.isRepG1,
      this.isRepG2, this.isRep0Long, this.slots, this.special, this.align,
    ]) probs.fill(PROB_INIT);
    this.lengths.reset();
    this.repLengths.reset();
  }

  startRange(at: number, end: number) {
    if (at + 5 > end || end > this.input.length || this.input[at] !== 0) throw new Error(DAMAGED);
    this.range = 0xffffffff;
    this.code = new DataView(this.input.buffer, this.input.byteOffset + at + 1, 4).getUint32(0);
    this.at = at + 5;
    this.end = end;
  }

  private normalize() {
    if (this.range < 0x1000000) {
      if (this.at >= this.end) throw new Error(DAMAGED);
      this.range = (this.range << 8) >>> 0;
      this.code = ((this.code << 8) | this.input[this.at++]) >>> 0;
    }
  }

  private bit(probs: Uint16Array, index: number): number {
    this.normalize();
    const probability = probs[index];
    const bound = (this.range >>> 11) * probability;
    if (this.code < bound) {
      this.range = bound;
      probs[index] = probability + ((2048 - probability) >> 5);
      return 0;
    }
    this.range -= bound;
    this.code -= bound;
    probs[index] = probability - (probability >> 5);
    return 1;
  }

  private tree(probs: Uint16Array, offset: number, bits: number): number {
    let symbol = 1;
    for (let i = 0; i < bits; i++) symbol = (symbol << 1) | this.bit(probs, offset + symbol);
    return symbol - (1 << bits);
  }

  private reverseTree(probs: Uint16Array, offset: number, bits: number): number {
    let node = 1;
    let symbol = 0;
    for (let i = 0; i < bits; i++) {
      const bit = this.bit(probs, offset + node);
      node = (node << 1) | bit;
      symbol |= bit << i;
    }
    return symbol;
  }

  private direct(bits: number): number {
    let result = 0;
    for (let i = 0; i < bits; i++) {
      this.normalize();
      this.range >>>= 1;
      if (this.code >= this.range) {
        this.code -= this.range;
        result = (result << 1) | 1;
      } else result <<= 1;
    }
    return result >>> 0;
  }

  private length(decoder: LengthDecoder, posState: number): number {
    if (!this.bit(decoder.choice, 0)) return this.tree(decoder.low, posState << 3, 3);
    if (!this.bit(decoder.choice, 1)) return 8 + this.tree(decoder.mid, posState << 3, 3);
    return 16 + this.tree(decoder.high, 0, 8);
  }

  private distance(length: number): number {
    const slot = this.tree(this.slots, Math.min(length, 3) << 6, 6);
    if (slot < 4) return slot;
    const bits = (slot >> 1) - 1;
    const base = ((2 | (slot & 1)) << bits) >>> 0;
    if (slot < 14) return base + this.reverseTree(this.special, base - slot, bits);
    return base + this.direct(bits - 4) * 16 + this.reverseTree(this.align, 0, 4);
  }

  /** Decodifica até `stop`; a última repetição pode passar dele, mas nunca de `limit`. */
  run(stop: number, limit: number) {
    const { output, isMatch } = this;
    while (this.position < stop) {
      const position = this.position;
      const relative = position - this.dictionaryStart;
      const posState = relative & this.pbMask;
      if (!this.bit(isMatch, (this.state << 4) + posState)) {
        const previous = relative > 0 ? output[position - 1] : 0;
        const offset = 0x300 * (((relative & this.lpMask) << this.lc) + (previous >> (8 - this.lc)));
        let symbol = 1;
        if (this.state >= 7) {
          let matched = output[position - this.rep0 - 1];
          while (symbol < 0x100) {
            const matchBit = (matched >> 7) & 1;
            matched <<= 1;
            const bit = this.bit(this.literals, offset + ((1 + matchBit) << 8) + symbol);
            symbol = (symbol << 1) | bit;
            if (matchBit !== bit) break;
          }
        }
        while (symbol < 0x100) symbol = (symbol << 1) | this.bit(this.literals, offset + symbol);
        output[this.position++] = symbol;
        this.state = this.state < 4 ? 0 : this.state < 10 ? this.state - 3 : this.state - 6;
        continue;
      }

      let length: number;
      if (this.bit(this.isRep, this.state)) {
        if (relative === 0) throw new Error(DAMAGED);
        if (!this.bit(this.isRepG0, this.state)) {
          if (!this.bit(this.isRep0Long, (this.state << 4) + posState)) {
            this.state = this.state < 7 ? 9 : 11;
            if (this.rep0 >= relative) throw new Error(DAMAGED);
            output[position] = output[position - this.rep0 - 1];
            this.position++;
            continue;
          }
        } else {
          let distance: number;
          if (!this.bit(this.isRepG1, this.state)) distance = this.rep1;
          else {
            if (!this.bit(this.isRepG2, this.state)) distance = this.rep2;
            else {
              distance = this.rep3;
              this.rep3 = this.rep2;
            }
            this.rep2 = this.rep1;
          }
          this.rep1 = this.rep0;
          this.rep0 = distance;
        }
        length = this.length(this.repLengths, posState);
        this.state = this.state < 7 ? 8 : 11;
      } else {
        this.rep3 = this.rep2;
        this.rep2 = this.rep1;
        this.rep1 = this.rep0;
        length = this.length(this.lengths, posState);
        this.state = this.state < 7 ? 7 : 10;
        this.rep0 = this.distance(length);
      }
      length += 2;
      if (this.rep0 >= relative || position + length > limit) throw new Error(DAMAGED);
      const from = position - this.rep0 - 1;
      if (this.rep0 + 1 >= length) output.copyWithin(position, from, from + length);
      else for (let i = 0; i < length; i++) output[position + i] = output[from + i];
      this.position += length;
    }
  }
}

/** Preenche `output` aos poucos; cada valor devolvido diz quantos bytes já estão prontos. */
export function* decodeLzma(input: Uint8Array, output: Uint8Array, properties: Uint8Array): Generator<number> {
  if (properties.length < 5) throw new Error(DAMAGED);
  const decoder = new LzmaDecoder(input, output);
  decoder.setProperties(properties[0]);
  decoder.resetState();
  decoder.startRange(0, input.length);
  while (decoder.position < output.length) {
    decoder.run(Math.min(output.length, decoder.position + STEP), output.length);
    yield decoder.position;
  }
}

export function* decodeLzma2(input: Uint8Array, output: Uint8Array): Generator<number> {
  const decoder = new LzmaDecoder(input, output);
  let at = 0;
  let reported = 0;
  let ready = false;
  while (decoder.position < output.length) {
    if (at + 3 > input.length) throw new Error(DAMAGED);
    const control = input[at];
    if (control === 0) throw new Error(DAMAGED);
    const start = decoder.position;
    if (control < 0x80) {
      if (control > 2) throw new Error(DAMAGED);
      if (control === 1) decoder.dictionaryStart = start;
      const size = ((input[at + 1] << 8) | input[at + 2]) + 1;
      at += 3;
      if (at + size > input.length || start + size > output.length) throw new Error(DAMAGED);
      output.set(input.subarray(at, at + size), start);
      decoder.position += size;
      at += size;
    } else {
      const size = (((control & 0x1f) << 16) | (input[at + 1] << 8) | input[at + 2]) + 1;
      const packed = ((input[at + 3] << 8) | input[at + 4]) + 1;
      const reset = (control >> 5) & 3;
      at += 5;
      if (reset === 3) decoder.dictionaryStart = start;
      if (reset >= 2) {
        decoder.setProperties(input[at++]);
        ready = true;
      }
      if (!ready || start + size > output.length) throw new Error(DAMAGED);
      if (reset >= 1) decoder.resetState();
      decoder.startRange(at, at + packed);
      decoder.run(start + size, start + size);
      at += packed;
    }
    if (decoder.position - reported >= STEP) {
      reported = decoder.position;
      yield reported;
    }
  }
  yield decoder.position;
}
