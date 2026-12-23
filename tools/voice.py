# Vedėjo frazių generavimas (dabartinis balsas: Reginutė).
# 1. pip install piper-tts numpy soundfile   (reikia ir ffmpeg)
# 2. Atsisiųsk ir išpakuok:
#    https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-lt_LT-reginute1-medium.tar.bz2
# 3. python tools/voice.py KELIAS/lt_LT-reginute1-medium.onnx [frazė ...]   (nenurodžius frazių, kuriamos visos)
import pathlib, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from piper import PiperVoice, SynthesisConfig

L={
'roles':'Pasižiūrėkite savo vaidmenį. Niekam jo nerodykite.',
'sleep':'Miestas užmiega. Visi užsimerkia.',
'mafiaMeet':'Mafija atsimerkia ir susipažįsta.',
'mafia':'Mafija atsimerkia ir renkasi auką.',
'mafiaClose':'Mafija užsimerkia.',
'doctor':'Daktaras atsimerkia ir renkasi, ką saugoti.',
'doctorClose':'Daktaras užsimerkia.',
'doctors':'Daktarai atsimerkia ir renkasi, ką saugoti.',
'doctorsClose':'Daktarai užsimerkia.',
'detective':'Detektyvas atsimerkia ir renkasi, ką įtarti.',
'detectiveClose':'Detektyvas užsimerkia.',
'detectives':'Detektyvai atsimerkia ir renkasi, ką įtarti.',
'detectivesClose':'Detektyvai užsimerkia.',
'dawnPeace':'Miestas atsibunda. Šiąnakt niekas nežuvo.',
'dawnDeath':'Miestas atsibunda. Šiąnakt vienas žaidėjas žuvo. Pažiūrėkite į telefonus.',
'hearing':'Vienas žaidėjas įtariamas. Pažiūrėkite į telefonus, kas turi pasiteisinti.',
'verdict':'Laikas nuspręsti. Visi pasirinkite savo telefone.',
'jailed':'Pasiteisinimas neįtikino. Įtariamasis uždaromas ir iškrenta iš žaidimo.',
'freed':'Pasiteisinimas įtikino. Įtariamasis paleidžiamas.',
'day':'Pradėkite diskusiją.',
'vote':'Diskusija baigta. Laikas balsuoti.',
'tie':'Balsai pasidalijo po lygiai. Balsuokite dar kartą.',
'voteOut':'Miestas nusprendė. Pažiūrėkite, kas iškrito.',
'voteNone':'Miestas nesutarė. Niekas neiškrenta.',
'winTown':'Žaidimas baigtas. Laimėjo miestas.',
'winMafia':'Žaidimas baigtas. Laimėjo mafija.',
}

voice = PiperVoice.load(sys.argv[1])
out = pathlib.Path(__file__).parent.parent / 'audio'
with tempfile.TemporaryDirectory() as tmp:
    for key, text in L.items():
        if sys.argv[2:] and key not in sys.argv[2:]: continue
        wav = f'{tmp}/{key}.wav'
        sf.write(wav, np.concatenate([c.audio_float_array for c in voice.synthesize(text, SynthesisConfig(length_scale=1.15))]), voice.config.sample_rate)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', '-b:a', '80k', str(out / f'{key}.mp3')], check=True)
