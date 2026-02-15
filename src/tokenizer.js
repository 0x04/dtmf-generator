class TokenInfo {
  constructor(regexp, index) {
    this.regexp = regexp;
    this.index = index;
  }
}

class Token {
  constructor(index, sequence) {
    this.index = index;
    this.sequence = sequence;
  }
}

class Tokenizer {
  constructor() {
    this.infos = [];
    this.tokens = [];
  }

  add(regexp, index) {
    this.infos.push(new TokenInfo(regexp, index));
  }

  clear() {
    this.tokens = [];
  }

  tokenize(str) {
    let s = str.trim();

    this.clear();

    for (let info of this.infos) {

    }
  }
}
