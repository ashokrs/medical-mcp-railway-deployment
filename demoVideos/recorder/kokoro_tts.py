"""Render narration lines with Kokoro (open-source neural TTS, runs offline).

    python kokoro_tts.py <model.onnx> <voices.bin> <voice> <speed> <lines.tsv>

Each line of lines.tsv is "<output.wav>\t<text>". Writes 48 kHz mono 16-bit WAV files.
"""
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


def main() -> None:
    model, voices, voice, speed, lines = sys.argv[1:6]
    tts = Kokoro(model, voices)
    for row in open(lines, encoding="utf-8").read().splitlines():
        if not row.strip():
            continue
        out, text = row.split("\t", 1)
        samples, rate = tts.create(text, voice=voice, speed=float(speed), lang="en-us")
        # resample to 48 kHz (linear is fine for speech at this ratio) and add a short fade-out
        n = int(len(samples) * 48000 / rate)
        audio = np.interp(np.linspace(0, len(samples) - 1, n), np.arange(len(samples)), samples)
        fade = min(len(audio), 960)
        audio[-fade:] *= np.linspace(1, 0, fade)
        sf.write(out, audio.astype(np.float32), 48000, subtype="PCM_16")
        print("ok", out, flush=True)


if __name__ == "__main__":
    main()
