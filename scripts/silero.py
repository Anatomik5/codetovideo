"""Offline batch synthesis for the optional Silero backend."""
import json
import sys
import wave

import torch


def main():
    model_path, speaker = sys.argv[1:]
    jobs = json.load(sys.stdin)
    torch.set_num_threads(4)
    # Torch packages contain executable code. Only load a trusted local model.
    model = torch.package.PackageImporter(model_path).load_pickle("tts_models", "model")
    if speaker not in model.speakers:
        raise ValueError("Available speakers: " + ", ".join(model.speakers))
    rate = 48000
    with torch.inference_mode():
        for job in jobs:
            parts = []
            for line in job["text"].splitlines():
                if parts:
                    parts.append(parts[-1].new_zeros(round(rate * 0.32)))
                parts.append(model.apply_tts(text=line, speaker=speaker, sample_rate=rate))
            samples = torch.cat(parts)
            samples = samples.detach().cpu().flatten()
            peak = samples.abs().max().item()
            if not peak > 0:
                raise ValueError("Empty speech")
            pcm = (samples * (28500 / peak)).round().short().numpy().astype("<i2")
            with wave.open(job["file"], "wb") as target:
                target.setparams((1, 2, rate, 0, "NONE", "not compressed"))
                target.writeframes(pcm.tobytes())


if __name__ == "__main__":
    main()
