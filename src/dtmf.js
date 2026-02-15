const FREQUENCIES_KEYS = [
  '1', '2', '3', 'A',
  '4', '5', '6', 'B',
  '7', '8', '9', 'C',
  '*', '0', '#', 'D'
];
const FREQUENCIES = {
  '1': [ 1209, 697 ],
  '2': [ 1336, 697 ],
  '3': [ 1447, 697 ],
  'A': [ 1633, 697 ],
  '4': [ 1209, 770 ],
  '5': [ 1336, 770 ],
  '6': [ 1447, 770 ],
  'B': [ 1633, 770 ],
  '7': [ 1209, 852 ],
  '8': [ 1336, 852 ],
  '9': [ 1447, 852 ],
  'C': [ 1633, 852 ],
  '*': [ 1209, 941 ],
  '0': [ 1336, 852 ],
  '#': [ 1447, 852 ],
  'D': [ 1633, 852 ]
};
const DEFAULT_DURATION = 100;
const DEFAULT_PAUSE = 0;
const AUDIO_CONTEXT = window.AudioContext || window.mozAudioContext || window.webkitAudioContext;

class DTMFSequencer {
  constructor({
                duration = DEFAULT_DURATION,
                pause = DEFAULT_PAUSE
              } = {}) {
    this._duration = duration;
    this._pause = pause;
    this._context = new AUDIO_CONTEXT();
    this._sequence = null;
  }

  parse(sequence) {
    // e.g. '123,123-,1+23--'
    this._sequence = new DTMFSequencerSequence({ context: this._context });

    let isMulti = false;

    for (let i = 0; i < sequence.length; i++) {
      let char = sequence[i];

      switch (true) {
        case (FREQUENCIES_KEYS.includes(char)):
          if (isMulti) {
            this._sequence.last.addSound(new DTMFToneSound({
              context: this._context,
              key: char,
              duration: this._duration
            }));
            isMulti = false;
          }
          else this._sequence.addSound({ key: char, duration: this._duration });
          break;

        case (char === ','):
          this._sequence.addPause({ duration: this._duration });
          break;

        case (char === '-'):
          this._sequence.last.duration += this._duration;
          break;

        case (char === '+'):
          if (this._sequence.last instanceof DTMFToneSoundMulti) {
            this._sequence.last.addSound(new DTMFToneSound({
              context: this._context,
              key: sequence[++i],
              duration: this._duration
            }));
          }
          else {
            let item = this._sequence.pop();
            let multi = this._sequence.addSoundMulti({ duration: this._duration });
            multi.addSound(item);
          }
          isMulti = true;
          break;
      }
    }
  }

  async play() {
    let items = this._sequence.items;

    for (let i = 0; i < items.length; i++) {
      await items[i].play();

      if (this._pause > 0) {
        await new Promise(resolve => setTimeout(() => resolve(), this._pause));
      }
    }
  }
}

class DTMFSequencerSequence {
  constructor({ context }) {
    this._context = context;
    this._items = [];
  }

  get items() {
    return this._items;
  }

  get last() {
    return this._items[this._items.length - 1];
  }

  clear() {
    this._items = [];
  }

  pop() {
    return this._items.pop();
  }

  addSound({ key, duration }) {
    let result = new DTMFToneSound({ context: this._context, key, duration });

    this._items.push(result);

    return result;
  }

  addSoundMulti({ duration }) {
    let result = new DTMFToneSoundMulti({ duration });

    this._items.push(result);

    return result;
  }

  addPause({ duration }) {
    let result = new DTMFTonePause({ duration });

    this._items.push(result);

    return result;
  }
}

// Required?
class DTMFSequenceSequenceItem {
}

class DTMFTone {
  constructor({ duration = DEFAULT_DURATION }) {
    this._status = 0;
    this._timeoutId = null;

    this.duration = duration;
  }

  get duration() {
    return this._duration;
  }

  set duration(value) {
    if (Number.isInteger(value) && value > 0) {
      this._duration = value;
    }
    else throw new RangeError(`Invalid duration \`${value}\``);
  }

  get status() {
    return this._status;
  }
}

class DTMFToneSound extends DTMFTone {
  constructor({
                context,
                key,
                duration = DEFAULT_DURATION
              }) {
    super({ duration });

    this._context = context;

    this.key = key;
    this.duration = duration;
  }

  get key() {
    return this._key;
  }

  set key(value) {
    if (value.toUpperCase() in FREQUENCIES) {
      this._key = value.toUpperCase();
      this.frequence1 = FREQUENCIES[this._key][0];
      this.frequence2 = FREQUENCIES[this._key][1];
    }
    else throw new RangeError(`Invalid key \`${value}\``);
  }

  setup() {
    this._oscillator1 = this._context.createOscillator();
    this._oscillator2 = this._context.createOscillator();

    this._oscillator1.frequency.value = this.frequence1;
    this._oscillator2.frequency.value = this.frequence2;

    // Note: This throws a error - but don't know why?
    // this._filter = this._context.createBiquadFilter();
    // this._filter.type = 'lowpass';
    // this._filter.frequency = 8000;
    // this._filter.connect(this._context.destination);

    this._gainNode = this._context.createGain();
    this._gainNode.gain.value = 0.25;
    // this._gainNode.connect(this._filter);
    this._gainNode.connect(this._context.destination);

    this._oscillator1.connect(this._gainNode);
    this._oscillator2.connect(this._gainNode);
  }

  start() {
    if (this._status === 0) {
      this.setup();
      this._oscillator1.start();
      this._oscillator2.start();
      this._status = 1;
    }
  }

  stop() {
    if (this._status === 1) {
      this._oscillator1.stop();
      this._oscillator2.stop();
      this._status = 0;
    }
  }

  play() {
    return new Promise((resolve, reject) => {
      try {
        this.start();
      } catch (error) {
        reject(error);
      }

      this._timeoutId = setTimeout(() => {
        try {
          this.stop();
        } catch (error) {
          reject(error);
        }

        resolve();
      }, this._duration);
    });
  }
}

class DTMFToneSoundMulti extends DTMFTone {
  constructor({ duration }) {
    super({ duration });

    this._sounds = [];
  }

  addSound(sound) {
    sound.duration = this._duration;
    this._sounds.push(sound);
  }

  play() {
    this._status = 1;

    return (this._sounds.length > 0)
      ? Promise.all(this._sounds.map(sound => sound.play()))
        .then(() => this._status = 0)
      : Promise.resolve();
  }

  start() {
    if (this._status === 0) {
      this._status = 1;
      this._sounds.forEach(sound => sound.start());
    }
  }

  stop() {
    if (this._status === 1) {
      this._sounds.forEach(sound => sound.stop());
      this._status = 0;
    }
  }
}

class DTMFTonePause extends DTMFTone {
  constructor({ duration = DEFAULT_DURATION }) {
    super({ duration });
  }

  play() {
    return new Promise((resolve) => {
      this.start();

      this._timeoutId = setTimeout(() => {
        this.stop();
        resolve();
      }, this._duration);
    });
  }

  start() {
    if (this._status === 0) {
      this._status = 1;
    }
  }

  stop() {
    if (this._status === 1) {
      this._status = 0;
    }
  }
}
